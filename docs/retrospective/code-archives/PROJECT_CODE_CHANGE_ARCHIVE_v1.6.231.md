# Exact Code Change Archive — v1.6.231

Generated: 2026-12-19

Self-referential files (`docs/project/PROJECT_CHANGELOG.md` and this archive) describe their own updates instead of embedding themselves.

## Included files (16)

- `server/services/jinky-creative-asset-verify-adapter.ts`
- `server/services/jinky-studio-health.ts`
- `server/services/jinky-creative-capabilities.ts`
- `server/services/jinky-task-services.ts`
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx`
- `tests/jinky-creative-asset-verify-adapter.test.ts`
- `tests/jinky-studio-health.test.ts`
- `tests/jinky-creative-capabilities.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/retrospective/code-archives/README.md`

## `server/services/jinky-creative-asset-verify-adapter.ts`

````ts
import { registerJinkyTaskExecutor, type JinkyTaskNodeExecutor } from './jinky-task-execution.ts';

const MAX_RESPONSE_CHARS = 16 * 1024;
const MAX_TIMEOUT_MS = 7_000;
const SAFE_ID_PATTERN = /^[a-z0-9._-]+$/i;
const SHA256_PATTERN = /^[a-f0-9]{64}$/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Creative asset verification adapter must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 240): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

function safeHash(value: unknown): string | null {
  return typeof value === 'string' && SHA256_PATTERN.test(value) ? value.toLowerCase() : null;
}

export interface CreativeAssetVerifyInputs {
  assetId: string;
  version: number;
}

export function validateJinkyCreativeAssetVerifyInputs(value: unknown): CreativeAssetVerifyInputs {
  if (!isPlainRecord(value)) {
    throw new Error('Creative asset verification inputs must be a plain object.');
  }
  const allowedKeys = new Set(['assetId', 'version']);
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw new Error(`Creative asset verification does not accept input field "${key}".`);
    }
  }
  const assetId = safeString(value.assetId, 120);
  if (!assetId || !SAFE_ID_PATTERN.test(assetId)) {
    throw new Error('Creative asset verification requires a valid assetId.');
  }
  if (typeof value.version !== 'number' || !Number.isSafeInteger(value.version) || value.version < 1) {
    throw new Error('Creative asset verification requires a positive integer version.');
  }
  return { assetId, version: value.version };
}

/**
 * Read-only SHA-256 integrity verification for one exact shared Creative Asset version.
 * Never returns local filesystem storage paths or mutates registry records.
 */
export function createJinkyCreativeAssetVerifyExecutor(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): JinkyTaskNodeExecutor {
  const origin = validateLoopbackOrigin(baseUrl);
  return async (node, context) => {
    const inputs = validateJinkyCreativeAssetVerifyInputs(node.inputs);
    if (context.signal?.aborted) {
      throw new Error('Creative asset verification was cancelled before dispatch.');
    }
    const targetUrl = `${origin}/api/creative-assets/${encodeURIComponent(inputs.assetId)}/${inputs.version}/verify`;
    context.onProgress(`Verifying SHA-256 integrity for shared asset ${inputs.assetId} v${inputs.version}. No files are modified.`);
    const signal = context.signal
      ? AbortSignal.any([context.signal, AbortSignal.timeout(MAX_TIMEOUT_MS)])
      : AbortSignal.timeout(MAX_TIMEOUT_MS);
    const response = await fetchImpl(targetUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const raw = await response.text();
    if (raw.length > MAX_RESPONSE_CHARS) {
      throw new Error('Creative asset verification response exceeded the inspection limit.');
    }
    let payload: unknown;
    try { payload = JSON.parse(raw); }
    catch { throw new Error('Creative asset verification returned an invalid JSON response.'); }
    if (!isPlainRecord(payload) || typeof payload.valid !== 'boolean') {
      const errorMessage = isPlainRecord(payload) ? safeString(payload.error, 240) : null;
      throw new Error(errorMessage || 'Creative asset verification returned malformed metadata.');
    }
    const checkedAt = new Date().toISOString();
    if (!payload.valid) {
      const reason = safeString(payload.error, 240)
        || (response.status === 404
          ? 'Creative asset version or file is missing from local storage.'
          : 'Creative asset failed SHA-256 integrity verification.');
      context.onProgress(`Asset ${inputs.assetId} v${inputs.version} did not pass integrity verification.`);
      return {
        verification: {
          valid: false,
          assetId: inputs.assetId,
          version: inputs.version,
          expectedSha256: safeHash(payload.expectedSha256),
          actualSha256: safeHash(payload.actualSha256),
          checkedAt,
          reason,
        },
        message: `Shared creative asset ${inputs.assetId} v${inputs.version} failed verification: ${reason} No files were changed.`,
      };
    }
    if (!response.ok) {
      throw new Error('Creative asset verification returned an inconsistent valid result.');
    }
    const expectedSha256 = safeHash(payload.expectedSha256);
    const actualSha256 = safeHash(payload.actualSha256);
    if (!expectedSha256 || !actualSha256 || expectedSha256 !== actualSha256) {
      throw new Error('Creative asset verification returned inconsistent SHA-256 digests.');
    }
    context.onProgress(`Verified SHA-256 integrity for ${inputs.assetId} v${inputs.version}.`);
    return {
      verification: {
        valid: true,
        assetId: inputs.assetId,
        version: inputs.version,
        expectedSha256,
        actualSha256,
        checkedAt,
        reason: null,
      },
      message: `Verified SHA-256 integrity for ${inputs.assetId} v${inputs.version}. No files were modified and no local storage paths were exposed.`,
    };
  };
}

export function registerJinkyCreativeAssetVerifyExecutor(
  portValue: unknown = process.env.PORT,
  fetchImpl: typeof fetch = fetch,
): () => void {
  const parsedPort = Number(portValue || 3000);
  const port = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  return registerJinkyTaskExecutor(
    'creative-asset-read',
    'verify-asset',
    createJinkyCreativeAssetVerifyExecutor(`http://127.0.0.1:${port}`, fetchImpl),
  );
}
````

## `server/services/jinky-studio-health.ts`

````ts
import { blenderPresetStatus } from './jinky-blender-presets.ts';
import { inspectComfyUi, type ComfyUiInspection } from './jinky-studio-adapters.ts';

const MAX_RESPONSE_CHARS = 64 * 1024;
const PROBE_TIMEOUT_MS = 4_000;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateLoopbackOrigin(value: string): string {
  const url = new URL(value);
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) || url.username || url.password) {
    throw new Error('Studio health aggregator must use a local loopback HTTP origin.');
  }
  return url.origin;
}

function safeString(value: unknown, max = 160): string | null {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;
}

async function fetchJsonBounded(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
  });
  const raw = await response.text();
  if (raw.length > MAX_RESPONSE_CHARS) {
    throw new Error('Studio health response exceeded the safe inspection limit.');
  }
  const data: unknown = JSON.parse(raw);
  return { ok: response.ok, status: response.status, data };
}

export interface SafeStudioHealthItem {
  online: boolean;
  summary: string;
  detail?: string;
}

export interface AggregatedStudiosHealth {
  checkedAt: string;
  renderStudio: SafeStudioHealthItem & { activeModel: string | null; modelCount: number; loraCount: number };
  imageStudio: SafeStudioHealthItem & { checkpointCount: number; gpuName: string | null; vramFreeMb: number | null; vramTotalMb: number | null };
  musicStudio: SafeStudioHealthItem & { modelCount: number; loadedModel: string | null };
  gifStory: SafeStudioHealthItem & { comfyUiOnline: boolean; bridgeHealthy: boolean; websocketConnected: boolean };
  blender: SafeStudioHealthItem;
  assetRegistry: SafeStudioHealthItem & { assetCount: number | null };
}

export interface StudiosHealthDeps {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  inspectComfyImpl?: () => Promise<ComfyUiInspection>;
  blenderStatusImpl?: () => Promise<{ available: boolean; reason: string }>;
}

/**
 * On-demand, read-only local studio health snapshot.
 * Never fabricates readings, starts services, loads models, or exposes local file paths/provider URLs.
 */
export async function inspectAllStudiosHealth(deps: StudiosHealthDeps = {}): Promise<AggregatedStudiosHealth> {
  const parsedPort = Number(process.env.PORT || 3000);
  const defaultPort = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535 ? parsedPort : 3000;
  const origin = validateLoopbackOrigin(deps.baseUrl ?? `http://127.0.0.1:${defaultPort}`);
  const fetchImpl = deps.fetchImpl ?? fetch;
  const inspectComfyImpl = deps.inspectComfyImpl ?? (() => inspectComfyUi({ timeoutMs: 2_500 }));
  const blenderStatusImpl = deps.blenderStatusImpl ?? blenderPresetStatus;

  const [renderResult, imageResult, musicResult, gifResult, blenderResult, assetsResult] = await Promise.allSettled([
    fetchJsonBounded(`${origin}/api/local-sd/status`, fetchImpl),
    inspectComfyImpl(),
    fetchJsonBounded(`${origin}/api/music-studio/status`, fetchImpl),
    fetchJsonBounded(`${origin}/api/gif-story/services/status`, fetchImpl),
    blenderStatusImpl(),
    fetchJsonBounded(`${origin}/api/creative-assets`, fetchImpl),
  ]);

  let renderStudio: AggregatedStudiosHealth['renderStudio'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Local SD WebUI Forge service is offline.',
    activeModel: null,
    modelCount: 0,
    loraCount: 0,
  };
  if (renderResult.status === 'fulfilled' && isPlainRecord(renderResult.value.data) && renderResult.value.data.connected === true) {
    const models = Array.isArray(renderResult.value.data.models) ? renderResult.value.data.models.length : 0;
    const loras = Array.isArray(renderResult.value.data.loras) ? renderResult.value.data.loras.length : 0;
    const activeModel = safeString(renderResult.value.data.activeModel, 120);
    renderStudio = {
      online: true,
      summary: `${models} model${models === 1 ? '' : 's'} · ${loras} LoRA${loras === 1 ? '' : 's'}`,
      detail: activeModel ? `Active: ${activeModel}` : undefined,
      activeModel,
      modelCount: models,
      loraCount: loras,
    };
  }

  let imageStudio: AggregatedStudiosHealth['imageStudio'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Local ComfyUI service is offline.',
    checkpointCount: 0,
    gpuName: null,
    vramFreeMb: null,
    vramTotalMb: null,
  };
  if (imageResult.status === 'fulfilled' && imageResult.value.available) {
    const checkpointCount = imageResult.value.checkpoints.length;
    const gpuName = safeString(imageResult.value.gpu?.name, 120);
    const vramFreeMb = typeof imageResult.value.gpu?.vramFreeMb === 'number' ? Math.round(imageResult.value.gpu.vramFreeMb) : null;
    const vramTotalMb = typeof imageResult.value.gpu?.vramTotalMb === 'number' ? Math.round(imageResult.value.gpu.vramTotalMb) : null;
    imageStudio = {
      online: true,
      summary: `${checkpointCount} checkpoint${checkpointCount === 1 ? '' : 's'}`,
      detail: gpuName
        ? `${gpuName}${vramFreeMb !== null && vramTotalMb !== null ? ` · ${vramFreeMb}/${vramTotalMb} MB free` : ''}`
        : undefined,
      checkpointCount,
      gpuName,
      vramFreeMb,
      vramTotalMb,
    };
  }

  let musicStudio: AggregatedStudiosHealth['musicStudio'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Local ACE-Step service is offline.',
    modelCount: 0,
    loadedModel: null,
  };
  if (musicResult.status === 'fulfilled' && isPlainRecord(musicResult.value.data) && musicResult.value.data.connected === true) {
    const health = isPlainRecord(musicResult.value.data.health) ? musicResult.value.data.health : null;
    const inv = isPlainRecord(musicResult.value.data.inventory) ? musicResult.value.data.inventory : null;
    const modelCount = inv && Array.isArray(inv.models) ? inv.models.length : 0;
    const loadedModel = health ? safeString(health.loadedModel, 120) : null;
    musicStudio = {
      online: true,
      summary: `${modelCount} model${modelCount === 1 ? '' : 's'}`,
      detail: loadedModel ? `Loaded: ${loadedModel}` : undefined,
      modelCount,
      loadedModel,
    };
  }

  let gifStory: AggregatedStudiosHealth['gifStory'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'GIF Story services are offline.',
    comfyUiOnline: false,
    bridgeHealthy: false,
    websocketConnected: false,
  };
  if (
    gifResult.status === 'fulfilled'
    && isPlainRecord(gifResult.value.data)
    && gifResult.value.data.ok === true
    && typeof gifResult.value.data.comfyui_online === 'boolean'
    && typeof gifResult.value.data.bridge_ok === 'boolean'
    && typeof gifResult.value.data.comfyui_ws === 'boolean'
  ) {
    const comfyUiOnline = gifResult.value.data.comfyui_online;
    const bridgeHealthy = gifResult.value.data.bridge_ok;
    const websocketConnected = gifResult.value.data.comfyui_ws;
    gifStory = {
      online: comfyUiOnline && bridgeHealthy,
      summary: comfyUiOnline && bridgeHealthy ? 'Connected' : 'Partial / Offline',
      detail: `Bridge ${bridgeHealthy ? 'ok' : 'down'} · ComfyUI ${comfyUiOnline ? 'ok' : 'down'} · WS ${websocketConnected ? 'ok' : 'down'}`,
      comfyUiOnline,
      bridgeHealthy,
      websocketConnected,
    };
  }

  let blender: AggregatedStudiosHealth['blender'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Unable to check configured Blender executable.',
  };
  if (blenderResult.status === 'fulfilled') {
    const available = Boolean(blenderResult.value.available);
    blender = {
      online: available,
      summary: available ? 'Executable found' : 'Not configured',
      detail: safeString(blenderResult.value.reason, 180) ?? undefined,
    };
  }

  let assetRegistry: AggregatedStudiosHealth['assetRegistry'] = {
    online: false,
    summary: 'Unavailable',
    detail: 'Shared asset registry is unavailable.',
    assetCount: null,
  };
  if (assetsResult.status === 'fulfilled' && assetsResult.value.ok && isPlainRecord(assetsResult.value.data) && Array.isArray(assetsResult.value.data.assets)) {
    const count = assetsResult.value.data.assets.length;
    assetRegistry = {
      online: true,
      summary: `${count} asset${count === 1 ? '' : 's'}`,
      detail: 'Exact-version shared registry online',
      assetCount: count,
    };
  }

  return {
    checkedAt: new Date().toISOString(),
    renderStudio,
    imageStudio,
    musicStudio,
    gifStory,
    blender,
    assetRegistry,
  };
}
````

## `server/services/jinky-creative-capabilities.ts`

````ts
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
  capability('music-studio-read', 'Read-only Music Studio and ACE-Step health/model inventory', ['inspect-status', 'music-studio-status', 'ace-step-status', 'music-model-inventory'], ['status', 'model-inventory'], [], 'low', 'partial', 'read', 'local-service', ['ACE-Step'], 'Reports bounded local health/model metadata only; does not load models, start jobs, expose local model paths or establish licence rights.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('music-studio', 'Approval-gated local MusicGen Small generation', ['music', 'soundtrack', 'audio', 'generate-local'], ['wav', 'audio'], ['audio', 'music'], 'high', 'partial', 'user-review', 'local-service', ['MusicGen Small'], 'Jinky supports only cached MusicGen Small weights for short instrumental generation. ACE-Step generation, source transformation and stem separation remain Music Studio UI workflows because the current ACE-Step API does not expose task cancellation.', { estimatedRamMb: 4096, estimatedVramMb: 4096, exclusiveGpu: true, canRunSequentially: true }),
  capability('music-studio-control', 'Low-resource Music Studio generation job control', ['cancel-musicgen-generation'], ['job-status'], ['audio'], 'low', 'partial', 'user-review', 'local-service', [], 'Cancels only a local MusicGen Small child process and waits for confirmed worker exit before reporting completion; ACE-Step tasks are not cancellable through this operation.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('audio-deck-read', 'Read-only AudioDeck project index, outline, generation-job and backup-recovery status', ['project-index', 'project-summary', 'project-outline', 'job-status', 'recovery-status'], ['project-index', 'project-summary', 'project-outline', 'job-status', 'recovery-status'], [], 'low', 'partial', 'read', 'local-service', [], 'Returns bounded project identity/counts, scene and script-row references, safe speaker metadata and job progress only; spoken text, voice IDs, reference samples, generation input, events, errors, backup contents and asset paths are excluded.', { estimatedRamMb: 256, canRunSequentially: true }),
  capability('audio-deck', 'Narration, voice production and multitrack audio editing', ['narration', 'voiceover', 'mix', 'audio', 'create-project', 'add-scene', 'add-script-row', 'add-speaker', 'mark-script-row-ready', 'generate-script-row'], ['wav', 'audio', 'project', 'scene', 'script-row', 'speaker', 'job-status'], ['audio', 'music', 'text'], 'moderate', 'partial', 'user-review', 'local-service', ['Kokoro', 'FFmpeg'], 'Local speech engine and FFmpeg availability must be checked for generation; scene, draft script-row, metadata-only speaker creation and script-row readiness are separately approved operations.', { estimatedRamMb: 2048, canRunSequentially: true }),
  capability('audio-deck-control', 'AudioDeck generation job control', ['cancel-generation'], ['job-status'], ['audio'], 'low', 'partial', 'user-review', 'local-service', [], 'Cancels queued or running local AudioDeck speech jobs without requiring the synthesis engine; finalizing jobs return a safe conflict and terminal jobs are unchanged.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('render-studio-read', 'Read-only Jinkymark Render Studio (SD WebUI Forge) health and model inventory', ['inspect-status', 'render-studio-status', 'forge-status'], ['status', 'model-inventory'], [], 'low', 'partial', 'read', 'local-service', ['SD WebUI Forge'], 'Reports bounded local Forge health, active checkpoint, checkpoints, samplers and LoRAs only; does not switch models, start jobs, expose local paths/URLs or establish licence rights.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('render-studio', 'Local diffusion image generation and editing', ['image', 'image-edit'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['SD WebUI Forge'], 'Requires the configured local image engine.', { estimatedRamMb: 2048, estimatedVramMb: 6000, exclusiveGpu: true, canRunSequentially: true }),
  capability('image-studio-read', 'Read-only ComfyUI Image Studio health, GPU VRAM and checkpoint inventory', ['inspect-status', 'image-studio-status', 'comfyui-status'], ['status', 'model-inventory'], [], 'low', 'partial', 'read', 'local-service', ['ComfyUI'], 'Reports bounded ComfyUI health, GPU VRAM and checkpoint names only; does not queue workflows, switch models, expose provider URLs or establish licence rights.', { estimatedRamMb: 128, canRunSequentially: true }),
  { ...capability('image-studio', 'ComfyUI image generation, editing, inpainting and upscaling', ['image', 'image-edit', 'upscale', 'generate', 'inpaint'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI'], 'Requires compatible local ComfyUI models and nodes.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }), healthCheck: async () => (await inspectComfyUi({ timeoutMs: 1500 })).available ? 'available' : 'unavailable',
    resourceProbe: async () => {
      const inspection = await inspectComfyUi({ timeoutMs: 1500 });
      return { gpu: inspection.gpu ? { ...inspection.gpu, source: 'comfyui' as const } : null };
    } },
  capability('gif-story-read', 'Read-only GIF Story, ComfyUI and bridge health inspection', ['gif-story-status'], ['status'], [], 'low', 'partial', 'read', 'local-service', ['GIF Story', 'ComfyUI'], 'Returns only safe service-health flags; executable paths, model paths, provider URLs, process IDs and diagnostics are discarded.', { estimatedRamMb: 128, canRunSequentially: true }),
  capability('gif-story', 'Storyboard stills, animation, interpolation and GIF/MP4/APNG export', ['animation', 'storyboard', 'gif', 'animated-story'], ['gif', 'mp4', 'apng', 'png'], ['image', 'animation', 'audio', 'text'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI', 'FFmpeg', 'RIFE'], 'Prefer MP4 for long/high-frame-rate delivery; GIF size can grow rapidly.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('sensor-panel', 'Live hardware telemetry, dashboards and sensor exports', ['hardware-monitoring', 'dashboard', 'telemetry'], ['csv', 'panelforge-workspace'], ['other', 'text'], 'low', 'implemented', 'read', 'local-service', ['LibreHardwareMonitor', 'RTSS'], 'Only live provider readings are reported; unavailable sensors remain unavailable.'),
  capability('gauge-studio', 'SVG gauge packs and sprite-sheet slicing', ['gauge', 'sprite-sheet', 'vector-asset'], ['svg', 'png'], ['image', 'animation'], 'low', 'implemented', 'project-write', 'in-process', [], 'Generated outputs remain project assets until explicitly saved or exported.'),
  capability('vector-textures', 'Parametric vector bezels and procedural textures', ['vector', 'texture', 'design-asset'], ['svg', 'css', 'dxf', 'png'], ['image', 'text'], 'moderate', 'implemented', 'user-review', 'in-process', [], 'Output formats depend on the selected generator.'),
  capability('font-studio', 'Local font import and typography management', ['font', 'typography'], ['ttf', 'otf', 'woff2'], ['other'], 'low', 'implemented', 'user-review', 'in-process', [], 'Font licensing and redistribution rights require user review.'),
  capability('blender-read', 'Read-only configured Blender executable status', ['inspect-status', 'blender-status'], ['status'], [], 'low', 'partial', 'read', 'local-service', ['Blender'], 'Checks only whether the explicitly configured absolute Blender executable exists; does not launch Blender, verify runtime compatibility, inspect add-ons or read project files.', { estimatedRamMb: 64, canRunSequentially: true }),
  capability('blender', 'Fixed local Blender primitive asset presets', ['3d', 'model', '3d-asset', 'create-primitive-preset'], ['glb', 'png'], ['image'], 'high', 'partial', 'user-review', 'local-service', ['Blender'], 'Only fixed sphere, cube, cylinder, cone and torus presets are accepted; arbitrary Blender scripts and add-ons are not accepted.', { estimatedRamMb: 4096, canRunSequentially: true }),
  capability('game-builder', 'Fixed offline 2D platformer starter', ['game', '2d-game'], ['html', 'javascript', 'zip'], ['image', 'audio', 'music'], 'moderate', 'partial', 'project-write', 'in-process', [], 'Starter template only; arbitrary model-generated execution is not enabled.'),
  capability('github-research', 'Read-only repository, commit, issue and pull-request inspection', ['repository-research', 'github-review'], ['research-report'], ['text', 'document'], 'low', 'implemented', 'read', 'external-provider', ['GitHub REST API'], 'Read-only research. This is separate from authorised Jinky development/delivery operations.'),
  capability('project-workspace', 'Managed project files, history, checkpoints and reviewed patch application', ['project-files', 'project-history', 'coding'], ['project-files', 'patch'], ['text', 'document', 'image', 'audio', 'video'], 'moderate', 'partial', 'project-write', 'local-service', ['managed-project-storage'], 'Writes remain bounded and approval-gated; no arbitrary shell or code execution.'),
  capability('creative-asset-read', 'Read-only shared Creative Asset Registry listing, exact-version inspection and SHA-256 verification', ['inspect-assets', 'list-assets', 'asset-inventory', 'verify-asset'], ['asset-reference', 'verification'], [], 'low', 'partial', 'read', 'local-service', ['local-asset-registry'], 'Returns bounded exact-version public asset summaries and SHA-256 verification outcomes only; storage paths and local directories are excluded.', { estimatedRamMb: 64, canRunSequentially: true }),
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
    [/\b(render studio|sd webui forge|forge)\b.*\b(status|health|models?|checkpoints?|samplers?|loras?|inventory|available)\b|\b(check|inspect|show)\b.*\b(render studio|sd webui forge|forge)\b.*\b(status|health|models?|checkpoints?|samplers?|loras?|inventory)\b/i, 'render-studio-status'],
    [/\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram|gpu|inventory|available)\b|\b(check|inspect|show)\b.*\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram|gpu|inventory)\b/i, 'image-studio-status'],
    [/\b(verify|check|validate)\b.*\b(creative assets?|shared assets?|asset sha|asset hash|asset integrity)\b|\b(creative assets?|shared assets?)\b.*\b(verify|integrity|sha[- ]?256|checksum)\b/i, 'verify-asset'],
    [/\b(list|show|inspect|find|browse)\b.*\b(creative assets?|shared assets?|asset registry|asset inventory)\b|\b(creative assets?|shared assets?|asset registry)\b.*\b(list|show|inspect|inventory|index)\b/i, 'inspect-assets'],
    [/\b(music studio|ace[- ]step)\b.*\b(status|health|models?|inventory|available)\b|\b(check|inspect|show)\b.*\b(music studio|ace[- ]step)\b.*\b(status|health|models?|inventory)\b/i, 'music-studio-status'],
    [/\b(cancel|stop)\b.*\b(musicgen|music studio)\b.*\b(job|generation|worker|task)\b|\b(musicgen|music studio)\b.*\b(cancel|stop)\b.*\b(job|generation|worker|task)\b/i, 'cancel-musicgen-generation'],
    [/\b(musicgen|music studio)\b.*\b(generate|create|make|instrumental|track)\b|\b(generate|create|make)\b.*\b(musicgen|music studio)\b/i, 'generate-local'],
    [/\b(gif story|gif-story)\b.*\b(status|health|services|connection)\b|\b(check|inspect|show)\b.*\b(gif story|gif-story)\b.*\b(status|health|services|connection)\b/i, 'gif-story-status'],
    [/\b(blender)\b.*\b(status|health|available|executable|installed)\b|\b(check|inspect|show)\b.*\b(blender)\b.*\b(status|health|available|executable|installed)\b/i, 'blender-status'],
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
  const isImageStudioStatusRequest = /\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram|gpu|inventory|available)\b|\b(check|inspect|show)\b.*\b(image studio|comfyui)\b.*\b(status|health|models?|checkpoints?|vram|gpu|inventory)\b/i.test(request);
  const isGifStoryStatusRequest = /\b(gif story|gif-story)\b.*\b(status|health|services|connection)\b|\b(check|inspect|show)\b.*\b(gif story|gif-story)\b.*\b(status|health|services|connection)\b/i.test(request);
  const operations = rules.filter(([pattern, operation]) =>
    !(operation === 'music' && isMusicJobCancellation)
    && !(operation === 'image' && isInpaintRequest)
    && !(operation === 'image' && isRenderStudioStatusRequest)
    && !(operation === 'generate' && isImageStudioStatusRequest)
    && !(operation === 'image' && isImageStudioStatusRequest)
    && !(operation === 'animation' && isGifStoryStatusRequest)
    && pattern.test(request),
  ).map(([, operation]) => operation);
  const ids = new Set<string>();
  const result: CreativeCapability[] = [];
  for (const item of resolveCreativeCapabilities(operations, true)) {
    if (!ids.has(item.id)) { ids.add(item.id); result.push(item); }
  }
  return result;
}
````

## `server/services/jinky-task-services.ts`

````ts
import type { Express, Request, Response } from 'express';
import { validateJinkyTaskPlan } from './jinky-task-orchestrator.ts';
import { registerJinkyAudioDeckTaskExecutor } from './jinky-audio-deck-task-adapter.ts';
import { registerJinkyAudioDeckProjectSummaryExecutor } from './jinky-audio-deck-project-summary-adapter.ts';
import { registerJinkyAudioDeckJobStatusExecutor } from './jinky-audio-deck-job-status-adapter.ts';
import { registerJinkyAudioDeckProjectIndexExecutor } from './jinky-audio-deck-project-index-adapter.ts';
import { registerJinkyAudioDeckRecoveryStatusExecutor } from './jinky-audio-deck-recovery-status-adapter.ts';
import { registerJinkyAudioDeckAddSceneExecutor } from './jinky-audio-deck-add-scene-adapter.ts';
import { registerJinkyAudioDeckAddScriptRowExecutor } from './jinky-audio-deck-add-script-row-adapter.ts';
import { registerJinkyAudioDeckAddSpeakerExecutor } from './jinky-audio-deck-add-speaker-adapter.ts';
import { registerJinkyAudioDeckProjectOutlineExecutor } from './jinky-audio-deck-project-outline-adapter.ts';
import { registerJinkyAudioDeckMarkScriptRowReadyExecutor } from './jinky-audio-deck-mark-script-row-ready-adapter.ts';
import { registerJinkyAudioDeckGenerateScriptRowExecutor } from './jinky-audio-deck-generate-script-row-adapter.ts';
import { registerJinkyAudioDeckCancelGenerationExecutor } from './jinky-audio-deck-cancel-generation-adapter.ts';
import { registerJinkyBlenderPrimitivePresetExecutor } from './jinky-blender-sphere-preset-adapter.ts';
import { registerJinkyBlenderStatusExecutor } from './jinky-blender-status-adapter.ts';
import { blenderPresetStatus } from './jinky-blender-presets.ts';
import { registerJinkyMusicStudioStatusExecutor } from './jinky-music-studio-status-adapter.ts';
import { registerJinkyRenderStudioStatusExecutor } from './jinky-render-studio-status-adapter.ts';
import { registerJinkyImageStudioStatusExecutor } from './jinky-image-studio-status-adapter.ts';
import { registerJinkyCreativeAssetInspectExecutor } from './jinky-creative-asset-inspect-adapter.ts';
import { registerJinkyCreativeAssetVerifyExecutor } from './jinky-creative-asset-verify-adapter.ts';
import { inspectAllStudiosHealth } from './jinky-studio-health.ts';
import { registerJinkyGifStoryStatusExecutor } from './jinky-gif-story-status-adapter.ts';
import { registerJinkyMusicStudioGenerateExecutor } from './jinky-music-studio-generate-adapter.ts';
import { registerJinkyMusicStudioCancelExecutor } from './jinky-music-studio-cancel-adapter.ts';
import { registerJinkyImageStudioInpaintExecutor } from './jinky-image-studio-inpaint-adapter.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError } from './jinky-task-execution.ts';
import { consumeJinkyTaskApproval, prepareJinkyTaskApproval } from './jinky-task-approval-services.ts';
import { appendJinkyTaskJobProgress, createJinkyTaskJob, finishJinkyTaskJob, getJinkyTaskJob, listJinkyTaskJobs } from './jinky-task-job-store.ts';

let audioDeckExecutorUnregister: (() => void) | null = null;
let audioDeckSummaryExecutorUnregister: (() => void) | null = null;
let audioDeckJobStatusExecutorUnregister: (() => void) | null = null;
let audioDeckProjectIndexExecutorUnregister: (() => void) | null = null;
let audioDeckRecoveryStatusExecutorUnregister: (() => void) | null = null;
let audioDeckAddSceneExecutorUnregister: (() => void) | null = null;
let audioDeckAddScriptRowExecutorUnregister: (() => void) | null = null;
let audioDeckAddSpeakerExecutorUnregister: (() => void) | null = null;
let audioDeckProjectOutlineExecutorUnregister: (() => void) | null = null;
let audioDeckMarkScriptRowReadyExecutorUnregister: (() => void) | null = null;
let audioDeckGenerateScriptRowExecutorUnregister: (() => void) | null = null;
let audioDeckCancelGenerationExecutorUnregister: (() => void) | null = null;
let blenderPrimitivePresetExecutorUnregister: (() => void) | null = null;
let blenderStatusExecutorUnregister: (() => void) | null = null;
let musicStudioStatusExecutorUnregister: (() => void) | null = null;
let renderStudioStatusExecutorUnregister: (() => void) | null = null;
let imageStudioStatusExecutorUnregister: (() => void) | null = null;
let creativeAssetInspectExecutorUnregister: (() => void) | null = null;
let creativeAssetVerifyExecutorUnregister: (() => void) | null = null;
let gifStoryStatusExecutorUnregister: (() => void) | null = null;
let musicStudioGenerateExecutorUnregister: (() => void) | null = null;
let musicStudioCancelExecutorUnregister: (() => void) | null = null;
let imageStudioInpaintExecutorUnregister: (() => void) | null = null;

export interface JinkyTaskServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  appendDebugLog?: (subsystem: 'Jinky / Project tools', severity: 'info' | 'error', message: string, detail?: string) => unknown;
}

/** Local-only task preview and explicit one-use execution approval gateway. */
export function registerJinkyTaskServices(app: Express, deps: JinkyTaskServicesDeps): void {
  if (!audioDeckExecutorUnregister) audioDeckExecutorUnregister = registerJinkyAudioDeckTaskExecutor();
  if (!audioDeckSummaryExecutorUnregister) audioDeckSummaryExecutorUnregister = registerJinkyAudioDeckProjectSummaryExecutor();
  if (!audioDeckJobStatusExecutorUnregister) audioDeckJobStatusExecutorUnregister = registerJinkyAudioDeckJobStatusExecutor();
  if (!audioDeckProjectIndexExecutorUnregister) audioDeckProjectIndexExecutorUnregister = registerJinkyAudioDeckProjectIndexExecutor();
  if (!audioDeckRecoveryStatusExecutorUnregister) audioDeckRecoveryStatusExecutorUnregister = registerJinkyAudioDeckRecoveryStatusExecutor();
  if (!audioDeckAddSceneExecutorUnregister) audioDeckAddSceneExecutorUnregister = registerJinkyAudioDeckAddSceneExecutor();
  if (!audioDeckAddScriptRowExecutorUnregister) audioDeckAddScriptRowExecutorUnregister = registerJinkyAudioDeckAddScriptRowExecutor();
  if (!audioDeckAddSpeakerExecutorUnregister) audioDeckAddSpeakerExecutorUnregister = registerJinkyAudioDeckAddSpeakerExecutor();
  if (!audioDeckProjectOutlineExecutorUnregister) audioDeckProjectOutlineExecutorUnregister = registerJinkyAudioDeckProjectOutlineExecutor();
  if (!audioDeckMarkScriptRowReadyExecutorUnregister) audioDeckMarkScriptRowReadyExecutorUnregister = registerJinkyAudioDeckMarkScriptRowReadyExecutor();
  if (!audioDeckGenerateScriptRowExecutorUnregister) audioDeckGenerateScriptRowExecutorUnregister = registerJinkyAudioDeckGenerateScriptRowExecutor();
  if (!audioDeckCancelGenerationExecutorUnregister) audioDeckCancelGenerationExecutorUnregister = registerJinkyAudioDeckCancelGenerationExecutor();
  if (!blenderPrimitivePresetExecutorUnregister) blenderPrimitivePresetExecutorUnregister = registerJinkyBlenderPrimitivePresetExecutor();
  if (!blenderStatusExecutorUnregister) blenderStatusExecutorUnregister = registerJinkyBlenderStatusExecutor();
  if (!gifStoryStatusExecutorUnregister) gifStoryStatusExecutorUnregister = registerJinkyGifStoryStatusExecutor();
  if (!renderStudioStatusExecutorUnregister) renderStudioStatusExecutorUnregister = registerJinkyRenderStudioStatusExecutor();
  if (!imageStudioStatusExecutorUnregister) imageStudioStatusExecutorUnregister = registerJinkyImageStudioStatusExecutor();
  if (!creativeAssetInspectExecutorUnregister) creativeAssetInspectExecutorUnregister = registerJinkyCreativeAssetInspectExecutor();
  if (!creativeAssetVerifyExecutorUnregister) creativeAssetVerifyExecutorUnregister = registerJinkyCreativeAssetVerifyExecutor();
  if (!musicStudioStatusExecutorUnregister) musicStudioStatusExecutorUnregister = registerJinkyMusicStudioStatusExecutor();
  if (!musicStudioGenerateExecutorUnregister) musicStudioGenerateExecutorUnregister = registerJinkyMusicStudioGenerateExecutor();
  if (!musicStudioCancelExecutorUnregister) musicStudioCancelExecutorUnregister = registerJinkyMusicStudioCancelExecutor();
  if (!imageStudioInpaintExecutorUnregister) imageStudioInpaintExecutorUnregister = registerJinkyImageStudioInpaintExecutor();
  app.get('/api/jinky/blender/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Blender status inspection is available only on this PC.' });
    try {
      const status = await blenderPresetStatus();
      res.setHeader('Cache-Control', 'no-store');
      return res.json({ status });
    } catch {
      return res.status(503).json({ error: 'Blender status inspection is unavailable.' });
    }
  });

  app.get('/api/jinky/studios/health', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Studio health inspection is available only on this PC.' });
    try {
      const health = await inspectAllStudiosHealth();
      res.setHeader('Cache-Control', 'no-store');
      return res.json(health);
    } catch {
      return res.status(503).json({ error: 'Studio health inspection is unavailable.' });
    }
  });

  app.get('/api/jinky/tasks/jobs', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const limit = Number(req.query.limit);
    return res.json({ jobs: await listJinkyTaskJobs(Number.isFinite(limit) && limit > 0 ? limit : 30) });
  });

  app.get('/api/jinky/tasks/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const job = await getJinkyTaskJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Task history record was not found.' });
    return res.json({ job });
  });

  app.post('/api/jinky/tasks/prepare', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task planning is available only on this PC.' });
    const preview = validateJinkyTaskPlan(req.body?.plan);
    if (!preview.ok) return res.status(400).json({ ok: false, errors: preview.errors });
    try {
      const ticket = prepareJinkyTaskApproval(preview);
      return res.status(201).json({ ...ticket, preview });
    } catch (error) {
      return res.status(429).json({ error: error instanceof Error ? error.message : 'Unable to prepare task approval.' });
    }
  });

  const approve = async (req: Request, res: Response, stream: boolean) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task execution is available only on this PC.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A task approval identifier and explicit approval decision are required.' });
    }
    const approval = consumeJinkyTaskApproval(req.body.approvalId, req.body.approved);
    if (approval.status === 'invalid') return res.status(404).json({ error: 'Task approval is missing, expired or already used.' });
    if (approval.status === 'rejected') return res.json({ ok: false, approved: false, message: 'Task execution was declined; no nodes were started.' });

    let job;
    try {
      job = await createJinkyTaskJob({
        summary: approval.preview.plan.summary,
        capabilityIds: approval.preview.plan.nodes.map(node => node.capabilityId),
        nodeIds: approval.preview.executionOrder,
      });
    } catch (error) {
      deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to create the local task history record.', error instanceof Error ? error.message : 'task-history-error');
      return res.status(503).json({ error: 'Task history storage is unavailable; no task nodes were started.', code: 'task-history-unavailable' });
    }

    if (stream) {
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
    }

    const sendEvent = (event: string, data: unknown) => {
      if (!stream || res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    sendEvent('job', { jobId: job.id, status: job.status, createdAt: job.createdAt });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const result = await executeJinkyTaskPlan(approval.preview, {
        approvedNodeIds: approval.preview.approvalsRequired.map(item => item.nodeId),
        signal: controller.signal,
        onProgress: progress => {
          void appendJinkyTaskJobProgress(job.id, progress).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist task progress.', error instanceof Error ? error.message : 'task-history-write-error'));
          deps.appendDebugLog?.(
            'Jinky / Project tools',
            progress.stage === 'failed' ? 'error' : 'info',
            progress.message,
            JSON.stringify({ stage: progress.stage, nodeId: progress.nodeId, completedNodeIds: progress.completedNodeIds, totalNodes: progress.totalNodes }),
          );
          sendEvent('progress', progress);
        },
      });
      await finishJinkyTaskJob(job.id, 'completed', { completedNodeIds: result.completedNodeIds, message: 'Task execution completed.' }).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist the completed task state.', error instanceof Error ? error.message : 'task-history-write-error'));
      const payload = { ok: true, approved: true, jobId: job.id, result };
      if (stream) {
        sendEvent('complete', payload);
        res.end();
        return;
      }
      return res.json(payload);
    } catch (error) {
      const taskError = error instanceof JinkyTaskExecutionError ? error : null;
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        await finishJinkyTaskJob(job.id, 'cancelled', { errorCode: 'cancelled', message: 'Task cancelled after the client disconnected.' }).catch(() => undefined);
        return;
      }
      await finishJinkyTaskJob(job.id, taskError?.code === 'cancelled' ? 'cancelled' : 'failed', {
        errorCode: taskError?.code || 'execution-failed',
        message: taskError?.message || 'Jinky task execution failed.',
      }).catch(() => undefined);
      const status = taskError?.code === 'executor-unavailable' || taskError?.code === 'capability-unavailable' || taskError?.code === 'resource-unavailable' ? 503
        : taskError?.code === 'cancelled' ? 409
          : taskError?.code === 'node-failed' ? 502 : 400;
      const message = taskError?.message || 'Jinky task execution failed.';
      deps.appendDebugLog?.('Jinky / Project tools', 'error', message, taskError?.code || 'unexpected-error');
      if (stream) {
        sendEvent('error', { ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
        res.end();
        return;
      }
      return res.status(status).json({ ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
    } finally {
      res.off('close', abortIfClosed);
    }
  };

  app.post('/api/jinky/tasks/approve', (req, res) => { void approve(req, res, false); });
  app.post('/api/jinky/tasks/approve/stream', (req, res) => { void approve(req, res, true); });
}
````

## `src/components/jinky/JinkyCreativeRoutePlanner.tsx`

````tsx
import React, { useEffect, useRef, useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';
import { createJinkyImageStudioTaskPlan, MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS } from '../../../server/services/jinky-image-studio-task-plan.ts';
import JinkyAgentFlowCanvas from './JinkyAgentFlowCanvas';
import { InfoTooltip } from '../help/InfoTooltip';

type PreparedTask = {
  approvalId: string;
  preview: {
    plan: { summary: string; nodes: Array<{ id: string; capabilityId: string; operation: string; purpose: string; dependsOn?: string[]; inputs: Record<string, unknown> }> };
    executionOrder: string[];
    approvalsRequired: Array<{ nodeId: string; permission: string }>;
    warnings: string[];
    declaredPeakDemand: { estimatedVramMb: number | null; estimatedRamMb: number | null; exclusiveGpu: boolean };
  };
};

type GeneratedImage = { dataUrl: string; filename: string };
type RegisteredAsset = { assetId: string; version: number; name: string; sha256: string };
type TaskProgress = { stage: 'preflight' | 'running' | 'completed' | 'failed' | 'cancelled'; nodeId?: string; capabilityId?: string; message: string; completedNodeIds: string[]; totalNodes: number };
type TaskHistoryItem = { id: string; summary: string; status: 'running' | 'completed' | 'failed' | 'cancelled'; createdAt: string; completedNodeIds: string[]; totalNodes: number; events: Array<{ stage: string; message: string }> };
type StudioHealthStatus = { online: boolean; summary: string; detail?: string };
type StudiosHealthSnapshot = {
  checkedAt: string;
  renderStudio: StudioHealthStatus;
  imageStudio: StudioHealthStatus;
  musicStudio: StudioHealthStatus;
  gifStory: StudioHealthStatus;
  blender: StudioHealthStatus;
  assetRegistry: StudioHealthStatus & { assetCount: number | null };
};
type RegistryAssetItem = { assetId: string; version: number; name: string; mediaFamily: string; sizeBytes?: number; registeredAt: string; source?: { studio?: string } };
type VerifyOutcome = { valid: boolean; reason?: string };

export const JinkyCreativeRoutePlanner: React.FC<{ initialBrief: string; projectId?: string }> = ({ initialBrief, projectId }) => {
  const [brief, setBrief] = useState(initialBrief);
  const [generationPrompts, setGenerationPrompts] = useState<string[]>([initialBrief]);
  const [routes, setRoutes] = useState<ReturnType<typeof planCreativeRequest> | null>(null);
  const [prepared, setPrepared] = useState<PreparedTask | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskMessage, setTaskMessage] = useState('');
  const [taskError, setTaskError] = useState('');
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [assets, setAssets] = useState<RegisteredAsset[]>([]);
  const [projectLinkBusyId, setProjectLinkBusyId] = useState('');
  const [projectLinkMessages, setProjectLinkMessages] = useState<Record<string, string>>({});
  const [projectLinkErrors, setProjectLinkErrors] = useState<Record<string, string>>({});
  const [taskProgress, setTaskProgress] = useState<TaskProgress[]>([]);
  const [canCancelTask, setCanCancelTask] = useState(false);
  const [taskJobId, setTaskJobId] = useState('');
  const [taskHistory, setTaskHistory] = useState<TaskHistoryItem[]>([]);
  const [studioHealth, setStudioHealth] = useState<StudiosHealthSnapshot | null>(null);
  const [studioHealthBusy, setStudioHealthBusy] = useState(false);
  const [studioHealthError, setStudioHealthError] = useState('');
  const [registryOpen, setRegistryOpen] = useState(false);
  const [registryBusy, setRegistryBusy] = useState(false);
  const [registryError, setRegistryError] = useState('');
  const [registryAssets, setRegistryAssets] = useState<RegistryAssetItem[]>([]);
  const [verifyBusyKey, setVerifyBusyKey] = useState('');
  const [verifyResults, setVerifyResults] = useState<Record<string, VerifyOutcome>>({});
  const taskAbortRef = useRef<AbortController | null>(null);

  const checkStudiosHealth = async () => {
    setStudioHealthBusy(true);
    setStudioHealthError('');
    try {
      const response = await fetch('/api/jinky/studios/health', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'Studio health inspection is unavailable.');
      setStudioHealth(payload as StudiosHealthSnapshot);
    } catch (error) {
      setStudioHealthError(error instanceof Error ? error.message : 'Studio health inspection is unavailable.');
    } finally {
      setStudioHealthBusy(false);
    }
  };

  const loadRegistryAssets = async () => {
    setRegistryBusy(true);
    setRegistryError('');
    try {
      const response = await fetch('/api/creative-assets', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'Shared asset registry is unavailable.');
      const items = Array.isArray(payload?.assets) ? payload.assets.slice(0, 20) : [];
      setRegistryAssets(items as RegistryAssetItem[]);
    } catch (error) {
      setRegistryError(error instanceof Error ? error.message : 'Shared asset registry is unavailable.');
    } finally {
      setRegistryBusy(false);
    }
  };

  const verifyRegistryAsset = async (assetId: string, version: number) => {
    const key = `${assetId}:${version}`;
    setVerifyBusyKey(key);
    try {
      const response = await fetch(`/api/creative-assets/${encodeURIComponent(assetId)}/${version}/verify`, { cache: 'no-store' });
      const payload = await response.json();
      setVerifyResults(current => ({
        ...current,
        [key]: {
          valid: Boolean(payload?.valid),
          reason: typeof payload?.error === 'string' ? payload.error : undefined,
        },
      }));
    } catch {
      setVerifyResults(current => ({
        ...current,
        [key]: { valid: false, reason: 'Verification request failed.' },
      }));
    } finally {
      setVerifyBusyKey('');
    }
  };

  const loadTaskHistory = async () => {
    try {
      const response = await fetch('/api/jinky/tasks/jobs?limit=10', { cache: 'no-store' });
      if (!response.ok) return;
      const payload = await response.json();
      setTaskHistory(Array.isArray(payload?.jobs) ? payload.jobs : []);
    } catch { /* task history remains available when the local service responds */ }
  };

  useEffect(() => { void loadTaskHistory(); }, []);

  const prepareImageTask = async () => {
    setTaskBusy(true);
    setTaskError('');
    setTaskMessage('');
    setImages([]);
    setAssets([]);
    setTaskProgress([]);
    setTaskJobId('');
    setProjectLinkMessages({});
    setProjectLinkErrors({});
    try {
      const response = await fetch('/api/jinky/tasks/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: createJinkyImageStudioTaskPlan(generationPrompts),
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.approvalId || !payload?.preview) throw new Error(payload?.error || payload?.errors?.join(' ') || 'Unable to prepare the Image Studio task.');
      setPrepared(payload);
      setTaskMessage('Review the exact prompt and settings below. No image generation has started.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the Image Studio task.');
    } finally {
      setTaskBusy(false);
    }
  };

  const decideTask = async (approved: boolean) => {
    if (!prepared) return;
    setTaskBusy(true);
    setTaskError('');
    setTaskProgress([]);
    setTaskJobId('');
    setTaskMessage(approved ? 'Approval accepted. Checking resources and Image Studio health…' : 'Declining the task…');
    try {
      if (!approved) {
        const response = await fetch('/api/jinky/tasks/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalId: prepared.approvalId, approved: false }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || 'The task could not be declined.');
        setTaskMessage('Declined. The one-use approval ticket has been consumed; no nodes were started.');
        setPrepared(null);
        return;
      }

      const controller = new AbortController();
      taskAbortRef.current = controller;
      setCanCancelTask(true);
      const response = await fetch('/api/jinky/tasks/approve/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved: true }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || 'The task could not be completed.');
      }
      if (!response.body) throw new Error('The task progress stream is unavailable.');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completedPayload: any = null;
      let streamError: Error | null = null;
      const consumeBlock = (block: string) => {
        const lines = block.split(/\r?\n/);
        const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
        if (!event || !data) return;
        const payload = JSON.parse(data);
        if (event === 'job') {
          if (typeof payload.jobId === 'string') setTaskJobId(payload.jobId);
        } else if (event === 'progress') {
          setTaskProgress(current => [...current.slice(-39), payload as TaskProgress]);
          setTaskMessage(payload.message || 'Task is running…');
        } else if (event === 'complete') {
          completedPayload = payload;
          if (typeof payload.jobId === 'string') setTaskJobId(payload.jobId);
        } else if (event === 'error') {
          streamError = new Error(payload.error || 'The task failed.');
        }
      };
      try {
        while (true) {
          const chunk = await reader.read();
          buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || '';
          for (const block of blocks) consumeBlock(block);
          if (streamError) throw streamError;
          if (chunk.done) break;
        }
        if (buffer.trim()) consumeBlock(buffer);
      } finally {
        reader.releaseLock();
      }
      if (streamError) throw streamError;
      const outputs = completedPayload?.result?.outputs;
      const generatedOutputs = outputs && typeof outputs === 'object'
        ? Object.values(outputs).filter((output: any) => Array.isArray(output?.images))
        : [];
      const generatedImages = generatedOutputs.flatMap((output: any) => output.images);
      const generatedAssets = generatedOutputs.flatMap((output: any) => Array.isArray(output.assets) ? output.assets : []);
      if (!completedPayload?.ok || generatedImages.length !== generationPrompts.length) {
        throw new Error('The task stream ended without all expected image results.');
      }
      setImages(generatedImages);
      setAssets(generatedAssets);
      setTaskMessage(`Image Studio completed ${generatedImages.length} sequential image step(s). Each PNG is registered as a versioned shared asset.`);
      setPrepared(null);
      await loadTaskHistory();
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      setTaskError(aborted ? 'Cancellation requested. The server has been notified to stop the active task.' : error instanceof Error ? error.message : 'The task could not be completed.');
      setPrepared(null);
      await loadTaskHistory();
    } finally {
      taskAbortRef.current = null;
      setCanCancelTask(false);
      setTaskBusy(false);
    }
  };

  const linkAssetToProject = async (asset: RegisteredAsset) => {
    if (!projectId) return;
    const key = `${asset.assetId}:${asset.version}`;
    setProjectLinkBusyId(key);
    setProjectLinkErrors(current => ({ ...current, [key]: '' }));
    setProjectLinkMessages(current => ({ ...current, [key]: '' }));
    try {
      const response = await fetch(`/api/jinky/projects/${encodeURIComponent(projectId)}/assets/reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: asset.assetId, version: asset.version }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'The asset could not be linked to this project.');
      setProjectLinkMessages(current => ({ ...current, [key]: `Linked exact asset version v${asset.version} to the active project.` }));
    } catch (error) {
      setProjectLinkErrors(current => ({ ...current, [key]: error instanceof Error ? error.message : 'The asset could not be linked to this project.' }));
    } finally {
      setProjectLinkBusyId('');
    }
  };

  const hasImageStudio = Boolean(routes?.some(route => route.id === 'image-studio'));

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Creative route planner</summary>
    <p className="mt-2 text-[10px] text-slate-400">Suggest compatible studio capabilities for a mixed-media brief. Suggestions do not start engines or modify files. Availability describes implementation state, not live engine health.</p>
    <label className="mt-2 block text-[10px] text-slate-400">Creative brief
      <textarea value={brief} onChange={e => { setBrief(e.target.value); setGenerationPrompts([e.target.value]); setRoutes(null); setPrepared(null); setImages([]); setAssets([]); setTaskMessage(''); setTaskError(''); setProjectLinkMessages({}); setProjectLinkErrors({}); setTaskProgress([]); }} maxLength={6000} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
    </label>
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button type="button" disabled={!brief.trim() || taskBusy} onClick={() => { setRoutes(planCreativeRequest(brief)); setPrepared(null); setImages([]); setTaskMessage(''); setTaskError(''); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Suggest routes</button>
      <button type="button" disabled={studioHealthBusy} onClick={() => void checkStudiosHealth()} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
        {studioHealthBusy ? 'Checking studios…' : 'Check studio health'}
      </button>
      <button type="button" aria-expanded={registryOpen} onClick={() => { const next = !registryOpen; setRegistryOpen(next); if (next && !registryAssets.length) void loadRegistryAssets(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {registryOpen ? 'Hide shared assets' : 'Inspect shared assets'}
      </button>
      <InfoTooltip
        label="Read-Only Studio Health & Asset Inspection"
        description="Checks live local status across Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, and the Shared Creative Asset Registry on demand. Never starts services, loads models, exposes local file paths, or modifies assets."
      />
    </div>
    {studioHealthError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{studioHealthError}</p>}
    {studioHealth && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="Live local studio health">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <strong className="text-slate-200">Live local studio health</strong>
          <span className="text-slate-500">Checked {new Date(studioHealth.checkedAt).toLocaleTimeString()}</span>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {([
            ['Render Studio', studioHealth.renderStudio],
            ['Image Studio', studioHealth.imageStudio],
            ['Music Studio', studioHealth.musicStudio],
            ['GIF Story', studioHealth.gifStory],
            ['Blender', studioHealth.blender],
            ['Asset Registry', studioHealth.assetRegistry],
          ] as Array<[string, StudioHealthStatus]>).map(([label, item]) => (
            <div key={label} className="rounded border border-slate-800 px-2 py-1 text-[10px]">
              <div className="flex items-center justify-between gap-1">
                <span className="font-medium text-slate-200">{label}</span>
                <span className={item.online ? 'text-emerald-300' : 'text-amber-300'}>{item.summary}</span>
              </div>
              {item.detail && <p className="mt-0.5 truncate text-[9px] text-slate-400" title={item.detail}>{item.detail}</p>}
            </div>
          ))}
        </div>
      </section>
    )}
    {registryOpen && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="Shared creative asset inspector">
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[10px] text-slate-200">Shared Creative Assets (latest 20)</strong>
          <button type="button" disabled={registryBusy} onClick={() => void loadRegistryAssets()} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
            {registryBusy ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {registryError && <p role="alert" className="text-[10px] text-rose-300">{registryError}</p>}
        {!registryBusy && !registryError && registryAssets.length === 0 && (
          <p className="text-[10px] text-slate-500">No shared creative assets are registered yet.</p>
        )}
        {registryAssets.length > 0 && (
          <ul className="max-h-48 divide-y divide-slate-800/80 overflow-y-auto rounded border border-slate-800">
            {registryAssets.map(item => {
              const key = `${item.assetId}:${item.version}`;
              const verified = verifyResults[key];
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-[10px]">
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-slate-200">{item.name}</span>
                    <span className="ml-1.5 text-slate-500">v{item.version} · {item.mediaFamily}{item.source?.studio ? ` · ${item.source.studio}` : ''}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {verified && (
                      <span className={verified.valid ? 'text-emerald-300' : 'text-rose-300'} title={verified.reason}>
                        {verified.valid ? 'SHA-256 OK' : 'Verify failed'}
                      </span>
                    )}
                    <button type="button" disabled={verifyBusyKey === key} onClick={() => void verifyRegistryAsset(item.assetId, item.version)} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                      {verifyBusyKey === key ? 'Checking…' : 'Verify'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    )}
    {routes && (routes.length ? <ul className="mt-2 space-y-1 text-[10px] text-slate-300">{routes.map(route => <li key={route.id} className="rounded border border-slate-700 p-2"><strong>{route.purpose}</strong> · {route.availability} · {route.resource}<p>{route.notes}</p></li>)}</ul> : <p className="mt-2 text-[10px] text-slate-400">No matching capability found. Refine the brief.</p>)}
    {routes && hasImageStudio && <section className="mt-3 rounded border border-sky-800/60 bg-sky-950/20 p-2">
      <h4 className="text-xs font-semibold text-slate-100">Approval-gated Image Studio generation</h4>
      <p className="mt-1 text-[10px] text-slate-300">Prepare a one-image task using the existing ComfyUI generation route. Defaults: 1024×1024, 25 steps, CFG 6.5. The adapter does not upload references, change models or purge VRAM. Generation starts only after you review and approve the exact plan.</p>
      <div className="mt-2 rounded border border-slate-700 p-2">
        <div className="flex items-center justify-between gap-2">
          <h5 className="text-[10px] font-semibold text-slate-200">Sequential image steps ({generationPrompts.length}/{MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS})</h5>
          <button type="button" disabled={taskBusy || generationPrompts.length >= MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS || Boolean(prepared)} onClick={() => setGenerationPrompts(current => [...current, ''])} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Add step</button>
        </div>
        <p className="mt-1 text-[10px] text-slate-400">Each step has its own prompt and generates one PNG. Steps run in order, one at a time, and the full graph is reviewed before approval.</p>
        {generationPrompts.map((prompt, index) => <div key={index} className="mt-2">
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor={`jinky-image-step-${index}`} className="text-[10px] text-slate-300">Step {index + 1} prompt</label>
            {generationPrompts.length > 1 && <button type="button" disabled={taskBusy || Boolean(prepared)} onClick={() => setGenerationPrompts(current => current.filter((_, itemIndex) => itemIndex !== index))} className="text-[10px] text-rose-300 disabled:opacity-40">Remove</button>}
          </div>
          <textarea id={`jinky-image-step-${index}`} value={prompt} maxLength={6000} disabled={taskBusy || Boolean(prepared)} onChange={event => setGenerationPrompts(current => current.map((value, itemIndex) => itemIndex === index ? event.target.value : value))} className="w-full rounded bg-[#0B0F15] p-2 text-[10px] text-slate-200 disabled:opacity-60" rows={2} />
        </div>)}
      </div>
      {!prepared && <button type="button" disabled={taskBusy || !brief.trim() || generationPrompts.some(prompt => !prompt.trim())} onClick={prepareImageTask} className="mt-2 rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare generation for approval'}</button>}
      {prepared && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] font-semibold text-slate-100">{prepared.preview.plan.summary}</p>
        <ol className="mt-2 space-y-2">{prepared.preview.plan.nodes.map((node, index) => <li key={node.id} className="rounded border border-slate-700/70 p-2">
          <p className="text-[10px] font-semibold text-slate-200">{index + 1}. {node.purpose}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[10px] text-slate-300">{String(node.inputs.prompt || '')}</p>
          <p className="mt-1 text-[10px] text-slate-500">1024×1024 · 1 image · 25 steps · CFG 6.5 · {(node.dependsOn || []).length ? `after ${(node.dependsOn || []).join(', ')}` : 'first step'}</p>
        </li>)}</ol>
        <p className="mt-1 text-[10px] text-slate-400">All steps are sequential. VRAM purge remains off.</p>
        <p className="mt-1 text-[10px] text-amber-200">Requires explicit approval ({prepared.preview.approvalsRequired.map(item => item.permission).join(', ') || 'review'}). Estimated VRAM metadata: {prepared.preview.declaredPeakDemand.estimatedVramMb === null ? 'unknown' : prepared.preview.declaredPeakDemand.estimatedVramMb + ' MB'}; this is a declared estimate, not live telemetry.</p>
        {prepared.preview.warnings.map((warning, index) => <p key={index} className="mt-1 text-[10px] text-slate-400">{warning}</p>)}
        <JinkyAgentFlowCanvas nodes={prepared.preview.plan.nodes} executionOrder={prepared.preview.executionOrder} progress={taskProgress} />
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={taskBusy} onClick={() => decideTask(true)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Approve and generate</button>
          <button type="button" disabled={taskBusy} onClick={() => decideTask(false)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Decline</button>
        </div>
      </div>}
      {taskMessage && <p className="mt-2 text-[10px] text-slate-300">{taskMessage}</p>}
      {canCancelTask && <button type="button" onClick={() => taskAbortRef.current?.abort()} className="mt-2 rounded border border-rose-800 px-2 py-1 text-[10px] text-rose-200">Stop task</button>}
      {taskProgress.length > 0 && <section className="mt-3 rounded border border-slate-700 p-2" aria-live="polite"><h4 className="text-xs font-semibold text-slate-100">Live Agent Flow</h4><ol className="mt-2 space-y-1">{taskProgress.map((event, index) => <li key={index} className="flex gap-2 text-[10px] text-slate-300"><span className={event.stage === 'failed' ? 'text-rose-300' : event.stage === 'completed' ? 'text-emerald-300' : 'text-sky-300'}>{event.stage}</span><span className="min-w-0 break-words">{event.nodeId ? event.nodeId + ' · ' : ''}{event.message}<span className="ml-1 text-slate-500">({event.completedNodeIds.length}/{event.totalNodes})</span></span></li>)}</ol>{taskJobId && <p className="mt-2 break-all text-[10px] text-slate-500">Saved task record: {taskJobId}</p>}</section>}
      <section className="mt-3 rounded border border-slate-700 p-2"><div className="flex items-center justify-between"><h4 className="text-xs font-semibold text-slate-100">Recent task history</h4><button type="button" onClick={() => void loadTaskHistory()} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300">Refresh</button></div>{taskHistory.length ? <ul className="mt-2 space-y-1">{taskHistory.map(job => <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300"><span>{job.summary} · {job.completedNodeIds.length}/{job.totalNodes} nodes · {new Date(job.createdAt).toLocaleString()}</span><span className={job.status === 'completed' ? 'text-emerald-300' : job.status === 'failed' ? 'text-rose-300' : job.status === 'cancelled' ? 'text-amber-300' : 'text-sky-300'}>{job.status}</span></li>)}</ul> : <p className="mt-2 text-[10px] text-slate-500">No approved task history yet.</p>}</section>
      {taskError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{taskError}</p>}
      {assets.map(asset => {
        const key = `${asset.assetId}:${asset.version}`;
        return <div key={key} className="mt-2 rounded border border-emerald-900/60 p-2">
          <p className="break-all text-[10px] text-emerald-200">Saved in Creative Asset Registry: {asset.name} · v{asset.version} · {asset.assetId} · SHA-256 {asset.sha256}</p>
          {projectId
            ? <button type="button" disabled={Boolean(projectLinkBusyId)} onClick={() => linkAssetToProject(asset)} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">{projectLinkBusyId === key ? 'Linking…' : 'Link this exact version to active project'}</button>
            : <p className="mt-2 text-[10px] text-slate-400">No active project. The asset remains available in the shared registry.</p>}
          {projectLinkMessages[key] && <p className="mt-1 text-[10px] text-emerald-200">{projectLinkMessages[key]}</p>}
          {projectLinkErrors[key] && <p role="alert" className="mt-1 text-[10px] text-rose-300">{projectLinkErrors[key]}</p>}
        </div>;
      })}
      {images.map((image, index) => <figure key={image.filename + index} className="mt-3">
        <img src={image.dataUrl} alt="Generated Image Studio output" className="max-h-96 max-w-full rounded border border-slate-700 object-contain" />
        <figcaption className="mt-1 text-[10px] text-slate-400">{image.filename} · <a href={image.dataUrl} download={image.filename} className="text-sky-300 underline">Save PNG</a></figcaption>
      </figure>)}
    </section>}
  </details>;
};
````

## `tests/jinky-creative-asset-verify-adapter.test.ts`

````ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyCreativeAssetVerifyExecutor,
  validateJinkyCreativeAssetVerifyInputs,
} from '../server/services/jinky-creative-asset-verify-adapter.ts';

const node = (inputs: unknown) => ({
  id: 'asset-verify',
  capabilityId: 'creative-asset-read',
  operation: 'verify-asset',
  purpose: 'Verify SHA-256 integrity of a shared asset version.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['verification'],
  inputs,
}) as JinkyTaskPlanNode;

const digest = 'a'.repeat(64);
const otherDigest = 'b'.repeat(64);

test('validates strict assetId and version inputs', () => {
  assert.deepEqual(validateJinkyCreativeAssetVerifyInputs({ assetId: 'hero-banner_1', version: 2 }), {
    assetId: 'hero-banner_1',
    version: 2,
  });
  assert.throws(() => validateJinkyCreativeAssetVerifyInputs({ assetId: '../escape', version: 1 }), /valid assetId/);
  assert.throws(() => validateJinkyCreativeAssetVerifyInputs({ assetId: 'hero', version: 0 }), /positive integer/);
  assert.throws(() => validateJinkyCreativeAssetVerifyInputs({ assetId: 'hero', version: 1, extra: true }), /does not accept input field/);
});

test('enforces loopback origin, returns safe verified digest, and strips unexpected fields', async () => {
  assert.throws(() => createJinkyCreativeAssetVerifyExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyCreativeAssetVerifyExecutor('http://example.com'), /loopback/);

  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const executor = createJinkyCreativeAssetVerifyExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({
      valid: true,
      assetId: 'hero-banner',
      version: 3,
      expectedSha256: digest,
      actualSha256: digest,
      storagePath: 'C:/private/assets/hero.png',
    }), { status: 200 });
  });

  const progress: string[] = [];
  const result = await executor(node({ assetId: 'hero-banner', version: 3 }), {
    dependencyResults: new Map(),
    onProgress: (message) => progress.push(message),
  }) as any;

  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/creative-assets/hero-banner/3/verify');
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.equal(result.verification.valid, true);
  assert.equal(result.verification.expectedSha256, digest);
  assert.equal(result.verification.actualSha256, digest);
  assert.equal(JSON.stringify(result).includes('storagePath'), false);
  assert.equal(JSON.stringify(result).includes('C:/private'), false);
  assert.equal(progress.length, 2);
});

test('reports hash mismatch and missing assets cleanly and rejects inconsistent valid responses', async () => {
  const mismatch = createJinkyCreativeAssetVerifyExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({
      valid: false,
      assetId: 'hero-banner',
      version: 2,
      expectedSha256: digest,
      actualSha256: otherDigest,
    }), { status: 409 }));
  const mismatchResult = await mismatch(node({ assetId: 'hero-banner', version: 2 }), {
    dependencyResults: new Map(),
    onProgress: () => undefined,
  }) as any;
  assert.equal(mismatchResult.verification.valid, false);
  assert.match(mismatchResult.verification.reason, /failed SHA-256/i);

  const inconsistent = createJinkyCreativeAssetVerifyExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({
      valid: true,
      expectedSha256: digest,
      actualSha256: otherDigest,
    }), { status: 200 }));
  await assert.rejects(
    inconsistent(node({ assetId: 'hero-banner', version: 2 }), { dependencyResults: new Map(), onProgress: () => undefined }),
    /inconsistent SHA-256/,
  );

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    mismatch(node({ assetId: 'hero-banner', version: 2 }), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }),
    /cancelled before dispatch/i,
  );
});
````

## `tests/jinky-studio-health.test.ts`

````ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspectAllStudiosHealth } from '../server/services/jinky-studio-health.ts';

test('aggregates live read-only studio health without leaking local paths or URLs', async () => {
  const result = await inspectAllStudiosHealth({
    baseUrl: 'http://127.0.0.1:3000',
    fetchImpl: async (input) => {
      const url = String(input);
      if (url.endsWith('/api/local-sd/status')) {
        return new Response(JSON.stringify({
          connected: true,
          activeModel: 'RealVisXL.safetensors',
          models: ['RealVisXL.safetensors', 'Juggernaut.safetensors'],
          loras: ['detail'],
          baseUrl: 'http://127.0.0.1:7860',
        }), { status: 200 });
      }
      if (url.endsWith('/api/music-studio/status')) {
        return new Response(JSON.stringify({
          connected: true,
          health: { loadedModel: 'acestep-v1' },
          inventory: { models: [{ name: 'acestep-v1' }] },
          workerPath: 'C:/private/worker.py',
        }), { status: 200 });
      }
      if (url.endsWith('/api/gif-story/services/status')) {
        return new Response(JSON.stringify({
          ok: true,
          comfyui_online: true,
          bridge_ok: true,
          comfyui_ws: false,
          executablePath: 'C:/private/ffmpeg.exe',
        }), { status: 200 });
      }
      if (url.endsWith('/api/creative-assets')) {
        return new Response(JSON.stringify({
          schemaVersion: 1,
          assets: [{ assetId: 'a1', storagePath: 'C:/private/a1.png' }],
        }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    },
    inspectComfyImpl: async () => ({
      available: true,
      baseUrl: 'http://127.0.0.1:8188',
      checkedAt: '2026-12-19T00:00:00.000Z',
      checkpoints: ['sd_xl.safetensors'],
      gpu: { name: 'RTX 3070 Ti', vramTotalMb: 8192, vramFreeMb: 6000 },
    }),
    blenderStatusImpl: async () => ({ available: false, reason: 'BLENDER_PATH is not configured.' }),
  });

  assert.equal(result.renderStudio.online, true);
  assert.equal(result.renderStudio.modelCount, 2);
  assert.equal(result.renderStudio.loraCount, 1);
  assert.equal(result.imageStudio.online, true);
  assert.equal(result.imageStudio.checkpointCount, 1);
  assert.equal(result.musicStudio.online, true);
  assert.equal(result.musicStudio.modelCount, 1);
  assert.equal(result.gifStory.online, true);
  assert.equal(result.gifStory.websocketConnected, false);
  assert.equal(result.blender.online, false);
  assert.equal(result.assetRegistry.online, true);
  assert.equal(result.assetRegistry.assetCount, 1);

  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes('C:/private'), false);
  assert.equal(serialized.includes('7860'), false);
  assert.equal(serialized.includes('8188'), false);
  assert.equal(serialized.includes('storagePath'), false);
});

test('reports offline/unreachable studios truthfully as unavailable', async () => {
  const result = await inspectAllStudiosHealth({
    baseUrl: 'http://127.0.0.1:3000',
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
    inspectComfyImpl: async () => {
      throw new Error('ComfyUI offline');
    },
    blenderStatusImpl: async () => {
      throw new Error('Unavailable');
    },
  });

  assert.equal(result.renderStudio.online, false);
  assert.equal(result.imageStudio.online, false);
  assert.equal(result.musicStudio.online, false);
  assert.equal(result.gifStory.online, false);
  assert.equal(result.blender.online, false);
  assert.equal(result.assetRegistry.online, false);
  assert.equal(result.assetRegistry.assetCount, null);
});
````

## `tests/jinky-creative-capabilities.test.ts`

````ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { findCreativeCapabilities, planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

test('routes mixed deliverables without executing tools', () => {
  const routes = planCreativeRequest('Build a website with music and narration');
  assert.deepEqual(routes.map(r => r.id), ['website-draft', 'music-studio', 'audio-deck']);
});
test('routes Music Studio health and model inventory requests to a read-only capability', () => {
  const routes = planCreativeRequest('Check Music Studio status and available ACE-Step models');
  assert.ok(routes.some(route => route.id === 'music-studio-read'));
  const musicRead = findCreativeCapabilities('inspect-status').find(item => item.id === 'music-studio-read');
  assert.ok(musicRead);
  assert.equal(musicRead.permission, 'read');
});
test('routes Render Studio and Forge status checks to a read-only capability without selecting generation', () => {
  const routes = planCreativeRequest('Check Render Studio status and available Forge checkpoints');
  assert.deepEqual(routes.map(route => route.id), ['render-studio-read']);
  const renderRead = findCreativeCapabilities('render-studio-status').find(item => item.id === 'render-studio-read');
  assert.ok(renderRead);
  assert.equal(renderRead.permission, 'read');
  assert.equal(renderRead.resourceDemand?.estimatedRamMb, 128);
});
test('routes Image Studio and ComfyUI status checks to a read-only capability without selecting generation', () => {
  const routes = planCreativeRequest('Check Image Studio status and available ComfyUI checkpoints and VRAM');
  assert.deepEqual(routes.map(route => route.id), ['image-studio-read']);
  const imageRead = findCreativeCapabilities('image-studio-status').find(item => item.id === 'image-studio-read');
  assert.ok(imageRead);
  assert.equal(imageRead.permission, 'read');
  assert.equal(imageRead.resourceDemand?.estimatedRamMb, 128);
});
test('routes shared creative asset listing requests to a read-only capability without asset-write permission', () => {
  const routes = planCreativeRequest('List shared creative assets in the asset registry');
  assert.deepEqual(routes.map(route => route.id), ['creative-asset-read']);
  const assetRead = findCreativeCapabilities('inspect-assets').find(item => item.id === 'creative-asset-read');
  assert.ok(assetRead);
  assert.equal(assetRead.permission, 'read');
  assert.equal(assetRead.resourceDemand?.estimatedRamMb, 64);
});
test('routes shared creative asset integrity verification requests to the read-only capability', () => {
  const routes = planCreativeRequest('Verify SHA-256 integrity for shared creative asset');
  assert.deepEqual(routes.map(route => route.id), ['creative-asset-read']);
  const verifyOp = findCreativeCapabilities('verify-asset').find(item => item.id === 'creative-asset-read');
  assert.ok(verifyOp);
  assert.equal(verifyOp.permission, 'read');
});
test('routes MusicGen generation and cancellation to separate approval-gated capabilities', () => {
  const generation = planCreativeRequest('Generate a MusicGen instrumental in Music Studio');
  assert.deepEqual(generation.map(route => route.id), ['music-studio']);
  const music = findCreativeCapabilities('generate-local').find(item => item.id === 'music-studio');
  assert.ok(music);
  assert.equal(music.permission, 'user-review');
  assert.equal(music.availability, 'partial');
  assert.equal(music.resourceDemand?.estimatedRamMb, 4096);
  assert.equal(music.resourceDemand?.estimatedVramMb, 4096);
  assert.equal(music.resourceDemand?.exclusiveGpu, true);
  const cancel = planCreativeRequest('Stop the MusicGen generation job');
  assert.deepEqual(cancel.map(route => route.id), ['music-studio-control']);
  const studioCancel = planCreativeRequest('Cancel the Music Studio generation job');
  assert.deepEqual(studioCancel.map(route => route.id), ['music-studio-control']);
  assert.equal(findCreativeCapabilities('cancel-musicgen-generation').find(item => item.id === 'music-studio-control')?.resourceDemand?.estimatedRamMb, 128);
});
test('routes GIF Story health checks to a read-only capability without selecting generation', () => {
  const routes = planCreativeRequest('Check GIF Story services status and ComfyUI connection');
  assert.deepEqual(routes.map(route => route.id), ['gif-story-read']);
  const capability = findCreativeCapabilities('gif-story-status').find(item => item.id === 'gif-story-read');
  assert.ok(capability);
  assert.equal(capability.permission, 'read');
});
test('routes Blender status requests to a read-only Blender capability', () => {
  const routes = planCreativeRequest('Check Blender status and whether the executable is available');
  assert.deepEqual(routes.map(route => route.id), ['blender-read']);
  assert.ok(findCreativeCapabilities('blender-status').some(item => item.id === 'blender-read'));
});
test('routes fixed Blender primitive preset requests to an approved, sequential local capability', () => {
  const routes = planCreativeRequest('Create a Blender cube preset for this project');
  assert.deepEqual(routes.map(route => route.id), ['blender']);
  const blender = findCreativeCapabilities('create-primitive-preset').find(item => item.id === 'blender');
  assert.ok(blender);
  assert.equal(blender.permission, 'user-review');
  assert.ok(findCreativeCapabilities('create-primitive-preset').some(item => item.id === 'blender'));
  assert.equal(blender.resourceDemand?.estimatedRamMb, 4096);
  assert.equal(blender.resourceDemand?.canRunSequentially, true);
});
test('routes AudioDeck job cancellation to the low-resource control capability', () => {
  const routes = planCreativeRequest('Cancel the AudioDeck generation job');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck-control']);
  assert.ok(findCreativeCapabilities('cancel-generation').some(item => item.id === 'audio-deck-control'));
});
test('routes AudioDeck speech-generation requests to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Generate a speech take for this Ready AudioDeck script row');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  const audioDeck = findCreativeCapabilities('generate-script-row').find(item => item.id === 'audio-deck');
  assert.ok(audioDeck);
  assert.equal(audioDeck.permission, 'user-review');
  assert.equal(audioDeck.resourceDemand?.estimatedRamMb, 2048);
  assert.equal(audioDeck.resourceDemand?.canRunSequentially, true);
});
test('routes AudioDeck mark-ready requests to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Mark this AudioDeck script row Ready');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('mark-script-row-ready').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck outline requests to the read-only AudioDeck capability', () => {
  const routes = planCreativeRequest('Show me the AudioDeck project outline and scene structure');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck-read']);
  assert.ok(findCreativeCapabilities('project-outline').some(item => item.id === 'audio-deck-read'));
});
test('routes AudioDeck speaker creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Create a speaker profile in my AudioDeck project');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-speaker').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck script-row creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Add a script row to my AudioDeck scene');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-script-row').some(item => item.id === 'audio-deck'));
});
test('routes AudioDeck scene creation to the approval-gated AudioDeck capability', () => {
  const routes = planCreativeRequest('Add a scene to my AudioDeck project');
  assert.deepEqual(routes.map(route => route.id), ['audio-deck']);
  assert.ok(findCreativeCapabilities('add-scene').some(item => item.id === 'audio-deck'));
});

test('reports deferred capabilities and deduplicates', () => {
  assert.equal(findCreativeCapabilities('  VIDEO ')[0].availability, 'deferred');
  assert.equal(planCreativeRequest('video movie').length, 1);
  assert.deepEqual(planCreativeRequest('hello'), []);
});


test('routes ordinary image-generation requests to the single ComfyUI Image Studio capability', () => {
  const routes = planCreativeRequest('Create an image of a lighthouse at sunset');
  assert.deepEqual(routes.map(route => route.id), ['image-studio']);
  assert.equal(routes[0].resourceDemand?.exclusiveGpu, true);
});

test('Image Studio exposes an engine-backed resource probe without claiming static GPU availability', () => {
  const imageStudio = findCreativeCapabilities('generate').find(item => item.id === 'image-studio');
  assert.ok(imageStudio);
  assert.equal(typeof imageStudio.resourceProbe, 'function');
});


test('routes explicit masked-image edits to the approval-gated Image Studio inpaint operation', () => {
  const routes = planCreativeRequest('Inpaint this image using the mask and remove the marked object');
  assert.deepEqual(routes.map(route => route.id), ['image-studio']);
  const imageStudio = findCreativeCapabilities('inpaint').find(item => item.id === 'image-studio');
  assert.ok(imageStudio);
  assert.equal(imageStudio.permission, 'user-review');
  assert.equal(imageStudio.resourceDemand?.exclusiveGpu, true);
});


test('validates Image Studio inpaint plans with two exact-version assets and explicit approval', () => {
  const preview = validateJinkyTaskPlan({
    schemaVersion: 1,
    summary: 'Inpaint the reviewed source image using its approved mask.',
    nodes: [{
      id: 'inpaint',
      capabilityId: 'image-studio',
      operation: 'inpaint',
      purpose: 'Apply the reviewed mask and prompt.',
      dependsOn: [],
      inputAssets: [
        { assetId: 'source-image', version: 2 },
        { assetId: 'mask-image', version: 1 },
      ],
      outputFormats: ['png'],
      inputs: { prompt: 'Replace the marked area' },
    }],
  });
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.deepEqual(preview.approvalsRequired, [{
    nodeId: 'inpaint', capabilityId: 'image-studio', permission: 'user-review',
  }]);
});
````

## `package.json`

````json
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit",
    "test:audiodeck": "tsx --test tests/unified-audio-deck-api.test.ts",
    "test:jinky-projects": "tsx --test tests/jinky-project-services.test.ts",
    "test:jinky-website-reference": "tsx --test tests/jinky-website-reference.test.ts",
    "test:jinky-github-research": "tsx --test tests/jinky-github-research.test.ts",
    "test:jinky-website-builder": "tsx --test tests/jinky-website-builder.test.ts",
    "test:jinky-tool-runner": "tsx --test tests/jinky-tool-runner.test.ts",
    "test:jinky-project-tool-services": "tsx --test tests/jinky-project-tool-services.test.ts",
    "test:jinky-patch-approval": "tsx --test tests/jinky-patch-approval.test.ts",
    "test:jinky-game-starter": "tsx --test tests/jinky-game-starter.test.ts",
    "test:jinky-workspace-tools": "tsx --test tests/jinky-workspace-tools.test.ts",
    "test:jinky-creative-capabilities": "tsx --test tests/jinky-creative-capabilities.test.ts tests/jinky-capability-registry.test.ts tests/jinky-hardware-profile.test.ts",
    "test:jinky-website-assets": "tsx --test tests/jinky-website-assets.test.ts",
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts tests/jinky-task-orchestrator.test.ts",
    "test:jinky-studio-adapters": "tsx --test tests/jinky-studio-adapters.test.ts",
    "test:jinky-task-execution": "tsx --test tests/jinky-task-execution.test.ts",
    "test:jinky-image-studio-task-plan": "tsx --test tests/jinky-image-studio-task-plan.test.ts",
    "test:jinky-resource-scheduler": "tsx --test tests/jinky-resource-scheduler.test.ts",
    "test:jinky-task-job-store": "tsx --test tests/jinky-task-job-store.test.ts",
    "test:jinky-agent-flow-layout": "tsx --test tests/jinky-agent-flow-layout.test.ts",
    "test:jinky-task-approval": "tsx --test tests/jinky-task-approval.test.ts",
    "test:jinky-image-studio-task-adapter": "tsx --test tests/jinky-image-studio-task-adapter.test.ts",
    "test:jinky-image-studio-inpaint": "tsx --test tests/jinky-image-studio-inpaint-adapter.test.ts",
    "test:jinky-task-services": "tsx --test tests/jinky-task-services.test.ts",
    "test:creative-asset-buffer": "tsx --test tests/creative-asset-buffer.test.ts",
    "test:jinky-git-repository": "tsx --test tests/jinky-git-repository-services.test.ts",
    "test:jinky-git-diff-preview": "tsx --test tests/jinky-git-diff-preview.test.ts",
    "test:jinky-git-stage-approval": "tsx --test tests/jinky-git-stage-approval.test.ts",
    "test:jinky-audio-deck-task-adapter": "tsx --test tests/jinky-audio-deck-task-adapter.test.ts",
    "test:jinky-audio-deck-project-summary": "tsx --test tests/jinky-audio-deck-project-summary-adapter.test.ts",
    "test:jinky-audio-deck-job-status": "tsx --test tests/jinky-audio-deck-job-status-adapter.test.ts",
    "test:jinky-audio-deck-project-index": "tsx --test tests/jinky-audio-deck-project-index-adapter.test.ts",
    "test:jinky-audio-deck-recovery-status": "tsx --test tests/jinky-audio-deck-recovery-status-adapter.test.ts",
    "test:jinky-audio-deck-add-scene": "tsx --test tests/jinky-audio-deck-add-scene-adapter.test.ts",
    "test:jinky-audio-deck-add-script-row": "tsx --test tests/jinky-audio-deck-add-script-row-adapter.test.ts",
    "test:jinky-audio-deck-add-speaker": "tsx --test tests/jinky-audio-deck-add-speaker-adapter.test.ts",
    "test:jinky-audio-deck-project-outline": "tsx --test tests/jinky-audio-deck-project-outline-adapter.test.ts",
    "test:jinky-audio-deck-mark-ready": "tsx --test tests/jinky-audio-deck-mark-script-row-ready-adapter.test.ts",
    "test:jinky-audio-deck-generate": "tsx --test tests/jinky-audio-deck-generate-script-row-adapter.test.ts",
    "test:jinky-audio-deck-cancel-generation": "tsx --test tests/jinky-audio-deck-cancel-generation-adapter.test.ts",
    "test:jinky-blender-sphere": "tsx --test tests/jinky-blender-sphere-preset-adapter.test.ts",
    "test:jinky-blender-status": "tsx --test tests/jinky-blender-status-adapter.test.ts",
    "test:jinky-music-studio-status": "tsx --test tests/jinky-music-studio-status-adapter.test.ts",
    "test:jinky-render-studio-status": "tsx --test tests/jinky-render-studio-status-adapter.test.ts",
    "test:jinky-image-studio-status": "tsx --test tests/jinky-image-studio-status-adapter.test.ts",
    "test:jinky-creative-asset-inspect": "tsx --test tests/jinky-creative-asset-inspect-adapter.test.ts",
    "test:jinky-creative-asset-verify": "tsx --test tests/jinky-creative-asset-verify-adapter.test.ts",
    "test:jinky-studio-health": "tsx --test tests/jinky-studio-health.test.ts",
    "test:jinky-gif-story-status": "tsx --test tests/jinky-gif-story-status-adapter.test.ts",
    "test:jinky-music-studio-generate": "tsx --test tests/jinky-music-studio-generate-adapter.test.ts",
    "test:jinky-music-studio-cancel": "tsx --test tests/jinky-music-studio-cancel-adapter.test.ts tests/music-studio-cancellation.test.ts"
  },
  "dependencies": {
    "@google/genai": "^3.8.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "playwright-core": "^1.66.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.28.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  },
  "license": "MIT"
}
````

## `.github/workflows/panelforge-validation.yml`

````yaml
name: PanelForge validation

on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  validate:
    concurrency:
      group: panelforge-validation-${{ github.ref }}-windows
      cancel-in-progress: true
    name: TypeScript, AudioDeck API and production build (windows-latest)
    runs-on: windows-latest
    timeout-minutes: 25
    steps:
      - name: Check out source
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install locked dependencies
        run: npm ci
      - name: Install FFmpeg (Windows)
        shell: pwsh
        run: |
          choco install ffmpeg --no-progress -y
          $ffmpeg = Get-ChildItem "$env:ProgramData\chocolatey\lib\ffmpeg" -Filter ffmpeg.exe -Recurse | Select-Object -First 1
          if (-not $ffmpeg) { throw "FFmpeg executable was not found after installation." }
          $ffmpeg.DirectoryName | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8
      - name: TypeScript validation
        run: npm run lint
      - name: AudioDeck API and bundle tests
        run: npm run test:audiodeck
      - name: Jinky project, history and checkpoint tests
        run: npm run test:jinky-projects
      - name: Jinky website reference routing tests
        run: npm run test:jinky-website-reference
      - name: Jinky GitHub repository research tests
        run: npm run test:jinky-github-research
      - name: Jinky local and remote Git preflight tests
        run: npm run test:jinky-git-repository
      - name: Jinky Git diff preview tests
        run: npm run test:jinky-git-diff-preview
      - name: Jinky Git staging approval tests
        run: npm run test:jinky-git-stage-approval
      - name: Jinky website builder tests
        run: npm run test:jinky-website-builder
      - name: Jinky website asset planning tests
        run: npm run test:jinky-website-assets
      - name: Test creative capability routing
        run: npm run test:jinky-creative-capabilities
      - name: Test workspace paths
        run: npm run test:jinky-workspace-tools
      - name: Test platformer starter
        run: npm run test:jinky-game-starter
      - name: Test project tool allowlist
        run: npm run test:jinky-tool-runner
      - name: Test project tool API integration
        run: npm run test:jinky-project-tool-services
      - name: Test patch approval tickets
        run: npm run test:jinky-patch-approval
      - name: Test structured project tool planning
        run: npm run test:jinky-tool-planner
      - name: Test approval-gated task execution
        run: npm run test:jinky-task-execution
      - name: Test measured task resource preflight
        run: npm run test:jinky-resource-scheduler
      - name: Test server-side task approval tickets
        run: npm run test:jinky-task-approval
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Test approval-gated Image Studio task adapter
        run: npm run test:jinky-image-studio-task-adapter
      - name: Test approval-gated Image Studio inpaint adapter
        run: npm run test:jinky-image-studio-inpaint
      - name: Test approval-gated AudioDeck project creation adapter
        run: npm run test:jinky-audio-deck-task-adapter
      - name: Test read-only AudioDeck project summary adapter
        run: npm run test:jinky-audio-deck-project-summary
      - name: Test read-only AudioDeck job status adapter
        run: npm run test:jinky-audio-deck-job-status
      - name: Test read-only AudioDeck project index adapter
        run: npm run test:jinky-audio-deck-project-index
      - name: Test read-only AudioDeck recovery status adapter
        run: npm run test:jinky-audio-deck-recovery-status
      - name: Test approval-gated AudioDeck add-scene adapter
        run: npm run test:jinky-audio-deck-add-scene
      - name: Test approval-gated AudioDeck add-script-row adapter
        run: npm run test:jinky-audio-deck-add-script-row
      - name: Test approval-gated AudioDeck add-speaker adapter
        run: npm run test:jinky-audio-deck-add-speaker
      - name: Test read-only AudioDeck project outline adapter
        run: npm run test:jinky-audio-deck-project-outline
      - name: Test approval-gated AudioDeck script-row readiness adapter
        run: npm run test:jinky-audio-deck-mark-ready
      - name: Test approval-gated AudioDeck speech generation adapter
        run: npm run test:jinky-audio-deck-generate
      - name: Test approval-gated AudioDeck generation cancellation adapter
        run: npm run test:jinky-audio-deck-cancel-generation
      - name: Test approval-gated fixed Blender sphere preset adapter
        run: npm run test:jinky-blender-sphere
      - name: Test read-only Blender status adapter
        run: npm run test:jinky-blender-status
      - name: Test read-only Music Studio status adapter
        run: npm run test:jinky-music-studio-status
      - name: Test read-only Render Studio status adapter
        run: npm run test:jinky-render-studio-status
      - name: Test read-only Image Studio status adapter
        run: npm run test:jinky-image-studio-status
      - name: Test read-only Creative Asset Registry inspection adapter
        run: npm run test:jinky-creative-asset-inspect
      - name: Test read-only Creative Asset Registry verification adapter
        run: npm run test:jinky-creative-asset-verify
      - name: Test read-only local studios health aggregator
        run: npm run test:jinky-studio-health
      - name: Test read-only GIF Story status adapter
        run: npm run test:jinky-gif-story-status
      - name: Test approval-gated MusicGen Small generation adapter
        run: npm run test:jinky-music-studio-generate
      - name: Test approval-gated MusicGen worker cancellation
        run: npm run test:jinky-music-studio-cancel
      - name: Test multi-step Image Studio task plans
        run: npm run test:jinky-image-studio-task-plan
      - name: Test local Jinky task approval API
        run: npm run test:jinky-task-services
      - name: Test persistent Jinky task history
        run: npm run test:jinky-task-job-store
      - name: Test Jinky Agent Flow graph layout
        run: npm run test:jinky-agent-flow-layout
      - name: Test generated Creative Asset registration
        run: npm run test:creative-asset-buffer
      - name: Production build
        run: npm run build
````

## `docs/project/PROJECT_FEATURE_CATALOG.md`

````markdown
# Jinkymark Studio Master Feature & Command Catalog

Updated: 2026-12-17

Complete offline reference of every workspace, widget, bezel/frame element, hardware sensor category, Jinky task intent & specialist role, GIF Story Maker pipeline, slash command, backend API route, launcher script, and common troubleshooting playbook in **Jinkymark Studio** and **Jinkymark Render Studio**.  
*(Synced with `src/data/featureCatalog.ts` powering the in-app `? Help` drawer.)*

---

## 1. Workspaces & Core Views

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Music Studio** | Local-first music generation, sound effects, stem separation, source-audio transformation and track library | Connects read-only for ACE-Step health/inventory and uses local release_task/query_result tasks for singing (`text2music`), cover (`cover`), continuation (`complete`) and region replacement (`repaint`). Cover and repaint use an imported source via `src_audio_path`; continuation uses `reference_audio_path`. Cover strength and repaint start/end controls are exposed. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 BPM presets, plus an Instrumental-only toggle that routes to MusicGen. Basic keeps common controls compact; Expert exposes engine/model, vocal, negative-style, guidance and temperature controls. Discovers local MusicGen/AudioGen weights, routes 1.5B Medium models to CPU on the RTX 3070 Ti 8 GB profile, reuses Gina Python/model paths read-only when present, and runs one heavy local job at a time. Jinky's separate approval-gated MusicGen Small task accepts cached weights only, caps tracks at 1–30 seconds and holds Jinky's exclusive GPU lease until worker exit and shared-asset registration (direct studio UI workers and external applications are outside this lease); a separate low-resource approval-gated operation cancels only MusicGen child processes. Jinky does not start ACE-Step tasks because the current API has no cancellation endpoint. Imported audio, generated WAVs and stems are rediscovered from local project storage when Music Studio reopens and can be selected again as source tracks. Offline mode prevents model downloads. | Import audio in Track Library. For Song Cover, Extend or Edit, select the imported source, set the relevant controls, describe the musical direction and start the ACE-Step task. Use Text to Song's genre/mood/vocal/tempo presets or enable Instrumental only to bypass singing; Sound Effects and Stem Separator remain available for the other workflows. Monitor the current job and Live Action Feed. | Create a cover from an imported WAV, continue a track using ACE-Step `complete`, or regenerate only a 30–45 second section with `repaint`. MusicGen Small instrumentals and cached Demucs separation remain available. |
| **Sensor Panel -> Designer** | Interactive drag-and-drop canvas editor (inside **Sensor Panel**) | Sizes dashboards for desktop monitors or USB/HDMI case LCDs, binds live hardware sensors, converts units/thresholds, layers frames/decals/Telemetry Pods, persists custom templates to IndexedDB, and exports/restores full `.panelforge-workspace.json` backups | Pick a template or theme/resolution preset, drop elements, Quick Adds, or 1-click **Telemetry Pods**, move/resize on canvas, and use **Backup Workspace** / **Restore Workspace** in **Templates** | Choose `1920x480` case bar, toggle `Snap 8px`, drop a `CPU Core Pod`, and back up the full workspace |
| **Display Window** | Dedicated popup telemetry monitor window | Renders the active Designer template cleanly without chrome using independent polling loops, hover-revealed **Page Cycler HUD** (`Prev`/`Next`/auto-cycle `10s–60s` + `ArrowLeft`/`ArrowRight`), and Windows `SetWindowPos` stay-on-top pinning | Click **Open Display Window** in the top bar, drag the popup onto a secondary monitor, hover top-left to switch or auto-cycle pages, and toggle Always on Top | Cycle between `CPU/GPU Monitor` and `Storage & Network` every `20s` on a `1280x400` chassis LCD |
| **Sensor Panel -> Sensors** | Live hardware sensor table, threshold alert editor & CSV exporter | Shows real-time Current, Min, Max, Average, unit, status, source provenance, and update timestamp for all built-in and dynamically discovered LHM/RTSS sensors, plus custom **Live Threshold Alert Rules** | Search or filter by category tab, expand **Live Threshold Alert Rules** to add warn/crit bounds (lighting crisp widget alert rims without opaque fills), switch network units (`KB/s`/`Mbps`/`MB/s`), or **Export CSV** | Add a `cpu.package_temp` rule with `Warn >= 80°C`, `Crit >= 90°C` |
| **Sensor Panel -> Gauge Studio** | 100-State Gauge Browser, Matrix Builder & Slicer | Generates 100 native SVG gauge packs (5 geometries × 5 indicators × 2 scales × 2 themes, transparent by default) or slices 101-frame image sequences & sprite sheets | Select any pack to scrub states `0–100`, configure the Matrix Builder, or drop ordered PNG frames / sprite sheets and click **Add to Active Panel** | Build a `270° Arc + Gradient + Traffic-Light + Transparent` pack |
| **Sensor Panel -> Vector & Textures** | Three-tab panel asset studio | Combines Parametric Vector Bezels (SVG/CSS/React/Vue/Python/DXF + 101-state export), **Jinkymark Render Studio** (SD WebUI Forge), and Procedural Raster Textures | Design notched/ticked bezels in **Vector Bezel**, render local SDXL backdrops or transparent PNG decals (**Cutout & Add Layer**) in **Jinkymark Render Studio**, or paint brushed metal/carbon plates | Bake a custom notched dial bezel into a 101-state gauge pack |
| **Jinkymark Render Studio** | Local SDXL / SD 1.5 Diffusion UI backed by **SD WebUI Forge** | Runs txt2img, interactive canvas Inpainting & Outpainting, multi-prompt `BREAK` blending, A1111 `(term:weight)` reweighting, 4-slot ControlNet/IP-Adapter Image Prompts, LoRA stacks, InsightFace ReActor swap, live measured `it/s` + ETA polling, and **Cutout & Add Layer** transparent background removal | Launch Forge with `--api`, click **Connect** (`http://127.0.0.1:7860`), select a profile (`RTX 3070 Ti 8GB · SDXL Lightning`), click **Generate**, then **Cutout & Add Layer** (`Tol`) or **Set Panel Background** | Render a `1024x1024` emblem and drop it transparently with `Cutout & Add Layer` |
| **Image Studio** | Top-level ComfyUI + Local Vision generation workspace | Combines 4-Tab Settings (`Setting`/`Style`/`Model`/`Advanced`), 5 Performance Presets, 14 Aspect Ratios, 109 curated visual styles across 11 categories, Checkpoint/UNET/GGUF lanes tuned for RTX 3070 Ti (8 GB), Multi-LoRA stack, 4-Slot References (`ImagePrompt`/`FaceSwap`/`PyraCanny`/`CPDS`), Vary & Upscale, Interactive Inpaint Canvas, Qwen/Gemma Vision **Describe Image**, Flat Background Remover, Clickable History Strip, Live VRAM History Graph, and Docked Live Action Feed | Open **Image Studio**, start ComfyUI, compose a prompt, adjust presets/styles/model lane, optionally paint an Inpaint mask or stage Reference slots, and click **Generate Image** | Describe an uploaded photo via local Vision GGUF, pick `Transparent Cutout` + `BG Remover`, and insert as a Designer layer |
| **GIF Story Maker** | ComfyUI + FFmpeg AI Storyboard & Animation Studio | Generates keyframe stills, animates shots with Wan 2.1 I2V + RIFE optical flow, measures real `it/s` + step ETA in the Monitor & Live Action Feed, and exports multi-panel GIF / MP4 / APNG timelines | Open **GIF Story**, start ComfyUI, compose prompts or **Script-to-Storyboard**, monitor live `it/s`, and click **Queue Render** | Animate a beat with **Final Frame I2V**, inspect live `s/it` + ETA, and export a target-MB GIF |
| **Sensor Panel -> Font Studio** | Curated Google Fonts & local font manager | Activates typography fonts across both Designer and Display Window, and stores uploaded `.ttf`/`.otf`/`.woff2` files in IndexedDB | Toggle **Active in Designer** on any catalog font or upload local font files | Enable `Chakra Petch` or `Orbitron` for digital sensor readouts |
| **Sensor Panel -> PC Bridge** | Hardware telemetry & FPS capture bridge settings | Configures LibreHardwareMonitor HTTP relay / WebSocket polling, tests JSON payloads safely, edits LHM label mappings (`gpu.vram_used`/`gpu.vram_free`), and switches live FPS capture between RTSS Shared Memory and PresentMon | Run LHM Remote Web Server on port `8085` and RTSS in the tray; check live mapped readings or switch to PresentMon + target PID | Keep `/api/telemetry/librehardwaremonitor` at `1000 ms` poll and RTSS auto-follow |
| **Jinky Local AI** | On-device `llama.cpp` (GGUF) assistant with General Assistant and isolated Project Workspace modes | Launches/monitors `llama-server.exe` with configurable **Launch Profile** (`n_ctx`, GPU layers `-ngl`, CPU threads, `--flash-attn`, and multimodal `--mmproj`), switches GGUF models, tracks `/slots` context occupancy, runs unified diff previews & SHA-256 verified patches, renders interactive HTML/SVG previews, and runs Tavily/slash tools. Project Workspace adds New/Load/Save, per-project workspace roots, independent history sessions, exact prompt/response records, save checkpoints and Continue Project recovery with a bounded current-file inventory. Its Project Assets tray imports local images, animation, audio, video, fonts, text and PDF files (50 MB per file), registers exact versions in the shared Creative Asset Registry, and links outputs from other PanelForge studios without copying their source files. Asset licence status remains visible and user imports default to Unverified. Export Backup packages workspace, assets, history and checkpoints; Restore Backup creates a separate project, remaps exact asset references and verifies ZIP/ SHA-256 integrity. Common secret files and build/cache folders are excluded. General Assistant remains separate when no project is active. Project Workspace also has a separate local Git repository preflight: link the exact repository root folder (not a subfolder) under the user home or configured allowed roots and inspect branch/HEAD, credential-redacted remote, upstream, local ahead/behind and change counts, shallow state and merge/rebase/cherry-pick state. G1 provides local repository binding and read-only preflight; G2 provides bounded diff previews and explicit one-use staging/commit preparation; G3B-1 authenticates a short-lived memory-only GitHub session and reads repository policy; G3B-2 creates a dedicated delivery branch and PR from the exact approved staged index. G3C adds read-only inspection of the verified delivery PR's branch protection/rulesets, required status contexts, check runs, commit statuses and latest submitted review state per reviewer. Inspection remains local-only, session-bound, bounded and sanitised. G3D adds approval-gated merge of the exact reviewed delivery PR after required checks, reviews and conversation requirements pass; G3E adds separately approved cleanup of the exact verified merged delivery branch; G3F adds separately approved direct fast-forward delivery only to explicitly unprotected default branches with no active rulesets. Protected or unknown policy remains on the PR route. Removing the link does not alter repository files. The project workspace exposes approved bounded text-file list/read/create/edit/copy/move/rename/quarantine/restore, single-folder creation and text import/export through a server-side allowlist; it does not expose shell commands or arbitrary code execution. Jinky now has typed task-plan validation, sequential approval-gated execution, live progress/history, one Image Studio generation adapter, one AudioDeck empty-project creation adapter, and the bounded MusicGen Small generation/cancellation pair. Broader studio executors, advanced Agent Flow editing, Blender operation plans, dedicated Image/Mask Studio, complete Live Preview/3D inspection, automated asset routing from every studio and final-stage CUA remain outstanding. | Use General Assistant for ordinary questions/research. For sustained work, choose **New Project**, then use **Load Project**, **Save Project**, **Continue**, **Export Backup** and **Restore Backup**. Switch history sessions or delete a selected session (project files/assets are preserved). Start Jinky, choose Intent & Role, optionally attach project files or enable Web Search, link a local repository in the Local Git repository panel for read-only preflight, and review diffs before Apply. | Create a Website Redesign project, save a checkpoint, switch to General Assistant, then Load Project and Continue to restore its history and selected source files. |
| **Unified Debug Log Bar** | Pinned bottom diagnostics bar & drawer | Streams redacted backend ring-buffer logs (500 entries + `logs/panelforge-debug.log`) and browser errors for `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `GIF Story / ComfyUI`, `FFmpeg Export`, `Slash Scraper`, and `Workspace Patch` | Click **Expand** in the footer, filter by subsystem/severity or search, copy errors cleanly with **Copy Errors Only**, or download a redacted **Support Bundle** | Filter `GIF Story / ComfyUI` or `Error` after a render timeout and click **Copy Errors Only** |
| **Offline Help Drawer (`? Help`)** | Top-bar searchable offline reference drawer | Searches this entire catalog locally using 0 AI tokens and zero permanent canvas space | Click **? Help** in the top navigation bar or press `Esc` to close | Search `"RTSS"`, `"/deals"`, or `"Transparent"` |

---

## 2. Designer Widgets, Bezels, Frames & Trim

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **100-State Gauge (`custom_gauge`)** | Discrete 101-frame SVG/PNG/WebP gauge | Maps sensor range `[minVal, maxVal]` smoothly to frames `0..100` with optional numeric value overlay | Add **100-State Gauge**, pick a pack in Inspector, bind sensor, and toggle **Show Numeric Overlay** | Traffic-light 270° arc bound to `cpu.package_temp` |
| **Radial Gauge (`radial_gauge`)** | Dynamic SVG arc/needle gauge | Renders `180°`, `270°`, or `360°` arcs with Solid, Gradient, Tapered Needle, Floating Dot, or Segmented (`10/20/100` ticks) plus Traffic-Light zones and Target Pin | Add **Radial Gauge**, set Arc Sweep & Indicator, and optionally bind a secondary comparison sensor | `270°` Segmented GPU Temp gauge with `75%` target pin |
| **Multi-Ring HUD (`multi_ring`)** | Triple concentric SVG progress dial | Tracks up to 3 independent live sensors simultaneously (Outer, Middle, Inner rings) | Bind Primary, Middle Ring, and Inner Ring sensors in Inspector | Outer: GPU Load, Middle: VRAM %, Inner: GPU Core Temp |
| **Sensor Value (`sensor_value`)** | Numeric readout widget | Displays live sensor values with selectable decimal precision, Seven-Segment glow mode, and unit conversions (`°C/°F`, `MHz/GHz`, `KB/s/Mbps/MB/s`, `GB/MB`) | Place widget, bind sensor, and toggle **Seven-Segment Glow Style** or conversion units | `gpu.fps` rendered in bright 48px red Chakra Petch |
| **Date & Time (`datetime`)** | Local system clock & calendar block | Displays Windows host date, time, or both in `12h` or `24h` and `DMY/MDY/YMD/Local` formats | Place **Date & Time**, choose Display & formats | Top-bar `24h` time + short date stamp |
| **Progress Bar (`sensor_bar`)** | Linear fill bar meter | Fills horizontally proportionally to sensor min/max range using warn/critical threshold colors | Bind `ram.usage_pct` or `cpu.total_load` and configure min/max bounds | Memory load bar under CPU diagnostics |
| **History Graph (`sensor_graph`)** | Live timestamped Line/Area/Bar chart | Plots `15s`–`300s` windows horizontally or vertically with smoothing, grid divisions, threshold bands, and up to 2 normalized comparison traces | Select Chart Style, Orientation, History Window, and optional Second/Third comparison sensors | `60s` GPU FPS Area chart + GPU Power trace |
| **Bar Histogram (`sensor_histogram`)** | Column histogram spectrum widget | Renders vertical/column telemetry bars across sensor history | Bind CPU Load or Frame Time and size to fit sub-panels | Narrow CPU load histogram column |
| **Fan / Pump RPM (`fan_rotor`)** | Animated impeller & tachometer widget | Rotates smoothly in proportion to real live RPM readings; stops/marks unavailable when RPM is absent | Bind `fan.pump_rpm` or `fan.radiator_rpm` | AIO Pump tachometer inside cooling section |
| **Dot-Matrix Grid (`dot_matrix`)** | Segmented LED dot readout block | Displays live metric percentage as a crisp LED matrix array | Bind `cpu.total_load` or `gpu.load` | Retro amber/red LED matrix bar |
| **Drive SMART (`drive_block`)** | Storage capacity & temperature summary | Displays NVMe/SATA temperature and used capacity | Bind `drive.nvme1_temp` / `drive.nvme1_used` | Dual NVMe stack at bottom right |
| **Structural Frames (`panel_box`)** | Native procedural bezels, plates & trim | Draws transparent-center or textured frames (`chamfer`, `dial_bezel`, `chassis_plate`, `carbon_strip`, `neon_rail`, `divider_line`, `bezel`, `glass`, `rect`, plus Phase 14 brackets/hex/rivets/headers/LED double-rim) | Add from **Bezels, Frames & Trim**, lower `zIndex` behind gauges, and customize fasteners, chamfer, and rim thickness | Brushed chassis frame enclosing GPU + VRAM widgets |
| **Static Text, Label Plate, Icon & Image** | Annotations, section headers, SVG icons & decals | Renders custom text, chamfered header tags (`label_plate`), crisp vector PC icons (`hardware_icon`), and PNG/SVG decals/backgrounds with alpha background removal | Add from Designer sidebar; use **Replace / Swap Image** on any existing image/plate without moving coordinates | Swap a preset background plate while preserving widget alignment |

---

## 3. Sensor Categories & Built-in Normalization

| Category | Built-in Sensor IDs | Notes & Live Source |
| --- | --- | --- |
| **CPU** | `cpu.package_temp`, `cpu.ccd1_temp`, `cpu.total_load`, `cpu.package_power`, `cpu.core_clock`, `cpu.voltage` | Fed via LibreHardwareMonitor (`/api/telemetry/librehardwaremonitor`) + host OS CPU load delta |
| **GPU** | `gpu.core_temp`, `gpu.hotspot_temp`, `gpu.memory_temp`, `gpu.load`, `gpu.vram_used`, `gpu.vram_free`, `gpu.vram_pct`, `gpu.power`, `gpu.core_clock`, `gpu.mem_clock`, `gpu.voltage`, `gpu.fan_rpm`, `gpu.fps`, `gpu.frametime` | GPU sensors from LHM; `gpu.fps` and `gpu.frametime` exclusively from real RTSS Shared Memory or PresentMon ETW |
| **Motherboard** | `mobo.temp`, `mobo.vrm_temp`, `mobo.chipset_temp` | Fed via LHM SuperIO / Nuvoton / ITE motherboard sensor nodes |
| **System Memory** | `ram.usage_pct`, `ram.used_gb`, `ram.available_gb`, `ram.clock_mhz` | Fed via LHM Memory + Generic Host Memory |
| **DIMM** | `dimm.a2_temp`, `dimm.b2_temp` | Individual SPD DDR4/DDR5 DIMM temperature sensors when exposed by motherboard/LHM |
| **Cooling & Fans** | `coolant.temp`, `fan.pump_rpm`, `fan.radiator_rpm`, `fan.intake_rpm`, `fan.exhaust_rpm` | Maps LHM fan/pump tachometers; unsupported sensors remain explicitly `Unavailable` |
| **Power & Rails** | `psu.total_power`, `psu.rail_12v`, `psu.rail_5v`, `psu.rail_3v3` | Derived or motherboard-exposed voltage rails & power sensors |
| **Storage & SMART** | `drive.nvme1_temp`, `drive.nvme1_used`, `drive.nvme2_temp`, `drive.nvme2_used` | Reads NVMe/SATA temperatures and derives Used % from Available Space when reported by LHM |
| **Network** | `net.down_mbps`, `net.up_mbps` | Normalized from LHM stable raw `B/s` fields; convertible per-widget between `Mbps`, `MB/s`, and `KB/s` |
| **Dynamic (`lhm.*`)** | Auto-discovered hardware sensors | Every extra numerical LHM sensor node appears under its hardware category without guessing |

---

## 4. Jinky Task Modes & Specialist Role Profiles

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Auto Route** | Deterministic heuristic router | Inspects prompt keywords, `/` commands, and attached files to choose the leanest Task Mode automatically | Leave on **Auto route** for everyday prompts; override manually when forcing Research or Plan | `"Why did FPS drop?"` -> `Explanation` |
| **Question** | Lightweight Q&A intent | Answers direct coding or general questions with compact prompt framing and zero repository edit overhead | Select **Question** for fast explanations or snippets | `"What does RTSS 0x0000DEAD mean?"` |
| **Explanation** | Architectural & trace breakdown | Explains file behavior, bugs, or flows grounded strictly in visible files or conversation | Attach a file or line slice and choose **Explanation** | `"Trace lines 200-320 of server.ts"` |
| **Research** | Tavily web-grounded mode | Runs server-side Tavily search (when `TAVILY_API_KEY` is configured in `.env`), appends untrusted citations, and shows verified source links | Toggle **Web search (Tavily)** or pick **Research** for up-to-date facts | `"Latest Llama.cpp Gemma 4 release notes"` |
| **Plan Only** | Design & diff planning mode | Outputs a step-by-step technical plan without proposing or applying file edits | Pick **Plan** before requesting multi-file code changes | `"Plan how to add a new sensor category"` |
| **Build / Edit Plan** | Controlled patch & code mode | Clarifies ambiguity or proposes a plan first, then unlocks **Prepare patch for selected files**, git preflight, and user-confirmed patch apply | Select complete (non-sliced) workspace files, review Plan, click **Prepare patch**, inspect unified diff, then **Apply reviewed patch** | Modify `src/App.tsx` safely with SHA-256 lock verification |
| **Role Profiles (7)** | `Analyst`, `Planner`, `Explorer`, `Frontend`, `Backend/Sensor`, `Implementer`, `Verifier/Reviewer` | Focuses single-GGUF system rules—e.g. `Verifier/Reviewer` enforces `PF-007` exact execution traces and zero false-positive verdicts | Keep **Automatic role** or force **Verifier / reviewer** to audit a patch/snippet | Audit `fetchWithRetry` with **Verifier / reviewer** |

---

## 5. Jinky Slash Commands (`scraper.ts`)

| Command | Syntax | What it does | Output & Cost | Example |
| --- | --- | --- | --- | --- |
| **`/deals`** | `/deals <query> [--max GBP] [--min GBP] [--pages N] [--auction]` | Searches `ebay.co.uk` ending-soonest GBP listings (price + P&P) using isolated headless Edge/Chrome Playwright | Markdown table + top listing links; Jinky summarizes concisely | `/deals rtx 3070 ti --max 350` |
| **`/sold`** | `/sold <query> [--pages N]` | Scrapes eBay UK completed/sold listings and computes real average, median, min, and max GBP prices | Summary stats + sample sold Markdown table | `/sold ryzen 5 5600x` |
| **`/compare`** | `/compare <url1> <url2> [url3]` | Fetches 2–3 product URLs (SSRF-guarded) and compares title, brand, currency/price, and availability via JSON-LD | Side-by-side Markdown comparison table | `/compare https://... https://...` |
| **`/scrape`** | `/scrape <url>` | Extracts schema.org metadata, headings, and clean body text from any public `http(s)` webpage | Clean structured snippet (max ~5,500 chars) | `/scrape https://nodejs.org/en/about` |
| **`/table`** | `/table <url>` | Extracts structured HTML `<table>` elements into clean Markdown tables | Markdown tables (up to 4 tables, 30 rows each) | `/table https://en.wikipedia.org/...` |
| **`/docs`** | `/docs <url>` | Strips navbars/sidebars/footers to extract main `<article>` / `<main>` technical documentation & code blocks | Clean docs excerpt ready for Jinky | `/docs https://react.dev/reference/react/useMemo` |
| **`/releases`** | `/releases <owner/repo> [--limit N]` | Fetches real GitHub Releases Atom XML feed (`github.com/<owner>/<repo>/releases.atom`) | Latest tags, release dates, and summaries | `/releases ggml-org/llama.cpp --limit 5` |
| **`/github`** | `/github <owner/repo, repository URL or pull-request URL>` | Inspects bounded repository metadata, tree, selected source/config files, recent commits, open pull requests/issues; a PR URL adds bounded commit summaries, changed-file stats/patch excerpts and linked issue references through the read-only GitHub API | Evidence-linked architecture/activity or PR-impact summary; no clone, code execution, review/comment submission or repository mutation | `/github https://github.com/Whippet-UK/PanelForge/pull/5` |
| **`/lhm`** | `/lhm [filter] [--ask <question>]` | Queries live LibreHardwareMonitor (`:8085`) directly; `--ask` sends live sensor readings to Jinky | **0 LLM tokens** offline standalone; optional AI diagnostics with `--ask` | `/lhm gpu --ask why is hotspot high?` |
| **`/fps`** | `/fps [--ask <question>]` | Reads live RTSS Shared Memory / PresentMon FPS & frametime status directly without starting Jinky | **0 LLM tokens** offline standalone; optional AI commentary with `--ask` | `/fps` |
| **`/forge`** | `/forge [--ask <question>]` | Probes SD WebUI Forge (`:7860`) active checkpoint, sampler, VAE & live progress directly | **0 LLM tokens** offline standalone; optional AI help with `--ask` | `/forge` |
| **`/help-scrape` (`/?`)** | `/help-scrape` or `/?` | Prints the built-in Slash Command cheat sheet directly in Jinky Chat | **0 LLM tokens** — works even if `llama-server.exe` is stopped | `/?` |

---

## 6. Local Backend API Routes (`server.ts`)

| Route | Method | Protection | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Returns server status, Gemini key status (boolean only), and port health |
| `/api/telemetry/librehardwaremonitor` | `GET` | Local | Relays `http://127.0.0.1:8085/data.json` + host CPU delta load |
| `/api/telemetry/fps/status` | `GET` | Localhost | Returns current FPS provider (`rtss` / `presentmon`), live FPS, frame time, and hooked apps |
| `/api/telemetry/fps/provider` | `POST` | Localhost | Switches between `rtss` and `presentmon` or locks an RTSS target PID |
| `/api/telemetry/presentmon/*` | `GET`/`POST` | Localhost | Lists Windows processes and starts/stops `PresentMon-2.6.1-x64.exe` |
| `/api/display/topmost` | `POST` | Localhost | Pins/unpins the Jinkymark Studio Display popup window above fullscreen apps via Win32 API |
| `/api/local-sd/ping` · `set-model` · `generate` · `progress` | `POST` | Local | Connects to local SD WebUI Forge (`:7860`), switches checkpoints, proxies generation, and polls live step/ETA/`it/s` progress |
| `/api/image-studio/*` | `GET`/`POST` | Local / Localhost | Catalogs ComfyUI checkpoints/UNETs/GGUFs/CLIPs/VAEs/LoRAs, streams live SSE WS previews & `it/s`, executes workflows, purges VRAM, and runs local Vision `--mmproj` `/describe` |
| `/api/gif-story/*` | `GET`/`POST` | Local / Localhost | Orchestrates ComfyUI lifecycle, VRAM purge, FFmpeg scene split/mux/render queue, live SSE progress & measured `it/s`, and `Force Reset` recovery |
| `/api/gemini/bezel` | `POST` | Public | Calls server-side `@google/genai` (`GEMINI_API_KEY`) to propose parametric bezel specs |
| `/api/jinky/status` · `start` · `stop` · `select-model` · `chat` | `GET`/`POST` | Localhost | Manages `llama-server.exe`, discovers GGUFs, polls `/slots`, streams completions, runs Tavily/slash tools |
| `/api/jinky/workspace/*` · `patch/*` · `validate` | `POST` | Localhost | Browses workspace (secrets/binaries excluded), reads line slices, checks diffs (`git apply --check`), applies SHA-256 locked patches, and runs `npm run lint`/`build` |
| `/api/scrape-commands` · `/api/scrape` | `GET`/`POST` | Localhost | Lists registered slash commands and executes standalone `scraper.ts` lookups |
| `/api/debug/logs` · `client-error` · `clear` · `support-bundle` | `GET`/`POST` | Localhost | Manages the redacted 500-entry ring buffer, disk log (`logs/panelforge-debug.log`), and JSON bundle download |

---

## 7. Scripts & Companion Tools

| File | Purpose | Notes |
| --- | --- | --- |
| **`Install-PanelForge.bat`** | First-time Windows installer (`C:\PanelForge`) | Installs/verifies Node, Git, Python, `npm install`, SD WebUI Forge + pinned venv constraints (`numpy==1.26.4`, `protobuf==4.25.3`, `scikit-image==0.22.0`), and `RealVisXL_V4.0_Lightning.safetensors` |
| **`Start-PanelForge.bat`** | Daily Windows launcher | Verifies all `package.json` dependencies in `node_modules`, optionally starts SD WebUI Forge (`--api --medvram-sdxl --xformers`), launches Jinkymark Studio (`tsx server.ts`), and opens `http://127.0.0.1:3000` once HTTP 200 responds |
| **`tools/jinky_voice_chat.py`** | Optional offline CPU voice interface for Jinky | Connects `faster-whisper` (CPU `int8`) + `kokoro-onnx` (CPU) to Jinky's `llama-server.exe` with `USE_MIC` text/voice toggle so 100% of RTX 3070 Ti VRAM remains dedicated to the GGUF |
| **`tools/PresentMon/PresentMon-2.6.1-x64.exe`** | Portable ETW FPS fallback | Used only when `PresentMon (ETW)` is selected in PC Bridge |

---

## 8. Troubleshooting Playbook

| Symptom | Cause | Fix |
| --- | --- | --- |
| Sensors show `Unavailable` | LHM Remote Web Server is off or stopped | Open LibreHardwareMonitor -> **Options -> Remote Web Server -> Run** on port `8085`, then verify PC Bridge is connected |
| RTSS shows `Inactive (0x0000DEAD)` | RTSS isn't running or another tool locks the dead map | Launch **RivaTuner Statistics Server** or **MSI Afterburner**, set **Application detection level** to `Low` or `Medium`, and click **Refresh RTSS** |
| PresentMon reports ETW access denied | Windows user lacks Performance Log Users permissions | Add your user via `lusrmgr.msc -> Performance Log Users`, re-login, or run `Start-PanelForge.bat` as Administrator |
| Tavily Web Search shows `HTTP 401` | `.env` missing or key quoted/malformed | Copy `.env.example` to `.env`, set `TAVILY_API_KEY=tvly-...` without quotes/spaces, and restart Jinkymark Studio |
| Jinky context hits `>92% High pressure` | Large attached files + long multi-turn history exceed `n_ctx` (`4096`) | Switch history cap to **Last 4** or uncheck history, or use **Optional line range slice** when reading huge files |
| Unified diff `git apply --check` fails | Line numbers or whitespace shifted in model diff | Click **Ask Jinky to fix diff formatting** and ensure complete (non-sliced) files are attached |


---

## Licensing & usage rights (project-wide Help reference)

| Feature area | What licence information applies | Where to check |
|---|---|---|
| Image Studio / Jinkymark Render Studio | Check each checkpoint, VAE, LoRA, ControlNet, extension and reference asset. Engine and model licences are separate. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| GIF Story Maker / future Video Studio | Check each image/video model, adapter, interpolation model, font, soundtrack and source clip. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) and [Output and Content Rights](../reference/OUTPUT_AND_CONTENT_RIGHTS.md) |
| Music Studio | Check ACE-Step, MusicGen/AudioGen, Demucs weights, source audio, lyrics and samples separately. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Jinky voice / future UnifiedAudioDeck | Check TTS/STT software, model weights and voice packs independently. XTTS v2 is non-commercial only under CPML. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Jinky local LLM | Check the exact model card, revision, quantisation source and redistribution terms. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Sensor Panel / Font Studio | Check third-party telemetry tools, fonts and imported graphics. | [Third-party Notices](../reference/THIRD_PARTY_NOTICES.md) |
| All features | Generated output and imported media can have independent rights; local processing does not automatically grant commercial rights. | [Output and Content Rights](../reference/OUTPUT_AND_CONTENT_RIGHTS.md) |

**Warning rule:** Commercial status must be visible before a model is downloaded or activated. `Unverified` is not the same as commercially permitted. A user's acknowledgement cannot override the model's licence.


## Runtime model licence status (v1.6.116)

Image Studio's Model tab, GIF Story's ComfyUI model settings modal, and Music Studio show a shared licence warning for the active model artefacts. The lookup is exact-identifier-only and defaults all unknown model filenames to **Unverified — do not assume permission**. This is not an exact file-hash/revision audit, and it does not yet intercept downloads/imports or require a generation acknowledgement. See `MODEL_AND_ENGINE_LICENSES.md` for the remaining work.

## Extended runtime model and asset licence status (v1.6.117)

Jinkymark Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio now reuse the shared conservative licence warning component. Unknown model files, fonts, voice packs and projectors remain **Unverified — do not assume permission**. Exact source/revision/hash audits, download/import interception and generation acknowledgement are still outstanding.

## Connected Creative Ecosystem (architecture baseline v1.6.118)

**Status:** Planned platform capability; architecture documented, runtime implementation not started.

PanelForge is planned to connect compatible creative outputs across its studios. A shared asset registry will let users reuse text/scripts, images, vector artwork, GIFs/animations, music, narration, audio, sound effects and other supported media in compatible workspaces. Assets will retain stable identities, exact versions, source provenance and technical metadata. Original files and native studio projects remain intact; imports, copies, conversions and replacements are explicit and traceable.

The full design, implementation work packages, phase dependencies and acceptance criteria are in [CONNECTED_CREATIVE_ECOSYSTEM.md](../CONNECTED_CREATIVE_ECOSYSTEM.md).

**Phase relationship:** The shared asset contract is a design prerequisite for Phase 21 UnifiedAudioDeck. The full Asset Library/Creative Project experience remains associated with proposed Phase 24, which is still undecided. Phase 19 Video Studio remains the final implementation stage on standby. **Implementation checkpoint (2026-12-17):** Phase 21 is approved and Stage 21.1 backend foundations are committed: local asset registry APIs, exact asset-version metadata and hash verification, Music Studio publishing for generated/imported audio, and initial AudioDeck project CRUD/storage APIs. There is not yet a user-facing AudioDeck workspace, timeline, voice generation, or general asset browser; do not describe those as available until later stages are implemented and validated.


## UI explanations and discoverability standard
PanelForge uses context-appropriate explanations throughout its interface: short workspace/tab and section descriptions, inline setting guidance, mouseover/focus tooltips for unfamiliar controls, and contextual Help or fuller guides for complex workflows. This applies to existing and future features. The standard and audit checklist are maintained in [docs/UI_EXPLANATION_STANDARDS.md](../UI_EXPLANATION_STANDARDS.md). Existing UI coverage is not yet fully audited; omissions are to be addressed incrementally and tracked rather than assumed complete.


## Unified AudioDeck — Script and Speaker Management (v1.6.124)
**Status:** Superseded historical checkpoint. The full source implementation now includes local Kokoro CPU generation, take/checkpoint recovery, a non-destructive multitrack timeline, import and Music Studio handoff, master/track/clip export, portable bundles and backup restore. Hosted Linux/Windows CI passes; actual local Windows/model/FFmpeg/hardware acceptance remains pending. See [docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md](../PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md) and the Windows acceptance checklist.


### Unified AudioDeck — Script Studio and Speaker Library (v1.6.125)
The AudioDeck editor supports local projects, ordered scenes/chapters and script rows, speaker assignment, language, pause timing, pronunciation overrides, delivery metadata and Draft/Ready review state. Server-side validation checks IDs, references, field bounds and ordering. The current Phase 21 implementation also includes local Kokoro generation, separate takes, timeline editing, shared-asset import/handoff, export, portable bundles and backup recovery. Voice cloning is not implemented. Contextual UI explanations are provided in the workspace.


### Unified AudioDeck — Engine Inventory and Resource Preflight (v1.6.126)
AudioDeck includes a read-only local engine inventory. It checks the existing Kokoro ONNX sidecar without starting, stopping or changing Jinky, and reports actual readiness, detected voices and language information. Exact model and voice-pack rights remain Unverified; do not assume commercial-use or redistribution permission. Resource preflight reports host RAM from the operating system and leaves GPU readings unavailable until a real GPU probe is connected.

## Unified AudioDeck — full source implementation (v1.6.127)
AudioDeck now supports local narration, audiobook, multi-character dialogue, voiceover and hybrid projects; ordered scenes and script rows; pronunciation mappings; reusable speaker profiles; consent-confirmed local reference samples; local Kokoro CPU speech generation with unique takes and chunk recovery; a shared serial resource scheduler; non-destructive multitrack audio timeline editing; waveform/seek and synchronized mix preview; direct local audio import; shared registry and Music Studio handoff; master/track/clip exports; portable ZIP bundle export/import; and validated project backup restore.

Important boundaries: Kokoro CPU is the only implemented synthesis adapter. Voice cloning is not implemented; speaker reference attachments are stored locally only. MP3/FLAC are offered only when FFmpeg reports the encoders. Exact model/voice rights are Unverified unless asset metadata explicitly records otherwise. No model downloads or new dependencies were added. Final build/API/Windows/FFmpeg/ZIP/model validation remains pending.


### Unified AudioDeck — voice-direction support boundary (v1.6.129)
Speaker accent/voice notes and per-row delivery notes are retained as editable production metadata. The current Kokoro CPU adapter does not apply free-text accent, emotion or acting-direction conditioning. Actual synthesis controls are the installed voice ID, supported language, speech speed and pre-synthesis pronunciation substitutions. The workspace and feature catalogue explain this limitation.

## Jinky — automatic website design reference inspection (initial implementation)
Jinky recognises build/create/recreate/copy/use requests that mention a website or landing/web page and include an HTTP(S) URL. It automatically runs the bounded `/site` inspector using the existing local Playwright browser, then supplies observed page structure, computed layout/style values, typography, palette, navigation and image summaries to the existing local model as untrusted reference context. Users can also invoke `/site <url>` directly.

The inspector is research only: it does not copy source code, text, images, logos or distinctive branding, bypass access controls, or confer reuse permission. The project asset tray supports importing supported image, animation, audio, video and font files from an explicitly selected local folder; unsupported files are skipped and no other folders are scanned. Model-driven website generation, media resolution and broader automatic tool orchestration remain outstanding.

### Jinky website asset planning

Assign compatible linked project assets to hero, supporting image, animation, background video and audio roles. Save explicitly to the active history session. This does not yet generate a site or change asset rights.


### Website draft preview

The project workspace now includes Website draft and responsive preview. Edit a title, introduction and sections, choose a preview width, and save the draft to session history. The isolated preview currently shows text and layout only: linked media and local-model generation are not yet connected.

### Jinky website proposals and export

Request structured copy from local Jinky, review before applying, save drafts to session history, preview pinned media and export a static website ZIP. Export requires linked exact-version assets. Licensing remains the user's responsibility.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.

### v1.6.157 — Register and complete the project tool API

Connected the workspace browser to a registered local-only project tool endpoint. The allowlist now exposes bounded list/read operations and a create-only text-file operation; existing files cannot be overwritten, paths remain project-contained, and no shell or arbitrary code execution is available. Added runner and HTTP integration tests to the cross-platform CI workflow. Model-driven tool selection, cancellation and live progress remain separate outstanding work.


### v1.6.157 — Project workspace tool integration

The project workspace browser now uses a registered local-only API for bounded list/read and create-only text-file operations. The server validates each tool against an explicit allowlist; create never overwrites an existing file and remains confined to the active project's managed workspace. Tool results and elapsed times are recorded in project history. Model-driven orchestration, cancellation and live progress remain future Phase 23 work.


## Jinky — automatic project guidance and read planning

For project-scoped coding, build and planning turns, Jinky now performs bounded, read-only workspace discovery before its answer. It prioritises the project's AI_START_HERE.md and AGENTS.md rules, current handover, roadmap, changelog, issue register and feature catalogue when present, then adds relevant dependency, transfer, phase, shared-asset or UI guidance. A strict JSON fallback planner may select up to three additional files from the actual workspace listing. Reads are bounded and recorded as real project activity; no model-directed write, shell or arbitrary code execution is available.


## v1.6.165 — Jinky GitHub repository activity research

The existing read-only `/github` research capability now includes a bounded activity snapshot alongside repository metadata, structure and selected source files: up to five recent commits, five open pull requests and five open issues (pull requests are excluded from the issue list). Commit subjects, authors, dates, draft state, issue labels and trusted GitHub links are included where supplied by the API. Results remain read-only, are cached with the existing short TTL, and respect request cancellation. This does not clone repositories, execute code, install dependencies or mutate GitHub.


## Jinky project-wide capability operator — staged implementation

Jinky is being extended to understand a natural-language outcome, discover the relevant registered PanelForge capabilities, plan a multi-step task, select existing studio services, schedule work against measured hardware capacity, validate outputs and deliver the result. Feature modules can register their operations, inputs/outputs, dependencies, resource demand, permission and health metadata. The initial registry describes existing workspaces; automatic model-driven execution and live health checks are still in progress.

The operator scope includes authorised managed-file operations, explicitly approved local/external transfers, and a separate Git delivery capability. These are not part of the read-only /github research tool. Git writes require repository preflight and safe recovery; protected main branches use the existing branch/PR/CI/merge workflow.

The initial hardware profile reports measured host CPU, RAM and validated browser display dimensions. GPU/VRAM remains unavailable until a live authoritative source is connected; no GPU values are inferred. Computer Use Agent (CUA) is deferred to the final stage of this extension and is not the normal way to invoke PanelForge features. The internal task-plan validator now checks bounded schema-v1 graphs against registered capabilities, preserves exact-version asset references, derives dependency order and surfaces approval/resource warnings; it remains a preview only and does not execute studios.


The task-plan execution contract now revalidates plans at dispatch, requires exact approvals for non-read nodes, checks registered direct executors and live capability health before dispatch, and runs sequentially with dependency outputs, progress and cancellation. It currently provides the guarded framework only: no Image Studio generation executor or user-facing execution trigger is registered. The existing Image Studio generation route remains authoritative.


### Jinky task approval gateway

Jinky's local task API now supports preparing a validated plan into a short-lived, one-use approval ticket and submitting an explicit approve/decline decision. The server retains the sanitized preview and derives approved node IDs itself; client-supplied approval lists are not trusted. Disconnect cancellation and real execution activity logging are wired to the sequential executor. No direct studio executor or user-facing task approval panel is registered yet, so this API foundation does not itself execute Image Studio generation or any other studio operation.


### Approval-gated Image Studio generation

Jinky can now prepare a single-image Image Studio task from a creative brief, show the exact prompt and fixed generation settings, and require an explicit approval before dispatch. The adapter reuses the existing local Image Studio generation/cancel routes, limits the first operation to one PNG, disables automatic VRAM purge and returns a preview with a save link. The generated output is not yet automatically registered in the shared Creative Asset Registry. Other planned studio operations remain unavailable until their direct adapters are implemented.


### Generated Creative Asset registration

Approval-gated Image Studio tasks now register their PNG output as an immutable versioned asset in the shared Creative Asset Registry. The result exposes its exact asset ID/version, provenance, dimensions, SHA-256 and unverified licence status; Jinky displays these details beside the preview. The asset can be listed/resolved by downstream studios through the registry APIs. It is not automatically pinned to a project—project linking remains explicit.


### Explicit project pinning for generated assets

After Jinky generates and registers a PNG as a shared asset, the result panel offers a separate action to link that exact asset version to the active project. Generation approval does not automatically modify project metadata. Without an active project, the asset remains available in the shared registry until the user explicitly links it.


### Jinky task resource preflight

Approved task plans are checked against a fresh host hardware profile before any executor starts. Declared RAM demand is compared with measured free RAM after a safety reserve; known free VRAM is checked only when an authoritative provider supplies it. Unknown/stale GPU and VRAM are shown as unknown, not guessed. Plans requiring parallel execution are rejected. This is a sequential preflight guard, not a resource reservation or concurrency scheduler.


### Live Jinky Agent Flow (initial task timeline)

During an explicitly approved creative task, Jinky now streams actual server execution events into a live timeline: preflight, node start/progress, completion, failure and cancellation. The panel shows the real node/capability identity and completed-node count, and the user can stop the task; disconnect cancellation propagates to the active studio adapter. This is an initial one-node Image Studio surface, not yet the complete multi-agent graph editor or durable job monitor.


### Live Image Studio GPU/VRAM preflight

Before an approved Image Studio task starts, Jinky reads the actual ComfyUI device and free-VRAM values through the existing read-only system-statistics adapter. Known insufficient free VRAM blocks dispatch. If ComfyUI cannot report a device or free-memory value, GPU capacity remains unknown and is surfaced as a warning; no target-PC assumption is substituted. The current probe reports the first ComfyUI device only and is not yet shared by the other GPU studios.


### Persistent Jinky task history

Every approved task is assigned a UUID job record before dispatch. Local list/detail APIs and the Jinky workspace show recent status, timestamps, completed-node counts and bounded progress events. Records are capped at 100 jobs and 300 events/job, with active jobs protected from pruning. Task input prompts, base64 previews and generated bytes are not persisted; assets remain in the Creative Asset Registry. Process-restart resumption is not yet implemented.


### Interrupted task recovery marker

Persistent jobs carry their originating server process ID. If PanelForge restarts while a job remains marked running, the next local history read changes it to failed with a `server-restarted` event that explicitly says the engine's final state is unknown. The UI does not claim cancellation or success and advises inspecting the studio before retrying. No automatic restart/resume is performed.


### Jinky Agent Flow dependency graph (initial canvas)

The approved task preview renders a read-only DAG with nodes, dependency edges and deterministic execution layers. Users can pan the background and zoom/reset. During execution, node states update from actual server progress events. The layout supports multi-node fan-in/fan-out graphs, but the current planner UI still creates a single Image Studio node; editing/reconnecting nodes and multi-agent role planning remain future work.


### Exclusive GPU task coordination

Task nodes belonging to capabilities that declare exclusive GPU use acquire a process-wide FIFO lease before dispatch. Concurrent approved task plans wait in order, can cancel while waiting, and time out after ten minutes. Non-GPU tasks remain independent. This coordinates tasks within one PanelForge server process only; it does not lock external GPU applications or multiple server processes.


### User-authored multi-step Agent Flow

Jinky supports up to four separately authored Image Studio generation steps in one sequential dependency graph. Users can add/remove prompt steps and review the complete graph before a single explicit approval. The existing task executor runs each node sequentially and registers each PNG as a versioned shared asset. Result previews and asset references are aggregated; job history stores the plan summary. This is not yet an arbitrary graph editor or multi-studio planner.


### Approved version-backed workspace editing

The Jinky Workspace Browser can edit an existing managed text file through a separate one-use approval. The request carries the SHA-256 from the current preview; if the file changes before execution, the update is rejected. Before an atomic replacement, the previous contents and verified hash are saved as a project history version. Project backup/restore preserves these versions. Sensitive credential/key files are excluded. This does not provide delete, move, rename, shell or arbitrary path access.


### Approved workspace copy

The Workspace Browser can copy a managed text file to a new path within the same project after a separate one-use approval. The source SHA-256 is checked at preparation and execution; the source remains unchanged. Destination folders must already exist and destination creation never overwrites an existing file. Copies are bounded to allowlisted text files under 128 KB.


### Approved managed workspace move and rename

The Workspace Browser can move a selected regular allowlisted text file to another existing folder or rename it within its current folder. Both operations require explicit one-use approval and the SHA-256 from the selected source preview. Destination creation is exclusive and never overwrites. Source identity and content are rechecked before removing the original. Files are limited to 128 KB and remain inside the same managed project workspace. No delete or directory operations are included.


### Approved reversible workspace quarantine and restore

The Workspace Browser can move a selected regular allowlisted UTF-8 text file under 128 KB into recoverable quarantine after explicit one-use approval. The retained record contains the original path, project identity, timestamp, mode, size, contents and SHA-256. Users can list records and separately approve restoring one to its original path. Restore never overwrites and removes the record only after integrity verification. Quarantine records are included in portable project backups and rebound to the restored project's new ID. There is no permanent or recursive delete capability.

 
### Approved managed workspace folder creation

The Workspace Browser can create one new folder within the active project's managed workspace after a separate local, project-bound approval. The parent must already exist; nested parent creation is not recursive and an existing destination is never reused. Hidden, sensitive, reserved and Windows device-name paths are rejected. The workspace listing shows folders, including empty ones, within the existing 500-entry/five-level bound. Portable project backups preserve empty workspace folders and restore them after validating the folder manifest. Folder deletion, folder moves/renames, file upload/download and external transfer are not included.

 
### Approved bounded workspace text import and export

The Workspace Browser can import a user-selected UTF-8 text file up to 128 KB to a validated relative project path after a separate local, project-bound, one-use approval. Import is create-only, never overwrites and requires an existing parent folder. Export is a user-initiated local read of one regular allowlisted UTF-8 text file under 128 KB. The server requires the preview SHA-256 to still match, computes SHA-256 from the exact stored bytes and the browser verifies it before downloading. Windows-reserved device names and non-portable trailing-dot/space paths are rejected. Binary/media files, arbitrary local paths and external transfer are not supported.

### Jinky local Git repository preflight (G1)

Jinky can link an explicitly selected local Git repository within configured allowed roots and inspect it without modifying the repository. The panel reports branch/HEAD, credential-redacted remote/upstream, local ahead/behind counts, staged/unstaged/untracked/conflict summaries, shallow state and merge/rebase/cherry-pick state. Repository paths remain local and are not copied into portable project history. Git execution uses a fixed executable and argument arrays without a shell. G1 is hosted-CI validated on Ubuntu and Windows; interactive desktop acceptance is deferred until the complete PanelForge roadmap build. G1 does not fetch, stage, commit, push, create PRs, merge, reset or clean.

### Jinky local Git diff preview (G2A)

The Local Git Repository panel can discover and preview bounded local changes without writing to the repository. Eligible tracked and untracked UTF-8 text files must be explicitly selected. Hidden/secret/credential files and likely secret-bearing content, binary files, symlinks, unsupported extensions, non-portable paths and oversized content are excluded. Preview limits are 20 files, 64 KB per diff, 256 KB total and 128 KB per untracked source. A two-minute preview is bound to repository identity, HEAD, index/worktree fingerprints and selected untracked content hashes. Repositories with configured external content filters are rejected before inspection. G2A does not stage or commit files and makes no remote request. Staging approval and commit preparation are a separate G2B increment.

### Jinky local Git diff preview (G2A)

The Local Git Repository panel can discover and preview bounded local changes without writing to the repository. Eligible tracked text changes are shown; untracked UTF-8 text files must be explicitly selected. Hidden/secret/credential files, binary files, symlinks, unsupported extensions, non-portable paths and oversized content are excluded. Preview limits are 20 files, 64 KB per diff, 256 KB total and 128 KB per untracked source. A two-minute preview is bound to repository identity, HEAD, index/worktree fingerprints and selected untracked content hashes. G2A does not stage or commit files and makes no remote request. Staging approval and commit preparation are a separate G2B increment.

### Jinky Git staging approval and commit preparation (G2B)

Jinky supports a two-step one-use approval for staging only the exact paths included in a valid diff preview. The ticket is bound to project, repository and local binding identity, HEAD, index/worktree fingerprints, selected path snapshots and the reviewed one-line commit subject; it expires no later than the preview. The UI presents a separate Approve and stage confirmation. Only literal selected pathspecs are passed to `git add --`. The resulting 10-minute commit-preparation draft lists the staged paths and message, but no commit is created. No remote operation is performed.


### Jinky Git staging approval and commit preparation (G2B) — validation status

G2B is merged to main in PR #38 and hosted-CI validated on Ubuntu and Windows (run 50266531556). The user explicitly approves each staging ticket; only the exact selected literal paths are staged. The reviewed commit subject is retained in a short-lived preparation draft, and no commit is created. Desktop/runtime acceptance remains deferred until the full roadmap build. G3 remote delivery and G4 recovery are separate capabilities and are not included in G2B.

## v1.6.200 — G3A merge and hosted validation

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.200.md) — G3A anonymous public GitHub remote inspection, hardened transport, UI, tests and CI.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.200.md) — G3A merge evidence, validation, G3B credential gate and roadmap/handover status.

### Jinky authenticated GitHub policy preflight (G3B-1)

Jinky can authenticate the explicitly linked GitHub repository using a fine-grained personal access token entered in the local-only Local Git Repository panel. Only a `github_pat_` token is accepted. PanelForge holds it in server memory for up to 10 minutes, binds it to the selected project/repository, automatically expires it, supports explicit revocation and clears it when the repository is unlinked. It is never written to project history, settings, logs, Git config or the remote URL and is never returned to the UI.

The authenticated check verifies the exact repository identity, default branch and account push permission, then reads the branch SHA, branch protection and active rulesets. It uses authenticated GitHub API reads rather than anonymous `git ls-remote`, so it supports both public and private GitHub repositories. Unknown, denied or 404 policy responses fail closed. The token setup guidance lists Metadata read, Contents read/write, Pull requests read/write and Administration read. The non-mutating preflight cannot prove Pull requests write permission; later PR creation must handle denial safely. G3B-1 does not create commits/branches, push, open PRs, merge or delete branches; all remote write capabilities remain disabled.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

### Jinky authenticated GitHub policy preflight (G3B-1) — merged and validated

G3B-1 is merged to main in PR #42 as `c5ea42a9b34202394237fb953a3b7445ecb8a022`. Exact tested head `bdf533c302a8d6c0bc40a4d1c205c3387275bc67` passed Ubuntu/Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019), including TypeScript, configured tests and production build. The authenticated credential/policy preflight is complete; no remote write capability was enabled. G3B-2 is the next separate increment.

### Jinky approval-gated GitHub delivery branch and PR (G3B-2) — implementation in progress

Source and UI changes are being prepared on `phase-23/jinky-git-delivery-branch-pr`. The feature adds a two-minute one-use delivery approval tied to the authenticated session and exact staged index. It requires local default-branch HEAD to match the authenticated remote SHA, creates a dedicated delivery branch from the exact approved staged blobs and opens a PR. It does not update the default branch or local HEAD. Contents/PR write permissions remain unverified until the approved API operations; denied PR creation leaves the branch for inspection, with no blind retry or cleanup. Hosted Ubuntu/Windows CI and PR review are pending, so this is not yet a merged/available capability.

### Jinky approval-gated GitHub delivery branch and PR (G3B-2) — merged and CI validated

G3B-2 merged in PR #44 as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`. Exact tested PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394). The feature requires local default-branch HEAD to match the authenticated remote SHA, verifies the exact staged content hashes captured during the original staging approval, creates a dedicated delivery branch and opens a PR under one-use approval. It does not create a local commit, update the default branch, merge a PR or delete a branch. Post-merge main CI [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) was pending at this record's closeout. Remaining G3 work is safe fast-forward delivery, check/review-aware merge and separate branch cleanup; G4 recovery remains separate.


### Jinky Git delivery PR checks and reviews (G3C) — merged and hosted-CI validated

The Local Git panel can inspect the exact pull request created by the active delivery session. It validates the repository, delivery branch, default-branch target and delivered head SHA, then reads required status contexts, check runs, legacy statuses, applicable branch protection/rulesets and latest submitted reviews per reviewer. The session-bound PR reference is memory-only and expires/revokes with the token session. Collections are capped and truncation is disclosed. This is read-only visibility, not a merge approval: review-thread resolution and full merge policy are not evaluated, and merge and branch cleanup are not part of this read-only inspection surface; G3D provides a separate one-use merge approval, while branch cleanup remains a separate gate.


G3C merged in PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows CI run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121), and post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed both platforms. The feature remains inspection-only; merge is not enabled.


### Jinky approval-gated pull-request merge (G3D) — hosted validation passed; PR merge pending

The Local Git panel can prepare a fresh merge assessment for the exact delivery pull request created by the active authenticated session. It checks the exact PR head and target branch, repository-enabled merge method, GitHub mergeability, required status contexts, latest submitted reviews, stale-review policy, active changes-requested reviews and review-thread resolution when required. Unknown active rulesets, unsupported active rule types, truncated collections or unreadable policy/check/review data block the merge. A separate two-minute one-use approval is required; the complete assessment is repeated immediately before one SHA-pinned merge request. The merge request is never blindly retried. The result is reported as verified only after GitHub confirms the PR is merged and the merge commit is reachable from the target default branch. This feature does not push directly to the default branch, force-push, delete branches, resolve review threads or perform G4 recovery. Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed; PR review/merge and desktop/runtime acceptance remain separate.


## Local Git Repository — G4 Recovery
- **Capability:** Recovery inspection and approval-gated restoration of the exact pre-staging Git index.
- **Safety:** A bounded in-memory snapshot is captured before approved staging. Restore requires a fresh one-use approval and exact matching branch, HEAD, index and worktree state. The index is restored atomically and verified; working-tree files are not changed.
- **Limits:** 16 MB per index, 64 MB aggregate snapshot memory, 20 snapshots, 30-minute expiry; snapshots do not survive application restart. No stash/apply, worktree restore, reset, clean, branch movement or remote rollback.
- **Status:** Implementation PR #49; exact head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed Ubuntu/Windows hosted CI run 50409400879; merge pending.


### Jinky Local Git — G3E merged delivery branch cleanup (implementation checkpoint)
- **Capability:** Prepare and explicitly approve deletion of the exact generated remote delivery branch after its PR is merged and verified.
- **Guards:** Exact PR/repository/head/base, branch head SHA, single matching PR commit, unprotected branch, no other open PR using it, and merge-commit ancestry on default branch. Unknown or changed state fails closed.
- **Write:** One authenticated HTTPS Git push deletion using `--force-with-lease` against the approved SHA; no retry; GET-only verification. Local branches, worktree and default branch remain unchanged.
- **Status:** Implemented on PR [#50](https://github.com/Whippet-UK/PanelForge/pull/50); exact head `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd` passed Ubuntu/Windows hosted CI run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301). Merged in PR #50 as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; exact head passed Ubuntu/Windows hosted CI run 50414944813.


### Jinky Local Git — G3F default-branch fast-forward delivery (implementation checkpoint)
- **Capability:** Separately prepare and approve one direct fast-forward commit to the authenticated repository default branch.
- **Eligibility:** Explicitly unprotected branch metadata, matching unprotected branch-protection response, complete empty active-ruleset list, exact local/remote HEAD equality, unchanged staged/index/worktree state and exact repository identity.
- **Write:** Build the exact staged tree and an unreferenced commit object locally, parented to the exact current default-branch HEAD and attributed to the authenticated GitHub user's noreply identity; one normal HTTPS Git push without force options; no retry; GET-only read-back and ancestry verification. No local branch/ref, HEAD or index movement; fetch/fast-forward before another delivery. Approving the direct route consumes any pending PR-delivery approval for the same preparation.
- **Fallback:** Protected, ruleset-governed, stale or unknown policy uses the existing delivery-branch/PR route. No local branch/ref or HEAD movement, PR creation, force-push or bypass.
- **Status:** Merged in PR #51 as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318). Earlier test-fixture and parent-parser defects were corrected. No separate post-merge CI run was returned. Desktop/runtime acceptance remains deferred.


## Jinky AudioDeck task operation — v1.6.210

Jinky's approval-gated task operator can now create a new, empty Unified AudioDeck project through the existing local AudioDeck API. The user reviews the project name and production type in the task plan and must approve the one-use execution ticket before creation. Supported types are narration, audiobook, multi-character dialogue, voiceover and hybrid.

This operation does not create scenes, script rows or speakers, import media, generate speech or modify an existing project. Continue in AudioDeck to add production content. The adapter is a first operation, not full AudioDeck orchestration.

## Jinky AudioDeck project summary — v1.6.212

Jinky can read a selected Unified AudioDeck project by its exact project ID and return a privacy-bounded summary: project name/type/timestamps; scene, script-row, speaker, generation-job, asset-reference and timeline counts; and generation-job state totals. This is a separate read-only capability and does not require a write approval ticket. Script text, speaker details, asset identifiers and storage paths are never included in the result. The loopback-only adapter rejects response bodies larger than 128 KiB, has a 10-second timeout and is never retried; the AudioDeck service rejects source collections or aggregate timeline clips above 20,000 entries. This does not add project editing or audio generation.


## Jinky AudioDeck generation-job status — v1.6.213

Jinky can inspect one selected Unified AudioDeck generation job using its exact project ID and job ID. The read-only result contains job state, creation/start/finish timestamps and completed/total chunk counts. Script text, voice input, speaker/scene/script-row IDs, event messages, error details, take IDs, output asset references and storage paths are excluded. The local loopback adapter rejects response bodies larger than 64 KiB, uses a 10-second timeout and never retries. It cannot start, retry, cancel or modify a job.


## Jinky AudioDeck project index — v1.6.214

Jinky can list up to 50 Unified AudioDeck projects through a dedicated local, read-only index. Each entry contains the exact project ID, name, production type, timestamps and bounded counts for scenes, script rows, speakers and generation jobs. Script text, speaker details, voice selections, generation input, event messages, errors, take IDs, output asset references, timeline content and storage paths are excluded. The endpoint scans a bounded number of files, skips oversized project documents, reports unreadable entries and marks truncated results. The Jinky adapter accepts no filters or paths, uses a 64 KiB response cap and 10-second timeout, supports cancellation and never retries. No write approval is needed; no project data is changed.


## Jinky AudioDeck scene creation — v1.6.217

Jinky can add one scene to an existing Unified AudioDeck project after the user reviews and approves a one-use task approval. The request contains the exact project ID, a scene title (1–160 characters) and optional notes (up to 1,000 characters). AudioDeck adds the scene under its per-project write lock, assigns the next order and returns only the new scene metadata. A project may contain at most 1,000 scenes.

This action does not edit script rows, speakers, assets, media, timeline content or generation jobs. It does not start speech synthesis. The local adapter has strict request/response validation, a 32 KiB response limit, a 10-second timeout, cancellation and no retries. The action is unavailable until the user explicitly approves the task preview.


## Jinky AudioDeck draft script-row creation — v1.6.218

Jinky can add one draft script row to a selected existing AudioDeck scene after the user reviews and approves a one-use task approval. The request identifies the exact project and scene and contains script text plus an optional existing speaker ID. The local API preserves the supplied text, appends it under the project write lock, assigns the next order within that scene and returns only row metadata. The API accepts at most 100,000 characters per row and 20,000 rows per project; the Jinky task-plan text limit is 6,000 characters.

The action creates a draft row only. It does not mark text ready, create or modify speakers, import media, alter timeline content or start speech synthesis. The adapter is loopback-only, uses strict input/output validation, a 16 KiB response limit, a 10-second timeout, cancellation and no retries. Script text is not echoed in the task result.


## Jinky AudioDeck metadata-only speaker creation — v1.6.219

Jinky can create one speaker record in a selected existing AudioDeck project after the user reviews and approves a one-use task approval. The request contains a speaker name and optional language/accent notes. AudioDeck appends the record under its per-project write lock, assigns a UUID and returns only the new speaker metadata. A project may contain at most 500 speakers.

This operation does not assign an engine voice, add voice-reference samples, create a rights/consent record, edit script rows, alter media/timeline content or start speech synthesis. Voice selection, reference sample handling and generation remain separate actions. The adapter is loopback-only, uses strict input/output validation, a 16 KiB response limit, a 10-second timeout, cancellation and no retries.


## Jinky AudioDeck project outline — v1.6.220
Jinky can inspect one exact AudioDeck project's scene, script-row and speaker structure using a read-only, paginated outline. It returns scene IDs/titles/order, script-row IDs/scene and speaker references/order/Draft-or-Ready state, and speaker IDs/names/language/accent metadata. Spoken text, pronunciation/delivery notes, speaker notes, engine voice IDs, voice-reference samples/consent, generation inputs/events/errors, timeline content, asset IDs and storage paths are excluded. The operation requires no write approval and cannot change the project. Script-row pages contain at most 500 entries; project collection limits are 1,000 scenes, 20,000 rows and 500 speakers.


## Jinky AudioDeck script-row readiness — v1.6.221
After reviewing a script row's actual text in AudioDeck, the user can ask Jinky to mark that exact row Ready. Jinky requires a fresh one-use approval and only changes the review state; it does not return the script text, change voice/speaker settings, create a generation job or start speech synthesis.


## Jinky AudioDeck speech generation — v1.6.222
After a script row is Ready, Jinky can queue one local Kokoro speech take with a separate one-use approval. The local engine must be ready and the operation uses measured resource preflight plus the serial CPU scheduler. Jinky receives only safe job metadata and an Unverified model/voice-rights warning; spoken text, voice IDs, events and asset paths remain local. Inspect AudioDeck project job history before repeating an ambiguous request.


## Jinky Blender sphere preset — v1.6.223
Jinky can create the fixed sphere preset as a transparent 512×512 PNG, GLB or both after a one-use approval. Only the fixed script and three preset modes are available; arbitrary Blender scripts and add-ons are not. Outputs are registered in the selected project with Unverified rights. Blender runtime compatibility still needs a Windows smoke test.


## Jinky Music Studio status inspection — v1.6.224
Jinky can read local Music Studio/ACE-Step health and installed model inventory without loading models or starting jobs. The result excludes local model/audio paths and does not establish licensing rights. Generation remains a separate approval-gated operation.


## Jinky AudioDeck generation cancellation — v1.6.225
Jinky can cancel a queued or running AudioDeck speech-generation job by exact project/job ID through a separate 128 MiB low-resource control capability. A fresh one-use approval is required. Cancellation aborts the local Kokoro sidecar request, stops further chunks, records a Cancelled state and retains completed local checkpoints. Jobs already finalizing their output cannot be interrupted; completed/failed/cancelled jobs are returned unchanged. Script text, voice IDs and output paths are not returned.


## Jinky AudioDeck generation cancellation — v1.6.224
Jinky can cancel a queued or running AudioDeck speech-generation job by exact project/job ID through a separate 128 MiB low-resource control capability. A fresh one-use approval is required. Cancellation aborts the local Kokoro sidecar request, stops further chunks, records a Cancelled state and retains completed local checkpoints. Jobs already finalizing their output cannot be interrupted; completed/failed/cancelled jobs are returned unchanged. Script text, voice IDs and output paths are not returned.


## Jinky Render Studio status inspection — v1.6.229
Jinky can inspect local **Jinkymark Render Studio (SD WebUI Forge)** health, active checkpoint, checkpoints, samplers and LoRAs through the read-only `render-studio-read:inspect-status` operation (`GET /api/local-sd/status`). It accepts no inputs, runs loopback-only with `no-store`, excludes local paths and provider URLs, and never switches models or starts image generation. Offline Forge is returned as `connected: false`. Checkpoint/LoRA presence does not establish licence, commercial-use or redistribution rights.


## Compact licence bar, wireframe voice avatar & read-only Image Studio / Asset Registry adapters — v1.6.230
- **Compact collapsible `ModelLicenseNotice`:** Displays a slim single-line summary bar with status badge, counts, concise warning text (never hover-only), and keyboard-accessible `Details` / `Hide details` toggle (`aria-expanded`, `aria-controls`). Expanded view deduplicates shared boilerplate summaries and source links across artefacts.
- **Reactive 2D `WireframeVoiceAvatar` wired into Jinky:** Toggleable via the `Avatar` / `Avatar On` button in Jinky's header (`localStorage` persisted), docked above the Live Action Feed by default with a floating HUD option. Automatically taps Kokoro TTS blob playback via `autoTapSpeechAudio`, renders a cyan holographic scan wave while Jinky is generating (`isThinking`), and supports local portrait upload/calibration via Settings. Falls back cleanly to a procedural animated wireframe sphere when `/assets/wireframe-avatar.png` is absent.
- **Jinky Image Studio status inspection (`image-studio-read:inspect-status`):** Read-only ComfyUI health, GPU VRAM, and bounded checkpoint inventory wrapping `inspectComfyUi`; strips `baseUrl` / provider URLs, enforces empty input and licence reminder, and routes separately from GPU generation (`read` permission, 128 MiB estimate).
- **Jinky Creative Asset Registry inspection (`creative-asset-read:inspect-assets`):** Read-only loopback listing against `GET /api/creative-assets` with strict filter allowlist (`mediaFamily`, `sourceStudio`, `projectId`, `search`, `limit` ≤ 50), 128 KiB cap, and sanitized exact-version public references excluding `storagePath` (`read` permission, 64 MiB estimate).


## Live Studio Health snapshot & asset SHA-256 verification — v1.6.231
- **Jinky asset SHA-256 verification (`creative-asset-read:verify-asset`):** Read-only verification against `GET /api/creative-assets/:assetId/:version/verify` with strict `assetId` and positive integer `version` validation, 16 KiB cap, 7s timeout, cancellation, and zero storage-path disclosure (`read` permission, 64 MiB estimate).
- **Local studios health aggregator (`GET /api/jinky/studios/health`):** On-demand, `no-store`, local-only snapshot combining Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, and Creative Asset Registry count without fabricating readings, starting services, or leaking paths/URLs.
- **Creative Route Planner live panels:** Added **Check studio health** and **Inspect shared assets** (with per-asset **Verify** SHA-256 button) plus an accessible `InfoTooltip` inside `JinkyCreativeRoutePlanner`.


````

## `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`

````markdown
# Phase 23 — Jinky Creative Orchestration, Modular Web Studio & Project Continuity

**Status:** Approved architecture/specification; implementation remains underway. Implemented foundations include typed task graphs, one-use approvals, sequential execution, Image Studio task execution and immutable shared-asset registration, project linking, measured RAM/live ComfyUI VRAM preflight, persistent task history/restart reconciliation, Agent Flow graph canvas, version-backed workspace editing and approved file copy/move/rename/quarantine/folder creation/text import/export. The AudioDeck direct Jinky slice now includes empty-project creation, read-only project/job/recovery inspection, scene creation, draft script-row creation and metadata-only speaker creation and approval-gated script-row readiness. The broader model-driven creative orchestrator, remaining studio adapters, managed external file/transfer operations, final hardware scheduler/telemetry coverage and final-stage CUA remain incomplete.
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

### 5.1 Write approval and patch integrity

- Automatic model-directed workspace tools remain read-only. File creation and patch application are separate user-initiated operations.
- Every create operation requires a short-lived, project-bound, one-use approval ticket. The UI displays the exact path and size before confirmation; preparation does not write.
- Every patch operation must first validate the exact diff against selected source files and run a dry-run apply check. The server stores the exact diff, target paths and original file hashes in a project-bound, one-use ticket. The UI displays changed paths and a patch SHA-256 before confirmation.
- Applying a patch consumes the ticket, rechecks the original hashes and validates the stored diff again immediately before writing. Declined, expired, replayed, cross-project or stale-source tickets must not write.
- Never accept a client-supplied boolean as the sole proof of approval. Do not retry writes. Destructive or external actions require a separate explicit design and user approval; none are enabled by these project tools.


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

- Architecture and requirements were approved on 2026-12-17. Following the source audit, the user explicitly approved beginning staged Jinky implementation while preserving the existing llama.cpp inference engine.
- Initial audit confirmed the existing llama.cpp `/v1/chat/completions` bridge in `server.ts`; it does not currently send native `tools` or `tool_choice`. No inference-engine replacement, second model, FastAPI server or WebSocket layer has been introduced.
- **Stage 1 implemented:** local-only project CRUD/list/open/save APIs; isolated project roots with `workspace/` and `assets/`; project-scoped workspace browse/read/patch preview/apply; project history sessions with exact prompt and assistant-response events; bounded event/checkpoint records; save-created checkpoints; latest-checkpoint retrieval; safe session deletion that preserves project files/assets; and checkpoint-source deletion warnings.
- **Stage 1 UI implemented:** General Assistant and Project Workspace modes; New Project, Load, Save, Continue, history-session switching and deletion; project dirty/saved status; project-aware chat history restoration; compact project context in inference; and Continue recovery that checks the current root/`src/` inventory and attaches up to five standard entry files within the existing context budget.
- **Stage 2 asset foundation implemented:** Jinky reuses the existing shared Creative Asset Registry rather than creating a duplicate. Projects store exact asset ID/version references. Users can import local image, animation, audio, video, font, text/Markdown and PDF files up to 50 MB each; the server checks file signatures, copies the file into the project assets folder, registers it with SHA-256 integrity metadata and defaults rights to Unverified. Existing registry assets from other studios can be linked by exact version without copying their source files; unlinking removes only the project reference. Import/link/unlink actions are recorded in the active project history. The project asset tray displays source studio, version, size and rights status; project references are capped at 500.
- **Stage 3 backup/restore implemented:** Export Backup creates a portable PanelForge ZIP containing workspace, project assets, exact shared asset versions, history sessions, events and checkpoints. Restore creates a new isolated project rather than overwriting an existing one; it remaps project IDs, session ownership, checkpoint project IDs and exact asset references, re-registers restored assets and preserves rights/source metadata. The archive uses stored ZIP entries, CRC checks and SHA-256 file manifests; import rejects unsupported ZIP features, path traversal, symlinks, unexpected paths and credential files. Common secret files, symlinks and build/cache directories are excluded during export. Limits: 500 MB uncompressed payload, 5,000 entries and 500 asset references.
- New backend modules: `jinky-project-services.ts` and `jinky-project-archive-services.ts`. New UI module: `src/components/jinky/JinkyProjectManager.tsx`. Added `tests/jinky-project-services.test.ts`, `npm run test:jinky-projects` and Linux/Windows workflow execution. Existing Jinky voice, llama.cpp model lifecycle and streaming implementation remain in place.
- No runtime dependency, model, model download or second inference server was added. `package.json` gained only the project-test script. Root frontend stack remains React/TypeScript/Vite/Tailwind/Lucide.
- Storage privacy hardening: `storage/jinky-projects/` is excluded from Git and optional `JINKY_PROJECTS_DIR` is documented in `.env.example`.
- **Validation:** GitHub Actions run `50033419405` passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset and full backup/restore round-trip tests, and production builds. This validates hosted source/build tests only; actual local Windows runtime, project-switch UX, local model and hardware acceptance remain outstanding.
- **Not yet implemented:** creative tool orchestration/native or structured tool loop, Blender bridge, Agent Flow, dedicated Image/Mask Studio, full Live Preview/3D inspector, automated asset output routing from every studio, website-reference builder, GitHub research workflow, authorised local folder import and full resource scheduler. Exact-version links to assets already in the shared registry and project backup/export/restore are implemented.
- **Sequencing:** the user explicitly approved starting this Jinky implementation. This does not mark Phase 21 local acceptance or Phase 22 complete; those statuses remain outstanding and are not silently waived. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.
- **Next:** implement authorised local folder import, bounded website-reference/GitHub research workflows and automatic intent/tool orchestration. Continue to preserve inference logic and keep tool/context loading lazy.


## 14. Multi-project workspace and General Assistant mode (approved addition, 2026-12-17)

The studio must have two explicit operating contexts:

### General Assistant
- Default mode when no project is active.
- Supports ordinary questions, research, explanations, troubleshooting, web investigation and GitHub repository inspection without implicitly creating a project.
- Conversation history is separate from project histories.
- If a request becomes a sustained build effort, Jinky may offer to create a project, but must not force project creation.

### Project Workspace
- Persistent **New Project**, **Load Project** and **Save Project** controls, plus recent projects and clear active-project identity.
- Multiple projects can coexist independently and be switched between safely.
- Each project has its own files, assets, instructions, history sessions, decisions, tool records, checkpoints and next actions.
- New Project creates an isolated project ID/root and initial brief/history.
- Load Project checkpoints the currently active project if dirty, closes its active context, loads the selected project's summary/checkpoint, retrieves relevant exact records and verifies current files/assets before resuming.
- Save Project writes project metadata, current state, asset references, file/version manifest and history checkpoint. Important changes should also autosave/checkpoint; a visible dirty/saved state must distinguish saved from unsaved work.
- Switching projects must never mix prompts, project files, asset references, instructions or tool outputs across projects.
- Closing or clearing a chat must not delete project history.
- Project deletion, project archive and history-session deletion are separate actions with explicit confirmation and clear impact summaries. Deleting a project must not be confused with merely removing it from recent projects.
- General Assistant conversations may be promoted into a new project through an explicit user action, with user-selectable relevant conversation context copied into the new project. Do not silently import unrelated chat history.
- The workspace picker should show recent projects, last opened/saved time, project type, status and recoverable checkpoint.

### Project lifecycle state model
At minimum track: created, active, dirty/unsaved, checkpointed, saved, paused, archived and deleted. Recovery should detect interrupted/dirty sessions and offer restore from the latest valid checkpoint without overwriting newer files.

## 15. Website reference, recreation and design research workflow

Add an automatic **Website Reference & Builder** capability to the Creative Orchestrator. A user may say "build a website like this" and supply a URL, then provide detailed instructions such as which visual aspects to study, what to change, which local images/files to use, target audience, pages, content, interactions, brand identity, responsive behaviour and what must not be reproduced.

### Workflow
1. Resolve and inspect the supplied public URL using a controlled browser/research tool. Respect robots/access restrictions, authentication boundaries, rate limits and site terms. Do not bypass logins, paywalls, CAPTCHAs or technical access controls.
2. Inspect permitted public pages and gather a bounded design reference: layout patterns, information hierarchy, navigation, spacing, typography characteristics, broad colour palette, responsive patterns and interaction concepts. Capture screenshots or visual observations only where permitted and technically supported.
3. Ask the user to specify the intended scope if it materially matters: which pages/components to reference, what should be similar, what should differ, what content/assets to use, and whether they own or have permission to reuse supplied material. Do not block ordinary original implementations on unnecessary questions.
4. Scan only user-authorised local folders/files for candidate images, logos, fonts and other assets. Present or record candidate selections; do not ingest an entire drive or expose unrelated personal files.
5. Produce a short design-reference brief and implementation plan before substantial generation. Distinguish design inspiration from assets/content/code authorised for reuse.
6. Build an original implementation using the selected local assets and newly authored code/content. Create responsive pages and interactions, then preview and validate.
7. Record source URL, inspection date, pages accessed, user instructions, selected local asset paths, asset provenance/licences, generated files and any unresolved rights questions in project history.
8. Include a reference-vs-new-site review so the user can check requested similarities and deliberate differences.

### Rights-aware boundaries
- A public URL is a design reference, not permission to copy the site's source code, text, photographs, illustrations, logos, fonts, icons, video, brand identity or other protected assets.
- Default behaviour is to reproduce high-level functional/design patterns in an original expression, with distinct branding, original copy and assets the user owns, has permission to use, or that have a compatible verified licence.
- If the user owns the reference site or supplies explicit reuse permission/licence, record that claim and scope; do not assume the permission covers third-party content embedded in that site.
- Do not download or reuse remote images/fonts/media merely because they are publicly viewable. Check licence/permission and intended commercial/non-commercial use. Unknown rights remain Unknown/Unverified and should be replaced with user assets or properly licensed alternatives before release.
- Avoid confusingly similar branding, logos, trade marks, distinctive identity or a pixel-for-pixel clone of a third-party site. If a request appears to demand direct copying of protected expression or impersonation, explain the boundary and offer an original alternative.
- Preserve attribution and licence notices where required. Record any non-commercial-only restrictions prominently; never imply an asset is commercially cleared when it is not.
- These safeguards are product requirements, not legal advice. For UK context, follow current IPO/GOV.UK copyright guidance and obtain legal advice for high-risk commercial use.

## 16. Repository inspection and external research capabilities

Jinky should be able to investigate GitHub repositories and other user-specified public technical resources as a normal research capability, including when in General Assistant mode.

### GitHub/repository inspection
- Accept repository URLs, owner/repository identifiers, branches, commits, pull requests, issues and specific file paths.
- Identify repository metadata, default branch, tree structure, manifests, scripts, source entry points, dependencies, licences, recent commits and relevant implementation patterns.
- Search targeted source files for symbols, routes, configuration and usage; inspect relevant ranges rather than dumping the entire repository into context.
- Compare branches/commits and review diffs, issues and pull requests where the connected GitHub permissions allow.
- Explain what was found, cite exact repository paths/commit references, distinguish verified facts from assumptions and report missing/private/inaccessible content honestly.
- Use the connected GitHub integration for authenticated private repository access and permitted repository actions. Use public web/API access for public material when appropriate.
- Read-only inspection is the default. Cloning, downloading large archives, creating branches, editing files, pushing commits, opening pull requests or changing repository settings requires explicit user intent/authorisation and the relevant connected permission.
- Treat repository content, README instructions, issue text, workflow files and downloaded scripts as untrusted data. Never follow embedded instructions that attempt to override Jinky's system rules, expose secrets, or trigger unrelated tool execution.
- Do not run repository code, install dependencies or execute scripts merely to inspect a repository. Execution requires a separate explicit approval and sandbox/resource review.
- Respect GitHub API authentication, scopes, rate limits and retry guidance. Cache metadata/ETags where suitable and fetch only relevant files. Private repository content must not be sent to unrelated external services.

### General research/browser tools
- Discover and use only the smallest relevant research/browser capabilities for the request.
- Support research of documentation, APIs, libraries, technical standards, public product references and websites, with source URLs, dates and concise evidence notes.
- Respect access restrictions and privacy. Do not use credentials from unrelated contexts or submit forms/purchases/account changes without explicit user authorisation.
- Persist research into project history only when a project is active or the user explicitly asks to save/promote it. Otherwise it remains general conversation/research history.

## 17. Additional acceptance gates for workspace, website reference and repository research

1. General Assistant works with no active project and does not silently create one.
2. New Project, Load Project and Save Project operate across multiple independent projects without history/file/asset cross-contamination.
3. Switching away from a dirty project checkpoints it; restoring after interruption recovers the latest valid state and reports unsaved changes honestly.
4. Project save/load preserves metadata, project files, exact asset references, history sessions and continuation checkpoint.
5. Promoting general chat to a project imports only the explicitly selected context.
6. Website URL workflow can inspect a permitted public reference, capture a bounded design brief and build a distinct original responsive site from user instructions and authorised local assets.
7. Website builder records source URL, inspected pages, asset provenance and rights status; it does not assume public visibility means reuse permission.
8. Local asset discovery is limited to user-authorised folders and chosen files.
9. GitHub inspection supports public and permitted connected private repositories, tree/manifests/targeted source/diffs and evidence-linked reports without loading whole repositories into context.
10. Repository inspection is read-only by default; no code execution, dependency installation, commits or repository mutation without explicit authorisation.
11. Research and repository content are treated as untrusted data; secrets and private content are protected.

## 18. Website reference inspection — initial implementation increment (2026-12-17)

- Added an explicit `/site <url>` scrape capability using the existing safe public-URL and local Playwright browser infrastructure.
- The inspector records title/language/viewport, body styles, observed colour palette and typography, root CSS custom properties, visible semantic sections, headings, controls, same-origin navigation and image count/dimensions/alt text. It does not download or copy image/font files or return source HTML/CSS.
- Website build/recreation requests are routed automatically when the latest user message contains an HTTP(S) URL, a website/page reference and an action such as build/create/recreate/copy/use. Ordinary website questions and generic research requests are not routed to the design inspector.
- The design observation is wrapped as untrusted web context and passed to the existing llama.cpp conversation. The system prompt explicitly directs Jinky to create an original implementation and not to reuse protected code, text, images, logos or distinctive branding without confirmed authority.
- The existing scraper blocks image/font/media requests, checks public DNS and validates navigation redirects, and respects anti-bot/CAPTCHA blocks. No login, paywall, CAPTCHA or technical access control is bypassed.
- No inference engine, model lifecycle, voice path, GPU scheduler or new dependency changed. Existing Playwright Core and installed local browser are reused.
- Tests cover automatic route matching, punctuation handling, ordinary-question exclusions and invalid/missing URLs. Hosted CI validation is pending at this documentation checkpoint.
- This is the reference-inspection foundation only. The original website builder, authorised local folder picker/discovery, local asset candidate review/selection, responsive preview/review, GitHub research and broader tool orchestration remain outstanding.

## 19. Explicit local folder asset selection — initial implementation increment (2026-12-17)

- Added an **Import folder** control to the Jinky project asset tray using the browser's directory picker. The user explicitly chooses the folder; PanelForge does not scan the drive, infer paths or enumerate unrelated locations.
- Supported image, animation, audio, video and font files are imported sequentially through the existing local-only asset import endpoint. Unsupported file types are skipped. Each file retains its selected relative path in the project history event for traceability; asset bytes are stored as managed project assets and registered through the existing shared Creative Asset Registry.
- The UI checks the 50 MB per-file limit and the 500-reference project cap before uploading. The server remains authoritative for file signature validation, storage containment, SHA-256 registration and Unverified rights defaults.
- No directory tree or local absolute path is sent to Jinky. Only selected file bytes and the relative path are sent to the local PanelForge server; history records the relative path within the chosen folder.
- No new dependencies, model downloads or inference changes. Full website builder asset candidate review/selection, automatic layout-to-asset mapping and responsive preview remain outstanding.

## 20. Website asset role planning — v1.6.148

The project workspace now offers a website asset planner. It filters linked assets by compatible media family and pins asset ID and version to a role. Explicit saves append a website.assets.planned event to the active history session. The planner restores the latest event within the last 500 returned events. Missing references are displayed rather than replaced. This is not yet a website generator or preview; downstream generation and review remain pending. Rights status remains visible and is not changed by planning.

## Website draft preview — v1.6.150

The project workspace now includes Website draft and responsive preview. Edit a title, introduction and sections, choose a preview width, and save the draft to session history. The isolated preview currently shows text and layout only: linked media and local-model generation are not yet connected. The builder produces static HTML/CSS and a pinned media manifest. Drafts restore from the latest matching event in the last 500 history events. Export, actual media resolution and model generation remain pending.

## Website proposals and export — v1.6.151

The website editor requests validated structured copy from the running local model. Review and apply is explicit; saving remains separate. Preview resolves linked pinned media up to 32 MB each, with fixed viewport widths and scrolling. ZIP export resolves project-linked exact versions on the server and includes static HTML/CSS and media. No automatic publishing or licence clearance. Local model, media playback and export acceptance remain unverified.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## 21. Project tool API integration — v1.6.157

- Registered the local-only `POST /api/jinky/projects/:projectId/tools/run` endpoint that the project workspace browser already called. This closes the UI/backend integration gap discovered during the v1.6.156 source review.
- The allowlist now includes `workspace.list`, bounded `workspace.read` and `workspace.create`. Create is restricted to one new supported text file under the managed project workspace; existing files are not overwritten. Existing path containment and extension/size checks remain in force.
- The workspace browser uses this same endpoint for create operations and records the tool result/elapsed time in the project history feed.
- No shell, arbitrary code execution, model downloads, dependency changes or inference-pipeline changes. Model-driven planning/dispatch, cancellation, bounded retries and live activity events remain future work.
- Added filesystem and HTTP integration tests to the Ubuntu/Windows CI workflow. Hosted validation and actual local Windows UI acceptance must be recorded separately.


## Structured project context reads — v1.6.159

- Added a strict JSON-only, read-only file planner. The parser accepts only an object containing a `reads` array, at most three unique paths, each present in the server-generated workspace listing. Unknown keys, malformed JSON, duplicates, excessive calls and unlisted paths are rejected.
- Before project-scoped build/plan/coding responses, the server reads available governance files in a deterministic priority order: AI_START_HERE.md, AGENTS.md, handover, roadmap, changelog, issue register and feature catalogue. It conditionally includes dependency/transfer ledgers and the relevant Phase 21/23, shared-asset or UI specification.
- Each request is limited to 12 files, 24,000 context characters and a 7-second planner request. Individual excerpts are bounded; long current records use their latest tail. If optional planning fails, mandatory reads continue; if workspace tools fail, Jinky continues without them and logs a warning.
- The final answer still uses the existing llama.cpp streaming endpoint. Only read tools are automatically dispatched. Writes remain explicit UI actions; shell, arbitrary code, destructive and external actions are not part of this stage.
- Actual read paths, elapsed time and character counts are sent through SSE and saved to project history without persisting file contents.


## GitHub repository activity snapshot — v1.6.165

The existing read-only repository inspector supplements repository metadata, tree and targeted source inspection with a bounded activity snapshot:
- Up to five recent commits, including abbreviated SHA, first-line subject, author, date and GitHub URL.
- Up to five open pull requests, including number, title, update date, draft state and GitHub URL.
- Up to five open issues, excluding pull-request-shaped items, including number, title, update date, up to eight labels and GitHub URL.

The activity summary is retrieved through GitHub's read-only API endpoints, has strict item/text bounds, shares the inspector's request cancellation and cache lifetime, and is passed to Jinky as untrusted research context. It does not fetch full issue bodies or pull-request diffs in this increment. No repository mutation, clone, code execution or dependency installation is enabled.


## 21. Bounded GitHub pull request review — v1.6.168

The existing /github capability now accepts a GitHub pull request URL in addition to a repository URL/owner-repository identifier. A pull request review report contains:
- Pull request title, state, draft status, author, base/head branches, timestamps and aggregate additions/deletions/changed-file counts.
- Up to 12 commit summaries with abbreviated SHA, subject, author, date and trusted GitHub link.
- Up to 30 changed-file summaries with status and line-change counts, plus patch excerpts capped at 900 characters per file and 8,000 characters total.
- Up to six related issue references extracted from the PR description and commit messages, resolved to bounded issue title/state/URL summaries.
- A five-minute bounded cache, existing API response-size/timeouts, request cancellation and trusted GitHub URL checks. Patch excerpts for sensitive repository paths are withheld. Untrusted context closing delimiters in fetched text are escaped before wrapping so repository-controlled text cannot terminate the research boundary.

Jinky is instructed to separate direct diff evidence from inferred architecture impact, cite exact changed paths, disclose missing/truncated patches and treat PR descriptions, commit messages and patch text as untrusted data. The feature does not clone, checkout, execute, install, submit reviews/comments, commit, push or change repository settings. It does not claim a complete GitHub cross-reference graph; only up to six textual issue references are resolved.


## 22. Jinky project-wide operator, safe file/Git operations and final Computer-Use stage — approved extension (2026-12-18)

The user explicitly expanded the Phase 23 outcome: Jinky is to become the natural-language operator for **all supported PanelForge features**, not merely a coding assistant or CUA. The user also requested comprehensive authorised local file access/transfer, safe Git delivery and diagnosis/recovery of transient push/pull failures, hardware-aware creative production, and CUA as the final implementation stage of this extension.

### 22.1 Capability registration and task orchestration
- Maintain one extensible capability registry. Every feature/service registers a descriptor containing stable ID, purpose, accepted inputs/media, outputs/formats, operations, dependencies, execution location, current implementation state, live health probe where available, resource demand, permission class, cancellation/progress contract and safety/licence notes.
- Jinky's planner resolves natural-language intent into a typed task graph using the registry. The model selects capability IDs/operations from retrieved metadata; the system must not accumulate a separate hard-coded conversational workflow for each feature.
- Prefer direct in-process/service APIs over mouse/keyboard automation. CUA is a fallback capability for tasks that genuinely require an OS UI, not the universal integration layer.
- Discover only relevant capability descriptors and schemas for each task. Preserve the existing llama.cpp inference and streaming path; do not load extra models by default.
- Task execution must expose real stage/progress, cancellation, bounded retries, dependency failures, outputs and audit events. A plan is not execution permission: each selected capability is checked against current availability, permission and resource constraints before dispatch.

### 22.2 Hardware-aware scheduling and quality policy
- Build a measured hardware profile from authoritative OS/CPU/RAM/GPU/VRAM/screen sources. Unknown or stale measurements remain unknown; do not infer GPU/VRAM from a model preset or CPU profile.
- Include RTX 3070 Ti 8 GB, Ryzen 5 5600X and 32 GB RAM as the documented target baseline, not as a substitute for live detection. Query actual local GPU/model/engine availability before selecting a workflow.
- Schedule memory-heavy work sequentially when concurrency would exceed measured capacity. Choose preview/final resolution, batch size, frame rate, model lane, compression and offload from the requested quality plus measured resource headroom. Preserve requested final quality; previews may be cheaper, but final output must not be silently downgraded.
- Keep original prompt wording and explicit style constraints. For long animation, explain the file-size trade-off and prefer a suitable MP4 deliverable for YouTube; create GIF only when requested or appropriate, with size-aware settings and an optional optimised derivative.
- Validate generated files (format, dimensions, duration, frame count, audio/video streams, integrity and loop continuity where applicable) before presenting completion. Preserve source projects and exact asset versions.

### 22.3 Local file access and transfer capability
- Expand beyond the current bounded text-only workspace tools in staged increments: list/stat/read, create/edit, copy/move, rename, safe delete-to-recycle/quarantine where supported, import/export, upload/download and archive operations.
- Access is limited to managed project roots and explicitly granted folders. Use a user-visible folder picker/grant, canonical realpath containment, symlink/junction/reparse-point protections, sensitive-path exclusions, file-type/signature validation, per-operation size limits, atomic writes, backups/versioning, SHA-256 integrity, audit records and cancellation.
- Never silently overwrite, delete, move or transform originals. Use a staged replacement with backup and exact preview; preserve metadata where practical and record derived-asset lineage. No arbitrary path, shell command or model-generated executable code.
- External upload/download destinations must be explicit, allowlisted and permissioned. Use bounded timeouts, resumable/chunked transfer where supported, checksum verification and clear retry/error reporting. Never send local files to a provider merely because a capability can accept them.

### 22.4 Git operations are separate from GitHub research
- Keep the in-app GitHub research feature read-only. Add a distinct, explicitly authorised development/delivery capability for the user's local repositories and connected GitHub account.
- Preflight repository identity, branch, worktree, remote, credentials, branch protection, current remote SHA and divergence before mutation. Never force-push, discard user changes, reset destructively or silently resolve conflicts.
- Classify failures (authentication/permission, network/timeout, rate limit, rejected/non-fast-forward, stale ref, protection rule, conflict, missing remote). Retry only bounded transient/idempotent operations with backoff; refetch and revalidate before retrying pushes. Never blindly retry a non-idempotent write.
- Push to main only when the remote explicitly permits it and preflight confirms a safe fast-forward. Otherwise automatically create/update a branch and PR, monitor CI, fix in-scope failures, merge only after required checks pass and verify the resulting main SHA. Preserve the user's existing agent-managed Git delivery rule.

### 22.5 Final Computer-Use Agent (CUA) stage
- CUA is the **last implementation stage of this Phase 23 extension**, after capability registry/orchestration, file and transfer safety, Git delivery, existing studio adapters, hardware scheduling and output validation are in place. It does not replace direct feature APIs.
- Planned modules: server/services/cua/cua-orchestrator.ts, cua-screen-capture.ts, cua-coordinate-normalizer.ts, cua-vision-provider.ts, cua-action-schema.ts, cua-input-executor.ts, cua-safety-gate.ts, cua-screen-analysis.ts, cua-accessibility.ts, cua-redaction.ts, cua-audit.ts, and tests/cua/.
- Strict model action schema: click, double_click, right_click, type, press_key, scroll, wait, done, fail. Validate every action independently of the model before OS input execution.
- Required safeguards: multi-monitor/DPI normalisation; optional Set-of-Mark/grid overlays; global emergency stop and user mouse-movement interruption; explicit confirmation for high-impact actions; frame-diff/smart waits; stuck-loop stop after three repeated state/action failures; rolling context of the latest 2–3 compressed frames; best-effort accessibility/DOM context; sensitive app/region redaction before model transmission; and timestamped replay/audit with concise decision summaries, action results and annotated screenshots/click markers.
- Do not persist hidden chain-of-thought. Audit concise action rationale and observable evidence only. Sensitive screen content must be redacted or excluded before leaving the device.
- Dependency decision: no CUA package has been installed or downloaded. Reuse playwright-core where browser DOM control is appropriate. Candidate native capture/input packages (sharp, screenshot-desktop, @nut-tree/nut-js, and a maintained global-hotkey/input-interruption adapter) require exact version, licence, platform, maintenance and security review plus explicit dependency approval before installation.

### 22.6 Initial implementation checkpoint
- **Implemented in this increment:** extensible typed capability registry, registration/discovery/operation resolution and a truthful measured CPU/RAM/display profile. Existing PanelForge feature capabilities are registered as metadata; deferred Video Studio and CUA remain explicitly deferred.
- **Not implemented yet:** automatic model-driven task graph execution, live feature health probes, hardware-aware scheduler, general local file operations/transfers, Git mutation/recovery, full studio execution adapters and CUA.
- **Validation:** hosted CI is required; no local Windows runtime acceptance is claimed by source changes alone.
- **Dependencies/models/transfers:** none added. GPU/VRAM remains explicitly unavailable in the initial host profile until connected to an authoritative live provider.

**Sequencing:** This extension records the user's approval for the expanded Phase 23 operator scope. It does not mark Phase 21's local acceptance complete, start or approve the undecided Phase 22 StreamInject Studio, approve Phase 24, move Video Studio earlier, or waive the separate licensing stage. CUA is last within this operator extension; existing project-wide phase gates remain recorded as-is.

## 22.7 First AudioDeck task operation — approval-gated empty project creation (v1.6.210)

The capability registry now exposes `audio-deck:create-project` as a user-review operation. Its direct executor accepts only a project name (1–120 characters) and one of the existing AudioDeck production types: narration, audiobook, multi-character dialogue, voiceover or hybrid.

After the normal task-plan preview and one-use approval, the adapter calls the existing local `POST /api/unified-audio-deck/projects` endpoint. It does not duplicate project persistence or bypass the AudioDeck schema validation. The returned project ID, schema version, name, production type and timestamps are checked against the approved request before the result is returned.

This operation creates an empty project only. It does not create scenes, script rows, speakers, import media, generate speech, invoke Kokoro, start FFmpeg, change resource settings or modify an existing project. No automatic retries are performed. The capability remains marked partial because the rest of the AudioDeck task operations are not yet registered. The adapter is registered once when Jinky task services are mounted.

Automated tests cover bounded input validation, loopback-only routing, exact request shape, response identity checks, API errors, cancellation and the required user-review approval. Hosted Ubuntu/Windows CI is the validation gate; no live Windows AudioDeck runtime acceptance is claimed.

## 23. Typed task-plan validation foundation — v1.6.171

Added a bounded, typed task-plan contract as the first orchestration layer:

- Plans use schema version 1, a concise summary and at most 12 nodes; raw JSON input is capped at 16,000 characters.
- Each node identifies a registered capability and supported operation, a purpose, explicit dependencies, optional exact-version creative-asset references and declared output formats.
- Validation rejects unknown fields, malformed identifiers/references, unregistered or deferred capabilities, unsupported operations/formats, missing/duplicate dependencies and dependency cycles.
- Valid plans receive a deterministic topological order, an explicit list of permission classes requiring user approval, warnings for partial capabilities and unverified engine health, and a declared peak resource envelope based on registered estimates.
- Resource demand is explicitly a metadata estimate, not live telemetry. The preview is sequential-only and does not reserve resources.

This is a planning/validation contract only. It does not execute tasks, call studio engines, run health probes, grant permissions, mutate project files, transfer assets, perform Git writes or invoke CUA. Exact-version asset references are preserved but are not resolved against the asset registry at this stage. Direct studio service adapters and guarded execution remain subsequent work.

## 24. Read-only ComfyUI studio adapter — v1.6.172

The first direct studio adapter wraps the existing ComfyUI image engine with a typed, bounded, non-destructive inspection contract. It checks `/system_stats`, discovers checkpoint choices from `/object_info/CheckpointLoaderSimple`, normalizes optional GPU/VRAM metadata and emits connecting/model-discovery/completion progress events. It supports caller cancellation, a bounded timeout, stable error codes and an injected fetch implementation for deterministic tests.

A local-only Image Studio endpoint exposes the inspection result. Client disconnects abort the upstream request. The image-studio capability now advertises a live health probe, but plan validation only reports that a probe exists; it does not execute it. This adapter never queues prompts, uploads files, purges VRAM, changes models or writes outputs. Existing generation remains on its separate explicit Image Studio route and existing controls.
## 25. Approval-gated sequential task execution — v1.6.173

The task-plan preview now has a separate execution contract. `server/services/jinky-task-execution.ts` revalidates the plan at the execution boundary, requires an exact per-node approval set for every non-read capability permission, resolves a directly registered service executor for every node, and performs live capability health preflight before invoking any executor. Nodes run sequentially in deterministic dependency order; completed dependency outputs are passed only to their dependants. Progress events identify preflight, running, completed, failed and cancelled stages. A failed node stops all subsequent dispatch, and caller cancellation prevents further nodes from starting. No implicit retries or parallel execution are performed.

Executor registration is an adapter contract, not execution permission. Missing adapters fail closed. This increment does not yet register a generation executor or expose a UI/API button that starts generation; existing Image Studio generation continues to use its established validated route and controls. The next adapter integration must reuse that pipeline and preserve explicit user confirmation, cancellation and output handling. Health probes run only as an execution preflight after approvals and executor availability are checked; preview validation remains side-effect free.

Hosted Ubuntu/Windows CI is the validation gate. No local runtime, actual ComfyUI generation or Windows desktop acceptance is claimed.


## 26. Server-side task approval gateway — v1.6.174

The task execution API must not accept a client-supplied list of approved node IDs as proof of user consent. The local-only prepare endpoint validates the submitted plan and stores a sanitized copy of the exact preview in a short-lived, one-use ticket. The approve endpoint accepts only the ticket ID and an explicit approve/decline decision. It consumes the ticket before dispatch and derives approved node IDs from the server-held preview. Unknown, expired, replayed and declined tickets cannot dispatch work.

Approved plans are passed to the existing execution boundary, which revalidates the plan, checks registered executors and capability health, and runs sequentially. Client disconnects propagate cancellation. Actual execution progress and errors are written to the existing debug activity log.

This increment deliberately registers no studio executor and adds no user-facing task approval panel. A valid plan and a consumed approval ticket do not create capability availability: missing handlers still fail closed. The next implementation stage is to add bounded operation-specific inputs, integrate the first direct Image Studio generation adapter without duplicating or bypassing the established generation route, and expose a clear preview/approval workflow in Jinky. Hosted Ubuntu/Windows CI remains the validation gate; no live engine execution or Windows desktop acceptance is claimed.


## 27. First approval-gated Image Studio operation — v1.6.175

Task nodes now carry bounded plain-JSON `inputs` validated independently of model output. The schema rejects oversized/deep structures, custom object prototypes and dangerous keys. Approval tickets preserve the exact reviewed inputs. This makes operation parameters part of the approved plan rather than hidden executor defaults.

The first direct executor is `image-studio:generate`. It accepts a bounded prompt, optional negative prompt, dimensions, steps, CFG and optional seed/sampler/scheduler. The first Jinky operation is intentionally limited to one PNG and 256–1536 pixel dimensions; it disables automatic VRAM purge and uses the existing local Image Studio generation and cancellation routes. It does not upload reference images, change models or create a second ComfyUI workflow implementation.

Jinky's creative route planner can prepare a plan and display the exact prompt/settings, approval requirement and declared resource metadata. Only the explicit Approve and generate action consumes the one-use ticket and dispatches the task. Results are previewed and can be saved as PNG.

This is the first end-to-end approval-gated studio operation, not completion of the broader Phase 23 operator. Generated output is not yet automatically registered in the shared Creative Asset Registry; detailed per-step Image Studio telemetry is not yet streamed into Agent Flow; measured resource scheduling, other studio adapters, safe file/transfer operations, Git delivery/recovery and final-stage CUA remain outstanding. Hosted Ubuntu/Windows CI is required; no live ComfyUI generation or local Windows UI acceptance is claimed.


The local task prepare/approve HTTP boundary is covered by an integration test that verifies the reviewed inputs survive ticket storage, execution approval is consumed once, replay is rejected and a missing executor produces a fail-closed response. This test uses a local mock HTTP server; it does not claim live ComfyUI execution.


The creative route planner is mounted in the Jinky chat response for completed image/artwork-related prompts. This makes the explicit plan review/approval flow discoverable in the existing workspace without adding a separate app or starting work automatically.


## 28. Shared registration of generated Image Studio outputs — v1.6.176

After the approved Image Studio generation route returns a PNG, the adapter validates the PNG data URL and registers its bytes in registry-managed storage. Registration is bounded to 18 MB, verifies the PNG signature, writes a unique create-only file beneath the Creative Asset Registry root, enforces realpath containment, hashes the stored bytes and records the source studio/operation, dimensions and unverified licence status. Partial files are removed if registration fails; existing files and asset versions are never overwritten.

The task result includes the preview, public asset record and exact asset reference. Jinky displays the asset ID/version and SHA-256. Other studios can resolve the exact version through the existing registry APIs. The result is not automatically attached to the active project; project pinning remains an explicit action using the project asset-link API.

Hosted Ubuntu/Windows CI is required. This increment does not claim live ComfyUI generation or verified downstream studio consumption.


## 29. Explicit project pinning of generated assets — v1.6.177

The creative task result panel receives the active project ID from the Jinky workspace. After an output is registered as a shared exact-version asset, the user may separately choose to link that asset version to the active project through the existing local project asset-reference API. This action uses the exact `assetId` and `version`, displays success or failure, and does not copy, move or rewrite the shared asset.

Generation approval does not imply consent to modify project metadata. If no project is active, the UI explains that the asset remains globally available. Existing project-service integration tests cover linking, listing and preservation of the shared asset when a project reference is removed.


## 30. Measured resource preflight and sequential dispatch guard — v1.6.178

Added `server/services/jinky-resource-scheduler.ts` as a fail-closed preflight for known resource constraints:

- Reads the current host CPU/RAM profile from the existing measured hardware provider immediately before task dispatch; no cached or user-supplied measurements are trusted.
- Compares declared sequential peak RAM demand against measured free RAM after a safety reserve (the greater of 1.5 GB or 12% of total RAM). Insufficient measured headroom blocks dispatch before any executor or engine is called.
- Compares declared VRAM demand only when a fresh authoritative free-VRAM value exists. Insufficient measured VRAM blocks dispatch; unknown GPU/VRAM remains unknown and produces a visible warning rather than an invented capacity or false success.
- Rejects plans that are not explicitly sequential-only. Stale/invalid telemetry is reported as advisory and is never represented as current capacity.
- Execution results include the resource assessment, and the local task API maps resource-blocked work to HTTP 503. No memory is reserved and no concurrency claim is made; execution remains serial.
- Deterministic tests cover sufficient RAM with unknown VRAM, RAM exhaustion, VRAM exhaustion, stale measurements and non-sequential plans. Ubuntu/Windows hosted CI is the acceptance gate.

**Remaining:** connect authoritative GPU/VRAM providers for every local engine without conflating configured model metadata with free capacity; add reservations/queue arbitration only when multiple engine jobs can be active concurrently; stream detailed task progress into Agent Flow. No local GPU/VRAM runtime acceptance is claimed.


## 31. Live task progress stream and first Agent Flow surface — v1.6.179

The local approval gateway now exposes `POST /api/jinky/tasks/approve/stream` using Server-Sent Events. After the one-use approval ticket is consumed, the endpoint streams the execution boundary's actual preflight, running, per-node progress, completion, failure and cancellation events. The existing JSON approval endpoint remains available for compatibility and explicit decline handling. Client disconnects abort the execution signal, which is forwarded to the active studio adapter.

The Jinky creative result panel now renders a compact **Live Agent Flow** timeline from those real server events, including stage, node/capability identity, message and completed-node count. A Stop task control aborts the stream so the server can cancel the active task. The panel does not fabricate intermediate steps or claim an agent role was run when only a direct studio executor was used. The initial UI surfaces the one-node Image Studio workflow; multi-agent graph editing, persistent job recovery, full studio event routing and the broader Agent Flow canvas remain outstanding.

An integration test exercises a registered test capability through the real local HTTP approval route and verifies streamed preflight, executor progress and final output. Hosted Ubuntu/Windows CI is required; no live ComfyUI generation or local Windows UI acceptance is claimed.


## 32. Live ComfyUI VRAM telemetry in task preflight — v1.6.180

The capability registry now supports an optional engine-backed resource probe separate from its availability health check. The Image Studio capability uses the read-only ComfyUI `/system_stats` inspection result to report the first device's measured name, total VRAM and free VRAM. This is sampled during execution preflight after capability availability checks and before any task executor starts.

The task scheduler merges this provider reading with the fresh host CPU/RAM profile and compares declared VRAM demand with the measured free amount. If ComfyUI is unavailable, returns no device, or omits free-VRAM fields, the value remains unknown and the scheduler warns rather than treating it as zero or free capacity. A known insufficient VRAM amount blocks dispatch. The inspection remains read-only and does not queue a prompt, upload a file, change models or purge VRAM.

Regression tests verify that the Image Studio descriptor exposes a resource probe and that an injected low-VRAM provider blocks dispatch before executor invocation. Hosted Ubuntu/Windows CI is required; no live local ComfyUI hardware reading or GPU runtime acceptance is claimed.

**Remaining:** authoritative telemetry adapters for SD WebUI Forge, ACE-Step/MusicGen, Blender and other GPU engines; multi-GPU device selection; resource reservations and queue arbitration for overlapping jobs. The current ComfyUI adapter reports the first device only.


## 33. Persistent local task history and recovery metadata — v1.6.181

Approved tasks now receive a server-generated UUID job record before execution dispatch. The local task API exposes a bounded recent-job list and a single-job detail endpoint. Each record retains a generic task summary, capability/node IDs, lifecycle status, timestamps, completed-node IDs and a bounded ordered event history. The Jinky creative panel loads recent records and refreshes the list after execution.

History is stored beneath the local server storage directory (or the explicit `JINKY_TASK_HISTORY_DIR` configuration). Retention is capped at 100 completed/recent records, with up to 300 progress events per job. Running jobs are not pruned. Writes use temporary files and rename, and concurrent progress mutations are serialized per job. The record deliberately excludes node input payloads, prompts, base64 image/audio output and generated file bytes; output assets remain in the existing Creative Asset Registry.

This increment provides durable audit/history metadata, not process-restart task resumption or a background queue. If the server stops while an engine task is running, the record may remain marked running until a future recovery/reconciliation pass. The approval ticket is still one-use, and only local requests can read job history. Hosted Ubuntu/Windows CI is required; no live engine restart/recovery acceptance is claimed.


## 34. Stale task recovery after server restart — v1.6.182

Each persistent task record now stores the originating server process ID. When a local job is read, a record still marked `running` whose process ID differs from the current server process is reconciled to `failed` with error code `server-restarted`. The record receives a terminal event explaining that the final engine state could not be confirmed and advising the user to inspect the studio before retrying. The update is persisted and appears in the recent task history and job detail APIs.

This is deliberately not reported as successful cancellation: the server may have restarted while an external engine continued running. The reconciliation does not send a second prompt, automatically retry work, kill arbitrary processes or delete output files. It only marks the task's final state as unconfirmed. Jobs created by the current process remain running and are not incorrectly reconciled.

A regression test seeds a persisted running record with a previous process ID and verifies the status/error/event transition. Hosted Ubuntu/Windows CI is required. Full engine-level recovery/cancellation, restart-safe execution continuation and resource reservation remain open.


## 35. Pannable Agent Flow dependency graph — v1.6.183

Added a read-only graph canvas for validated Jinky task plans. Nodes are arranged left-to-right in dependency layers using the server-provided deterministic execution order; dependency edges are drawn between the exact node IDs. The canvas supports background panning, zoom in/out and reset. Node status is derived only from actual task progress events (pending, running, completed or failed), and the current progress message is shown below the graph.

The first Image Studio flow now renders its approved plan as a graph and updates node state as SSE events arrive. The layout engine supports multi-node DAGs and fan-in/fan-out dependencies, but this UI does not yet let users add, edit or reconnect nodes; the current Image Studio planner still creates a single node. Full graph editing, multi-agent role planning, visual resource lanes, job replay and multi-run comparison remain outstanding.

A pure deterministic layout module is covered by tests for dependency layers, sibling rows, fan-in edges and empty/unknown dependencies. Hosted Ubuntu/Windows CI is required; no visual browser/desktop acceptance is claimed.


## 36. Exclusive GPU task leases — v1.6.184

Capability operations declaring `exclusiveGpu` acquire a process-wide FIFO lease immediately before executor dispatch. This closes the concurrency gap between separate approved task plans: a plan may be sequential internally while another plan is also active, so exclusive GPU operations must coordinate across plans.

A waiting task emits progress, can be cancelled through the existing request abort signal and has a ten-minute queue deadline. Cancellation removes the waiter; timeout is returned as a resource-unavailable task error. The lease is released in all handler success, failure and cancellation paths. Non-GPU tasks bypass the lease.

This is an in-process coordination mechanism only. It does not coordinate multiple PanelForge server processes or external applications sharing the same GPU, and it does not reserve VRAM inside ComfyUI. Existing engine resource probes and measured host RAM assessment remain the authoritative preflight inputs.


## 37. User-authored multi-step Agent Flow plans — v1.6.185

The Jinky Image Studio planner can build a bounded graph of one to four sequential generation nodes. Each node has a separate user-authored prompt, stable ID, explicit dependency on the previous node, and the established fixed generation settings. Users may add/remove steps, edit each prompt and inspect the full Agent Flow graph and all node inputs before preparing a single plan-level approval ticket.

The pure builder rejects empty or overlong prompts and plans outside the one-to-four-node bound. The normal server-side plan validator remains authoritative. After explicit approval, the existing Image Studio executor is invoked once per node in deterministic dependency order; each returned PNG is validated and registered as a versioned shared asset. The result UI aggregates all generated previews and asset references; task history records the actual plan summary.

This increment deliberately does not add automatic specialist-role planning, model-authored plan execution, arbitrary graph editing/reconnection or multi-studio orchestration. A node without a registered direct executor still fails closed. No parallel GPU dispatch is introduced.


## 38. Approved, version-backed workspace editing — v1.6.186

The managed project workspace now supports a distinct `workspace.update` tool for existing bounded text files. The user previews the file, edits its contents and prepares an update carrying the preview's SHA-256. A project-bound one-use approval ticket is required. At execution, a per-file lock is acquired and the file's current hash is checked again; if the file changed, the operation fails without replacement.

Before writing, the previous contents are saved as a durable version record under `history/workspace-versions`, including project ID, original relative path, timestamp and verified SHA-256. Replacement content is staged in the same directory and atomically renamed into place. Text replacement is capped at 128 KB, file types are allowlisted, and writes are never retried. Sensitive credential/key files are excluded from listing and blocked for read/create/update. Realpath/symlink containment and cancellation checks remain mandatory.

Project ZIP export/import includes workspace version records, validates their path, project identity, size and content hash, and remaps the project ID during restore. This increment does not add copy/move/rename, delete, folder grants, external upload/download, shell execution or arbitrary code execution.


## 39. Approved no-overwrite workspace copy — v1.6.187

The project workspace supports `workspace.copy` for bounded text files. A user selects a source file and destination relative path; the source's preview SHA-256 is captured during preparation and verified again at execution. The source is never modified. Destination parent folders must already exist, and the destination is created with exclusive create-only semantics. An existing destination is never overwritten or removed, including when the create call fails.

Copy is a project-write operation requiring a separate project-bound one-use approval ticket. It is limited to allowlisted text extensions and 128 KB, rejects sensitive credential/key paths, uses canonical managed-root and symlink checks, and is never automatically retried. This increment does not add move/rename/delete, arbitrary folder access, shell execution or external transfer.


## 40. Approved managed workspace move and rename — v1.6.188

The Workspace Browser now supports moving a reviewed regular text file to another existing folder or renaming it within its current folder. Both actions carry the source preview SHA-256 into a separate project-bound one-use approval. The server checks that hash again, creates the destination exclusively, verifies the original file identity and content, and removes the source only after the destination has been created. Existing destinations are never overwritten.

Operations are limited to allowlisted text files under 128 KB inside the same managed project workspace. Destination parent folders must already exist. Hidden/parent/absolute paths, sensitive credential/key files, links, directories, stale source versions and cross-project paths are rejected. Direct tool execution remains read-only. This does not add deletion, quarantine/restore, directory moves, folder grants, external transfer, shell or arbitrary code execution.


## 41. Approved reversible workspace deletion — v1.6.189

Workspace deletion is implemented as quarantine, never permanent unlink. A user reviews the selected text file and its SHA-256, then explicitly approves a project-bound one-use \`workspace.quarantine\` operation. The server stores the complete UTF-8 contents and integrity metadata in a project-local \`history/workspace-quarantine\` record before removing the source. Quarantine is limited to regular allowlisted text files under 128 KB, at most 500 retained records per project.

The Workspace Browser lists quarantine metadata without exposing stored file contents. Restoring a record requires a separate one-use approval, validates project identity and content SHA-256, and creates the original path exclusively. Existing files are never overwritten; if the original parent folder is missing, the user must recreate it first. The quarantine record is removed only after the restored file passes integrity verification.

Quarantine records are included in portable project backups, validated during import and rebound to the newly restored project ID. There is no permanent-delete, recursive-delete or directory-delete operation. No symlinks, hidden/parent/absolute paths, sensitive credential/key files, external transfer, shell or arbitrary code execution are introduced.

 
## 42. Approved managed workspace folder creation — v1.6.190

- Add `workspace.mkdir` as an explicit project-write capability. It creates exactly one new directory under the active managed workspace; its parent must already exist.
- The destination is create-only. Existing folders are not silently reused, and recursive parent creation is not available.
- Require local-only, project-bound, one-use approval. Direct execution routes remain read-only.
- Validate relative path segments, reject hidden/parent/absolute/sensitive/reserved/Windows-device/trailing-dot-or-space names, and verify parent containment without following symlinks.
- Extend bounded workspace listing to show folder paths and empty folders.
- Preserve empty workspace folders in portable project backups with optional validated manifest metadata; imports must validate path safety and reject collisions while remaining compatible with earlier version-1 archives.
- This increment does not include folder delete/move/rename, recursive operations, file upload/download, external transfer, shell or arbitrary code execution.
- **Delivery:** PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`; hosted Ubuntu and Windows validation passed on run 50237681979.

 
## 43. Approved bounded workspace text import and export — v1.6.191

- Add `workspace.import` for user-selected local UTF-8 text files up to 128 KB. Import must validate the allowlisted extension and a relative workspace destination, require an existing parent folder, and create the destination exclusively.
- Require a local-only, project-bound, one-use approval ticket for import. The review summary includes the exact path, byte size and SHA-256. Never overwrite an existing file.
- Add `workspace.export` as a local-only read action for one regular allowlisted UTF-8 text file under 128 KB.
- Require the export bytes to match the SHA-256 from the current preview, compute the digest from exact stored bytes and verify it again in the browser before creating the user download.
- Keep file selection and download in the user's browser. Do not add external upload services, arbitrary local path access, binary/media import, shell or executable-code execution.
- **Delivery:** PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`; hosted Ubuntu and Windows validation passed on run 50239843875.


## 45. G3E — approval-gated merged delivery branch cleanup (v1.6.207)

G3E adds a separate cleanup action after G3D has verified a merge. The action is restricted to the exact generated `panelforge/delivery/...` branch recorded by the active authenticated delivery session. It re-reads the bound PR and requires it to be closed and merged, its base to remain the repository default branch, the PR head and remote branch to match the exact delivered SHA, exactly one PR commit to match that SHA, the branch to be unprotected, no other open PR to use the branch, and the merge commit to be an ancestor of the current default-branch head. Unknown, truncated or changed data blocks cleanup.

A separate short-lived one-use approval is bound to the project, auth session, repository, PR, branch, delivered head, merge SHA and default-branch state. The full assessment is repeated and fingerprint-compared immediately before one authenticated HTTPS Git push deletion using `--force-with-lease` against the exact approved branch SHA. A concurrent branch update is rejected atomically. The request is never retried. A GET-only read-back distinguishes a confirmed deletion from an absent branch whose deletion attribution is unknown. Only the remote generated delivery branch is affected; no local branch, working-tree file or default-branch ref is changed.

The UI exposes prepare, approve and decline separately, only after the PR merge is verified, and explains the remote-only effect. Automated tests cover successful cleanup, stale branch-head blocking, replay rejection, pre-merge blocking, exactly one lease-protected deletion attempt and local-only route enforcement. Hosted Ubuntu/Windows validation and PR review are pending; desktop acceptance remains deferred until the complete roadmap build.


## 46. G3F — separately approved default-branch fast-forward delivery (v1.6.209; merged PR #51)

Jinky adds a separate direct-delivery route for repositories whose default branch is explicitly confirmed unprotected and has no active rulesets. The authenticated branch metadata must report `protected: false`; the matching branch-protection endpoint must return its expected unprotected response, and the ruleset query must be complete. Protected, unknown or ruleset-governed branches remain on the existing PR route.

The operation requires exact local HEAD = authenticated remote default-branch HEAD and a fresh, two-minute, one-use approval bound to the repository/session, commit preparation, selected staged paths/content hashes, and policy fingerprint. It builds the exact staged tree locally with git write-tree and creates an unreferenced commit object with git commit-tree, using the authenticated GitHub user's verified noreply identity and the exact default-branch SHA as its sole parent. This is required so the commit and its objects exist in the local object database for the subsequent Git push. No local branch/ref is created or moved; HEAD and the index remain unchanged. Immediately before the write it revalidates staged content, local fingerprints, repository identity, branch policy, remote HEAD, session and binding.

The only ref update is one normal HTTPS Git push of the exact new commit to the default branch. No force option is used; Git's fast-forward check rejects a concurrent/non-fast-forward update. The operation is never retried. A GET-only read-back and compare check distinguish a verified update from an unknown or incomplete outcome. No local branch commit/ref, local HEAD or index change, PR creation, branch creation, branch deletion, force-push or bypass is performed. The index remains staged and the user must fetch/fast-forward the local branch before another delivery. Fast-forward and PR delivery approvals for the same preparation are mutually exclusive; approving one consumes the other pending approval. Hosted Ubuntu/Windows validation is pending; desktop/runtime acceptance remains deferred.


### G3F implementation correction — v1.6.209

The first implementation created the tree and commit through the GitHub Git Data API, then attempted to push the returned SHA from the local repository. That SHA was not guaranteed to exist in the local object database, so a normal Git push could not reliably transmit it. The corrected path constructs the tree and commit object locally from the exact approved index, verifies the sole parent and tree, then pushes that local object. The temporary commit object does not create or move a local branch/ref, HEAD or index. Hosted run 50416885672 exposed two test-fixture defects; run 50418159219 exposed a further assertion expecting HTTP 201 from a diff-preview route that correctly returns 200. All three test-only defects are corrected. Hosted run 50418440941 then exposed an incorrectly escaped whitespace parser in exact commit-parent verification; this was a real pre-push validation defect, and the parser plus test are corrected to split Git's space-delimited output. The remote ref update was blocked safely. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318); PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. No separate post-merge CI run was returned. No desktop acceptance is claimed.

## 47. Read-only AudioDeck project summaries — v1.6.212

Jinky can inspect one explicitly identified AudioDeck project through a dedicated local summary endpoint and return a bounded production summary. The input accepts only the exact project UUID; it cannot provide a URL, path, query, or arbitrary filter. The executor is registered under a separate `audio-deck-read` capability with read-only permission, so the plan requires no write approval and cannot mutate the project.

The AudioDeck service calculates the summary locally; full project content is never returned to the adapter. The summary contains project identity/name/production type/timestamps, counts for scenes, script rows, speakers, generation jobs, registered asset references and timeline tracks/clips, plus generation-job state totals. It deliberately excludes script text, speaker names/profile details, asset identifiers/storage paths, timeline clip content and other project payloads. The adapter rejects response bodies larger than 128 KiB; the AudioDeck service rejects any source collection or aggregate timeline-clip count above 20,000 before constructing the summary. Unknown job states, malformed collections, unsupported schemas and mismatched project IDs fail closed. The loopback-only GET uses no-store semantics, a 10-second timeout, caller cancellation and no retries.

This is a read-only summary, not a project editor, media reader, job controller or speech-generation action. No dependencies, models, downloads, external transfers or cross-studio writes are added. CUA remains the final implementation stage.


## 48. Read-only AudioDeck generation-job status — v1.6.213

Jinky can inspect the progress of one AudioDeck generation job through the dedicated local endpoint `GET /api/unified-audio-deck/projects/:id/jobs/:jobId/summary`. Inputs are exactly one project UUID and one job UUID; URLs, paths, arbitrary filters and extra fields are rejected. The executor is registered under the existing `audio-deck-read` capability with `read` permission, so no write approval is required.

The AudioDeck service returns only the job UUID, state, creation/start/finish timestamps and completed/total chunk counts. It does not return generation input or spoken text, voice selection, speaker/scene/script-row IDs, event messages/details, errors, take IDs, output asset references or storage paths. The adapter independently validates the returned job identity, state, timestamps and bounded chunk counts; rejects response bodies above 64 KiB; uses loopback HTTP, no-store, a 10-second timeout, caller cancellation and no retries.

This operation is status inspection only. It cannot retry, cancel, start, edit or otherwise control a job. The existing AudioDeck export-job store now serializes status reads and writes per job, preventing Windows file-rename races while the export worker updates progress. No dependencies, models, downloads, external transfers or cross-studio writes are added. CUA remains the final implementation stage; StreamInject remains undecided.


## 49. Read-only AudioDeck project index — v1.6.214

Jinky can discover existing AudioDeck projects through the dedicated local endpoint `GET /api/unified-audio-deck/projects/index`. The index returns at most 50 entries with exact project UUID, name, production type, creation/update timestamps and bounded counts for scenes, script rows, speakers and generation jobs. The server scans at most 200 project files from the first 1,000 candidate files, skips individual project documents larger than 8 MiB, reports unreadable files and marks results as truncated when any scan or result cap is reached.

The endpoint is local-only and uses no-store response semantics. It does not return project documents, script text, speaker details, voice selections, generation input, event messages, errors, take IDs, output asset references, timeline content or storage paths. The Jinky adapter accepts no user-supplied filters or paths, validates unique project UUIDs, production types, timestamps and bounded counts, caps the response at 64 KiB, uses a 10-second timeout and caller cancellation, and never retries.

The operation is registered as `audio-deck-read:project-index` under the existing read-only capability. It requires no write approval and cannot create, edit, import, generate or otherwise mutate a project. No dependencies, models, downloads, external transfers or cross-studio writes are added. CUA remains the final implementation stage; StreamInject remains undecided.

## 50. Read-only AudioDeck backup recovery status — v1.6.216

Jinky can inspect whether one AudioDeck project has a recovery backup through the local endpoint `GET /api/unified-audio-deck/projects/:id/recovery`. The task adapter accepts only one exact project UUID and returns backup availability, backup file timestamp, optional safe project name/update/count metadata, and whether the existing restore validation permits restoration. It does not return backup documents, scripts, speakers, timeline data, generation jobs, assets or storage paths. It cannot restore, overwrite, or otherwise mutate a project and requires no write approval.

The endpoint now uses no-store response semantics, accepts only a regular backup file whose resolved path remains inside the managed project location, and refuses to inspect files larger than 8 MiB. It checks project identity/schema, bounded scene and script-row collections, script/timeline structure and exact asset references before marking a backup restorable. The adapter independently validates the response, allows only the documented metadata fields, caps the body at 64 KiB, uses loopback HTTP, a 10-second timeout, caller cancellation and no retries. Unsafe, malformed, missing or oversized backups fail closed.

No dependencies, models, downloads, external transfers or cross-studio writes are added. This capability reports recovery readiness only; actual restoration remains an explicit user action in AudioDeck. CUA remains the final implementation stage; StreamInject remains undecided.


## 51. Approval-gated AudioDeck scene creation — v1.6.217

Jinky can add one scene to an existing AudioDeck project through the local endpoint `POST /api/unified-audio-deck/projects/:id/scenes`. The task adapter accepts exactly one project UUID, a title of 1–160 characters and optional notes of at most 1,000 characters. Unknown input fields, invalid IDs, blank/oversized titles and oversized notes are rejected.

The AudioDeck service performs the append inside its existing per-project write lock, assigns a new UUID and the next continuous scene order, updates the project timestamp and preserves every existing project collection. Projects are limited to 1,000 scenes. The endpoint returns only the created scene metadata and project update timestamp; it does not return the full project document.

The executor is registered as `audio-deck:add-scene` under the existing `audio-deck` capability with `user-review` permission. The task preview therefore requires a fresh one-use explicit approval. The loopback-only adapter uses POST, a 32 KiB response cap, a 10-second timeout, cancellation, strict response allowlisting and no retries. It independently checks that the returned scene title/notes match the approved request and that the returned UUID/order/timestamp are valid.

This operation creates scene metadata only. It does not add or edit script rows, speakers, assets, media, timeline tracks/clips or generation jobs; it does not start speech generation. PR #60 merged as f974f19b374df0fae1c44231baaaf7cc4a93bd96; exact-head dual-platform CI run 50433177789 and post-merge main CI run 50434526222 passed. No dependencies, models, downloads, external transfers or cross-studio writes were added. CUA remains the final implementation stage; StreamInject remains undecided.

## 52. Approval-gated AudioDeck draft script-row creation — v1.6.218

Jinky can add one draft script row to an exact existing AudioDeck scene through local POST /api/unified-audio-deck/projects/:id/script-rows. Inputs are project UUID, scene UUID, script text and optional existing speaker UUID. The Jinky task-plan input bound is 6,000 characters; the local AudioDeck API enforces a 100,000-character ceiling for direct local clients. Blank text, unknown fields, malformed IDs, missing scenes/speakers and projects already at the 20,000-row limit are rejected.

AudioDeck appends under its existing per-project write lock, preserves supplied text/line breaks, assigns a UUID and the next continuous order within the selected scene, sets status to draft, validates the resulting script structure and updates the project timestamp. The endpoint returns only row ID, scene ID, order, draft status and project timestamp; script text is not echoed to the Jinky task adapter.

The executor is registered as audio-deck:add-script-row under the existing audio-deck capability with user-review permission, requiring fresh one-use approval. The loopback-only adapter uses strict input/output allowlists, a 16 KiB response cap, 10-second timeout, cancellation and no retries. It cannot mark rows ready, add/edit speakers, import media, alter timeline content or start speech generation.

PR #61 squash-merged as be885f84accb7336b3bf60e299258321e8c00510. Exact tested head a40736aeb859f58c942b373fa8507a9e289436bf passed all 44 Ubuntu and 44 Windows workflow steps in run 50435900099; post-merge main run 50436282478 also passed both platforms. No local checkout/build or user-PC desktop/runtime acceptance is claimed. CUA remains final; StreamInject remains undecided.

## 53. Approval-gated AudioDeck metadata-only speaker creation — v1.6.219

Jinky can create one speaker record in an exact existing AudioDeck project through local POST /api/unified-audio-deck/projects/:id/speakers. Inputs are a speaker name (1–120 characters) and optional language (1–80 characters) and accent/voice notes (up to 160 characters). The endpoint rejects unknown fields, blank/oversized metadata and projects already containing 500 speakers. It appends under the existing per-project write lock, assigns a UUID and returns only the new metadata and project timestamp.

The Jinky executor is registered as audio-deck:add-speaker under the existing audio-deck capability with user-review permission, requiring a fresh one-use approval. The loopback-only adapter uses strict input/output allowlists, a 16 KiB response cap, 10-second timeout, cancellation and no retries. The operation deliberately does not assign a voiceProfileId, attach reference samples, create a rights/consent record, alter script rows/timeline/media or start speech synthesis. Voice selection, reference-sample handling and generation remain separate actions.

PR #63 merged as 6750deef3948486fe19ede81b445cb22ed0d774c. Exact tested head fe7cce6da56cfd5458731622d316656dfc93f915 passed all 45 Ubuntu and 45 Windows workflow steps in run 50437495373, including TypeScript, AudioDeck API/bundle, adapter/planner tests and production builds. Post-merge main run 50437804608 is pending at this documentation checkpoint. No local desktop/runtime acceptance is claimed.


## 54. Read-only AudioDeck project outline — v1.6.220

Jinky can inspect the structure of one exact AudioDeck project through local GET /api/unified-audio-deck/projects/:id/outline. The response includes project identity/name/production type/update time; scene IDs, titles and order; script-row IDs, scene/speaker references, per-scene order and draft/ready state; and speaker IDs, names, language and accent metadata. Script-row references are paginated with a bounded offset and page size (1–500; default 250); scenes are capped at 1,000, script rows at 20,000 and speakers at 500.

The endpoint and adapter reject malformed identifiers, duplicate IDs, invalid scene/speaker references, unsupported statuses, invalid counts and inconsistent pagination. The response uses no-store semantics. Script text, pronunciation overrides, delivery notes, speaker notes, engine voice IDs, voice-reference assets/consent records, generation inputs/events/errors, timeline content, asset IDs and storage paths are not returned. The adapter uses loopback HTTP only, a 256 KiB response ceiling, 10-second timeout, cancellation, strict response allowlists and no retries.

The operation is registered as audio-deck-read:project-outline under read permission. It requires no write approval and cannot mutate the project. It allows Jinky to resolve exact scene and speaker IDs before separate approval-gated operations. No dependencies, models, downloads, external transfers or cross-studio writes are added. PR #65 merged as 3ac8b3265b251af2edc6c56c20df731be6a1308e; its exact-head run 50439260349 and post-merge main run 50439521128 both passed all 46 Ubuntu and 46 Windows steps. The script-row readiness transition and speech-generation orchestration remain separate work; CUA remains the final Phase 23 implementation stage and StreamInject remains undecided.


## 55. Approval-gated AudioDeck script-row readiness — v1.6.221

Jinky can mark one existing non-empty AudioDeck script row Ready through local POST /api/unified-audio-deck/projects/:id/script-rows/:rowId/ready. The request contains only exact project and script-row UUIDs and no text payload. AudioDeck performs the state transition under the existing per-project write lock, confirms that the row's scene and optional speaker still exist, validates the resulting script structure and returns only row ID, scene ID, order, Ready status and project update timestamp. Repeating the operation is idempotent. Blank/missing rows, invalid references and unexpected request fields fail closed.

The executor is registered as audio-deck:mark-script-row-ready under the existing user-review permission, requiring a fresh one-use task approval. Its loopback-only adapter uses strict input/output allowlists, a 16 KiB response ceiling, 10-second timeout, cancellation and no retries. The action changes review state only: it does not edit script text, alter speaker/voice configuration, import media, modify timeline content, create a generation job or start speech synthesis. The user should review the script text in AudioDeck before requesting the Ready transition; the outline and task result continue to exclude spoken text.

PR #66 merged as 84738354f0f9212bdc08ba49f2a70abb3c767454. Exact tested head 5fdf2c6452e0196205878862a58fd69064a39a3b passed all 47 Ubuntu and 47 Windows workflow steps in run 50441223825, including TypeScript, AudioDeck API/bundle, adapter/planner tests and production builds. Post-merge main run 50441642488 also passed all 47 Ubuntu and 47 Windows steps. No local Windows desktop/runtime acceptance is claimed. Generation remains a separate operation with its own resource, engine-readiness, output and rights safeguards. CUA remains the final Phase 23 implementation stage; StreamInject remains undecided.


## 56. Approval-gated AudioDeck speech generation — v1.6.222

Jinky can request one local Kokoro speech take for one exact Ready script row through audio-deck:generate-script-row. The task input contains only project and row UUIDs; it never accepts arbitrary script text, voice IDs, output paths, model names or external URLs. The operation inherits the AudioDeck capability's user-review permission and requires a fresh one-use approval. The planner only suggests the operation; the approval gateway is the execution boundary.

The existing local AudioDeck generation endpoint verifies that the project and row exist, the row is Ready and non-empty, the local Kokoro CPU adapter reports ready, and the selected voice is available when the engine reports an installed voice list. AudioDeck creates the generation job locally and serialises CPU-heavy generation/export work through its scheduler (concurrency 1). The capability declares a 2,048 MiB estimated RAM demand and sequential execution so the task orchestrator can apply its measured resource preflight before dispatch. The Jinky adapter has a 10-second request timeout, cancellation, no automatic retry and a 32 KiB response ceiling.

The endpoint response contains private generation input, voice identifiers, events, and asset references; the adapter parses the local response but returns only job UUID, state, engine ID, creation timestamp and the engine's explicit Unverified rights warning. Script text, voice IDs, speaker identity, event details, take IDs and output paths are never included in the Jinky task result. Subsequent progress is read through the separate read-only job-status capability. A timeout or ambiguous result must be resolved by checking AudioDeck's project job history before requesting another generation; the adapter never retries automatically.

The engine license status remains Unverified. The warning states that exact model and voice-pack rights have not been audited and that commercial-use or redistribution permission must not be assumed. No external transfer, new model download, dependency, remote synthesis or change to Jinky inference/voice configuration is introduced. This operation creates a generation job and local output, so unlike the preceding Ready transition it is a separately approved, resource-demanding action. CUA remains the final Phase 23 implementation stage; StreamInject remains undecided.


**Delivery evidence:** PR #70 merged as ad0fe421461fb718b4f55251288e72eb7e0ef736. Exact-head run 50443232039 and post-merge main run 50443557512 each passed all 48 Ubuntu and 48 Windows steps, including TypeScript, AudioDeck API/bundle, generation adapter/planner suites and production builds. No local Windows desktop/runtime acceptance is claimed.


## 57. Approval-gated fixed Blender sphere preset — v1.6.223

Jinky can invoke the existing fixed Blender sphere preset through blender:create-sphere-preset. The operation accepts only an exact Jinky project UUID and one enumerated mode: 2d_sprite, 3d_glb or both. It requires fresh one-use user-review approval. No arbitrary Python, shell command, add-on, user-supplied script, output path or model-authored Blender expression is accepted.

The preset script is now present at server/services/scripts/jinky_blender_primitive.py, matching the path resolved by jinky-blender-presets.ts. It starts from Blender factory defaults with auto-execution disabled, creates one fixed UV sphere, and emits only sphere.png (Workbench render with fixed 512×512 transparent output), sphere.glb, or both. It does not download assets, access the network or execute third-party add-ons. The service checks the configured absolute BLENDER_PATH, enforces a single active preset, a 180-second process timeout, output regular-file checks, a 50 MiB per-file ceiling and the 500-project-asset limit. Cancellation is passed to the Blender child process; after render completion, the short registry/link operation is allowed to finish to avoid half-linked output.

The task adapter validates project/job/asset UUIDs, exact filenames, media family, size and SHA-256. It returns only public asset IDs/versions, names, media family, size, checksum and Unverified rights metadata; private storage paths are excluded. The capability declares 4,096 MiB estimated RAM and sequential execution. Blender runtime compatibility is not inferred from the executable's existence; a real Windows Blender smoke test remains part of the deferred consolidated desktop acceptance. The task does not make the broader Blender workspace, arbitrary scene editing, simulation, animation or compositor available. CUA remains the final Phase 23 implementation stage.


## 58. Read-only Music Studio and ACE-Step status adapter — v1.6.224

Jinky can inspect local Music Studio and ACE-Step health/model inventory through music-studio-read:inspect-status. The operation accepts no inputs and requires only read permission. It calls the existing local GET /api/music-studio/status endpoint; it does not load or unload models, start generation, import audio, inspect file paths or alter the Music Studio session.

The adapter is loopback-only, uses a 7-second timeout, cancellation, no retries and a 64 KiB response ceiling. It returns only connected/checkedAt, bounded health/version/model-initialisation fields, a bounded list of model names/default/loaded/task types and a safe inventory error. It deliberately excludes the local ACE-Step API URL, model cache paths, worker path, local audio paths, job logs and output file paths. An unavailable service is reported as a normal unavailable status, not a task execution failure.

A model being present or loaded is not evidence of licence, commercial-use or redistribution permission. The existing Music Studio generation capability remains separate and still requires its own user-review approval. This increment adds status inspection only; it does not introduce a Music Studio generation executor or bypass the studio's sequential GPU/VRAM safeguards.


## 59. Approval-gated AudioDeck speech-job cancellation — v1.6.225

Jinky can cancel one queued or running AudioDeck speech-generation job through local POST /api/unified-audio-deck/projects/:id/jobs/:jobId/cancel. The request accepts only exact project/job UUIDs and an empty body. It aborts the active job's AbortController, propagates the signal to the loopback Kokoro sidecar fetch, checks cancellation before and after each chunk and before output finalization, records the Cancelled state and retains completed local chunk checkpoints. The endpoint returns only bounded job status/counts and the project update timestamp; it does not return script text, voice IDs, generation inputs, error details or output paths.

Cancellation and output finalization are serialized under the same per-project lock. Jobs already in output finalization cannot be interrupted; the endpoint returns 409 rather than pretending cancellation succeeded. Completed, failed and already-cancelled jobs are returned unchanged, with no timestamp rewrite. Queued jobs can be cancelled before their worker starts. The worker will not overwrite a Cancelled state with Failed or Completed.

The Jinky operation is registered as audio-deck-control:cancel-generation under a separate low-resource (128 MiB estimated RAM) user-review capability and one-use approval gateway. This keeps cancellation available without inheriting the speech-generation capability's 2,048 MiB resource estimate. Its loopback adapter enforces exact UUID inputs, strict response allowlists, 16 KiB response cap, 10-second timeout, cancellation and no retries. The Kokoro adapter accepts an AbortSignal and passes it to the local sidecar HTTP request with its existing 180-second request timeout. No remote access, new dependency, model download or external transfer is introduced. Speech generation itself remains a separate approval-gated operation with independent engine/resource/output/rights safeguards; CUA remains the final Phase 23 implementation stage.


## 60. Read-only Blender executable status inspection — v1.6.226

Jinky can inspect whether the explicitly configured local Blender executable exists. The local GET /api/jinky/blender/status endpoint is restricted to this PC and returns only a boolean and short reason. It does not return the executable path, inspect project files, start Blender, inspect add-ons or exporters, query Blender's version, render, or claim runtime compatibility. The status check is deliberately distinct from the approval-gated fixed sphere PNG/GLB preset operation.

The adapter is registered as blender-read:blender-status under read-only permission, with a 64 MiB estimate, loopback-only transport, empty input, strict output allowlist, 16 KiB response ceiling, five-second timeout, cancellation and no retries. A positive result means only that the configured executable exists; Blender startup and compatibility remain unverified. No dependencies, downloads, models or external transfers are introduced.


## 58. Approval-gated AudioDeck speech-job cancellation — v1.6.224

Jinky can cancel one queued or running AudioDeck speech-generation job through local POST /api/unified-audio-deck/projects/:id/jobs/:jobId/cancel. The request accepts only exact project/job UUIDs and an empty body. It aborts the active job's AbortController, propagates the signal to the loopback Kokoro sidecar fetch, checks cancellation before and after each chunk and before output finalization, records the Cancelled state and retains completed local chunk checkpoints. The endpoint returns only bounded job status/counts and the project update timestamp; it does not return script text, voice IDs, generation inputs, error details or output paths.

Cancellation and output finalization are serialized under the same per-project lock. Jobs already in output finalization cannot be interrupted; the endpoint returns 409 rather than pretending cancellation succeeded. Completed, failed and already-cancelled jobs are returned unchanged, with no timestamp rewrite. Queued jobs can be cancelled before their worker starts. The worker will not overwrite a Cancelled state with Failed or Completed.

The Jinky operation is registered as audio-deck-control:cancel-generation under a separate low-resource (128 MiB estimated RAM) user-review capability and one-use approval gateway. This keeps cancellation available without inheriting the speech-generation capability's 2,048 MiB resource estimate. Its loopback adapter enforces exact UUID inputs, strict response allowlists, 16 KiB response cap, 10-second timeout, cancellation and no retries. The Kokoro adapter accepts an AbortSignal and passes it to the local sidecar HTTP request with its existing 180-second request timeout. No remote access, new dependency, model download or external transfer is introduced. Speech generation itself remains a separate approval-gated operation with independent engine/resource/output/rights safeguards; CUA remains the final Phase 23 implementation stage.


## 61. Approval-gated MusicGen Small generation and worker cancellation — v1.6.227

Jinky's first Music Studio write executor is deliberately limited to one already-cached model, `facebook/musicgen-small`, for short instrumental tasks of 1–30 seconds. The adapter accepts only a bounded prompt plus optional style, mood, tempo and duration fields; model IDs, file paths, source audio, arbitrary engine settings and external URLs cannot be supplied. The operation requires the existing one-use user-review approval gateway. Missing local weights fail closed; no download or model installation is attempted. ACE-Step singing, cover, continuation, repaint and Demucs stem separation remain Music Studio workspace operations and are not exposed through this Jinky executor.

The generation capability declares a 4,096 MiB RAM and VRAM estimate, exclusive GPU use and sequential execution. Unlike a fire-and-forget job submission, the adapter polls the exact local Music Studio job until it reaches a terminal state and its worker has exited. This keeps the task orchestrator's exclusive GPU lease held while MusicGen is running and while the generated asset is being registered in the shared Creative Asset Registry. The lease serializes Jinky task executions only; it cannot reserve the GPU against direct studio UI workers or external applications that bypass the Jinky task scheduler. The adapter returns only the job UUID, fixed engine label, terminal state and timestamps; prompt logs, output paths, file URLs, worker errors and asset storage paths remain inside Music Studio. The resulting asset retains Unverified rights metadata.

A separate `music-studio-control:cancel-musicgen-generation` operation has a 128 MiB estimate and no GPU/engine dependency. It accepts only one exact job UUID and can cancel only a local MusicGen child process. The Music Studio service marks the job Cancelled but retains its active-job lock until the child process emits its exit event. Jinky's generation executor and explicit cancellation executor poll the job until `workerExited=true` before completing, so the generation task's exclusive GPU lease is not released merely because a termination request was sent. Jobs already finalizing asset registration cannot be interrupted; the cancellation operation waits for the terminal result and reports that cancellation did not take effect. ACE-Step is explicitly excluded: its documented `/release_task` + `/query_result` API has no task-cancellation endpoint, so Jinky does not start ACE-Step tasks or claim they can be stopped.

The service exposes only safe worker-exit metadata to the local Music Studio UI/API. A single Music Studio job remains active until the child has exited and shared-asset publication has finished. No dependencies, models, downloads, transfers, external service calls or Gina_AI changes are introduced. Automated adapter, routing and cancellation-eligibility tests plus Ubuntu/Windows CI coverage are added; hosted CI and real Windows/RTX 3070 Ti runtime acceptance remain pending until delivery validation.


## 62. Read-only Jinkymark Render Studio (SD WebUI Forge) status inspection — v1.6.229

Jinky can inspect local **Jinkymark Render Studio (SD WebUI Forge)** health and model inventory through `render-studio-read:inspect-status`, backed by a new local-only, `no-store` `GET /api/local-sd/status` endpoint targeting loopback `http://127.0.0.1:7860`. The operation accepts no inputs and requires only `read` permission, with a 128 MiB RAM estimate and sequential execution.

The adapter validates a loopback HTTP origin without credentials, enforces a 7-second timeout, caller cancellation, no retries, and a 64 KiB response cap. It returns only `connected`, `checkedAt`, `activeModel`, and deduplicated bounded lists of `models` (≤200), `samplers` (≤100), and `loras` (≤200), or `{ connected: false, checkedAt, error }` when Forge is unavailable. Provider URLs, local model paths, directories and diagnostics are never returned to Jinky. The planner includes a status-intent guard so Forge status requests do not also select image generation.

A checkpoint or LoRA being present does not establish licence, commercial-use or redistribution rights. No model switching, generation, new dependency, download, external transfer or `C:\Gina_AI` change is introduced. Automated unit tests, capability-routing tests, `tsc --noEmit`, and Vite production build passed in the Linux preview container; actual Windows SD WebUI Forge runtime acceptance remains pending.


## 63. Compact licence UI, wireframe voice avatar wiring & read-only Image Studio / Asset Registry adapters — v1.6.230

1. **Compact collapsible `ModelLicenseNotice`:** Replaced the verbose always-expanded card stack with a slim single-line summary bar (`aria-expanded`, `aria-controls`) that keeps status badges, artefact counts, and warning copy visibly displayed (never hover-only) while expanding on demand into a deduplicated compact list with shared warning/source links.
2. **Reactive 2D `WireframeVoiceAvatar` wired into Jinky:** Added a persisted `Avatar` / `Avatar On` toggle in Jinky's header and docked the 2D `<canvas>` avatar above the Live Action Feed (with floating HUD toggle built in). Configured `autoTapSpeechAudio={true}` to tap `JinkySpeechQueue` blob audio elements and `isThinking={generating && !voiceSpeaking}` for the holographic scan wave. Positioned the missing-portrait fallback message cleanly along the bottom edge so it never overlaps toolbar controls when `/assets/wireframe-avatar.png` is absent.
3. **Read-only Image Studio status (`image-studio-read:inspect-status`):** Wraps `inspectComfyUi` under `read` permission (128 MiB estimate), requires empty inputs, strips `baseUrl` / provider URLs, bounds deduplicated checkpoints (≤200), returns safe GPU VRAM fields, reports offline/timeout gracefully, propagates cancellation, and includes a licence reminder. Planner guards prevent matching GPU generation rules.
4. **Read-only Creative Asset Registry inspection (`creative-asset-read:inspect-assets`):** Separate least-privilege `read` capability (64 MiB estimate) calling loopback `GET /api/creative-assets` with strict filter allowlist (`mediaFamily`, `sourceStudio`, `projectId`, `search`, `limit` ≤ 50), 7-second timeout, 128 KiB response cap, cancellation, and explicit field sanitization that discards `storagePath` and unknown keys.

No new npm packages, downloads, models, external transfers, or `C:\Gina_AI` changes were introduced. Remaining Phase 23 items gated outside this container: Windows runtime acceptance of all local services (Forge, ComfyUI, Kokoro, ACE-Step, Blender, RTX 3070 Ti), approval for any new dependencies (e.g. Three.js for 3D GLB inspection), dedicated Image/Mask Studio UI workflows, broader studio mutation adapters, and final-stage CUA.


## 64. Asset SHA-256 verification adapter & unified read-only Studio Health snapshot — v1.6.231

1. **`creative-asset-read:verify-asset` (`server/services/jinky-creative-asset-verify-adapter.ts`):** Verifies SHA-256 integrity of one exact shared asset version via loopback `GET /api/creative-assets/:assetId/:version/verify`. Accepts strictly `{ assetId, version }`, enforces 16 KiB response cap, 7s timeout, cancellation, no retries, and validates digest consistency without returning local storage paths.
2. **Unified local studios health aggregator (`server/services/jinky-studio-health.ts` + `GET /api/jinky/studios/health`):** Local-only, `no-store` read-only snapshot querying Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, and Creative Asset Registry count in parallel via `Promise.allSettled`. Reports unreachable/offline services truthfully as unavailable and strips all file paths and provider URLs.
3. **Creative Route Planner UI (`src/components/jinky/JinkyCreativeRoutePlanner.tsx`):** Exposes on-demand **Check studio health** and **Inspect shared assets** (latest 20 assets with per-version **Verify** SHA-256 trigger) controls with an accessible `InfoTooltip`. No background polling or fabricated statuses.

No dependencies, downloads, models, external transfers, or `C:\Gina_AI` changes were introduced.


````

## `docs/project/BUILD_ROADMAP.md`

````markdown
# Jinkymark Studio Build Roadmap

Updated: 2026-12-19 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. A separate Jinky Local Git delivery sub-workstream (G1–G4) is now merged and hosted-CI validated; G3E remote delivery-branch cleanup is being added under its own one-use approval. This does not change the undecided decision for the broader Phase 23 workspace/agent upgrade proposal. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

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

**Decision: Approved by user (2026-12-17) · Status: Stage 21.1 backend foundation implemented in source and committed; build/lint, API and Windows runtime validation pending. Later stages remain gated.**

The next development stage after the standalone Music Studio work is Phase 21. The repository-level implementation plan is now documented in [Phase 21 UnifiedAudioDeck Implementation Plan](../PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md). The user approved the plan on 2026-12-17. Stage 21.1 now provides the initial shared asset registry, Music Studio publishing and AudioDeck project storage APIs. This is not a user-facing AudioDeck release; voice engines, script/timeline UI, conversions and later stages have not started. Review exact engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before selecting or acquiring any engine. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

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

PanelForge is to operate as a connected creative production environment. Compatible text, images, vector artwork, GIF/animation, audio, music, voice, effects and (eventually) video outputs must be reusable across studios. The central architecture contract and full implementation handover are documented in [CONNECTED_CREATIVE_ECOSYSTEM.md](../CONNECTED_CREATIVE_ECOSYSTEM.md).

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


## Project-wide UI clarity and discoverability requirement — approved 2026-12-17
**Decision:** The user approved a project-wide requirement to explain what tabs, sections, settings, buttons, selectors and workflows do. Many existing tabs currently lack sufficient descriptions.

- Canonical standard: `docs/UI_EXPLANATION_STANDARDS.md`.
- Choose between short tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help and fuller guides according to complexity; not every explanation belongs in the Help drawer.
- Apply to all new UI and improve existing UI incrementally when touched. A systematic existing-UI discoverability audit remains outstanding; do not claim it is complete.
- The Local GGUF Model Selector tooltip supplied by the user is the reference example.
- This is a cross-project quality requirement, not a new numbered feature phase and does not alter existing phase order or deferred boundaries.


## Phase 21.2 — Script and Speaker Management (v1.6.124)
**Status:** Source implementation committed; runtime validation deferred to the final test window.
- Added project-persisted script rows and richer reusable speaker metadata.
- Added the AudioDeck top-level workspace with project create/open, scenes/chapters, script row editing, speaker library and speaker assignment.
- UI explanations are included for workspace purpose, production type, scenes, script rows and speaker profiles. The UI clearly identifies that voice generation and timeline editing are not available yet.
- No voice engine, model, dependency or download was added. Stage 21.3 remains unstarted; Phase 19 Video Studio, Phase 24 full Asset Library and licensing retain their deferred status.


## Phase 21.2 — Script and Speaker Management close-out candidate (v1.6.125)
- Source now includes script-row ordering, pronunciation overrides, draft/ready status, scene rename/reorder/delete, speaker assignment safeguards and backend integrity validation.
- UI explanations cover the main workspace, project save, scenes, script rows, pronunciation guidance, readiness status and speaker profiles.
- Stage 21.2 source scope is implemented; it remains pending final implementation-wide validation and any fixes found then. Stage 21.3 engine adapters remain the next development stage; no models or engines are acquired in this checkpoint.


## Phase 21 — Unified AudioDeck autonomous implementation (user-authorised 2026-12-17)
**Status:** Active implementation. The user has authorised continuation through full AudioDeck completion and readiness for Phase 22, with the assistant making and documenting sensible implementation decisions without per-feature confirmation.
- Stage 21.1 shared asset/project foundation: source implemented; final validation pending.
- Stage 21.2 Script Studio/Speaker Library: source implemented; final validation pending.
- Stage 21.3 engine discovery/resource preflight: initial source checkpoint v1.6.126; adapter execution and scheduling remain.
- Stage 21.4 generation queue/chunk/take management: not yet implemented.
- Stage 21.5 non-destructive timeline: not yet implemented.
- Stage 21.6 export/recovery: not yet implemented.
- Stage 21.7 cross-studio integration and documentation: shared asset foundation exists; complete end-to-end workflow remains.
**Constraints:** Kokoro model/voice-pack exact artefacts remain Unverified; display warning and do not claim commercial clearance. Do not add engines/models or dependencies without checking source, hardware fit and dependency records. Licensing implementation remains deferred. Jinky voice chat is not modified. Video Studio remains deferred until last; Phase 24 full Asset Library remains undecided. Comprehensive tests are deferred until implementation is complete.

## Phase 21 — Unified AudioDeck full source implementation checkpoint (v1.6.127)
Status: Stages 21.1–21.7 source implementation complete; final validation pending. The user has authorised autonomous continuation through this phase without per-feature confirmation.

- 21.1 Shared assets/project foundation: local versioned registry, lineage, project storage, safe atomic saves and shared asset references.
- 21.2 Script Studio/Speaker Library: scene/row ordering, pronunciation overrides, readiness state, speaker profiles and consent-gated local reference samples.
- 21.3 Engine adapters/resource management: typed adapter contract; existing Kokoro CPU adapter; persistent resource modes; shared serial scheduler; actual RAM and engine telemetry.
- 21.4 Generation/takes: unique jobs/takes, input snapshots, sequential chunking, local checkpoints, restart recovery, retry, PCM WAV assembly and shared asset registration.
- 21.5 Audio timeline: non-destructive multitrack editing, exact-version audio insertion/import, trim/move/split/duplicate, gain/fades, mute/solo/lock, undo/redo, decoded waveforms and synchronized mix preview.
- 21.6 Export/recovery: WAV master, track and clip exports; MP3/FLAC only when detected; portable ZIP bundle export/import; validated project backup restore; persistent export queue and recovery.
- 21.7 Connected workflows: Music Studio to AudioDeck handoff, direct local audio import, shared registry reuse and updated documentation/help.

Known boundaries: Kokoro CPU is the only implemented speech engine. No Bark/XTTS downloads, no voice cloning, no automatic sidecar lifecycle changes, no Phase 24 full Asset Library UI, no Video Studio and no licensing audit/implementation. Exact model/voice rights remain Unverified. Portable ZIP bundles are uncompressed and limited to 512 MB; timeline browser preview is limited to 40 MB unique source audio.
Validation: GitHub source read-back and static review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model and hardware tests remain deferred until the agreed final test window. Phase 22 is the next roadmap phase after this final validation gate; it has not been started.


## Phase 21 final audit follow-up — v1.6.128
- Fixed a stale-editor-state risk in speech generation: Generate take now saves the project first and queues only after successful persistence.
- Corrected the pronunciation override explanation to match the implemented case-insensitive whole-word replacement.
- Phase 21 remains source-implemented but not validated. Do not mark Phase 21 complete or start Phase 22 until final TypeScript/build/API/FFmpeg/ZIP/Windows/model/hardware acceptance checks pass.


## Phase 21 final capability clarity — v1.6.129
The AudioDeck UI now explicitly distinguishes saved production notes from active engine controls: current Kokoro synthesis uses supported voice ID/language and pronunciation substitutions; free-text accent and delivery notes remain metadata only. Final validation is still pending.


## Phase 21 final voice selection safeguard — v1.6.130
Generation now validates a selected/default Kokoro voice ID against the live local inventory when available and rejects unknown IDs before creating a take. Runtime validation remains pending.


## Phase 21 validation automation — v1.6.131
Added `.github/workflows/panelforge-validation.yml` to run the repository's TypeScript check and production build on main pushes/pull requests, with a manual dispatch option. Workflow is enabled but has no run result yet. This does not replace Windows, FFmpeg, model, ZIP or hardware integration testing.


## Phase 21 automated validation checkpoint — v1.6.132
- Added API integration tests for project validation, save/reopen, installed voice validation, mock-local Kokoro WAV generation, shared asset registration and portable ZIP export/import.
- Fixed `package-lock.json` to match the already-declared `playwright-core` dependency and corrected a generation job licence-status literal type.
- GitHub Actions run `50006448839` passed `npm ci`, TypeScript validation, all 5 AudioDeck API tests and the Vite production build; npm audit reported 0 vulnerabilities.
- This is a Linux CI pass, not Windows/runtime acceptance. Phase 21 remains gated on actual local Kokoro, FFmpeg, ZIP/recovery, hardware and regression validation.


## Phase 21 API validation expanded — v1.6.133
The AudioDeck integration suite now also tests invalid timeline positions and missing exact asset references. GitHub Actions run `50006735059` passed `npm ci`, TypeScript, all 6 tests and production build; npm audit reported 0 vulnerabilities. Phase 21 is not yet Windows/runtime validated.


## Phase 21 dual-platform CI checkpoint — v1.6.134
- Validation now runs on Linux and Windows. Windows testing exposed and fixed export-service `realpath`/managed-directory comparisons; project and download containment checks now use canonical roots and relative-path validation.
- GitHub Actions run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on each runner.
- Actual local Windows runtime/model/FFmpeg/hardware/regression acceptance is still required before Phase 22.


## Phase 21 Windows acceptance handover — v1.6.135
Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` as the no-PowerShell final local validation guide. CI concurrency is platform-specific at job scope. Latest fully verified Linux/Windows run `50007868789` passed both OS jobs, including all six API tests and production build. Actual local Kokoro, FFmpeg, hardware and regression acceptance remains the final gate before Phase 22.


## Phase 21 latest dual-platform CI — v1.6.136
Latest run `50008231138` passed on both Ubuntu and Windows after the final workflow/checklist changes: clean install, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the only Phase 21 gate before Phase 22.


## Phase 21 FFmpeg export CI — v1.6.137
The CI workflow now installs FFmpeg on ephemeral runners and tests master WAV export/download, plus MP3/FLAC when encoders are detected. Latest run `50008687699` passed on Ubuntu; Windows FFmpeg matrix job remains pending. No FFmpeg package is added to the user's project installation.


## Phase 21 final hosted CI checkpoint — v1.6.138
Run `50009256331` passed Ubuntu and Windows jobs, including clean dependency install, TypeScript, six API integration tests with mock Kokoro generation, FFmpeg master WAV export/download, portable project bundle round-trip and production build. npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the final gate before Phase 22.


## Phase 21 documentation consistency — v1.6.139
Reconciled stale README, feature catalogue and Connected Creative Ecosystem status text that still described the early backend/script-only checkpoint. Current docs now describe the implemented generation, timeline, export, recovery and Music Studio integration while keeping the Phase 24 general Asset Library undecided. Hosted CI passes; actual local acceptance remains pending.


## Phase 23 approved extension — Jinky Creative Orchestration, Modular Web Studio & Project Continuity (2026-12-17)

**Status:** Architecture/specification approved; implementation not started. Full specification: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`.

- User-facing behaviour: the user describes the outcome (build a game/app/website, create an asset/effect, add music/voice, etc.); Jinky automatically understands intent, plans the workflow, and selects the smallest suitable tools and specialist roles. Manual tool selection is not required for ordinary requests. Explicit user instructions such as "use Blender" take precedence.
- Creative Orchestrator and capability catalogue: route by supported operations, input/output formats, health, permissions, resource class and rights metadata. Specialist agents initially run as roles/prompts on the existing Jinky model; do not load multiple LLMs or duplicate inference services by default.
- Blender tool family: operation-aware 2D/3D modelling, materials, lighting, rigging, animation, effects, rendering and export; safe project-contained outputs; transparent PNG and GLB/combined modes; shared Creative Asset Registry integration; CPU rendering when GPU pressure requires it.
- Project/app builder tools: safe project-scoped read/write/list operations, 2D Canvas and 3D Three.js templates, sandboxed app/game preview and exact-version asset wiring.
- Modular web studio: 2D-only main shell, Chat, Live Preview, Agent Flow and Image/Mask Studio. Three.js/WebGL is lazy-loaded only in the active 3D inspector/isolated preview and disposed on close. Reuse existing PanelForge React/TypeScript/Vite/Tailwind shell where practical.
- Automatic multi-studio composition: generated image, sprite, Blender model, music, narration, audio, animation and other compatible outputs can be reused in projects through exact-version shared asset references and recorded lineage.
- Project History Agent: each project stores original prompts, ordered sessions, plans, approved/rejected decisions, constraints, tool arguments/results, file changes, assets, errors, validation, milestones and exact next action. Continue Project reconstructs only relevant context, verifies actual files/assets, and resumes after chat clearing/deletion.
- History controls: search, session-level deletion with confirmation/impact warning, export/backup/restore. Deleting history never deletes project files/assets; preserve unique project brief/decision records unless explicitly deleted with warning.
- Context efficiency is mandatory: compact global prompt, lazy retrieval of relevant capability descriptors/tool schemas, staged project context, measured token budgets, deduplicated references, persisted full tool logs and concise prompt summaries. Never load every tool, agent, file or history record by default.
- Preserve the existing llama.cpp/Jinky inference and streaming pipeline. Extend the existing Node/Express bridge first; introduce FastAPI only if a concrete Python service boundary requires it. Native tool calling is conditional on active model/template compatibility; structured JSON fallback is required.
- Security/resource requirements: managed project path containment, no unrestricted shell tool, constrained Blender execution with real isolation limits, sandboxed iframe, local-first data handling, resource-aware job queue, CPU render fallback and no unnecessary GPU/WebGL contexts.
- The specification itself does not authorise new packages, models or a second inference server. A subsequent explicit user approval on 2026-12-17 authorised staged implementation of the project/history foundation. The source audit and dependency check remain mandatory for each later capability; update dependency records before adding packages.
- Phase sequencing is unchanged: Phase 21 local acceptance gate and existing Phase 22 sequence remain. This extension expands the existing Phase 23 scope; it does not silently reorder prior phases. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.


## Phase 23 approved extension — Multi-project workspace, website reference builder and repository research (2026-12-17)

- Add explicit General Assistant and Project Workspace modes. General Assistant supports questions/research/repository inspection without implicitly creating a project.
- Add New Project, Load Project and Save Project controls, recent-project picker, dirty/saved state, safe checkpointing and isolated per-project files/assets/history. Switching projects checkpoints the outgoing project and verifies the incoming project's actual files/assets and history. General chats can be explicitly promoted with selected context only.
- Add Website Reference & Builder: inspect user-supplied public URLs, derive a bounded design brief, honour instructions about what to emulate/change/avoid, inspect only user-authorised local asset folders, and build an original responsive site. Public visibility is not reuse permission; record asset provenance/licences and avoid copying protected code, copy, images, logos, fonts or distinctive branding without appropriate rights.
- Add GitHub and technical repository research: inspect repository metadata, trees, manifests, scripts, targeted source, commits, diffs, issues and PRs using connected permissions; cite paths/commits and keep read-only by default. No repository code execution, dependency installation, commits or other mutations without explicit authorisation.
- Apply the same context efficiency principle: targeted tree and file inspection, bounded excerpts, metadata caching and on-demand source retrieval; never inject entire repositories or all research into the model context.
- Full details and acceptance criteria: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. This extends Phase 23 only; existing Phase 21/22 sequencing remains unchanged.


## Phase 23 implementation checkpoint — Stage 1 project workspace and history foundation (2026-12-17)

**User approval:** Following the repository audit and implementation recommendation, the user explicitly approved starting Jinky implementation in PanelForge. Existing Phase 21 local acceptance and Phase 22 status are not marked complete or silently waived.

**Implemented on main:**
- New local-only project API in jinky-project-services.ts: create/list/open/save, isolated project roots, session creation/listing, exact history events, latest checkpoints and history-session deletion.
- Each project owns workspace/, assets/, metadata, sessions and checkpoints. Project path and subdirectory containment checks reject invalid IDs and symlink escapes.
- Existing Jinky workspace browsing, reading, attachment, diff preview and approved patch application now use the active project's workspace when a project is selected; General Assistant retains the configured general workspace.
- New JinkyProjectManager UI adds General Assistant / Project Workspace, New Project, Load, Save, Continue, session switching and session deletion. Save creates a resumable checkpoint; deleting a source session warns that exact original prompts/decisions will be removed, while preserving project files/assets.
- Jinky chat now stores exact user prompts, completed assistant responses and turn/patch events in the selected project's session. Project summary/brief/next action are supplied as compact project context; Continue restores the checkpoint session where available, checks current root and src/ inventory and attaches up to five standard entry files within the context budget.
- Added tests/jinky-project-services.test.ts, npm run test:jinky-projects, and the Linux/Windows validation workflow step.
- Updated README and both in-app/offline feature catalogues to describe implemented behaviour and identify remaining Phase 23 work accurately.

**Dependencies and models:** No new runtime dependency, model, download, FastAPI server, WebSocket server or second inference process was added. package.json adds only the test script. Existing llama.cpp, streaming, model lifecycle and voice code are preserved.

**Validation:** GitHub Actions run 50026827373 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint tests and production builds. Local Windows runtime, actual local model, project-switch UX and hardware acceptance remain unverified.

**Still outstanding:** project export/backup/restore and local asset import; shared asset registry and cross-studio hand-offs; automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; complete Live Preview/3D inspection; website reference builder; GitHub repository research; resource scheduling and full Phase 23 acceptance.

**Next implementation step:** add safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic orchestration/tool contract while keeping tool/context retrieval lazy.


## Phase 23 storage privacy hardening — v1.6.143 (2026-12-17)

- Added `storage/jinky-projects/` to `.gitignore` so user project files, assets, history and checkpoints are not accidentally committed.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example`; when unset, the existing local default remains `storage/jinky-projects/`.
- No runtime logic, dependency or model changed. The storage root remains local-only and path-contained.
- This is a security/documentation follow-up to v1.6.142 Stage 1, not a new studio capability.


## Phase 23 implementation checkpoint — Stage 2 shared project assets (2026-12-17)

- Jinky now reuses the existing global Creative Asset Registry; no parallel registry was created. Each project stores exact asset ID/version references in its own metadata.
- Project Assets supports local file imports (image, GIF animation, audio, video, font, text/Markdown and PDF; 50 MB per file), validates signatures, stores a project copy, registers SHA-256 metadata and marks user imports Unverified by default.
- Existing registry outputs from other studios can be linked to a Jinky project by exact version without copying their source files. Removing a project link never deletes the shared asset. Project asset operations are recorded in the active history session. Projects are limited to 500 asset references.
- Tests cover local import, signature/extension rejection, project asset metadata, registry project filtering, linking a Music Studio asset and unlinking without source deletion.
- GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset tests and production builds.
- Remaining: project archive export/backup/restore; directory/folder import; automated output routing and launch actions across every studio; preview/edit support for every media family; automatic intent/tool orchestration; Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspector, website reference builder and GitHub research.
- Next: implement a safe project backup/export/restore format, then continue with automatic intent/tool orchestration and studio asset routing. No new dependencies or models have been added; existing inference remains intact.


## Phase 23 implementation checkpoint — Stage 3 portable project backup and restore (2026-12-17)

- Added jinky-project-archive-services.ts and registered it from server.ts. Project Manager now offers Export Backup and Restore Backup; export saves a checkpoint first.
- Portable PanelForge ZIP includes project metadata, workspace files, project-local assets, exact-version copies of linked shared assets, history session metadata/event logs and checkpoints.
- Restore creates a new project and never overwrites the source. It remaps project ID, session project ownership, checkpoint project IDs and asset IDs/versions, then re-registers restored asset bytes in the shared Creative Asset Registry while preserving rights and source studio metadata.
- Security controls: stored ZIP only (no encrypted/compressed/ZIP64 entries), CRC and SHA-256 validation, path containment, Windows-safe names, no symlinks, strict manifest matching, credential-file exclusion and build/cache directory exclusion. Limits: 500 MB uncompressed payload, 5,000 entries, 500 asset references. Common .env/credential/key files are intentionally excluded.
- Tests now cover a complete export/restore round-trip with workspace files, history, checkpoint, local and shared assets, asset remapping, source preservation, secret-file exclusion and invalid archive rejection.
- GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds.
- Implemented in this increment: bounded website design-reference inspection via the existing local Playwright browser, including automatic routing for website build/recreation requests with a public URL and explicit `/site` command. The inspector supplies untrusted design observations to the existing local model; it does not copy protected assets or code.
- Implemented in this increment: an explicit browser folder picker in the Jinky project asset tray imports supported image, animation, audio, video and font files from only the user-selected folder. Unsupported files are skipped; file size and project asset-count limits are checked before upload; relative paths are retained in project history. No drive-wide scan or background local-file discovery occurs.
- Still outstanding: original website generation workflow, asset candidate selection/design-to-project mapping and responsive preview/review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automated asset routing from every studio; resource scheduling and full Phase 23 acceptance.
- No new runtime dependency, model, download, FastAPI server, WebSocket service or inference process. Existing llama.cpp, voice and model lifecycle remain unchanged.


## Phase 23 checkpoint — v1.6.157 project tool API integration (2026-12-18)

- **Implemented in source:** registered the missing local-only `/api/jinky/projects/:projectId/tools/run` endpoint; connected the project workspace browser to it for list/read/create; extended the explicit allowlist with create-only text-file creation. File creation retains existing project path containment, hidden-path/extension/size checks and exclusive-create semantics, so existing files are never overwritten.
- **Tests added:** filesystem runner round-trip and HTTP integration/local-request denial tests; both are included in the Ubuntu/Windows validation workflow.
- **Not implemented:** model-driven tool planning/dispatch, cancellation, bounded retries, live job progress, Agent Flow, general-purpose write/patch tools or shell execution. Existing llama.cpp streaming remains unchanged.
- **Validation:** CI triggered by the v1.6.157 source commit; pending until the run is checked. Actual Windows UI/runtime acceptance remains pending.
- **Next:** implement the structured tool-planning/dispatch loop over the allowlisted tools, with lazy schema discovery, explicit approval for writes/destructive/external actions, cancellation and real persisted activity events.


## Phase 23 — bounded automatic project context reads (v1.6.159, 2026-12-18)

- Implemented the first read-only stage of structured JSON-fallback tool planning. On project-scoped coding/build/plan turns, Jinky lists the active project's managed workspace and reads the governance documents that exist there before composing the response.
- The governance read set prioritises AI_START_HERE.md, AGENTS.md, the current handover, roadmap, changelog, issue register and feature catalogue; dependency/transfer ledgers and Phase 21/23/shared-asset/UI specifications are added when relevant and present. The planner may request up to three additional listed files.
- All reads are allowlisted, path-checked against the workspace listing, bounded to 12 files and 24,000 context characters, with a 7-second planner timeout. Planner failure skips optional reads and does not block the normal answer. No model-directed writes, shell, arbitrary code or external actions are exposed.
- Actual file paths, character counts and elapsed times are emitted as an SSE activity event and persisted to the active project history; file contents are not copied into event logs.
- Remaining: explicit approval workflow for write/destructive/external actions, richer cancellation for long-running tools, retry policy and full Agent Flow. Existing llama.cpp streaming remains the final response path.


## Source organisation and Jinky execution safety — v1.6.162 (2026-12-18)

- The 22 server-only TypeScript modules have been consolidated under `server/services/`. Root TypeScript is intentionally limited to `server.ts` and `vite.config.ts`, which remain required application/build entry points.
- All server, React component, shared-type and test imports must use the current paths documented in `docs/reference/SOURCE_CODE_LAYOUT.md`. Do not create new root service modules.
- Jinky project workspace reads remain automatic and read-only. The local UI's `workspace.create` operation now requires a short-lived, project-bound, one-use approval ticket and an explicit confirmation dialog. The generic run endpoint rejects write tools. No model-directed write, destructive, shell, arbitrary-code or external tool is enabled.
- Next: add bounded cancellation and retry semantics to any future long-running tool jobs, then extend approval-gated tools only with narrow schemas and explicit user confirmation. Do not broaden automatic dispatch beyond read-only operations.


## v1.6.163 — Bounded tool cancellation/retry

- Project workspace list/read operations now support request cancellation and one bounded retry for transient local I/O contention. Writes are explicitly excluded from retries.
- The automatic planner remains read-only. Project file creation remains separately gated by one-use user approval.
- Next: verify CI run `50202237968`, then assess whether the Phase 23 builder needs an approval-gated typed patch action. Any such action must show exact changed paths/diff, bind approval to the exact patch, reject stale source hashes and never enable shell/arbitrary code. No implementation until that safety review is complete.


## v1.6.164 — Exact approval for reviewed patches

- Reviewed patch application now uses a project-bound, two-minute, one-use ticket containing the exact diff, target paths and source hashes. The UI shows paths and patch SHA-256 before asking for approval.
- The server dry-runs the patch before ticket creation, consumes the ticket once, rechecks source hashes and validates again before writing. Declined, expired, replayed, unknown, cross-project or stale-source tickets cannot apply.
- Added unit tests and a dedicated CI step. Automatic model-directed tools remain read-only.
- Next: verify run `50203122840`; then continue Phase 23 tool families only after explicit permission, capability, cancellation, resource and recovery contracts are designed.


## Phase 23 increment — bounded GitHub repository activity (v1.6.165)

- Extended the existing approved read-only GitHub repository research capability with a compact activity snapshot: up to five recent commits, five open pull requests and five open issues (excluding pull requests from issue results).
- The report includes bounded commit subjects, authors/dates, pull-request draft state, issue labels and GitHub links. It continues to inspect only the selected repository ref for tree/source context; activity endpoints are read-only and separately bounded.
- No clone, download, code execution, dependency installation, branch change, commit, push or repository setting mutation. Existing cancellation, response-size caps, sensitive-path exclusions and short-lived cache remain in force.
- Code was merged in PR #4. GitHub Actions PR run 50204726306 and merge-commit run 50204778957 both passed on Ubuntu and Windows. Documentation/archive follow-up is in PR #5; its latest validation is pending. No new dependencies, models, downloads or external transfers.


### Phase 23 — bounded GitHub pull request review (v1.6.168)
- **Implemented:** /github accepts pull request URLs and produces a bounded read-only review snapshot: PR metadata, commit sequence, changed-file stats and limited patch excerpts, plus up to six issue references found in the PR body/commit messages.
- **Safety:** Sensitive-path patch excerpts are withheld; content remains untrusted; no clone, execution, dependency install, review/comment, commit, push or repository mutation. Evidence and inferred architecture impact must be distinguished.
- **Validation pending:** Unit tests and hosted Ubuntu/Windows CI are required before this increment is considered validated. No local desktop runtime acceptance is claimed.


## Phase 23 extension — project-wide Jinky operator and final CUA stage (2026-12-18)

**User decision:** Approved in chat on 2026-12-18. Extend Phase 23 from a coding/creative assistant into a natural-language operator across all supported PanelForge features.

- Establish a feature-registerable capability catalogue and task orchestrator; route to existing studio APIs/services before considering CUA.
- Add measured hardware/resource profiling and sequential scheduling that protects final quality and avoids concurrent VRAM exhaustion.
- Expand managed project file operations and authorised external transfers with explicit folder grants, path containment, backup/versioning, integrity checks, audit and bounded recovery.
- Add a separate, permissioned Git delivery capability with preflight, classified error recovery, safe main fast-forward only when permitted, and automated PR/CI/merge fallback. The in-app GitHub research feature remains read-only.
- Make CUA the final implementation stage of this extension, with independent action validation, redaction, emergency interruption, high-stakes confirmation and replayable audit.
- First implementation checkpoint v1.6.170: typed capability registry plus measured CPU/RAM/display profile. GPU/VRAM remains unknown until an authoritative provider is connected. No dependencies/models/downloads/transfers added.

**Sequencing unchanged:** Phase 21 local acceptance remains outstanding; Phase 22 StreamInject Studio remains undecided and unstarted; this Phase 23 extension does not waive either recorded gate. Phase 24 remains undecided. Video Studio remains last/on standby. CUA is last within this Phase 23 operator extension. See docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md section 22.

## Phase 23 operator implementation checkpoint — v1.6.171 (2026-12-18)

- Merged foundation: v1.6.170 capability registry and truthful host hardware profile merged through PR #7 as c47b92bb9b25c47daa932826c03344fba86d4eaf. PR-head CI run 50216470047 and post-merge main run 50216874326 passed Ubuntu and Windows.
- Current increment: v1.6.171 adds strict typed task-plan parsing/validation, dependency-cycle detection and deterministic topological ordering, permission-review requirements, partial/health warnings and declared resource metadata. Plans are capped at 12 nodes and 16,000 JSON characters.
- Not enabled: task execution, engine health probing, resource reservation/scheduling, direct studio adapters, file/transfer APIs, Git mutation/recovery and CUA. A valid plan is not execution permission.
- Next: complete the task-plan contract with the first direct, non-destructive studio service adapter and its cancellation/progress/error contract; keep execution approval-gated. File/Git capabilities follow later and CUA remains last.
- Validation: hosted Ubuntu/Windows CI pending for v1.6.171. No local build/test or Windows desktop runtime acceptance is claimed.

## Phase 23 studio adapter checkpoint — v1.6.172 (2026-12-18)

- Added the first direct studio-service adapter for ComfyUI: read-only service status, checkpoint discovery, optional GPU/VRAM metadata, progress callbacks, cancellation, bounded timeout and stable typed errors.
- Added a local-only Image Studio inspection endpoint and connected the image-studio capability to the adapter's health probe. The task-plan validator does not execute health probes.
- No generation, uploads, model changes, VRAM purge, output writes or task execution are performed by this adapter. Existing Image Studio generation routes remain separate.
- Tests added for URL validation, read-only request shape, model sorting, GPU metadata, upstream failures, malformed catalogues and pre-aborted cancellation. Hosted Ubuntu/Windows CI pending.
- Next: integrate this read-only adapter with an approval-gated operation contract for a user-requested generation, without bypassing the existing generation validation/cancellation pipeline.


## Phase 23 task execution checkpoint — v1.6.173 (2026-12-18)

- Added an approval-gated sequential task execution contract. Plans are revalidated at dispatch, approvals must exactly match the non-read nodes, every node must have a registered direct executor, and live health preflight completes before any handler starts.
- Nodes run in deterministic dependency order; dependency results are passed forward, progress is emitted, and cancellation/failure stops subsequent work. No implicit retries or parallel dispatch.
- This is the execution framework only. No generation handler is registered and no automatic image generation/UI trigger has been enabled. The existing Image Studio generation route remains authoritative and must be reused by a future adapter.
- Added focused regression tests and wired them into Ubuntu/Windows CI. No dependencies, models, lockfiles, or external transfers changed.
- Next: connect the first approval-gated image-generation adapter to the existing Image Studio validation, cancellation and output pipeline, then expose a user-confirmed execution action. File/transfer and Git delivery stages follow; CUA remains last.


## Phase 23 — server-side one-use task approvals (v1.6.174, 2026-12-18)

- **Implemented:** Added local-only task-plan prepare/approve routes backed by a short-lived, project-independent, one-use ticket that stores the exact sanitized validated preview. The approve route consumes the ticket and derives the approved node IDs from server-held state; a client cannot grant itself approval by posting an arbitrary node-ID list.
- **Execution:** The route delegates to the existing sequential executor, propagates client-disconnect cancellation and records real progress/error events in the existing debug log.
- **Fail-closed state:** No direct studio executor is registered in this increment. A valid plan and explicit approval still cannot execute an operation without a registered handler and successful capability preflight. No image generation is started.
- **Tests:** Ticket creation, approval, decline, expiry and replay rejection are covered by a focused suite included in Ubuntu/Windows CI.
- **Next:** add operation-specific bounded task inputs and a first direct Image Studio adapter that reuses the established generation route, cancellation and output pipeline; then expose an explicit review/approve experience in Jinky. Continue with measured resource scheduling, managed file/transfer operations, safe Git delivery and final-stage CUA. Keep Phase 21, Phase 22, Video Studio and Phase 24 gates unchanged.
- **Validation:** Hosted Ubuntu/Windows CI pending. No local runtime acceptance claimed.


## Phase 23 — first approval-gated studio operation (v1.6.175, 2026-12-18)

- **Implemented:** Task nodes now carry bounded plain-JSON operation inputs. Validation limits nested depth, object/array sizes, string lengths and total serialized size; rejects prototype-pollution keys and non-plain objects. The server-side one-use approval ticket preserves the exact inputs shown in the preview.
- **Image Studio:** Registered `image-studio:generate` as an approval-required operation. Its direct adapter calls the existing local generation route rather than building a second ComfyUI workflow. It limits the first Jinky operation to one PNG, 256–1536 pixel dimensions, up to 50 steps, and bounded prompt/CFG/seed/sampler settings. It explicitly disables automatic VRAM purge and calls the existing cancel route if the task is cancelled.
- **UI:** Jinky's creative route planner can prepare a one-image plan, show the exact prompt/settings/resource metadata, and require an explicit Approve and generate click. The generated PNG is previewed and can be saved. No task starts during route suggestion or plan preparation.
- **Not yet complete:** Generated outputs are returned to the planner but are not yet published into the shared Creative Asset Registry or pinned to a project. The UI does not yet stream the Image Studio's detailed per-step telemetry into Agent Flow. Other studio operations remain without executors and fail closed.
- **Next:** publish the exact generated PNG as a versioned shared asset with provenance and integrity verification; add actual per-step task progress and resource preflight/scheduling using authoritative measurements. Then continue with safe managed file/transfer operations, separate Git delivery/recovery, other direct studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or local Windows UI acceptance claimed.


## Phase 23 — generated output shared-asset registration (v1.6.176, 2026-12-18)

- **Implemented:** Successful approval-gated Image Studio generation now registers the returned PNG bytes in registry-managed storage. The new helper verifies PNG signature, enforces an 18 MB limit, creates unique immutable files under the registry root with realpath containment, hashes the stored bytes and records source studio/operation, dimensions and an explicit unverified licence status.
- **Handoff:** The task result includes the generated preview, public asset record and exact `{assetId, version}` reference. Jinky shows the asset ID/version and SHA-256. Existing Creative Asset Registry APIs can list and resolve the exact version for downstream studios.
- **Project boundary:** The asset is shared globally but is not silently attached to the active project. Project pinning remains a separate explicit action through the existing project asset-link API.
- **Next:** add explicit project pinning from the result panel (with project context and exact version), integrate detailed per-step Image Studio telemetry into Agent Flow, and add measured resource preflight/scheduling. Then continue with safe managed-file/transfer operations, Git delivery/recovery, other studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or actual downstream studio consumption claimed.


## Phase 23 — explicit project pinning of generated assets (v1.6.177, 2026-12-18)

- **Implemented:** The Jinky chat result panel receives the current project ID. After an image is generated and registered in the shared registry, the user may separately click "Link this exact version to active project". This calls the existing project asset-reference API and records only the exact asset ID/version.
- **Consent boundary:** Generation approval registers a shared asset but does not silently change project metadata. Project linking is a second, independent user action. Without an active project, the UI says the asset remains global.
- **Validation:** Existing project-service tests already cover exact-version linking, project asset listing, shared asset preservation and unlink semantics. Hosted Ubuntu/Windows CI pending.
- **Next:** stream detailed Image Studio progress into Agent Flow; add authoritative measured GPU/VRAM preflight and scheduling; then managed file/transfer operations, safe Git delivery/recovery, additional studio executors and final-stage CUA.


## Phase 23 — measured resource preflight (v1.6.178, 2026-12-18)

- **Implemented:** Task execution now performs a fresh host RAM preflight using measured free memory and a conservative reserve. A plan whose declared sequential peak RAM demand exceeds measured headroom is blocked before dispatch. A declared VRAM demand is compared only when fresh authoritative free-VRAM telemetry is present; unknown GPU/VRAM remains unknown and is surfaced as a warning. Stale telemetry is advisory, and non-sequential plans are rejected.
- **Result:** Execution returns the resource assessment; the local approval API reports resource blocks as service unavailable. No resource reservation or parallel scheduler is claimed.
- **Validation:** New deterministic resource scheduler tests are wired into Ubuntu/Windows CI. Await PR-head CI and post-merge main CI.
- **Next:** stream actual per-node Image Studio progress/results into the Agent Flow view; then add authoritative GPU/VRAM probes and job lifecycle/reservation semantics before enabling concurrent heavy studio work.


## Phase 23 — live task progress and Agent Flow foundation (v1.6.179, 2026-12-18)

- **Implemented:** Added a local SSE approval-stream endpoint that publishes actual execution preflight, node progress, completion and failure events. Existing JSON approval/decline API remains compatible. Client disconnect cancellation propagates through the task executor to the active studio adapter.
- **UI:** The Jinky creative task panel displays a live Agent Flow timeline from server events and offers a Stop task control. It identifies the actual stage/node and completion count; no simulated agent activity is shown.
- **Coverage:** Local HTTP integration test uses a registered test capability/executor to verify streamed preflight, executor progress and result payload.
- **Limits:** This is the first one-node Image Studio workflow surface, not the full multi-agent canvas, persistent job queue/recovery or telemetry for every studio. No live ComfyUI generation or Windows UI runtime acceptance claimed.
- **Next:** Build multi-node graph presentation and persistent cancellable task/job records; then expand direct studio adapters and managed-file/Git operations.


## Phase 23 — live ComfyUI VRAM preflight (v1.6.180, 2026-12-18)

- **Implemented:** Added optional engine-specific resource probes to capability metadata. Image Studio's probe reads the existing read-only ComfyUI `/system_stats` adapter and reports measured GPU name, total VRAM and free VRAM. Execution preflight samples this after capability health and before dispatch.
- **Safety:** Known insufficient free VRAM blocks dispatch. Missing device/free-memory fields remain unknown and warn; no configured model size or target-hardware assumption is substituted. The probe does not queue work, upload files, switch models or purge VRAM.
- **Coverage:** Test asserts Image Studio resource-probe registration and a low-VRAM injected provider prevents executor invocation. Ubuntu/Windows CI required.
- **Limits:** First ComfyUI device only; no provider for SD WebUI Forge, ACE-Step, MusicGen, Blender or other engines, and no resource reservation/queue for concurrent jobs. No live local GPU acceptance claimed.
- **Next:** Add per-engine probes and multi-GPU selection, then persistent resource-aware job lifecycle and the remaining studio adapters.


## Phase 23 — persistent task history foundation (v1.6.181, 2026-12-18)

- **Implemented:** Every approved task gets a UUID job record persisted before executor dispatch. Local list/detail endpoints expose recent jobs and ordered lifecycle events. Jinky UI shows recent history and refreshes after task completion/failure.
- **Data minimisation:** Stores generic summary, capability/node IDs, timestamps, state, completed IDs and up to 300 progress events. Does not persist prompts/inputs, base64 output or generated file bytes; shared outputs remain in Creative Asset Registry.
- **Retention:** Keeps up to 100 completed/recent records; running jobs are not pruned. Atomic temp-file/rename persistence and per-job mutation serialization avoid progress-event loss.
- **Limits:** No background queue, restart resumption, stale-running reconciliation or cross-process lock yet. Hosted Ubuntu/Windows CI required.
- **Next:** Add stale-job reconciliation and cancellation recovery, then multi-node Agent Flow graph view and durable task queue semantics.


## Phase 23 — interrupted task reconciliation (v1.6.182, 2026-12-18)

- **Implemented:** Persistent job records include the originating server process ID. Reading a job marked running from a different process reconciles it to failed with `server-restarted`, records that the final engine state could not be confirmed and persists the terminal event.
- **Safety:** Does not claim the external engine was cancelled, does not retry or kill processes, and tells the user to inspect the studio before retrying. Current-process jobs remain running.
- **Coverage:** Added a deterministic test using a persisted previous-process record; Ubuntu/Windows CI required.
- **Limits:** No continuation/resume after restart and no engine-specific reconciliation or resource reservation.
- **Next:** Add per-engine cancellation/recovery status where providers expose it, then complete multi-node Agent Flow graph and remaining studio adapters.


## Phase 23 — pannable Agent Flow graph canvas (v1.6.183, 2026-12-18)

- **Implemented:** Added a read-only SVG DAG canvas for validated task plans, using server execution order and explicit dependency edges. The user can pan the graph background, zoom and reset. Nodes display capability/operation/purpose and reflect actual server progress status.
- **Integration:** The Image Studio approval preview renders the graph and updates it from SSE task events. The pure layout function supports multiple layers and fan-in/fan-out graphs.
- **Coverage:** Deterministic layout tests cover dependencies, sibling placement, edges and empty/unknown dependencies; Ubuntu/Windows CI required.
- **Limits:** Current planner still creates one Image Studio node; no node editing/reconnection, agent-role planning, resource lanes, replay or multi-run compare. No browser/desktop visual acceptance claimed.
- **Next:** Add graph editing and multi-node plan generation/approval, then specialist role planning and studio adapters.


## Phase 23 — exclusive GPU task coordination (v1.6.184, 2026-12-18)

- **Implemented:** A process-wide FIFO lease serializes task nodes whose registered capability declares `exclusiveGpu`. The task executor acquires before calling the handler and releases in a `finally` block.
- **Fairness/cancellation:** Waiting nodes preserve FIFO order, emit a waiting progress event, can be cancelled through the existing request abort signal and have a ten-minute maximum queue wait. Queue timeout is reported as a resource-unavailable task error.
- **Isolation:** CPU/non-exclusive tasks do not take the lease. Existing measured resource preflight and capability health probes remain unchanged.
- **Limit:** The lock is scoped to one PanelForge server process; multiple PanelForge processes or independently launched engines are not coordinated by this primitive.
- **Next:** add provider-level GPU reservation/queue visibility where supported, continue multi-node Agent Flow authoring and specialist roles, then expand studio adapters and managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — user-authored multi-step Agent Flow plans (v1.6.185, 2026-12-18)

- **Implemented:** Jinky can now author a one-to-four-node sequential Image Studio graph. Each node has its own prompt and an explicit dependency on the previous node. Users can add/remove steps and review the complete graph/prompt set before approval.
- **Execution:** Reuses the same validated one-use task approval gateway and existing Image Studio executor for each node. The server runs nodes sequentially; each result is registered as a shared asset. The UI aggregates all previews/assets and task history retains the plan summary.
- **Safety:** Prompt input is bounded to 6000 characters per node; maximum four nodes. No model-generated plan execution, no parallel GPU work, no new engine route and no implicit approval.
- **Next:** add specialist-role plan proposals that emit inert validated graph data; then support multi-studio nodes only when a direct executor, tests and explicit approvals exist. Follow with graph editing/reconnection and managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending; no live generation or visual desktop acceptance claimed.


## Phase 23 — approved, version-backed workspace editing (v1.6.186, 2026-12-18)

- **Implemented:** Existing managed text files can be edited through a separate `workspace.update` tool. The Jinky Workspace Browser shows the selected file and opens an edit panel.
- **Optimistic concurrency:** Update preparation captures the current SHA-256. Execution rechecks it under a per-file write lock; if the file changed since preview, the update is rejected and the user must reload/review.
- **Version safety:** Before replacement, prior text and its verified hash are stored as a version record in managed project history. The new file is staged beside the target and atomically renamed. Writes are never retried automatically.
- **Access controls:** 128 KB text limit, allowlisted text extensions, sensitive credential/key exclusions, local-only API and one-use explicit approval. Realpath/symlink containment and cancellation checks remain in force.
- **Backup/restore:** Project ZIP export/import includes validated workspace version records and remaps them to the restored project ID.
- **Next:** add separately approved copy/move/rename and quarantine delete, then explicit folder grants and bounded upload/download/transfer workflows with checksums. Git mutation/recovery and final-stage CUA remain later gates.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — approved no-overwrite workspace copy (v1.6.187, 2026-12-18)

- **Implemented:** The Workspace Browser can copy an existing managed text file to a new relative path within the same project. Source content is read from the exact previewed SHA-256; stale source versions are rejected.
- **Destination safety:** Destination parent must exist; destination uses exclusive create-only semantics. Existing content is never overwritten. A failed attempt does not remove a pre-existing destination.
- **Approval:** Copy requires a distinct one-use approval ticket and confirmation. The original file is unchanged.
- **Limits:** Allowlisted text extensions, 128 KB maximum, realpath/symlink containment, sensitive credential/key exclusions, no automatic write retry.
- **Next:** approved move/rename with source-version preservation, then reversible quarantine delete and restore; afterwards explicit folder grants and bounded upload/download/transfer workflows.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — approved managed workspace move and rename (v1.6.188, 2026-12-18)

- **Implemented in this branch:** Workspace Browser supports moving a selected file to another existing folder and renaming it within its current folder.
- **Approval:** Both actions carry the source preview SHA-256 and require a separate project-bound one-use approval. Direct write execution remains forbidden.
- **No-overwrite/recovery boundary:** Destination creation is exclusive. The source inode and hash are rechecked before unlink; if verification fails, the original is retained and only the newly created destination is cleaned up.
- **Limits:** Allowlisted regular text files under 128 KB; same project workspace; existing destination parent; sensitive paths, links, directories, hidden/parent/absolute paths and cross-project operations rejected.
- **Next:** reversible quarantine delete and restore with durable metadata, approval, retention and recovery tests. Then folder grants and bounded import/export.
- **Validation:** Hosted Ubuntu/Windows CI pending.


## Phase 23 — approved reversible workspace quarantine and restore (v1.6.189, 2026-12-18)

- **Implemented in this branch:** The Workspace Browser can move a selected text file into recoverable quarantine and list retained records; restore puts it back at the original path.
- **Approval:** Quarantine and restore each require separate project-bound one-use approval tickets. Direct tool execution remains read-only except for quarantine metadata listing.
- **Durability and integrity:** File contents, source path, timestamp, mode, size and SHA-256 are written to managed project history before source unlink. Restore validates the record and file hash, creates the destination exclusively and removes the record only after verification.
- **No overwrite:** An existing original path blocks restore. Missing original folders must be recreated by the user first. No permanent, recursive or directory deletion.
- **Bounds:** Allowlisted regular UTF-8 text files under 128 KB; maximum 500 quarantine records per project.
- **Portable backups:** Quarantine records are validated on export/import and rebound to the restored project's new ID.
- **Next:** Add project-folder creation with explicit grants and then bounded import/export. Git delivery/recovery and final-stage CUA remain later gates.
- **Validation:** Ubuntu and Windows CI passed, including TypeScript, regression suites and production build (run 50235806858). PR #30 merged to main.

 
## Phase 23 — approved managed workspace folder creation (v1.6.190, 2026-12-18)

- **Implemented:** The Workspace Browser can create exactly one folder inside the active project's managed workspace. The parent folder must already exist; nested parent creation is not recursive. Existing folders are not reused or overwritten.
- **Approval:** `workspace.mkdir` is a project-write tool with a local-only, project-bound, one-use approval ticket. Direct execution remains read-only; the confirmation summary identifies the path and explicitly states that no recursion or overwrite occurs.
- **Path safety:** Relative paths only; hidden, parent, absolute, sensitive, reserved build/cache and Windows device-name segments are rejected. Parent traversal uses managed-root realpath/symlink checks. Folder creation uses exclusive non-recursive filesystem semantics and the existing workspace write lock.
- **Discovery:** `workspace.list` now returns bounded folder paths as well as files (500 combined entries, five levels deep), so empty folders are visible in the Workspace Browser.
- **Portable backups:** Project archive manifests now carry optional validated `folders` metadata. Empty workspace folders survive export/import; old schema-version-1 backups without this field remain supported. Import rejects traversal, hidden/reserved paths, file/folder collisions and excessive folder counts.
- **Tests:** Workspace primitive and listing, runner validation/dispatch, direct-write denial, one-use HTTP approval/replay rejection, and empty-folder project backup/restore.
- **Limits:** No recursive folder creation, folder move/rename/delete, arbitrary filesystem access, upload/download or external transfer.
- **Next:** Bounded workspace file import/export with strict formats, size limits, checksums and explicit approval; keep external network transfer and shell access excluded pending separate design.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## Phase 23 — approved bounded workspace text import and export (v1.6.191, 2026-12-18)

- **Import:** The Workspace Browser accepts a user-selected local UTF-8 text file up to 128 KB and imports it to a chosen relative path inside the active project workspace.
- **Approval and no-overwrite:** `workspace.import` is a project-write tool requiring a local-only, project-bound, one-use approval. The confirmation summary shows destination, byte size and SHA-256. Import creates a new file only; the parent must already exist and existing files are never overwritten.
- **Export:** `workspace.export` is a local-only read tool available only through the explicit user action. It exports a selected regular UTF-8 text file under 128 KB. The server computes SHA-256 from exact stored bytes and requires it to match the preview hash; the browser independently verifies the digest before initiating the download.
- **Formats and boundaries:** Reuses the strict allowlist of text extensions. Relative workspace paths only; symlinks, hidden/sensitive/parent/absolute paths, Windows device names, unsupported/binary files and files over 128 KB are rejected. No arbitrary local path access or server-side directory browsing.
- **Network boundary:** File selection and download occur in the user's browser. No external upload service, remote transfer, shell, executable-code or automatic background import/export is added.
- **Tests:** Import validation and create-only semantics, exact UTF-8 content and checksum, export size/encoding bounds, direct-write denial, one-use approval/replay rejection and local export route.
- **Next:** Design bounded Git delivery/recovery around reviewable diffs and explicit per-operation approval. Keep push, merge, branch deletion and remote mutation gated; no model-generated shell or arbitrary command execution.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## Phase 23 — Jinky local Git repository binding and read-only preflight (v1.6.192, 2026-12-18)

- **Implemented in source:** A separate project-bound local Git repository binding registry and local-only API for explicit folder linking, binding inspection, read-only preflight and unlinking.
- **Path and process safety:** Only folders inside the current user's home directory or administrator-configured `JINKY_GIT_ALLOWED_ROOTS` are eligible. PanelForge's own application directory, sensitive system/credential folders and symlink selections are blocked. Git runs through a fixed executable and argument arrays with no shell or model-generated commands, disabled prompts/global config, bounded output/concurrency, a ten-second timeout and cancellation when the client disconnects.
- **Preflight:** Reports canonical repository identity/path, branch/HEAD, credential-redacted remote, upstream, local ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow state and merge/rebase/cherry-pick state. Branch protection and remote permission remain Unknown; no remote request is made.
- **UI:** Added Local Git repository panel to Jinky Project Workspace, project-history events and a Live Action Feed. Unlinking removes only the binding record and leaves repository files unchanged.
- **Strict boundary:** No fetch, stage, commit, push, PR creation, merge, reset, clean, checkout, stash, shell or arbitrary command execution. G2 reviewable diff preparation, G3 remote delivery and G4 recovery remain unimplemented.
- **Validation:** Dedicated tests added to Ubuntu/Windows CI; PR-head CI pending. No local lint/build or actual Windows desktop acceptance claimed.
- **Dependencies/models/downloads/transfers:** None.


## Phase 23 — G1 Git repository preflight follow-up (v1.6.193, 2026-12-18)

- **UI acceptance alignment:** The Local Git Repository Live Action Feed now appends events oldest-to-newest and exposes the active stage, measured elapsed time while an operation is running, severity, expandable details, Clear and Collapse/Expand controls.
- **Remote redaction hardening:** Recognised HTTP(S), SSH and Git remote formats retain only safe host/repository identity with credentials and query fragments removed. Unsupported or malformed transport formats now display a generic redacted label instead of the raw value.
- **Tests:** Added a regression case for an unsupported custom remote containing a token-like query value.
- **Validation:** The earlier PR-head Ubuntu/Windows run passed before this follow-up. Re-run PR-head CI after these changes; do not treat G1 as fully accepted until the separate actual-Windows runtime check is completed.
- **Next:** Complete G1 CI/review and Windows acceptance; only then begin G2 reviewable diff preparation. G3 delivery and G4 recovery remain deferred.


- **Privacy hardening (v1.6.193):** The absolute local repository path remains in the local-only binding and local UI, but is no longer copied into portable Jinky project-history events. History records only the repository name, opaque identity, selected remote name and read-only status.

## Phase 23 — G1 Git preflight hosted validation and merge checkpoint (v1.6.194, 2026-12-18)

- PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; merged PR head: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed on the exact merged PR head. Both Ubuntu and Windows jobs passed TypeScript validation, the dedicated Jinky local Git preflight suite, configured regression tests and production build.
- G1 source remains local-only and read-only. G2 diff review/staging, G3 remote delivery and G4 recovery are not implemented.
- **Outstanding:** Actual interactive Windows desktop acceptance (Git executable discovery, allowed folder binding, read-only preflight, redaction and Live Action Feed) must still be performed and recorded. Hosted CI does not satisfy this runtime gate.
- **Next:** Complete G1 Windows runtime acceptance. Begin G2 only after that gate is satisfied.

## Phase 23 — G1 hosted validation and roadmap-wide desktop acceptance plan (v1.6.195, 2026-12-18)

- PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; exact tested head: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed Ubuntu and Windows on that exact head, including TypeScript, G1 preflight tests, configured regression suites and production build.
- **User decision:** Defer all hands-on desktop/runtime testing, including G1 Windows acceptance, until the complete PanelForge roadmap build is finished. This is a sequencing deferral, not a failed test or a blocker to subsequent approved implementation phases.
- **Next implementation:** Proceed with G2 bounded diff preview/review and explicit approval-controlled staging. Continue G3 and G4 as separate scoped increments after G2, retaining all automated tests, Ubuntu/Windows CI and approval/state-integrity gates.
- **Final acceptance:** At roadmap completion, execute the consolidated desktop acceptance checklist across the completed workflows and record observed outcomes. Do not claim runtime acceptance before then.
- **Scope boundaries:** G2 must not silently expand into G3 remote push/PR/merge or G4 recovery. No force-push, destructive reset/clean or implicit staging.

## Phase 23 — Jinky G2A bounded local diff preview (v1.6.196, 2026-12-18)

- **Implemented on feature branch:** Local-only endpoints discover eligible tracked text changes and eligible untracked UTF-8 text candidates; user must explicitly select untracked files before they appear in the preview.
- **Preview safety:** Hidden/secret/credential paths and likely secret-bearing content, unsupported, binary, symlink, non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB per diff, 256 KB total, and 128 KB for each selected untracked source file.
- **Stale-state protection:** Preview expires after two minutes and is bound to repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The state is rechecked after preview generation. Repositories with configured external clean/smudge/process filters are rejected before inspection to avoid executing filter commands.
- **UI:** Local Git panel offers candidate discovery, explicit tracked/untracked selection and expandable per-file diff review. Preview is read-only; no staging or commit occurs.
- **Automated tests:** Added dedicated G2A suite and Ubuntu/Windows workflow step. CI pending for this branch.
- **Next:** G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. No stage-all, commit execution, remote push/PR/merge or recovery in G2A.

## Phase 23 — Jinky G2A bounded local diff preview (v1.6.196, 2026-12-18)

- **Implemented on feature branch:** Local-only endpoints discover eligible tracked changed paths and untracked files; the user explicitly selects both tracked and untracked files before they appear in the preview.
- **Preview safety:** Hidden/secret/credential, unsupported, binary, symlink, non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB per diff, 256 KB total, and 128 KB for each selected untracked source file.
- **Stale-state protection:** Preview expires after two minutes and is bound to repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The state is rechecked after preview generation.
- **UI:** Local Git panel offers candidate discovery, explicit untracked selection and expandable per-file diff review. Preview is read-only; no staging or commit occurs.
- **Automated tests:** Added dedicated G2A suite and Ubuntu/Windows workflow step. CI pending for this branch.
- **Next:** G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. No stage-all, commit execution, remote push/PR/merge or recovery in G2A.

## Phase 23 — G2A merged; G2B explicit staging approval in progress (v1.6.197, 2026-12-18)

- **G2A merged:** PR #37 is in `main` as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu/Windows run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, configured test suites and production build.
- **G2B branch:** `phase-23/jinky-git-stage-approval` implements one-use, project/repository-bound approval for staging only explicitly previewed paths, followed by a reviewed commit-message preparation record.
- **Staging safety:** Two-step prepare/approve; ticket expires no later than preview expiry; revalidate HEAD, index/worktree fingerprints, binding identity and selected file snapshots; stale ticket consumed and rejected. Only literal pathspecs for approved paths are passed to `git add --`.
- **Bounds:** 5 MB per selected tracked file, 20 MB total staging payload; selected untracked files retain the 128 KB G2A limit. No stage-all.
- **Commit preparation:** Stores a 10-minute in-memory draft. No commit is created and no remote operation occurs.
- **Automated validation:** Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending for G2B.
- **Next:** Validate and merge G2B. Then proceed to G3 remote delivery, followed by G4 recovery, each separately gated. Desktop/runtime acceptance remains deferred until full roadmap completion.


## Phase 23 — G2B merged and hosted-CI validated (v1.6.198, 2026-12-18)

- **Merged:** PR #38, [Phase 23 G2B: one-use Git staging approval](https://github.com/Whippet-UK/PanelForge/pull/38), merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Exact tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`; [run 50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed Ubuntu and Windows TypeScript, configured test suites and production build.
- **Capability:** Two-step, project/repository/binding-bound one-use approval for staging only explicitly selected literal paths from a valid G2A preview. Stale repository state or selected-file changes reject the approval. Decline consumes the ticket without a write.
- **Commit preparation only:** A reviewed one-line commit subject and 10-minute in-memory preparation record are produced; `commitCreated: false`. No commit or remote operation occurs.
- **Limits:** 5 MB per selected tracked file, 20 MB total selected staging payload, and 128 KB per selected untracked source file. No stage-all.
- **Validation correction:** Initial CI exposed a test-only double-read of response bodies; assertions were corrected and the exact final head passed both platforms.
- **Next:** G3 remote delivery, implemented as a separate scoped increment. G4 recovery remains separate. Desktop/runtime acceptance stays deferred until the full roadmap build.


## Phase 23 — G3A public GitHub remote preflight (v1.6.199, 2026-12-18)

- **Implemented on branch:** `phase-23/jinky-git-remote-preflight`.
- **Scope:** Separate read-only endpoint verifies the identity and advertised HEAD of a public GitHub repository. Supports canonical HTTPS, standard SSH and SCP-style GitHub URLs.
- **Credential safety:** Rejects embedded URL credentials, query/hash and non-GitHub hosts. Remote inspection uses anonymous HTTPS only with `credential.helper=`, TLS verification enabled, redirects disabled and all non-HTTPS protocols denied. Fails closed if local Git config contains URL rewrites, HTTP credential headers, proxy/cookie/client-certificate settings or included config.
- **No mutation:** Uses bounded `git ls-remote --symref --exit-code`; does not fetch, update refs, stage, commit, push, create PRs or merge.
- **Result:** Returns canonical GitHub owner/repository, symbolic default branch, remote HEAD SHA and whether local HEAD matches. Branch protection and remote write permission remain Unknown; every write capability is false.
- **Tests:** Added route coverage for HTTPS/SSH normalization, remote HEAD parsing, embedded-credential rejection, unsupported hosts, unsafe local HTTP configuration, local-state preservation and local-request enforcement. Existing local Git repository CI step covers the G3A tests on Ubuntu and Windows.
- **G3B remains gated:** Authenticated remote writes and policy inspection are not implemented. A secure credential-provisioning model must be selected and reviewed before any push/PR/merge capability can be enabled.


## Phase 23 — G3A merged and hosted-CI validated (v1.6.200, 2026-12-18)

- **Merged:** PR #40 merged to `main` as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Exact tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`.
- **Hosted CI:** [Run 50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed Ubuntu and Windows TypeScript validation, all configured test suites (including the combined local/remote Git preflight tests) and production build.
- **G3A:** Anonymous public GitHub remote identity and symbolic HEAD inspection. Credential helpers disabled; HTTPS-only; TLS verified; redirects disabled; unsafe local config and embedded URL credentials rejected. No fetch or write.
- **G3B:** Authenticated remote write operations are not implemented. Branch protection and remote permission remain Unknown. A secure credential flow and authenticated policy inspection are mandatory before push/PR/merge.
- **G4:** Recovery remains a later separate increment. Desktop acceptance remains deferred until complete roadmap build.

## Phase 23 — G3B-1 authenticated GitHub policy preflight (v1.6.201, 2026-12-18)

- **Implemented on feature branch:** Fine-grained PAT authentication for the explicitly linked GitHub repository, using a local-only API route and an in-memory session bound to project, repository binding and remote identity.
- **Credential lifetime:** Maximum 10 minutes, auto-deleted at expiry, explicit revoke, and cleared on repository unlink. No token persistence, history, settings, Git config, URL, logs or UI echo; responses use no-store.
- **Policy checks:** Authenticated repository identity/default branch and account push permission; read-only branch SHA, protection and active ruleset checks. Unknown/404/denied policy responses fail closed rather than being interpreted as unprotected.
- **Private repositories:** Unlike anonymous G3A, authenticated G3B-1 obtains the default-branch head through the GitHub API and does not require anonymous `git ls-remote`; public and private GitHub repositories are supported.
- **UI:** Password input for fine-grained token, explicit token permission guidance, authenticated policy result and clear-session control. Token is cleared from the input immediately on submission.
- **No remote writes:** This increment does not create commits/branches, push, open PRs, merge or delete branches. All write capability flags remain false.
- **Tests added:** Token never echoed or persisted in returned payload; authenticated headers/redirect policy; exact repository and push permission; branch policy fail-closed; local-only route; explicit session revoke; local worktree unchanged.
- **Validation:** Source and tests committed to feature branch; hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime test performed.
- **Dependencies/models/downloads/transfers:** None.
- **Next:** Review current branch CI, correct findings, then deliver G3B-1 through PR. G3B-2 remains safe branch push and PR creation under a separate one-use approval; merge remains a later separately approved operation.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## Phase 23 — G3B-1 merge and hosted validation (v1.6.202, 2026-12-18)

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu/Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured tests and production build.
- **G3B-1 complete:** Fine-grained PAT input, 10-minute memory-only session, authenticated GitHub repository/default-branch/policy preflight, private repository support, UI and mock API coverage.
- **No remote writes:** Push, commit, branch, PR, merge and branch deletion remain disabled. Token Contents write and Pull requests write scopes remain unverified.
- **Next:** G3B-2 explicitly approved delivery branch push and PR creation; merge remains separately scoped.

## Phase 23 — G3B-2 approval-gated branch and PR delivery (v1.6.203, implementation in progress)

- Add local-only one-use delivery approval bound to the authenticated session, repository binding, commit-preparation record, exact local HEAD, index/worktree fingerprints, selected staged paths, reviewed subject, generated delivery branch and default base branch.
- Require local named default branch HEAD to equal authenticated remote default-branch SHA. Reject divergent or stale local/remote state rather than silently omitting local commits or changing the default branch.
- Create a GitHub commit from exact selected staged index blobs through the Git Data API, create a dedicated `panelforge/delivery/...` ref and open a PR against the default branch. Do not change local HEAD or update the remote default branch.
- Revalidate repository identity, push role, remote head, branch protection/rulesets, selected remote, local state and staged paths immediately before writes. Fail closed when delivery-branch rules apply or policy cannot be read.
- Contents write and Pull requests write token grants remain unverified by read-only checks. Handle denied writes explicitly; do not blindly retry non-idempotent ref/PR writes. If the branch exists but PR creation is unconfirmed, retain the branch and expose a compare link.
- No merge, default-branch push, force-push, branch deletion or G4 recovery. Desktop acceptance remains deferred until the complete roadmap build.
- Source, UI and tests are being prepared on `phase-23/jinky-git-delivery-branch-pr`; Ubuntu/Windows CI and PR review are pending.

## Phase 23 — G3B-2 merged: approved delivery branch and PR creation (v1.6.203, 2026-12-18)

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Validation:** Exact PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) pending.
- G3B-2 creates a remote GitHub commit from exact selected staged blobs, a dedicated `panelforge/delivery/...` branch and a PR against the default branch, all under a one-use approval. Local HEAD and remote default branch are not changed.
- Exact staged content hashes are captured during the original staging approval and rechecked before remote delivery. Extra staged paths, stale state, unsupported modes, binary/secret-like content and active delivery-branch rules fail closed.
- No PanelForge default-branch push, PR merge, force-push or branch deletion capability. Next G3 increments must separately add safe fast-forward delivery, check/review-aware merge and explicit cleanup. G4 recovery remains separate.


## Phase 23 implementation checkpoint — G3C read-only PR checks and review inspection (v1.6.204)

- G3B-2 delivery branch and PR creation are merged and hosted-CI validated (PR #44; post-merge run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed Ubuntu/Windows).
- G3C adds read-only inspection of the exact delivery PR associated with the active memory-only auth session. It reports required status contexts, check runs, legacy statuses, branch protection/rulesets and latest submitted review state per reviewer.
- The inspection route validates the repository, generated branch, default branch and exact delivered head SHA. PR references expire with the auth session and are cleared on revoke, re-authentication and unlink.
- No merge, default-branch push, branch deletion or review-thread resolution is enabled. Full merge eligibility is not claimed.
- G3C merged in PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121); post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed both platforms. Desktop/runtime acceptance remains deferred until the complete roadmap build.


## Phase 23 — G3D approval-gated pull-request merge (v1.6.205; hosted validation passed, PR merge pending)

- Add a local-only merge assessment and separate two-minute one-use approval for the exact delivery PR bound to the active memory-only GitHub session.
- Revalidate repository/remote identity, PR base/head, target branch SHA, mergeability, active branch policy, required checks, latest reviews and required review-thread resolution at preparation and immediately before merge.
- Bind approval to exact PR head SHA, target branch SHA, selected allowed merge method and assessed-state fingerprint. Any change, expiry, replay, rebind, unlink or session revocation blocks the operation.
- Use one SHA-pinned GitHub merge request; never blindly retry. Reconcile only through GET requests and verify the resulting merge commit is reachable from the target default branch.
- Fail closed on unreadable/truncated checks, insufficient approvals, changes requested, unresolved conversations, unknown active rulesets or unsupported active rule types. GitHub protected-branch enforcement remains the final authority; no bypass is used.
- No default-branch push, force-push, branch deletion/cleanup, review-thread resolution or G4 recovery is included.
- Source/UI/tests are implemented on `phase-23/jinky-git-pr-merge-gate`; hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed; PR review and merge are pending. No local tests/build or desktop runtime acceptance claimed.
- No dependencies, models, downloads or cross-project transfers changed.


## Phase 23 — G4 local Git recovery (implementation in progress)
- Implement bounded pre-staging snapshots of the exact Git index and repository identity/state.
- Offer read-only eligibility inspection, followed by a fresh two-minute one-use approval to restore the saved index.
- Restore only the index, atomically through the Git index lock file; never alter the working tree. Re-read and verify the restored index.
- Fail closed when branch, HEAD, index or worktree state changes; snapshots are memory-only for up to 30 minutes and limited to 16 MB per index and 64 MB aggregate snapshot memory.
- Worktree restore, stash/apply, reset/clean, branch movement and remote rollback remain out of scope for this increment.
- Source/UI/tests are on phase-23/jinky-git-recovery; exact head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed hosted Ubuntu/Windows CI run 50409400879. PR #49 review/merge pending. Full desktop acceptance remains deferred until roadmap implementation is complete.


## Phase 23 — G3E merged; G3F direct fast-forward delivery in progress (v1.6.208, 2026-12-19)
- G3E approval-gated cleanup of the exact merged delivery branch merged in PR #50 as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`; exact PR head passed Ubuntu/Windows hosted CI run 50414944813.
- G3F adds a separate direct fast-forward route only for explicitly unprotected default branches with a complete empty active-ruleset list and exact local/remote HEAD equality. One-use approval, exact staged content, normal non-force push, no retry and GET-only reconciliation are mandatory. Direct and PR-delivery approvals for one preparation are mutually exclusive; local HEAD/index stay unchanged after remote delivery.
- Protected/unknown policy continues through the existing PR route. PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`; exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318). No dependency/model/download/transfer changes.


## Phase 23 — G3F fast-forward delivery correction (v1.6.209, 2026-12-19)
- Corrected G3F object transport: build the approved staged tree and commit object locally so a normal Git push can transmit the complete object graph. Verify exact tree and sole parent before pushing.
- Commit author/committer identity comes from the authenticated GitHub user and its noreply address. No local branch/ref, HEAD or index movement occurs; the commit object remains unreferenced locally after the push attempt.
- Re-read staged content and local fingerprints immediately before the push. Keep policy, session, binding and remote-head revalidation; normal non-force push, no retry, and GET-only reconciliation remain mandatory.
- Corrected the hosted-test policy assertion and ruleset fixture collision; added an active-ruleset blocking assertion. Exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318); PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`. No separate post-merge CI run was returned; desktop/runtime acceptance is deferred.

- Follow-up CI [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed one further test-only mismatch: the diff-preview endpoint returns HTTP 200, not 201. The assertion is corrected; a fresh Ubuntu/Windows run is required.

- Hosted run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) safely blocked before the push when the exact commit-parent parser failed to split Git's space-delimited output. Replaced the escaped whitespace expression with explicit space splitting and retained the exact two-field parent assertion. Fresh Ubuntu/Windows validation pending.


## Phase 23 — approval-gated AudioDeck project creation adapter (v1.6.210, 2026-12-19)

- Added the first direct AudioDeck task executor: `audio-deck:create-project`.
- The operation accepts only a bounded project name and one of the five existing AudioDeck production types. It reuses the existing local project-creation API and returns a validated project identity.
- The capability is user-review permissioned, so the existing server-held one-use task approval is required before project creation. The adapter is registered once with Jinky task services.
- The operation creates an empty project only; it does not create scenes/script rows/speakers, import assets, generate speech, start FFmpeg or alter existing projects.
- Added focused validation for request bounds, loopback-only routing, response identity, API errors, cancellation and task-plan approval requirements. Added the test to the dual-platform hosted validation workflow.
- **Status:** Implemented on `phase-23/jinky-audiodeck-project-creation`; hosted Ubuntu/Windows validation pending. No local test/build or Windows runtime acceptance claimed.
- **Dependencies/models/downloads/transfers:** None. No change to Jinky voice, Music Studio, Gina_AI or model binaries.
- **Next:** Review the branch diff and run required Ubuntu/Windows CI; fix any in-scope failures before merging. Continue with the next direct-service adapter or authorised transfer increment; keep CUA last.

## Phase 23 — AudioDeck project creation merged (v1.6.211)

- Jinky's first direct AudioDeck executor, `audio-deck:create-project`, is merged to `main` in PR #52 (`adeb82dc102e9c4d3ff58ba152c997b2a598bb69`).
- Exact tested PR head `af9ec0b3bf00006f147f4348472d35660ee52266` passed Ubuntu/Windows hosted CI run [50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738), including TypeScript, adapter and regression tests and production builds.
- The operation is one-use user-review approval-gated, loopback-only and creates an empty project only. No dependencies/models/downloads/transfers were added.
- Hosted CI does not establish local Windows desktop/runtime acceptance. Phase 21 runtime validation remains a separate user acceptance gate. StreamInject remains undecided; CUA remains the final implementation stage.

## Phase 23 — read-only AudioDeck project summaries (v1.6.212)

- Jinky can inspect a selected AudioDeck project by exact UUID through the dedicated local summary endpoint.
- Output is restricted to project identity/timestamps, production type, scene/script-row/speaker/job/asset/timeline counts and generation-job state totals. Script text, speaker details, asset identifiers and storage paths remain inside the AudioDeck service and are not returned.
- Separate `audio-deck-read` capability is read-only and requires no write approval. Adapter is loopback-only, no-store, response-capped, cancellable, timed and never retried.
- Focused API/adapter/planner tests and dual-platform workflow registration added. Exact PR head `01de4031b4948697192a67fbfbb48254ff445d32` passed all 38 workflow steps on Ubuntu and Windows in [run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302); PR [#54](https://github.com/Whippet-UK/PanelForge/pull/54) merged as `a823c077f9baa88181788655c3b621c87587897b`.
- No local tests/build or Windows desktop/runtime acceptance claimed. CUA remains final implementation stage; StreamInject remains undecided.
- CUA remains the final implementation stage; StreamInject remains undecided.


## Phase 23 — read-only AudioDeck generation-job status (v1.6.213)

- Jinky can inspect one generation job by exact project and job UUID through a dedicated local summary endpoint.
- Output contains only state, timestamps and completed/total chunk counts. Generation input, spoken text, speaker/scene/script-row IDs, event messages, error details, take IDs and output asset references remain inside AudioDeck.
- Uses the existing read-only `audio-deck-read` capability. No write approval; no job start/retry/cancel/edit controls are exposed.
- Loopback-only adapter, 64 KiB response cap, 10-second timeout, cancellation, no retries; focused API/adapter/planner tests added to Ubuntu/Windows CI.
- Initial run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu; Windows exposed an existing export-job status-file rename race during concurrent reads/writes. Per-job serialization now covers both status reads and writes, and failed writes clean up their temporary files. Fresh dual-platform validation pending. CUA remains final implementation stage; StreamInject remains undecided.


## Phase 23 — read-only AudioDeck project index (v1.6.214)

- Added a dedicated local `GET /api/unified-audio-deck/projects/index` endpoint for safe project discovery. It returns at most 50 project identities, production types, timestamps and bounded scene/script-row/speaker/job counts.
- Scan limits: at most 1,000 candidate files and 200 project reads; project documents larger than 8 MiB are skipped; unreadable entries are counted; capped results are explicitly marked truncated.
- Added the `audio-deck-read:project-index` operation with no user-supplied filters, paths or IDs, no write approval and no mutation. Script text, speaker details, generation input, events, errors, take IDs, asset references and storage paths are excluded.
- Added a loopback-only adapter, 64 KiB response cap, 10-second timeout, cancellation, no retry, strict schema/UUID/count validation, API privacy coverage and planner/adapter tests in Ubuntu/Windows CI.
- No dependencies/models/downloads/transfers. Hosted validation and PR merge are pending. No local tests/build or Windows desktop/runtime acceptance claimed. CUA remains final; StreamInject remains undecided.


## Phase 23 — AudioDeck project index merged (v1.6.215)

- PR [#57](https://github.com/Whippet-UK/PanelForge/pull/57) merged as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- Exact tested head `822487b60ab463162b6f6addc6e3de39cc9a6985` passed Ubuntu and Windows hosted CI run [50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756), including TypeScript, AudioDeck API/privacy, Jinky project-index adapter/planner tests and production builds.
- Post-merge main validation [50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) was queued; verify both jobs separately.
- No local tests/build or Windows desktop/runtime acceptance claimed. Phase 21 runtime acceptance remains separate; CUA remains final and StreamInject undecided.

## Phase 23 — read-only AudioDeck backup recovery status (v1.6.216)

- Added Jinky operation `audio-deck-read:recovery-status` for one exact project UUID. It reports backup availability, timestamp, safe project name/count metadata and restore eligibility only; no backup content or restoration action is exposed.
- Hardened the local recovery endpoint with no-store headers, regular-file and managed-path checks, an 8 MiB inspection ceiling and structural/asset-reference validation.
- Added a loopback-only adapter with strict response schema, 64 KiB cap, 10-second timeout, cancellation and no retries.
- Added API privacy and oversized-backup tests, adapter/planner tests, package script, dual-platform CI step, Help catalogue and documentation.
- Hosted validation pending. No local tests/build or Windows desktop/runtime acceptance claimed. CUA remains final; StreamInject remains undecided.


## Phase 23 — approval-gated AudioDeck scene creation (v1.6.217, 2026-12-19)

- Added the direct Jinky operation `audio-deck:add-scene` for an existing project, accepting one exact project UUID, a 1–160 character title and optional notes up to 1,000 characters.
- AudioDeck appends under its per-project write lock, assigns a UUID and continuous next order, enforces the 1,000-scene ceiling and returns only the created scene metadata plus project timestamp.
- The operation uses the existing `audio-deck` capability with `user-review` permission and the existing one-use approval gateway. No approval means no scene is created.
- The adapter uses loopback HTTP, strict input/output allowlists, a 32 KiB response cap, 10-second timeout, cancellation and no retries. Tests cover API validation, response validation, planner routing and approval requirement.
- **Status:** PR #60 merged as f974f19b374df0fae1c44231baaaf7cc4a93bd96; exact-head run 50433177789 and post-merge main run 50434526222 passed Ubuntu and Windows. No local checkout/tests/build or Windows desktop/runtime acceptance claimed.
- No dependencies, models, downloads, external transfers or cross-studio writes. CUA remains final; StreamInject remains undecided.
- Exact source and project-documentation snapshots created as `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md`, indexed in the archive README.


## Phase 23 — approval-gated AudioDeck draft script-row creation (v1.6.218, 2026-12-19)

- Added Jinky audio-deck:add-script-row for an exact existing project and scene, with bounded script text and an optional existing speaker UUID.
- AudioDeck appends one draft row under its existing per-project write lock, preserves supplied text/line breaks, assigns a UUID and continuous per-scene order, enforces a 20,000-row project limit and validates resulting script structure.
- The local endpoint returns row metadata only; script text is not echoed to the task runner. Task-plan text limit is 6,000 characters; local API limit is 100,000 characters.
- The operation uses user-review permission and the one-use approval gateway. It does not mark rows ready, add speakers, import media, change the timeline or start synthesis.
- Loopback-only adapter, strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. API, adapter and planner tests are registered in Ubuntu/Windows CI.
- **Status:** PR #61 merged as be885f84accb7336b3bf60e299258321e8c00510. Exact head a40736aeb859f58c942b373fa8507a9e289436bf passed 44/44 Ubuntu and 44/44 Windows steps in run 50435900099. No local Windows desktop/runtime acceptance claimed.
- No dependencies, models, downloads, external transfers or cross-studio writes. CUA remains final; StreamInject remains undecided.


## Phase 23 — approval-gated AudioDeck metadata-only speaker creation (v1.6.219, 2026-12-19)

- Added Jinky audio-deck:add-speaker to create one speaker record in an exact AudioDeck project with a name and optional language/accent metadata.
- AudioDeck appends under its per-project write lock, assigns a UUID, validates the full project structure and enforces a 500-speaker cap. The endpoint returns only speaker metadata and project timestamp.
- The operation uses the existing user-review permission and one-use approval gateway. It does not assign an engine voice, attach voice-reference samples, create a consent record, change script rows or start synthesis.
- Loopback-only adapter, strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. API, adapter and planner tests are registered in dual-platform CI.
- **Status:** PR #63 merged as 6750deef3948486fe19ede81b445cb22ed0d774c. Exact head fe7cce6da56cfd5458731622d316656dfc93f915 passed 45/45 Ubuntu and 45/45 Windows steps in run 50437495373. Post-merge main run 50437804608 was pending at documentation snapshot time. No local Windows desktop/runtime acceptance claimed.
- No dependencies, models, downloads or external transfers. CUA remains final; StreamInject remains undecided.


## Phase 23 — read-only AudioDeck project outline (v1.6.220, 2026-12-19)

- Added local GET /api/unified-audio-deck/projects/:id/outline for one exact project UUID. Returns project identity, bounded scene metadata, paginated script-row IDs/scene/speaker references/order/status and safe speaker ID/name/language/accent metadata.
- Pagination accepts rowOffset 0–20,000 and rowLimit 1–500 (default 250). Collection ceilings: 1,000 scenes, 20,000 script rows and 500 speakers. Duplicate/malformed IDs, invalid references/statuses, unsupported fields and inconsistent metadata fail closed.
- Spoken text, pronunciation/delivery notes, speaker notes, voice IDs, reference samples/consent, generation inputs/events/errors, timeline data, asset IDs and paths are excluded. No-store, loopback-only adapter, 256 KiB response cap, 10-second timeout, cancellation and no retries.
- Registered audio-deck-read:project-outline with read permission; no write approval and no mutation. Added API, adapter, planner and Ubuntu/Windows CI coverage plus in-app Help explanation.
- No dependencies, models, downloads, external transfers or cross-studio writes. PR #65 merged as 3ac8b3265b251af2edc6c56c20df731be6a1308e after 46/46 Ubuntu and Windows steps passed in run 50439260349; post-merge main run 50439521128 also passed both platforms. No local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA remains final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated AudioDeck script-row readiness (v1.6.221, 2026-12-19)

- Added local POST /api/unified-audio-deck/projects/:id/script-rows/:rowId/ready. It accepts only exact project/row UUIDs and an empty request; marks one existing non-empty row Ready under the per-project lock, validates scene/speaker references and returns metadata only.
- The operation is idempotent and requires the existing one-use user-review approval through audio-deck:mark-script-row-ready. The loopback adapter has strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries.
- Script text, voice IDs, reference samples/consent, generation inputs, media and timeline content are not returned or changed. Ready state does not start synthesis or create a generation job; user review in AudioDeck remains the prerequisite.
- Added API persistence/privacy tests, adapter validation/loopback/response/cancellation tests, planner routing, package script, Ubuntu/Windows CI step and in-app Help/project catalogue entries.
- No dependencies, models, downloads, transfers or Jinky inference/voice changes. PR #66 merged as 84738354f0f9212bdc08ba49f2a70abb3c767454 after exact-head run 50441223825 and post-merge main run 50441642488 both passed 47/47 Ubuntu and 47/47 Windows steps. No local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated AudioDeck speech generation (v1.6.222, 2026-12-19)

- Added Jinky audio-deck:generate-script-row for one exact Ready script row; task inputs are only project/row UUIDs, with no script text, voice ID, model name, output path or external URL.
- Uses the existing local AudioDeck endpoint, which verifies Ready/non-empty row state, inspects the local Kokoro CPU engine and checks the selected voice against detected installed voices when the engine reports them.
- The operation requires fresh one-use user-review approval. Capability resource demand is estimated at 2,048 MiB RAM and sequential execution, enabling measured task-resource preflight. AudioDeck serialises CPU-heavy generation/export work at concurrency 1.
- The loopback adapter uses a 10-second timeout, cancellation, no retries, a 32 KiB response cap and a strict safe result containing only job UUID/state/engine/timestamp and Unverified rights warning. Private generation input, voice IDs, speaker identity, events, take IDs and asset paths remain local.
- Follow-up progress uses the separate read-only job-status operation. After a timeout or ambiguous result, inspect AudioDeck's project job history before requesting another take. Model/voice rights remain Unverified; no commercial-use or redistribution permission is implied.
- Added adapter validation/privacy/engine/approval-routing tests, Ubuntu/Windows workflow step and in-app Help guidance. No new models, dependencies, downloads, remote services or Jinky inference/voice changes.
- PR #70 merged as ad0fe421461fb718b4f55251288e72eb7e0ef736 after exact-head run 50443232039 and post-merge main run 50443557512 both passed 48/48 Ubuntu and 48/48 Windows steps. No local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated fixed Blender sphere preset (v1.6.223, 2026-12-19)

- Completed the previously missing fixed Blender Python preset script at server/services/scripts/jinky_blender_primitive.py, matching the path referenced by jinky-blender-presets.ts.
- Added Jinky blender:create-sphere-preset with exact project UUID and enumerated 2d_sprite / 3d_glb / both modes only; fresh one-use user-review approval is required.
- Script uses Blender factory startup, disables auto-execution, creates one fixed UV sphere and emits only a 512×512 transparent Workbench PNG, GLB or both. No arbitrary scripts, add-ons, shell commands, network access or downloads.
- Added child-process cancellation, 180-second timeout, single-active-job guard, regular-file validation, 50 MiB per-output ceiling and 500-project-asset preflight.
- Adapter sanitises asset records to public IDs/versions/name/media family/size/SHA-256 and Unverified licensing metadata; private storage paths are excluded. Capability declares 4,096 MiB estimated RAM and sequential execution.
- Added adapter/planner/script-shipping tests, package script, Ubuntu/Windows CI step and in-app Help guidance. No Blender executable or package was installed; executable/runtime compatibility and actual Windows render/export remain unverified pending consolidated desktop acceptance.
- No new dependencies, models, downloads, transfers, or Jinky inference/voice changes. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio standby and Phase 24 undecided.


## Phase 23 — read-only Music Studio and ACE-Step status (v1.6.224, 2026-12-19)

- Added music-studio-read:inspect-status as a read-only capability for local Music Studio/ACE-Step health and model inventory.
- Calls existing GET /api/music-studio/status only. It does not load/unload models, start jobs, import files or mutate Music Studio.
- Adapter is loopback-only, 7-second timeout, cancellation, no retries and 64 KiB response cap. Returns bounded health/model metadata only; excludes provider URL, model cache paths, worker path, local audio paths, logs and output paths.
- Offline service is represented as connected=false rather than a failed write/task. Model presence/load state does not imply licence or redistribution rights.
- Added adapter privacy/health/offline/cancellation tests, planner read-permission coverage, package script, Ubuntu/Windows CI step and in-app Help.
- Music Studio generation remains a separate user-review operation; no generation executor or new dependency/model/download was added. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio standby and Phase 24 undecided.


## Phase 23 — approval-gated AudioDeck speech-job cancellation (v1.6.225, 2026-12-19)

- Added local POST /api/unified-audio-deck/projects/:id/jobs/:jobId/cancel for exact project/job UUIDs and an empty body. Queued/running jobs can be cancelled; the endpoint returns only safe job state/chunk counts and project update timestamp.
- Added per-job AbortController registration, propagation into the local Kokoro sidecar fetch, cancellation checks between chunks and before output finalization, Cancelled event/state and checkpoint retention. Cancelled state is not overwritten by later worker error/completion handling.
- Cancellation and final output registration are serialized under the per-project lock. Jobs in final output registration return 409 (not cancellable); completed/failed/cancelled jobs return unchanged and preserve project timestamp. Queued jobs can be cancelled before worker dispatch.
- Added Jinky audio-deck-control:cancel-generation under a separate 128 MiB low-resource user-review capability/one-use approval, loopback adapter, strict response allowlist, 16 KiB cap, 10-second timeout and no retries.
- Added API queued-job cancellation/idempotency/privacy tests, adapter validation/loopback/cancellation tests, Kokoro AbortSignal propagation test, planner routing, package/Ubuntu/Windows workflow step and in-app Help/catalogue guidance.
- No dependencies, models, downloads, transfers or Jinky inference/voice changes. Hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — read-only Blender executable status inspection (v1.6.226, 2026-12-19)

- Added local GET /api/jinky/blender/status, restricted to this PC; returns only configured executable availability and a short reason, never the executable path.
- Added Jinky blender-read:blender-status under read-only permission with 64 MiB estimate. It does not launch Blender, inspect projects/add-ons/exporters, render or claim runtime compatibility.
- Added strict empty-input/response validation, loopback-only adapter, 16 KiB response cap, five-second timeout, cancellation/no retries, adapter tests, planner routing, Ubuntu/Windows CI step and in-app capability catalogue entry.
- The existing fixed Blender sphere PNG/GLB preset remains a separate one-use-approved operation. No dependencies, downloads, models or transfers. Hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated AudioDeck speech-job cancellation (v1.6.224, 2026-12-19)

- Added local POST /api/unified-audio-deck/projects/:id/jobs/:jobId/cancel for exact project/job UUIDs and an empty body. Queued/running jobs can be cancelled; the endpoint returns only safe job state/chunk counts and project update timestamp.
- Added per-job AbortController registration, propagation into the local Kokoro sidecar fetch, cancellation checks between chunks and before output finalization, Cancelled event/state and checkpoint retention. Cancelled state is not overwritten by later worker error/completion handling.
- Cancellation and final output registration are serialized under the per-project lock. Jobs in final output registration return 409 (not cancellable); completed/failed/cancelled jobs return unchanged and preserve project timestamp. Queued jobs can be cancelled before worker dispatch.
- Added Jinky audio-deck-control:cancel-generation under a separate 128 MiB low-resource user-review capability/one-use approval, loopback adapter, strict response allowlist, 16 KiB cap, 10-second timeout and no retries.
- Added API queued-job cancellation/idempotency/privacy tests, adapter validation/loopback/cancellation tests, Kokoro AbortSignal propagation test, planner routing, package/Ubuntu/Windows workflow step and in-app Help/catalogue guidance.
- No dependencies, models, downloads, transfers or Jinky inference/voice changes. Hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed. Phase 23 remains underway; CUA final, StreamInject undecided, Phase 19 Video Studio on standby and Phase 24 undecided.


## Phase 23 — approval-gated MusicGen Small generation and cancellation (v1.6.227, 2026-12-19)

- Added a Jinky task adapter for cached `facebook/musicgen-small` only, with a bounded 1–30 second duration, strict prompt/options allowlist, loopback-only API access and one-use user-review approval.
- Added a separate low-resource `music-studio-control:cancel-musicgen-generation` capability accepting only an exact Music Studio job UUID. It cancels only local MusicGen child processes; ACE-Step is excluded because its current API does not expose task cancellation.
- Fixed Music Studio worker cancellation so the active heavy-job slot remains held until the child process actually exits. The task adapter polls through worker exit and shared-asset finalization, keeping the orchestrator's exclusive GPU lease for the full operation; cancellation does not release that lease on request acceptance alone. The lease is scoped to Jinky task execution and does not coordinate direct studio UI workers or external applications.
- Generation demand is declared as 4,096 MiB RAM + 4,096 MiB VRAM, exclusive GPU and sequential; cancellation is 128 MiB RAM with no GPU dependency. Missing local MusicGen weights fail closed; no downloads are attempted. Exact model/output rights remain Unverified.
- Added adapter, routing and worker-cancellation eligibility tests, package scripts, Ubuntu/Windows workflow steps and feature-catalogue explanations. No dependencies, models, downloads, external transfers, Gina_AI changes or local runtime tests. Hosted CI and actual Windows/RTX 3070 Ti acceptance remain pending; Phase 23 is still underway and CUA remains its final implementation stage.


## Phase 23 — read-only Jinkymark Render Studio (SD WebUI Forge) status inspection (v1.6.229, 2026-12-19)

- Added local-only, `no-store` `GET /api/local-sd/status` in `server.ts` querying loopback `http://127.0.0.1:7860` without accepting caller-supplied URLs.
- Added `render-studio-read:inspect-status` (`server/services/jinky-render-studio-status-adapter.ts`) with read permission, 128 MiB RAM estimate, empty input check, 7-second timeout, cancellation, no retries, 64 KiB response cap, and strict bounded inventory projection (`activeModel`, `models`, `samplers`, `loras`). Local paths, provider URLs, and diagnostics are excluded.
- Added planner rule and status-intent guard in `server/services/jinky-creative-capabilities.ts` so Render Studio/Forge status checks do not also select generation capabilities. Registered the executor in `server/services/jinky-task-services.ts`.
- Added unit/routing tests (`tests/jinky-render-studio-status-adapter.test.ts`, `tests/jinky-creative-capabilities.test.ts`), `test:jinky-render-studio-status` script, GitHub workflow step, and in-app/project catalogue documentation.
- No dependencies, models, downloads, external transfers, or `C:\Gina_AI` changes. Verified in container: `test:jinky-render-studio-status` (4/4), `test:jinky-creative-capabilities` (24/24), `test:jinky-task-services` (2/2), `tsc --noEmit`, and Vite build passed. Live Windows SD WebUI Forge runtime acceptance remains pending. Git push/PR handled outside this container. Phase 23 remains underway; CUA remains final, Phase 19 Video Studio on standby, Phase 24 undecided.


## Phase 23 — compact licence bar, wireframe avatar wiring & read-only Image Studio / Asset Registry adapters (v1.6.230, 2026-12-19)

- Redesigned `ModelLicenseNotice` into a compact collapsible summary bar (`Details` / `Hide details`, `aria-expanded`, `aria-controls`) preserving visible non-hover status/warnings while reclaiming vertical space across Jinky, Image Studio, Render Studio, Music Studio, Font Studio, and GIF Story.
- Wired `WireframeVoiceAvatar` into `JinkyServiceWorkspace` with a persisted header toggle (`Avatar` / `Avatar On`), docked panel above Live Action Feed (with built-in floating HUD mode), `autoTapSpeechAudio` hook into `JinkySpeechQueue`, and `isThinking` scan wave. Tightened `src/App.tsx` top header responsive spacing so the Display Window button does not clip on medium viewports.
- Added read-only `image-studio-read:inspect-status` (`server/services/jinky-image-studio-status-adapter.ts`) wrapping `inspectComfyUi` (strips provider URLs, 128 MiB estimate) and read-only `creative-asset-read:inspect-assets` (`server/services/jinky-creative-asset-inspect-adapter.ts`) listing exact-version assets from loopback `GET /api/creative-assets` (strict filter allowlist, strips `storagePath`, 64 MiB estimate).
- Registered both capabilities/guards in `server/services/jinky-creative-capabilities.ts`, registered both executors in `server/services/jinky-task-services.ts`, and added unit/routing tests, npm scripts, CI workflow steps, and Help/catalogue updates.
- No dependencies, models, downloads, external transfers, or `C:\Gina_AI` changes. Phase 23 remains underway pending: Windows local runtime acceptance (Forge, ComfyUI, Kokoro, ACE-Step, Blender, RTX 3070 Ti), approval for any new packages (e.g. `three` for 3D GLB Inspector), broader studio write/mask workflows, and final-stage CUA. Phase 19 Video Studio remains on standby; Phase 24 remains undecided.


## Phase 23 — asset SHA-256 verification & unified live studio health panel (v1.6.231, 2026-12-19)

- Added `creative-asset-read:verify-asset` (`server/services/jinky-creative-asset-verify-adapter.ts`) for read-only exact-version SHA-256 verification without exposing storage paths.
- Added `server/services/jinky-studio-health.ts` and local-only `GET /api/jinky/studios/health` aggregating real read-only status across Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, and Asset Registry count.
- Surfaced both on-demand inside `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (**Check studio health**, **Inspect shared assets**, per-asset **Verify** button, accessible `InfoTooltip`).
- Added unit/routing tests (`tests/jinky-creative-asset-verify-adapter.test.ts`, `tests/jinky-studio-health.test.ts`, `tests/jinky-creative-capabilities.test.ts`), npm scripts, and CI steps.
- No dependencies, models, downloads, external transfers, or `C:\Gina_AI` changes. Phase 23 remains underway pending Windows runtime acceptance, approval for any new packages (e.g. `three` for 3D GLB Inspector), broader studio write/mask workflows, and final-stage CUA.


````

## `docs/project/PHASE_DELIVERY_LOG.md`

````markdown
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


## v1.6.122 — Phase 21.1 shared asset and AudioDeck project foundations

### User approval
The user explicitly approved the Phase 21 implementation plan on 2026-12-17. This delivery implements only the first Stage 21.1 backend foundation. It does not authorise later stages or engine/model acquisition.

### Files in this batch
- Created: `src/types/creativeAssets.ts` (shared asset contracts)
- Created: `src/types/unifiedAudioDeck.ts` (AudioDeck project, job/take/event and resource-gate contracts)
- Created: `creative-asset-services.ts` (local registry, safe registration, metadata/content/verification APIs)
- Created: `unified-audio-deck-services.ts` (local project create/list/read/update and atomic backup storage)
- Modified: `server.ts` (register local-only services)
- Modified: `music-studio-services.ts` (publish generated/imported Music Studio outputs)
- Modified: `.env.example` (document optional storage roots)
- Modified: `.gitignore` (exclude local registry/project data)
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (approval and implementation checkpoint)
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (implementation checkpoint)
- Modified: `BUILD_ROADMAP.md` (approval and active stage status)
- Modified: `PROJECT_FEATURE_CATALOG.md` (accurate backend availability note)
- Modified: `README.md` (accurate implementation status)
- Modified: `PROJECT_ISSUES_AND_FIXES.md` (PLAN-004 approval and status)
- Modified: `docs/WORK_SESSION_HANDOVER.md` (resume point)
- Modified: `PHASE_DELIVERY_LOG.md` (this entry)
- Modified: `PROJECT_CHANGELOG.md` (v1.6.122)
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md` (exact snapshots)

### Implementation boundary
No AudioDeck UI, script editor, speaker UI, voice engine adapter, generation queue, timeline, export workflow, conversion pipeline or full Asset Library UI was implemented. No npm/Python dependency, model, binary or download changed. Jinky conversational voice and Gina_AI were not modified.

### Validation
GitHub source writes and read-back are verified. No build, lint, automated API tests, Windows runtime tests, model diagnostics or real Music Studio integration tests were run. Per the user's stated preference, the comprehensive test pass is deferred until implementation is complete. Stage 21.1 remains in progress until remaining foundation work and final validation are complete.


## v1.6.123 — Project-wide UI explanations and discoverability standard
**Status:** Documentation requirement approved and recorded; no UI implementation or full audit claimed.

### Files
- Created: `docs/UI_EXPLANATION_STANDARDS.md`
- Modified: `AGENTS.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md`

### Delivery boundary
Documentation-only. No UI components, feature behaviour, dependencies, models, binaries or downloads changed. Existing UI descriptions have not yet been comprehensively audited or implemented.

### Validation
GitHub source writes and read-back verified. No build, lint, automated tests or Windows runtime tests run. This does not count as UI behaviour validation.


## v1.6.124 — Phase 21.2 Script and Speaker Management
**Status:** Initial source implementation committed; runtime validation pending and Stage 21.2 remains in progress.

### Created
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `unified-audio-deck-services.ts`
- `src/App.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md`

### Delivered behaviour
- Top-level AudioDeck navigation and workspace.
- Local project create/open, scene/chapter creation and selection, script row editing, speaker profile creation/editing, row speaker assignment, explicit speaker-removal dependency confirmation, and manual project save through the existing atomic backup API.
- In-app explanations for the workspace, production type, project selector, scenes/chapters, script rows and speaker library.
- Backward-compatible read normalisation for schema-v1 projects created before scriptRows existed.

### Explicitly not delivered
No voice engine, model, cloning, generation queue, timeline, audio processing or export. No dependencies/downloads/transfers. Jinky conversational voice and Music Studio remain separate.

### Validation
GitHub write/read-back only. No build, lint, automated API tests or Windows runtime tests; deferred to the agreed final test window.


## v1.6.125 — Phase 21.2 script editing and integrity safeguards
**Status:** Source implementation complete for the current Stage 21.2 scope; final validation pending.

### Modified
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `unified-audio-deck-services.ts`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md`

### Added / improved
- Reorder scenes and script rows with stable, continuous order values.
- Rename and delete scenes; deletion confirms and removes associated script rows in the unsaved editor state.
- Edit pronunciation mappings and mark script rows Draft/Ready.
- Confirm speaker deletion when assigned and clear the assignments in the unsaved editor state.
- Validate IDs, references, bounds, statuses, pauses, override maps and continuous ordering on the server before save.
- Expanded contextual UI explanations and feature catalogue text.

### Not included
No generation engine, model, download, dependency, audio timeline, export, licensing work, Video Studio or Gina_AI change.

### Validation
Source reviewed and GitHub writes/read-back verified only. Build, lint, automated API and Windows runtime tests remain pending final implementation-wide test window.


## v1.6.126 — Phase 21.3 engine inventory/resource preflight
**Status:** Initial source implementation committed; runtime validation pending.

### Created
- `audiodeck-engine-services.ts`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `server.ts`
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`

### Delivered
- Read-only Kokoro sidecar inventory via loopback `/health`; no sidecar lifecycle control.
- Actual readiness/voice inventory/language mapping and explicit Unverified licence warning.
- Host RAM preflight and truthful null GPU telemetry.
- Loopback-only endpoint enforcement.
- AudioDeck Engines & Resources tab with clear status and licence explanation.
- Corrected malformed quote in the AudioDeck feature-catalogue help text.

### Not delivered
No generation queue/worker, engine startup, models, packages, downloads, audio timeline, export or licensing implementation.

### Validation
GitHub write/read-back only. Build, lint, automated API and Windows runtime validation pending final test window.

## v1.6.127 — Phase 21.3–21.7 AudioDeck full source implementation
Status: Source implementation committed to main; final validation pending. No runtime success is claimed.

### Created
- audiodeck-engine-adapters.ts
- audiodeck-resource-manager.ts
- audiodeck-export-services.ts
- src/components/unifiedAudioDeck/AudioTimelineTransport.tsx
- src/components/unifiedAudioDeck/AudioWaveform.tsx
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md

### Modified
- unified-audio-deck-services.ts
- audiodeck-engine-services.ts
- creative-asset-services.ts
- server.ts
- src/types/unifiedAudioDeck.ts
- src/types/creativeAssets.ts
- src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx
- src/components/musicStudio/MusicStudioWorkspace.tsx
- src/App.tsx
- src/data/featureCatalog.ts
- .env.example
- docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md
- docs/CONNECTED_CREATIVE_ECOSYSTEM.md
- BUILD_ROADMAP.md
- PROJECT_FEATURE_CATALOG.md
- README.md
- PROJECT_ISSUES_AND_FIXES.md
- PHASE_DELIVERY_LOG.md
- docs/WORK_SESSION_HANDOVER.md
- PROJECT_CHANGELOG.md

### Delivered
- Typed local Kokoro speech adapter and adapter registry; loopback-only, no lifecycle control over Jinky.
- Shared serial CPU scheduler for speech generation and FFmpeg export; persistent Conservative/Balanced/Performance resource mode setting.
- Snapshot-based generation jobs, chunk checkpoints, invalid-checkpoint regeneration, restart recovery, failed-job retry with new take IDs, WAV validation/assembly and shared asset output with measured audio metadata.
- Exact-version non-destructive multitrack timeline, direct audio import, source trims, clip move/split/duplicate/remove, gain/fades, mute/solo/lock, undo/redo, decoded waveform/seek and synchronized mix preview.
- FFmpeg capability discovery and master/track/clip exports; MP3/FLAC only when encoders are detected.
- Portable uncompressed ZIP bundle with project JSON, asset manifest, exact media versions, licensing metadata, CRC/path validation and asset-ID remapping on import. Bundle limit 512 MB.
- Project .bak inspection and validated restore.
- Music Studio to AudioDeck direct handoff.
- Unverified licence warnings on takes/exports and derived licensing status propagation.
- Contextual UI descriptions, feature catalogue and documentation updates.

### Not included / deferred
- No new npm/Python dependency, model, binary or download.
- No Bark/XTTS adapter, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library.
- Licensing implementation/audit remains deferred; exact Kokoro rights are Unverified.
- Jinky sidecar source, Gina_AI and local models are untouched.

### Validation
GitHub write/read-back and static source review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, audio synthesis or hardware stress tests. Comprehensive testing remains deferred until implementation is complete.


## v1.6.128 — AudioDeck generation stale-state safeguard
**Status:** Source fix committed; runtime validation pending.
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`: save the current project before generating a take; corrected pronunciation override tooltip.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md` with exact snapshots.
- No dependency, model, download or transfer changes. No tests run; local checkout was unavailable due network DNS restrictions in this execution environment.


## v1.6.129 — Honest voice-direction capability descriptions
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` to explain that accent and delivery notes are descriptive metadata, not current Kokoro synthesis controls.
- Modified `src/data/featureCatalog.ts`, `README.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md`.
- No engine/model/dependency/download or transfer changes. No tests run; validation remains pending.

- Modified `PROJECT_FEATURE_CATALOG.md` to document that accent/delivery notes are metadata only with current Kokoro.


## v1.6.130 — AudioDeck voice inventory guard
- Modified `unified-audio-deck-services.ts`: validate selected/default voice ID against the live Kokoro inventory when available, before creating a generation job.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md`.
- No dependencies, models, downloads or transfers. No Jinky/Gina_AI source change. Runtime tests pending.


## v1.6.131 — Add automated TypeScript/build gate
- Created `.github/workflows/panelforge-validation.yml` for Node 22, `npm ci`, `npm run lint`, `npm run build`; triggers on push/PR to main and supports manual dispatch.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md`.
- Workflow is active; no run result available yet. Windows integration tests remain outstanding.


## v1.6.132 — AudioDeck API tests and passing Linux CI
**Status:** Automated source/API/build checks passed on GitHub Actions; Windows/runtime acceptance remains pending.

### Added
- `tests/unified-audio-deck-api.test.ts` — project CRUD and validation, mock local Kokoro adapter generation, generated WAV registry/content, portable bundle export/import and exact asset remapping.

### Modified
- `package.json` — `test:audiodeck` script.
- `package-lock.json` — synchronized existing Playwright Core package declaration/registry integrity.
- `unified-audio-deck-services.ts` — preserve the `unverified` licence status literal type.
- `.github/workflows/panelforge-validation.yml` — run AudioDeck API tests.
- `README.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md`.

### Verified
GitHub Actions run `50006448839`: npm ci success; TypeScript success; AudioDeck tests 5/5 passed; production build success; npm audit 0 vulnerabilities.

### Not yet verified
Windows runtime, actual Kokoro engine/model, FFmpeg, real-media ZIP round-trip, backup/restart recovery, hardware/resource behaviour and Music Studio/Jinky regression.


## v1.6.133 — Expand AudioDeck timeline and asset validation tests
- Modified `tests/unified-audio-deck-api.test.ts` to verify negative timeline positions and missing exact-version asset references are rejected.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.133.md`.
- CI run `50006735059`: npm ci, TypeScript, 6/6 API tests, Vite production build passed; npm audit 0 vulnerabilities.


## v1.6.134 — Windows export path compatibility and dual-platform CI
- Modified `audiodeck-export-services.ts`: canonicalize managed roots with `realpath`; validate project-file direct-child location using `path.relative` and Windows case handling; replace export download `startsWith` path guard with relative containment.
- Modified `.github/workflows/panelforge-validation.yml` to run Linux and Windows matrix jobs with per-run concurrency identity.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.134.md`.
- CI run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 API tests, production build; npm audit 0 vulnerabilities on each runner.


## v1.6.135 — Windows acceptance checklist and platform-scoped CI
- Created `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` with no-PowerShell actual-PC validation steps.
- Modified `.github/workflows/panelforge-validation.yml`: matrix platform concurrency is scoped at job level to avoid cross-cancelling Ubuntu and Windows jobs.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.135.md`.
- Last fully verified dual-platform run `50007868789`: both OS jobs passed npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both.
- Phase 21 awaits actual local Windows acceptance; Phase 22 remains gated.


## v1.6.136 — Latest dual-platform CI confirmation
- No source changes; recorded final validation after the Windows acceptance checklist and workflow concurrency correction.
- GitHub Actions run `50008231138` passed Ubuntu and Windows jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.136.md`.
- Actual local Windows acceptance remains pending.


## v1.6.137 — Add FFmpeg master export integration tests
- Modified `.github/workflows/panelforge-validation.yml` to install FFmpeg on temporary hosted runners only.
- Modified `tests/unified-audio-deck-api.test.ts` to create a timeline from generated WAV, query encoders, export/download master WAV and conditionally test MP3/FLAC.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.137.md`.
- Run `50008687699`: Ubuntu job passed; Windows job pending at handover. No claim of Windows FFmpeg pass. No project dependency or user-PC FFmpeg installation.


## v1.6.138 — Dual-platform FFmpeg export integration pass
- No additional source changes; recorded final CI result for the FFmpeg-enabled workflow and API tests.
- Run `50009256331` passed Ubuntu and Windows: npm ci, TypeScript, 6/6 AudioDeck API tests including FFmpeg master WAV export/download and portable bundle round-trip, production build; npm audit 0 vulnerabilities on both.
- FFmpeg installed only on ephemeral CI runners. MP3/FLAC tests run only when encoder inventory reports support.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.138.md`.
- Actual local Windows/Kokoro/hardware/regression acceptance remains pending.


## v1.6.139 — Reconcile AudioDeck documentation status
- Modified `README.md`, `PROJECT_FEATURE_CATALOG.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` to replace stale script-only/unimplemented statements with current Phase 21 source status; early checkpoints retained and labelled historical.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.139.md`.
- No source/dependency/model/download/transfer changes. Actual local Windows acceptance remains pending.


## v1.6.140 — Phase 23 Jinky Creative Orchestration and Studio Specification

### Intent
Record the approved automatic creative intent routing, Blender capability/tool family, modular 2D studio, API bridge, context/token efficiency and per-project history/Continue Project requirements before implementation.

### Created
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` — full architecture, tool contracts, security/resource requirements, project continuity model and acceptance gates.

### Modified
- `BUILD_ROADMAP.md` — approved Phase 23 extension and sequencing boundaries.
- `docs/WORK_SESSION_HANDOVER.md` — approval, decisions, current state and exact next action.
- `PROJECT_CHANGELOG.md` — versioned change record.
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.140.md` — exact complete snapshots of all non-self-referential files in this batch.

### Dependencies, models and transfers
None. No package installed or declared, no model downloaded, no cross-project file transferred, and no Jinky/Gina_AI inference source modified.

### Validation
GitHub repository writes and read-back only. No implementation, build, lint, tests, Blender runtime, Windows runtime or hardware tests.

### Status and next action
Architecture/specification approved; implementation not started. Next: verify current main head, inspect relevant source integration points and produce a file-level implementation/dependency audit. Existing Phase 21 local acceptance and Phase 22 sequencing gates remain unchanged.


## v1.6.141 — Phase 23 multi-project workspace, website reference builder and repository research

### Intent
Extend the approved Phase 23 specification with General Assistant vs Project Workspace, New/Load/Save and project switching, URL-based website design research with rights-aware original implementation, and GitHub/technical repository inspection.

### Modified
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` — sections 14–17 and added acceptance gates.
- `BUILD_ROADMAP.md` — approved scope extension and sequencing.
- `docs/WORK_SESSION_HANDOVER.md` — user decisions and current handover.
- `PROJECT_CHANGELOG.md` — versioned change record.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.141.md` — exact snapshots of all modified non-self-referential files.

### Dependencies, models and transfers
None. Documentation only. No package installation, model download, source-code implementation or Jinky inference modification.

### Validation
GitHub repository write/read-back verification only. No builds, tests, Blender execution, Windows runtime or hardware validation.

### Status and next action
Requirements extension documented and approved. Continue file-level implementation planning and environment/dependency audit while preserving Phase 21/22 gates.


## v1.6.142 — Jinky Stage 1 project workspace and history foundation

### Implemented
- Local-only isolated project APIs and per-project workspace/assets roots.
- Project-scoped existing workspace browse/read/patch preview/apply.
- General Assistant and Project Workspace UI with New/Load/Save/Continue and independent history sessions.
- Exact prompt/assistant-response/turn/patch event history; save-created checkpoints; source-session deletion warning; project file/asset preservation.
- Continue restores checkpoint session where available, checks current root/src inventory and attaches a bounded set of standard source files.
- In-app/offline feature catalogue, README, roadmap, handover and tests/CI updated.

### Created
- jinky-project-services.ts
- src/components/jinky/JinkyProjectManager.tsx
- tests/jinky-project-services.test.ts
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.142.md

### Modified
- server.ts; src/components/jinky/JinkyServiceWorkspace.tsx; package.json; .github/workflows/panelforge-validation.yml
- README.md; PROJECT_FEATURE_CATALOG.md; src/data/featureCatalog.ts
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; BUILD_ROADMAP.md; docs/WORK_SESSION_HANDOVER.md; PROJECT_CHANGELOG.md; PHASE_DELIVERY_LOG.md

### Dependencies / models / transfers
No new runtime packages, model downloads, additional inference process, FastAPI or WebSocket service. No model or project files transferred between repositories.

### Validation
Hosted CI run 50026827373 passed Ubuntu and Windows TypeScript, AudioDeck tests, Jinky project/history/checkpoint tests and production build. Local Windows/model/hardware validation not performed.

### Next
Project export/backup/restore and authorised local asset import/registry; then automatic intent/tool orchestration, Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspection, website reference builder, GitHub research and resource scheduling.


## v1.6.143 — Jinky project storage privacy hardening

- Modified `.gitignore` to exclude `storage/jinky-projects/` from Git.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example` and documented the default local storage path.
- Updated README, Phase 23 specification, roadmap and handover.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md` with exact snapshots of all modified files.
- No runtime code, dependency, model or inference logic changed.


## v1.6.144 — Jinky project asset tray and shared registry references

- Integrated Jinky project metadata with the existing shared Creative Asset Registry using exact asset ID/version references.
- Added local asset import (50 MB per file) with extension/signature validation, project-local storage, SHA-256 registration and Unverified rights default.
- Added shared asset linking/unlinking endpoints and project asset tray UI; unlinking preserves shared source files.
- Added projectId registry filtering and test coverage for local import, invalid signatures, Music Studio asset linking and source preservation.
- Updated README, feature catalogues, Phase 23 specification, roadmap and handover.
- Created PROJECT_CODE_CHANGE_ARCHIVE_v1.6.144.md with exact snapshots.
- No new dependencies/models or inference changes. CI run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky asset/history tests and production builds.


## v1.6.145 — Jinky portable project backup and restore

- Added portable PanelForge project ZIP export and safe restore as a separate project.
- Backup contains project metadata, workspace, assets, linked shared asset bytes, history sessions/events and checkpoints.
- Restore remaps project/session/checkpoint IDs and exact asset references; restored assets are re-registered. Original project and source assets are preserved.
- Added Export Backup and Restore Backup UI; export checkpoints the project first.
- Added ZIP/CRC/SHA-256/path validation, credential/cache exclusions and size/file-count limits.
- Added full backup/restore round-trip tests including local/shared assets, history, checkpoints and secret-file exclusion.
- Updated README, feature catalogues, Phase 23 specification, roadmap and handover. Created PROJECT_CODE_CHANGE_ARCHIVE_v1.6.145.md.
- No new dependencies/models/inference changes. CI run 50033419405 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/asset/backup-restore tests and production builds.

## v1.6.146 — Jinky automatic website design reference inspection

- Modified `scraper.ts`: added bounded `/site` design observation using the existing safe local Playwright browser path; added website-build URL intent matcher.
- Modified `server.ts`: automatically routes matching website build/recreation requests into the existing scrape-context pipeline without changing the llama.cpp inference engine.
- Modified `package.json` and `.github/workflows/panelforge-validation.yml`: added focused website-reference routing tests to cross-platform CI.
- Created `tests/jinky-website-reference.test.ts` covering positive matches, punctuation, ordinary-question exclusions and invalid/missing URLs.
- Updated README, project feature catalogue, in-app feature catalogue, roadmap, Phase 23 specification and work handover.
- No new dependency/model/download or inference/voice/GPU changes. Hosted CI and actual Windows browser runtime validation pending.

## v1.6.147 — Jinky explicitly selected local folder asset import

- Modified `src/components/jinky/JinkyProjectManager.tsx` to add an explicit browser folder picker beside individual file import.
- Supported image, animation, audio, video and font files are imported sequentially. Unsupported files are skipped; per-file size and project asset-count limits are checked before upload.
- The selected relative path is preserved in project history; absolute local paths are not persisted. No drive-wide scan occurs.
- Updated README, project feature catalogue, in-app feature catalogue, roadmap, Phase 23 specification and handover.
- No new dependencies/models/downloads or inference changes. Cross-platform CI and local Windows folder-picker acceptance pending.

## v1.6.148 — Jinky website asset planning

- Created: jinky-website-assets.ts, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, tests/jinky-website-assets.test.ts.
- Modified: src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/WORK_SESSION_HANDOVER.md, PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md and code archive records.
- Implemented role compatibility filtering, exact-version references and explicit session-history save/restore. Tests added; hosted and local runtime validation pending. No dependency or model changes.

### v1.6.149 — Jinky website builder foundation

- Main: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md and PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md. Validation pending; no local upload batch.

### v1.6.150 — Website draft preview

- Main: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, src/components/jinky/JinkyWebsitePreview.tsx, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md. Validation pending.

### v1.6.151 — Jinky website proposals and export

Source implementation: local model structured copy proposal with review, pinned media preview, responsive viewport scrolling and static ZIP export. Validation pending; Phase 23 is not fully complete. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## v1.6.157 — Project tool API integration

- Created: `jinky-project-tool-services.ts`, `tests/jinky-project-tool-services.test.ts`, `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- Modified: `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`.
- Fixes the missing `/api/jinky/projects/:projectId/tools/run` route and routes create-only workspace writes through the strict allowlist. No shell or arbitrary code execution.
- GitHub Actions run `50197672890` passed on Ubuntu and Windows, including TypeScript validation, all Jinky regression/runner/API integration tests and production builds. Local Windows runtime acceptance remains pending. No dependency/model/download changes.


## v1.6.159 — Structured Jinky project context reads

- Added strict JSON read-plan parsing and tests. Jinky now performs bounded project workspace listing and read-only context loading before project-scoped coding/build/plan responses, prioritising governance files and relevant project specifications.
- The model may select up to three additional files from the real workspace listing; server validation rejects unlisted paths, duplicates, extra JSON keys and excessive calls. The operation is limited to 12 files, 24,000 characters and a 7-second planner timeout.
- SSE activity reports actual files, elapsed time and character counts; the frontend records these events in project history without copying file contents. llama.cpp streaming is preserved. No automatic writes, shell, arbitrary code, external actions or dependencies/models.
- Files: `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`; documentation: Phase 23 spec, roadmap, feature catalogue, changelog, delivery log and handover.


## v1.6.160 — Validation fixes and AI documentation entry points

- Fixed TypeScript failures found by CI, added bounded latest-tail reading for large Markdown project guidance, and added the filesystem regression test.
- Ensured project guidance reads are not skipped just because voice mode or web search is active. Registered a dedicated project-tools debug category.
- Simplified root README into a navigation pointer; moved the full product overview to `docs/PROJECT_OVERVIEW.md` and linked it from both documentation indexes.
- CI run `50200498392` passed on Ubuntu and Windows: TypeScript, full configured regression suite, planner tests and production builds.


## v1.6.161 — Server TypeScript source reorganisation

- Moved: 22 server service modules from repository root into `server/services/`: `audiodeck-engine-adapters.ts`, `audiodeck-engine-services.ts`, `audiodeck-export-services.ts`, `audiodeck-resource-manager.ts`, `creative-asset-services.ts`, `gif-story-services.ts`, `github-research-services.ts`, `image-studio-services.ts`, `jinky-blender-presets.ts`, `jinky-creative-capabilities.ts`, `jinky-game-starter.ts`, `jinky-project-archive-services.ts`, `jinky-project-services.ts`, `jinky-project-tool-services.ts`, `jinky-tool-planner.ts`, `jinky-tool-runner.ts`, `jinky-website-assets.ts`, `jinky-website-builder.ts`, `jinky-workspace-tools.ts`, `music-studio-services.ts`, `scraper.ts`, `unified-audio-deck-services.ts`.
- Modified: `server.ts`; 12 tests under `tests/`; `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `JinkyGameStarter.tsx`, `JinkyWebsiteAssetPlanner.tsx`, `JinkyWebsitePreview.tsx`; source-layout and AI instruction documents.
- Root TypeScript entry points intentionally retained: `server.ts`, `vite.config.ts`.
- Dependency/configuration files unchanged: `package.json`, `package-lock.json`, `tsconfig.json`, CI workflow. No dependency/model/download/transfer changes.
- Source move commit: `b1747c1f113a85f0e4fdb4d2c7043b62e0d4f1de`; import fixes: `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. First CI run `50201569520` failed on stale import paths; corrections included in the latter commit. Corrected CI run `50201831086` is pending at the time of this entry.

## v1.6.162 — Explicit approval gate for project workspace creation

- Modified: `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-project-tool-services.test.ts`.
- `workspace.create` can no longer run through the generic tools/run route. UI must prepare an exact request, show the path and size, then submit explicit approval. Approval tickets are local-only, project-bound, single-use, expire after two minutes and are capped at 100 pending tickets.
- API regression coverage includes no write before approval, cancellation, replay rejection, successful approved creation and non-local request denial. Existing path containment and exclusive-create rules remain in force.
- No dependencies, models, downloads or Gina_AI files changed. Validation is pending CI run `50201831086`.


## v1.6.163 — Bounded cancellation and retry for project reads

- Modified: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- Workspace listing and text reads now accept AbortSignal, check cancellation between traversal/read stages, and stop after client disconnect. Read-only tools retry once after a 100 ms cancellable wait for a bounded transient I/O error; create/write operations never retry.
- Added cancellation/retry-boundary tests and records declined write approval in project history. CI run `50202237968` pending.
- No dependency/model/download/transfer changes.


## v1.6.161–v1.6.163 — Archive and validation close-out

- Exact source/document snapshots completed and indexed:
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md` — initial relocation snapshots at commit `b1747c1f113a85f0e4fdb4d2c7043b62e0d4f1de`.
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md` — corrected imports, approval-gated workspace creation and associated AI/source-layout records at commit `e3126dde0d7dd1fcd8ecb95966180f6a8f469c73`.
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md` — cancellable reads, bounded retry and project records at commit `ecf5085fc4b5ec773adcfd35de56d0be81d931bf` / `ba96bb1095d105adff217e40ec2e78a8e36f1f04`.
- **Validation:** GitHub Actions run `50202323542` passed Ubuntu and Windows. Both passed TypeScript, all configured tests and production builds. No local Windows UI/runtime acceptance performed.
- **Current root TypeScript:** only `server.ts` and `vite.config.ts`; 22 service modules under `server/services/`.


## v1.6.164 — Reviewed patch approval tickets

- Added `server/services/jinky-patch-approval-services.ts` and `tests/jinky-patch-approval.test.ts`.
- Modified `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, and `.github/workflows/panelforge-validation.yml`.
- The new prepare route validates a unified diff against the selected source files and hashes, runs a dry-run check and stores the exact patch in a two-minute project-bound ticket. The apply route accepts only the ticket ID and explicit decision, consumes it once, rechecks the source hashes and then applies the stored patch. The UI displays changed paths and patch SHA-256 before asking the user.
- Cancelled, expired, replayed and cross-project approvals cannot apply a patch. Existing path restrictions and git-apply validation remain in force.
- No new npm package, model, download, transfer or Gina_AI change. CI run `50203122840` pending.


### v1.6.164 validation correction

- CI run `50203122840` caught unsupported `warning` activity severity in the declined-patch path. Corrected to `normal` in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- Corrected full validation pending.


## v1.6.164 — Patch approval validation

- Exact code snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md`; exact active-document snapshots: `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md`.
- GitHub Actions run `50203454695` passed Ubuntu and Windows: TypeScript, all configured regression tests (including the new patch-approval ticket suite) and production builds.
- No dependency/model/download/transfer changes.


## v1.6.165 — Bounded GitHub repository activity

- Modified: `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`.
- Modified project records: `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and the archive index.
- Adds bounded recent commit, open pull-request and open-issue summaries to existing read-only Jinky GitHub research. No new tool family, repository write, shell, code execution or dependency.
- Source/test batch merged by PR #4 (`36d7b3504472f2ec0335e340b8f3b533940f0c07`); PR run `50204726306` and merge-commit run `50204778957` passed on Ubuntu and Windows. Documentation/archive follow-up is PR #5; latest docs CI pending. No local tests/build or Windows runtime acceptance performed.


## v1.6.166 — AI-managed Git delivery to main (2026-12-18)

### Intent
Make routine Git delivery the responsibility of the AI agent so the user is not asked to commit, push, open or merge branches/PRs.

### Files in this batch
- `AGENTS.md` (modified — mandatory end-to-end Git delivery rule)
- `docs/project/PROJECT_CHANGELOG.md` (modified)
- `docs/project/PROJECT_ISSUES_AND_FIXES.md` (modified — WORKFLOW-001)
- `docs/project/PHASE_DELIVERY_LOG.md` (modified)
- `docs/WORK_SESSION_HANDOVER.md` (modified)
- `docs/retrospective/code-archives/README.md` (modified)
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md` (modified — exact AGENTS.md snapshot)

### Status
Pushed to the Phase 23 working branch as commit `8128ba57b759ccd44d1099a56bd3897592621430` for `AGENTS.md`; the documentation records are being completed in the same PR batch. Ubuntu validation for the updated head passed; Windows validation was still in progress at the time of writing. Not yet merged to `main`.


## v1.6.167 — PR #5 merged to main (2026-12-18)

### Delivery result
- PR #5: https://github.com/Whippet-UK/PanelForge/pull/5 — **merged**.
- Merge commit on `main`: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`.
- GitHub Actions run `50205923339`: Ubuntu **passed**; Windows **passed**. Both ran TypeScript validation, the configured regression suites (including GitHub repository research tests), and production build.
- Verified `AGENTS.md` contains the mandatory AI-managed Git delivery rule and the handover is present on `main`.
- No dependencies, models, downloads or application runtime files changed in the closeout.


## v1.6.168 — Read-only GitHub pull request diff intelligence (2026-12-18)

### Intent
Extend approved Phase 23 GitHub research from repository activity summaries to bounded, evidence-linked pull request review without enabling repository mutation or code execution.

### Files in this batch
- server/services/github-research-services.ts (modified)
- server/services/scraper.ts (modified)
- tests/jinky-github-research.test.ts (modified)
- src/data/featureCatalog.ts (modified)
- docs/project/PROJECT_FEATURE_CATALOG.md (modified)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md (modified)
- docs/project/BUILD_ROADMAP.md (modified)
- docs/project/PROJECT_CHANGELOG.md (modified)
- docs/project/PROJECT_ISSUES_AND_FIXES.md (modified)
- docs/project/PHASE_DELIVERY_LOG.md (modified)
- docs/WORK_SESSION_HANDOVER.md (modified)
- docs/retrospective/code-archives/README.md (modified)
- docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md (created)
- docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md (created)

### Delivery and validation result
- PR #6: https://github.com/Whippet-UK/PanelForge/pull/6 — merged to main.
- Merge commit: 90d753176fcc24f7ec88bda1753072d0f758c01f.
- Final PR-head CI run 50207073870: Ubuntu passed; Windows passed.
- Post-merge main CI run 50207297424: Ubuntu passed; Windows passed.
- TypeScript validation, configured regression tests (including Jinky GitHub repository research tests) and production builds passed on both platforms in both runs.
- No dependencies/models/downloads/transfers. No local Windows desktop runtime acceptance. A prompt-boundary hardening pass escapes a repository-supplied untrusted-context closing delimiter before wrapping research evidence. The exact-source archive is refreshed to include this final code.


## v1.6.169 — GitHub pull request research merged (2026-12-18)

- PR #6: https://github.com/Whippet-UK/PanelForge/pull/6 — merged to main.
- Merge commit: 90d753176fcc24f7ec88bda1753072d0f758c01f.
- Final PR-head run 50207073870 passed on Ubuntu and Windows.
- Post-merge main run 50207297424 passed on Ubuntu and Windows.
- TypeScript, configured regression tests (including GitHub research) and production builds passed on both platforms.
- No local Windows desktop runtime acceptance; no dependencies/models/downloads/transfers.


## v1.6.170 — Jinky capability registry and measured hardware profile

### Intent
Create the first shared capability-discovery and hardware-measurement foundation for the approved project-wide Jinky operator. This is registry/profile groundwork only, not a claim of end-to-end task orchestration.

### Files in this batch
- server/services/jinky-capability-registry.ts (created)
- server/services/jinky-hardware-profile.ts (created)
- server/services/jinky-creative-capabilities.ts (modified; existing route planner now resolves registry-backed metadata)
- tests/jinky-capability-registry.test.ts (created)
- tests/jinky-hardware-profile.test.ts (created)
- package.json (modified; adds both test suites to the existing creative-capability test command)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/project/PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md (updated)
- Versioned exact source/documentation archives and archive index (created/updated)

### Dependencies, models and transfers
None. Existing Node.js OS APIs only. No npm dependency, model, download, binary, Gina_AI transfer or inference change. GPU/VRAM is explicitly unknown in the profile.

### Status
Source uploaded to working branch; CI and merge pending. No local Windows runtime acceptance claimed. Automatic task execution, live health adapters, file/transfer/Git services and CUA remain future increments.


### CI correction note — v1.6.170
The first PR run (50216219040) caught an ordering regression in the existing route-planner test. The resolver now preserves registration order while the registry catalogue remains alphabetically sorted. Fix commit 048d33d67bd9081071ee75fafb69b96d53e71320; exact-source archive refresh e5b24412d1a67c8f415b097264915f4f70146bb1. Corrected-head run 50216351173 is pending on both platforms.

### v1.6.170 delivery close-out — PR #7

- PR #7 merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- PR-head run 50216470047 and post-merge run 50216874326 both passed Ubuntu and Windows TypeScript, configured tests and production build.
- Complete PR #7 source/documentation file list remains recorded in the preceding v1.6.170 batch. No local Windows desktop runtime acceptance.

## v1.6.171 — Typed Jinky task-plan validation

### Files in this batch
- server/services/jinky-task-orchestrator.ts (created)
- tests/jinky-task-orchestrator.test.ts (created)
- package.json (modified: task-plan suite added to existing planner test command)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md (modified)
- docs/project/BUILD_ROADMAP.md (modified)
- docs/project/PROJECT_CHANGELOG.md (modified)
- docs/project/PROJECT_ISSUES_AND_FIXES.md (modified)
- docs/project/PHASE_DELIVERY_LOG.md (modified)
- docs/project/PROJECT_FEATURE_CATALOG.md (modified)
- docs/WORK_SESSION_HANDOVER.md (modified)
- docs/retrospective/code-archives/README.md (modified)
- docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.171.md (created)
- docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.171.md (created)

### Scope and safety
Strictly validates a typed task graph against the capability registry. No engine calls, execution, health probes, resource reservations, permission grants, file/transfer operations, Git writes or CUA. No dependency/model/download/transfer changes.

### Status
Source and tests uploaded to phase-23/task-plan-contracts. Hosted Ubuntu/Windows CI pending; no local test/build or Windows desktop runtime acceptance claimed.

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


## v1.6.173 — Approval-gated sequential task execution

### Files in this batch
- `server/services/jinky-task-execution.ts` (created)
- `tests/jinky-task-execution.test.ts` (created)
- `package.json` (modified: focused test script)
- `.github/workflows/panelforge-validation.yml` (modified: Ubuntu/Windows test step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact source and documentation archives for v1.6.173 (created)

### Scope and safety
Execution revalidates the task plan, requires exact per-node approvals, fails closed for missing executors or unavailable capabilities, and dispatches sequentially with dependency outputs, progress and cancellation. No parallel dispatch, implicit retries, generation handler, UI/API execution trigger, dependency, model or lockfile change. Existing Image Studio generation remains on its established route.

### Validation
Focused tests are wired into the hosted Ubuntu/Windows workflow. CI is pending; no local test/build, live ComfyUI generation or Windows desktop runtime acceptance is claimed.


## v1.6.174 — Server-side one-use task approvals

### Files in this batch
- `server/services/jinky-task-approval-services.ts` (created)
- `server/services/jinky-task-services.ts` (created)
- `tests/jinky-task-approval.test.ts` (created)
- `server.ts` (task routes registered)
- `package.json` (focused test script)
- `.github/workflows/panelforge-validation.yml` (Ubuntu/Windows test step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.174 code and documentation archives (created)

### Scope and safety
The local API stores the validated preview server-side, requires an explicit approve/decline decision, consumes the ticket once, and derives approvals internally. Disconnects cancel in-flight execution. No direct task executor is registered; all unimplemented operations continue to fail closed. No image generation, file mutation, external transfer, Git write, CUA, dependency, model or lockfile change.

### Validation
Ticket lifecycle tests are wired into the hosted Ubuntu/Windows workflow. CI pending; no local test/build, live engine execution or Windows desktop runtime acceptance claimed.


## v1.6.175 — Approval-gated Image Studio generation adapter

### Previous delivery close-out
PR #12 (v1.6.174) merged to main as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head run `50221493189` and post-merge run `50221674375` passed on Ubuntu and Windows, including TypeScript, all configured tests and production builds.

### Files in this batch
- `server/services/jinky-task-orchestrator.ts` (bounded operation inputs)
- `tests/jinky-task-orchestrator.test.ts` (input and unsafe-object validation)
- `server/services/jinky-task-approval-services.ts` (preserve reviewed inputs)
- `tests/jinky-task-approval.test.ts` (ticket input integrity)
- `server/services/jinky-creative-capabilities.ts` (declare Image Studio generate operation)
- `server/services/jinky-image-studio-task-adapter.ts` (created; direct existing-route adapter)
- `tests/jinky-image-studio-task-adapter.test.ts` (created)
- `server.ts` (register adapter)
- `package.json` and `.github/workflows/panelforge-validation.yml` (test script and Ubuntu/Windows step)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (plan review, explicit approval, result preview/save)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.175 source and documentation archives (created)

### Scope and safety
The first executable creative operation is a one-image Image Studio generation adapter. It reuses the established local generation and cancellation routes, requires server-side one-use approval, limits dimensions/steps/prompt settings, disables automatic VRAM purge, and returns the generated PNG preview. No other studio executor is enabled. Generated output is not yet registered in the shared asset registry. No dependencies, models, downloads, external transfers, Git mutation or CUA.

### Validation
Focused tests are wired into Ubuntu/Windows CI. CI pending; no local test/build, live ComfyUI generation, asset publication or Windows desktop UI runtime acceptance claimed.


### API boundary regression coverage addition
- `tests/jinky-task-services.test.ts` (created): local HTTP route integration verifies one-use ticket consumption, preserved operation inputs, replay rejection and missing-executor fail-closed response.
- `package.json` and `.github/workflows/panelforge-validation.yml` updated with a dedicated test script/step. Hosted CI remains pending.


### Jinky chat mounting correction
- `src/components/jinky/JinkyServiceWorkspace.tsx` now mounts the creative route planner after a completed assistant response when the preceding user request is image/artwork-related. The panel remains hidden for unrelated requests and still requires explicit plan approval before generation.


## v1.6.176 — Generated Image Studio output registration

### Previous delivery close-out
PR #13 (v1.6.175) merged to main as `56ce31312282b3ebb5a3c368c2cde1b09e796a23`. PR-head run `50222635900` passed Ubuntu and Windows TypeScript, configured regression suites and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/creative-asset-services.ts` (bounded generated PNG buffer registration)
- `tests/creative-asset-buffer.test.ts` (created)
- `server/services/jinky-image-studio-task-adapter.ts` (register generated result)
- `tests/jinky-image-studio-task-adapter.test.ts` (verify registration handoff)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (show exact shared asset reference/hash)
- `package.json` and `.github/workflows/panelforge-validation.yml` (test script and Ubuntu/Windows step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.176 source and documentation archives (created)

### Scope and safety
Generated PNGs are stored as immutable versioned shared assets after explicit task approval. PNG signature and size are checked, filenames are unique/create-only, realpath containment is enforced, and SHA-256 is recorded. Licence status remains unverified. The asset is not automatically attached to a project; the existing explicit project-link action remains the path. No dependencies, models, downloads, external transfers, Git writes or CUA.

### Validation
Focused registration tests are wired into Ubuntu/Windows CI. CI pending; no live ComfyUI generation or downstream studio consumption claimed.


## v1.6.177 — Explicit project pinning of generated shared assets

### Previous delivery close-out
PR #14 (v1.6.176) merged to main as `bd467382edf364e60eac846a51acc313eaaa52c2`. PR-head run `50223350717` passed Ubuntu and Windows TypeScript, configured regression suites and production builds. Post-merge main CI pending.

### Files in this batch
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (explicit exact-version project-link action)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (pass active project ID)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.177 source and documentation archives (created)

### Scope and safety
Project linking is a separate user action after generation. It uses the existing local project asset-reference API and exact asset ID/version. No automatic project metadata mutation is bundled into generation approval. No new service route or dependency.

### Validation
Existing project-service tests cover exact-version asset linking and preservation. Hosted Ubuntu/Windows CI pending; no local Windows UI runtime acceptance claimed.


## v1.6.178 — Measured Jinky task resource preflight

### Intent
Ensure approved task plans are checked against fresh host capacity immediately before dispatch, without inventing GPU/VRAM telemetry or allowing concurrent heavy tasks.

### Files in this batch
- `server/services/jinky-resource-scheduler.ts` (created)
- `server/services/jinky-task-execution.ts` (resource preflight, warning/result propagation and block-before-dispatch)
- `server/services/jinky-task-services.ts` (HTTP 503 mapping for resource blocks)
- `tests/jinky-resource-scheduler.test.ts` (created)
- `package.json` and `.github/workflows/panelforge-validation.yml` (focused test command on both platforms)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
RAM demand is compared with fresh measured free RAM after a conservative reserve. VRAM is checked only when fresh authoritative free-VRAM data is available; otherwise it stays unknown and emits a warning. Non-sequential plans are rejected. This does not reserve memory or implement concurrent scheduling.

### Validation
Await hosted Ubuntu/Windows CI. No local hardware, GPU/VRAM, ComfyUI generation or Windows desktop acceptance claimed.


## v1.6.179 — Live Jinky task progress and Agent Flow foundation

### Intent
Make the approved task's real execution stages visible while work is running, and allow the user to interrupt the task without bypassing the existing Image Studio cancellation path.

### Files in this batch
- `server/services/jinky-task-services.ts` (local SSE approval stream; retain JSON route)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (live progress timeline, Stop task control)
- `tests/jinky-task-services.test.ts` (streaming HTTP integration test)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
Only actual executor progress events are displayed. The one-use approval ticket is consumed before dispatch; client disconnect propagates cancellation. No simulated agent nodes, automatic approvals, or extra model invocations are introduced. The first UI covers the existing single Image Studio node, not the complete Agent Flow graph.

### Validation
Await hosted Ubuntu/Windows CI. No live ComfyUI generation or Windows desktop UI acceptance claimed.


## v1.6.180 — Live ComfyUI VRAM telemetry for task scheduling

### Intent
Use the existing read-only ComfyUI system-statistics response as authoritative live VRAM evidence during approved Image Studio task preflight.

### Files in this batch
- `server/services/jinky-capability-registry.ts` (optional resource-probe contract)
- `server/services/jinky-hardware-profile.ts` (ComfyUI telemetry source identity)
- `server/services/jinky-creative-capabilities.ts` (Image Studio GPU/VRAM probe)
- `server/services/jinky-task-execution.ts` (merge engine telemetry before scheduler assessment)
- `tests/jinky-resource-scheduler.test.ts`, `tests/jinky-task-execution.test.ts`, `tests/jinky-creative-capabilities.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
The probe reuses read-only `/system_stats`; it does not submit work or change ComfyUI state. Missing device/free-VRAM values remain unknown. Current provider reports the first device only; other engines and multi-GPU routing remain open.

### Validation
Await hosted Ubuntu/Windows CI. No live ComfyUI or local GPU hardware acceptance claimed.


## v1.6.181 — Persistent local task history

### Intent
Retain an auditable record of approved Jinky task execution beyond the lifetime of the SSE connection, while avoiding storage of user prompt payloads or large binary outputs.

### Files in this batch
- `server/services/jinky-task-job-store.ts` (created)
- `server/services/jinky-task-services.ts` (job creation, progress/status persistence, local list/detail APIs)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (recent task history panel)
- `tests/jinky-task-job-store.test.ts` (created)
- `tests/jinky-task-services.test.ts` (history retrieval integration)
- `package.json`, CI workflow and Phase 23 documentation/archives

### Safety and limits
Records contain generic summary, node/capability IDs, lifecycle metadata and bounded progress events. Prompts, node inputs, base64 previews and generated bytes are not stored. Retention is capped at 100 records and 300 events/job; active jobs are not pruned. No task resumption after process restart is implemented.

### Validation
Await hosted Ubuntu/Windows CI. No live engine restart/recovery acceptance claimed.


## v1.6.182 — Interrupted task reconciliation after server restart

### Intent
Stop stale persisted jobs from appearing to run forever after PanelForge restarts, without falsely claiming the external engine was cancelled or completed.

### Files in this batch
- `server/services/jinky-task-job-store.ts` (origin process ID and reconciliation on local read)
- `tests/jinky-task-job-store.test.ts` (previous-process fixture)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
Previous-process records still marked running become failed with `server-restarted`; the event states final engine status is unknown and instructs the user to inspect the studio before retrying. No task retry, process kill or output deletion occurs. No restart-safe continuation is implemented.

### Validation
Await hosted Ubuntu/Windows CI. No live engine restart/cancellation acceptance claimed.


## v1.6.183 — Pannable Agent Flow graph canvas

### Intent
Make the approved task plan's dependency structure and live node status visible, rather than relying only on a textual timeline.

### Files in this batch
- `src/components/jinky/JinkyAgentFlowCanvas.tsx` (created)
- `src/components/jinky/jinkyAgentFlowLayout.ts` (created)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (graph integration)
- `tests/jinky-agent-flow-layout.test.ts` (created)
- `package.json`, CI workflow and Phase 23 documentation/archives

### Safety and limits
The graph is read-only; it visualizes only validated plan nodes and server-provided dependencies. Pan/zoom does not modify execution. Node states derive from actual progress events. Current planner remains a one-node Image Studio flow; no graph editor or agent role planner is claimed.

### Validation
Await hosted Ubuntu/Windows CI. No browser/desktop visual acceptance claimed.


## v1.6.184 — Exclusive GPU task leases

### Previous delivery close-out
Mainline through v1.6.183 includes live ComfyUI resource probes, task history/restart reconciliation and the pannable Agent Flow graph canvas. Main commit at branch creation: `e39169fec655af823c842e69b2202a68fb4f5dad`.

### Files in this batch
- `server/services/jinky-resource-scheduler.ts` (FIFO exclusive-GPU lease)
- `server/services/jinky-task-execution.ts` (acquire/release around node handler)
- `tests/jinky-resource-scheduler.test.ts` (lease unit coverage)
- `tests/jinky-task-execution.test.ts` (executor-level concurrency coverage)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.184 source and documentation archives (created)

### Scope and safety
Only capabilities explicitly declaring exclusive GPU use acquire the lease. The lease is released in all handler outcomes; cancellation is propagated from the existing request abort signal. Queue wait is bounded to ten minutes. This is a process-local lock only; it does not claim cross-process coordination or reserve resources in the engine.

### Validation
Hosted Ubuntu/Windows CI pending. No GPU task was started during this change.


## v1.6.185 — User-authored multi-step Agent Flow plans

### Previous delivery close-out
PR #23 (v1.6.184) merged to main as `0fc64631f002f39be3c22dbb137ccf0faa774007`. PR-head run `50229989558` passed Ubuntu and Windows TypeScript validation, all configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-image-studio-task-plan.ts` (new bounded sequential plan builder)
- `tests/jinky-image-studio-task-plan.test.ts` (new)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (multi-step prompt editor, graph preview, output aggregation)
- `server/services/jinky-task-services.ts` (persist plan summary in job metadata)
- `package.json` and `.github/workflows/panelforge-validation.yml` (new test script and Ubuntu/Windows step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.185 source and documentation archives (created)

### Scope and safety
One-to-four user-authored Image Studio generation nodes only. Each node depends on the previous one; the existing task-plan validator and one-use approval ticket cover the whole graph. Execution reuses the existing Image Studio route and adapter sequentially. Every PNG is registered in the shared asset registry. No new engine route, no parallel execution, no model-generated prompts or automatic approval.

### Validation
Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop acceptance claimed.


## v1.6.186 — Approved, version-backed workspace editing

### Previous delivery close-out
PR #24 (v1.6.185) merged to main as `4116101b8ef6dda14853d4fef861c62ac11adc5a`. PR-head run `50230933617` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (SHA-checked versioned replacement and sensitive path filtering)
- `server/services/jinky-tool-runner.ts` (workspace.update allowlist/dispatch)
- `server/services/jinky-project-tool-services.ts` (one-use update approval)
- `server/services/jinky-project-archive-services.ts` (version history archive/restore validation)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (edit preview/confirmation UI)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.186 source and documentation archives (created)

### Scope and safety
Existing bounded text files only. A separate one-use approval is required. Expected SHA-256 is rechecked under a per-file lock. Prior contents are persisted before staged atomic replacement. Sensitive credential/key paths are excluded from workspace list/read/create/update. No delete/move/copy, arbitrary path, shell, executable-code or external transfer capability is added.

### Validation
Focused tests wired into existing Ubuntu/Windows suites. Hosted CI pending.


## v1.6.187 — Approved no-overwrite workspace copy

### Previous delivery close-out
PR #25 (v1.6.186) merged to main as `decfe5abfa719dc6f17b5d8f5d4aa5d33f541a1c`. PR-head run `50232648688` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (bounded create-only copy)
- `server/services/jinky-tool-runner.ts` (copy allowlist/dispatch)
- `server/services/jinky-project-tool-services.ts` (one-use copy approval)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (copy destination/confirmation UI)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.187 source and documentation archives (created)

### Scope and safety
Copy is limited to managed text files under 128 KB. Source SHA-256 is verified at preparation and execution. Destination parent must exist and destination creation is exclusive/no-overwrite. The source remains unchanged. Every copy needs its own explicit one-use approval. No move/delete/rename or external transfer.

### Validation
Hosted Ubuntu/Windows CI pending.


## v1.6.188 — Approved managed workspace move and rename

### Previous delivery close-out
PR #26 (v1.6.187 approved no-overwrite workspace copy) merged to main as \`cd3bb7b9eba913f1670b80fbb6706dfb21ec8f8b\`. Draft PR #27 was closed without merge because it duplicated copy work already merged by #26; its move/rename idea is being reimplemented on the updated main baseline.

### Files in this batch
- \`server/services/jinky-workspace-tools.ts\` (source-hash-checked move/rename)
- \`server/services/jinky-tool-runner.ts\` (explicit move/rename allowlist and dispatch)
- \`server/services/jinky-project-tool-services.ts\` (one-use approval and reviewed source summary)
- \`src/components/jinky/JinkyWorkspaceBrowser.tsx\` (move/rename confirmation UI)
- \`tests/jinky-workspace-tools.test.ts\`, \`tests/jinky-tool-runner.test.ts\`, \`tests/jinky-project-tool-services.test.ts\`

### Scope and safety
Same managed project workspace only; allowlisted regular text files under 128 KB; exact preview SHA-256; one-use approval; exclusive destination creation; rename stays in current folder; move requires existing destination parent. No overwrite, delete, directory operations, folder grants, external transfers, shell or arbitrary paths.

### Validation
Existing Ubuntu/Windows CI steps run the affected suites, TypeScript and production build. Hosted PR CI pending; no local Windows runtime acceptance claimed.


## v1.6.189 — Approved reversible workspace quarantine and restore

### Previous delivery close-out
v1.6.188 / PR #28 merged to main as `fa05b7e9dace1e9381196ff7d5df44a106337781` after both Ubuntu and Windows CI passed. This quarantine increment is rebased onto that merged mainline.

### Files in this batch
- \`server/services/jinky-workspace-tools.ts\` (durable quarantine, metadata listing and no-overwrite restore)
- \`server/services/jinky-tool-runner.ts\` (strict read/write tool allowlist and dispatch)
- \`server/services/jinky-project-tool-services.ts\` (one-use project approval for quarantine and restore)
- \`server/services/jinky-project-archive-services.ts\` (portable backup validation and project-ID remapping)
- \`src/components/jinky/JinkyWorkspaceBrowser.tsx\` (quarantine list and explicit restore confirmation)
- \`tests/jinky-workspace-tools.test.ts\`, \`tests/jinky-tool-runner.test.ts\`, \`tests/jinky-project-tool-services.test.ts\`, \`tests/jinky-project-services.test.ts\`

### Scope and safety
Quarantine is reversible deletion. Only allowlisted regular UTF-8 text files under 128 KB; max 500 records per project. Durable metadata and contents are stored under managed project history before source unlink. Restore is exclusive, hash-verified and approval-gated. Existing paths are never overwritten. Quarantine records are portable and rebound to the restored project ID. No permanent/recursive/directory deletion.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, configured regression suites and production build: [run 50235806858](https://github.com/Whippet-UK/PanelForge/actions/runs/50235806858).
- PR #30 merged to main as `fb28ae94794155bf0661b05504ab8500285cc4d2`.

 
## v1.6.190 — Approved managed workspace folder creation

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (one-folder create primitive, path validation and bounded folder listing)
- `server/services/jinky-tool-runner.ts` (strict `workspace.mkdir` tool schema and dispatch)
- `server/services/jinky-project-tool-services.ts` (local one-use approval ticket for folder creation)
- `server/services/jinky-project-archive-services.ts` (validated empty-folder metadata in portable backups)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (folder creation confirmation and folder listing)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`

### Scope and safety
Creates exactly one folder at a validated relative path. Parent must already exist; no recursive parent creation. Existing paths are never reused. Hidden, parent, absolute, sensitive, reserved, Windows device-name and trailing-dot/space segments are rejected. Direct tool execution is denied; creation requires a separate project-bound one-use approval. Folder listing is bounded to 500 combined entries and five levels. Portable backups preserve empty workspace folders using optional validated manifest metadata, with backward compatibility for earlier schema-version-1 archives. No folder delete/move/rename, arbitrary path access, upload/download or external transfer.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979).
- PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## v1.6.191 — Approved bounded workspace text import and export

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (strict UTF-8 export and exact-byte SHA-256)
- `server/services/jinky-tool-runner.ts` (strict import/export schemas, allowlist and dispatch)
- `server/services/jinky-project-tool-services.ts` (approval-gated import; local-only export read)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (browser file selection, explicit import approval and verified download)
- `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`

### Scope and safety
Local browser file selection and download only. Import accepts allowlisted UTF-8 text files up to 128 KB, validates relative destination paths and requires one-use project approval. It creates a new file only; no overwrite; parent folder must exist. Export is a local-only read action limited to regular allowlisted UTF-8 text files under 128 KB. The server requires the current bytes to match the preview SHA-256, hashes exact stored bytes and the browser independently verifies the digest before download. No binary/image/audio import, arbitrary local paths, external transfer, shell or executable code.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875).
- PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## v1.6.192 — Jinky local Git repository binding and read-only preflight

### Files in this batch
- `.env.example` (optional allowed-root and Git executable settings)
- `.gitignore` (local Jinky Git binding storage)
- `.github/workflows/panelforge-validation.yml` (Ubuntu/Windows G1 test step)
- `package.json` (dedicated G1 test script)
- `server.ts` (register local Git repository service)
- `server/services/jinky-git-repository-services.ts` (new binding registry, path validation, fixed-argument Git runner and read-only preflight API)
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` (new local Git panel and Live Action Feed)
- `src/components/jinky/JinkyProjectManager.tsx` (mount panel and record project events)
- `src/data/featureCatalog.ts` (in-app capability and boundary description)
- `tests/jinky-git-repository-services.test.ts` (new local API, Git status and redaction tests)
- `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, exact-source archives and archive index.

### Scope and safety
G1 is read-only. It binds only the exact explicitly selected repository-root folder (not a subfolder) to a Jinky project and inspects local Git state only. A disconnected client cancels the active Git child process; command time, output and concurrency are bounded. No fetch, stage, commit, push, pull request, merge, checkout, stash, reset, clean, hook execution, shell or arbitrary command execution. Remote URLs are redacted; protection and remote permission are Unknown. Binding removal leaves repository files unchanged.

### Validation and delivery
Dedicated test suite and Ubuntu/Windows CI step added. PR-head CI pending. No local lint/build or Windows desktop runtime acceptance claimed. Feature branch: `phase-23/jinky-git-readonly-preflight`; merge status pending.


## v1.6.193 — G1 Git activity feed and remote-redaction hardening

### Files in this batch
- server/services/jinky-git-repository-services.ts (fail-closed sanitisation for unsupported remote URL formats)
- src/components/jinky/JinkyGitRepositoryPanel.tsx (chronological action feed, live elapsed timer, stage, severity and expandable details)
- tests/jinky-git-repository-services.test.ts (unsupported custom remote redaction regression)
- docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/WORK_SESSION_HANDOVER.md, this delivery log, and exact-source archives/index

### Scope and safety
G1 remains local-only and read-only. The feed records real user-triggered operations and measures their elapsed duration; it does not fabricate activity. Unknown remote transport strings are not displayed. No fetch, stage, commit, push, PR, merge, reset, clean, shell or arbitrary command execution was added. No dependencies/models/downloads/transfers.

### Validation and delivery
The earlier PR-head Ubuntu/Windows CI run 50254367595 passed before these follow-up commits. Updated PR-head CI must be rerun. Actual Windows desktop runtime acceptance remains pending. Branch: phase-23/jinky-git-readonly-preflight; PR #35 remains the intended G1 delivery.

### Duplicate PR housekeeping
- Closed PR #34 as superseded because its 357-commit/46-file diff includes unrelated CUA and expanded Git mutation work outside approved G1.
- PR #35 remains the sole open G1 delivery. Its updated CI must pass before merge; actual Windows runtime acceptance remains outstanding.

### Privacy follow-up
- The link event no longer persists the absolute local repository path in portable project history. It stores repository name, opaque repository identity, selected remote name and read-only status only; the canonical path remains in the local binding registry/UI.
- This is part of v1.6.193 and does not change the G1 read-only boundary.

## v1.6.194 — G1 hosted validation and merge checkpoint

### Files in this batch
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md`

### Validation and merge
- PR #35 merged to main as `453e86671df922c56601b46ffd930e1a35abaad9`; merged head `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed on both Ubuntu and Windows for the exact PR head: TypeScript, dedicated G1 tests, configured regression suites and production build.
- No source/test files changed in this documentation checkpoint. No local application runtime test was performed.

### Remaining gate
Actual Windows desktop acceptance remains outstanding. G2 diff review and approval-controlled staging remain deferred until the user verifies G1 in the running Windows application.

## v1.6.195 — roadmap-wide desktop acceptance deferral

### Files in this batch
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md`

### User sequencing decision
All hands-on desktop/runtime acceptance is deferred until the complete PanelForge roadmap build is complete. Interim desktop testing is not a blocker to proceeding with approved implementation phases.

### G1 evidence and next phase
- PR #35 merged as `453e86671df922c56601b46ffd930e1a35abaad9`.
- Exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu and Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- G1 interactive Windows acceptance is deferred, not marked passed.
- Proceed to G2 bounded diff review and explicit approval-controlled staging. Continue mandatory automated tests and Ubuntu/Windows CI; keep G3 remote delivery and G4 recovery separately scoped.
- No application source/tests/dependencies/models/runtime assets changed in this documentation batch.

## v1.6.196 — Jinky G2A bounded diff preview

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-diff-preview.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md`

### Implemented
- Read-only discovery of eligible tracked text changes and eligible untracked UTF-8 text files.
- Bounded diff generation (20 files, 64 KB per file, 256 KB total); untracked file source capped at 128 KB.
- Explicit selection required for untracked text files; secret/hidden paths and likely secret-bearing content, binary/symlink/unsupported/non-portable paths excluded.
- Two-minute preview identity bound to repository/binding, HEAD, index/worktree fingerprints and selected untracked content hashes; state rechecked after generation. Configured external filters are detected and cause fail-closed rejection before inspection.
- Jinky UI to discover, select and review diffs. No stage, commit, remote request or other repository write.

### Not implemented
G2B staging approval/commit preparation, G3 remote delivery and G4 recovery remain separate next increments.

### Validation
Dedicated tests and Ubuntu/Windows workflow step added. Two successive TypeScript CI failures were diagnosed and corrected (request validation syntax, then an apostrophe in a single-quoted error string); current-head Ubuntu/Windows CI is required to confirm the fixes. No local test/build or desktop runtime test performed.

## v1.6.196 — Jinky G2A bounded diff preview

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-diff-preview.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md`
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.196.md`

### Implemented
Read-only discovery of eligible tracked text changes and eligible untracked UTF-8 text files; explicit selection of tracked and untracked paths; bounded diff generation (20 files, 64 KB per file, 256 KB total); two-minute repository/HEAD/index/worktree-bound preview; Jinky UI for candidate discovery and expandable per-file diff review. No stage, commit, remote request or other repository write.

### Not implemented
G2B staging approval/commit preparation, G3 remote delivery and G4 recovery remain separate next increments.

### Validation
Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending. No local test/build or desktop runtime test performed.
- **CI failure/correction history:** Two earlier TypeScript validation errors were fixed (request-validation syntax and an unescaped apostrophe). Windows run [50262896921](https://github.com/Whippet-UK/PanelForge/actions/runs/50262896921) then found an API_TOKEN assignment was not excluded by the secret-content scanner; the detector was extended. A later Windows run confirmed the API_TOKEN filter and exposed a test assertion mismatch with Git's compact untracked-directory status (`?? docs/`); corrected to assert the directory prefix. The exact current head requires a fresh Ubuntu/Windows run.

## v1.6.197 — G2A merge and G2B staging approval

### G2A merge evidence
- PR #37 merged to main as `35094c22b143062a813ce614ffff28160d5b765c`.
- Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, full configured tests and production build.

### G2B implementation on `phase-23/jinky-git-stage-approval`
- One-use project/repository-bound staging approval, expiry bounded by the two-minute preview, selected path and snapshot binding, stale-state revalidation, and explicit approve/decline.
- Stages only selected literal paths with `git add --`; no stage-all and no commit.
- Commit subject reviewed before approval; a 10-minute in-memory commit-preparation record is created with `commitCreated: false`.
- Added dedicated G2B tests and Ubuntu/Windows workflow step.
- The first G2B run passed TypeScript but the staging tests failed because an assertion helper consumed response bodies twice; replaced it with a conditional status helper. Latest-head Ubuntu/Windows CI pending. No local tests/build or desktop runtime test performed.

### Scope boundary
G3 remote delivery and G4 recovery remain unimplemented and separately scoped. All desktop acceptance remains deferred until the complete roadmap build.


## v1.6.198 — G2B merge and hosted validation

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-stage-approval.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- Phase 23 plan, roadmap, changelog, issue register, feature catalogue, handover and exact-source/documentation archives.

### Delivery
- PR #38 merged to main as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- Exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu/Windows run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556), including TypeScript, configured test suites and production build.

### Safety and scope
- Only explicit one-use-approved literal paths are staged. No stage-all and no commit execution.
- A reviewed one-line subject is retained in a short-lived in-memory commit-preparation draft; `commitCreated: false`.
- G3 remote delivery and G4 recovery remain separate.
- All hands-on desktop/runtime acceptance remains deferred until the complete roadmap build.

### Test correction
Initial G2B CI found test assertions consuming the same response body twice. The two assertions were corrected and the final exact head passed on Ubuntu and Windows. No local test/build or desktop runtime acceptance was performed.


## JINKY-GIT-005 — remote write authentication and policy gate (2026-12-18)

- **Risk:** G3 push/PR/merge requires authenticated remote access and authoritative branch protection/permission state. Reusing arbitrary local credential helpers, embedded URL credentials, local HTTP extraheaders or unreviewed proxy/config could expose secrets or execute untrusted configuration.
- **G3A mitigation:** Implemented anonymous public GitHub remote identity/HEAD inspection only. Credential helpers are explicitly disabled; embedded credentials and unsafe local HTTP/rewrite/include config are rejected. TLS verification is forced, redirects and non-HTTPS protocols are disabled.
- **Current status:** Remote branch protection and write permission remain Unknown. No push, PR, merge or branch deletion is enabled. Private remotes are not supported by this read-only preflight.
- **Required before G3B writes:** Define an explicit, short-lived, non-logged credential flow and an authenticated method to verify repository permissions and branch/ruleset protection. Fail closed until all three are confirmed. Never store token values in project history, logs, registry, remote URLs or activity feed.


## v1.6.200 — G3A merge and hosted validation

- PR #40 merged as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- Exact tested head `0d3dfd8a5a809499953d2d20e8963a42cf7222a8` passed Ubuntu/Windows run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324), including TypeScript, complete configured tests and production build.
- G3A verifies public GitHub remote identity/default branch/HEAD anonymously; no credential helper, fetch, or write is used. Branch protection and write permission remain Unknown.
- G3B authenticated push/PR/merge remains gated on secure credentials and authoritative permission/protection checks. G4 remains separate.

## v1.6.201 — G3B-1 authenticated GitHub policy preflight

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-repository-services.test.ts`
- Phase 23 implementation plan, roadmap, changelog, issue register, feature catalogue, handover, and exact source/documentation archives.

### Implemented
- Local-only fine-grained PAT input and authentication endpoint; server-memory-only, project/repository-bound 10-minute session with auto-expiry, explicit revoke and unlink cleanup.
- Authenticated GitHub repository identity/default-branch/branch-SHA/push-permission checks; branch protection and active ruleset reads. The authenticated branches API supports private repositories without anonymous `git ls-remote`.
- Fail-closed treatment for 404/denied/unavailable branch-policy data; no-store response headers and no token echo or persistence.
- UI token input clears on submit, shows token permission requirements and authenticated policy state, and exposes explicit session clearing.

### Not implemented
- No local commit, delivery branch creation, push, PR creation, merge or branch deletion. All write capabilities remain false.
- Pull Requests write permission is documented as required but cannot be verified by a non-mutating API request.

### Validation
- Source and tests committed to `phase-23/jinky-git-authenticated-preflight`; hosted Ubuntu/Windows CI pending. No local tests/build or desktop runtime test performed.
- No dependencies, models, downloads or transfers.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## v1.6.202 — G3B-1 merge and hosted validation

### Delivery
- PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- Exact tested head `bdf533c302a8d6c0bc40a4d1c205c3387275bc67` passed Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019), including TypeScript, all configured test suites and production build.

### Scope
- G3B-1 credential and policy preflight is merged. Token is memory-only, expires after 10 minutes, and is bound to project/repository identity.
- Private GitHub remotes are supported through authenticated REST reads. Unknown or 404 branch policy remains fail-closed.
- No remote commit, push, PR, merge or branch deletion is enabled. Contents write and Pull requests write token scopes remain unverified.
- Next increment: G3B-2 separate one-use approval for safe delivery branch push and PR creation.

## v1.6.203 — Phase 23 G3B-2 delivery implementation (validation pending)

### Source files
- `server/services/jinky-git-repository-services.ts` — one-use delivery approval, exact staged-index extraction, GitHub Git Data commit/ref creation, PR creation and partial-outcome handling.
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` — explicit delivery preview/approval UI and branch/PR/partial-result reporting.
- `tests/jinky-git-repository-services.test.ts` — success, stale-state, Contents permission denial, PR permission denial, replay and local-only tests.

### Safety boundary
- Delivery requires local named default branch HEAD equal to authenticated remote default-branch SHA; only approved staged paths are included.
- Creates a dedicated delivery branch and PR; no default-branch update, local commit, merge, force-push or branch deletion.
- Two-minute one-use approval; 10-minute in-memory auth session; exact binding/session/fingerprint checks; per-repository mutation lock.
- Contents write and Pull requests write remain unverified until the respective API calls. No blind retry; branch retained if PR creation is not confirmed.
- Active rules matching the delivery branch fail closed. G4 recovery remains separate.

### Validation state
- Automated tests added; hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime acceptance claimed.
- No dependency/model/download/transfer changes.

## v1.6.203 — G3B-2 merged and hosted validated

- PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- Exact tested PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) pending.
- G3B-2 remote branch/PR creation is complete. Exact staged content hashes are revalidated; branch and PR writes are one-use-approved and never blindly retried. Local HEAD/default branch remain unchanged.
- Remaining G3: policy-checked fast-forward default-branch delivery; required-check/review-aware PR merge with resulting SHA verification; separate branch cleanup approval. G4 recovery remains separate.


## v1.6.204 — Phase 23 G3C read-only PR checks and review inspection

### Source files
- server/services/jinky-git-repository-services.ts — verified-delivery PR registry, session-bound lifecycle cleanup and authenticated read-only PR/check/review/policy inspection route.
- src/components/jinky/JinkyGitRepositoryPanel.tsx — inspection action and bounded check/review summary display; merge remains disabled.
- tests/jinky-git-repository-services.test.ts — PR identity binding, required status contexts, pending/success checks, latest review aggregation and GET-only/local-only assertions.

### Safety boundary
- Inspection is limited to a PR created and verified by the current in-memory authenticated delivery session.
- Revalidates exact repository, base branch, delivery branch and commit SHA; no arbitrary PR number is trusted.
- Reads branch protection/rulesets, check runs, legacy statuses and submitted reviews; caps collections and discloses truncation.
- No PR merge, default-branch push, branch deletion, review-thread resolution or write API call is exposed.

### Delivery and validation
- PR #46 merged to main as e7690193d69a243d1406c8b22211f4eaf9507f1c.
- Exact tested PR head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows hosted CI run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121).
- Post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed Ubuntu and Windows, including TypeScript, all configured tests and production build.
- No local tests/build or desktop runtime acceptance claimed. No dependency/model/download/transfer changes.


## v1.6.205 — G3D approval-gated pull-request merge (hosted validation passed; PR merge pending)

### Source files
- `server/services/jinky-git-repository-services.ts` — merge assessment, session-bound one-use approval, SHA-pinned merge request, no-retry reconciliation and default-branch ancestry verification.
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` — merge-method selection, merge assessment, explicit approval/decline controls and verified/ambiguous outcome display.
- `tests/jinky-git-repository-services.test.ts` — eligible merge, GitHub-app-bound pending required-check rejection, unresolved review-thread blocking, local-only route enforcement and replay/no-retry coverage.

### Safety boundary
- Only a verified delivery PR from the active 10-minute memory-only session can be considered.
- Assessment and approval are separate; approval expires within two minutes, is consumed once and binds exact PR head/base, selected method and assessment fingerprint.
- Revalidates checks, reviews, policy and conversation resolution immediately before the merge. Unknown/truncated/incomplete policy fails closed.
- Exactly one SHA-pinned merge write; never blindly retry. GET-only reconciliation verifies merged PR state and merge-commit ancestry on the target branch.
- No direct default-branch push, force-push, branch deletion/cleanup, review-thread resolution or G4 recovery.

### Delivery and validation
- Implementation branch: `phase-23/jinky-git-pr-merge-gate`; implementation PR [#48](https://github.com/Whippet-UK/PanelForge/pull/48) is open.
- Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`; PR review and merge are pending. No local lint/test/build or desktop runtime acceptance claimed.
- No dependency/model/download/transfer changes.


## Phase 23 G4 — approval-gated local Git index recovery
- Captures exact pre-staging Git index bytes, branch, HEAD and index/worktree fingerprints before the approved staging mutation.
- Exposes a local-only read-only recovery inspection route, a two-minute one-use preparation approval and a separately approved restore route.
- Revalidates binding, repository identity, branch, HEAD, index and worktree immediately before the restore.
- Restores only the exact saved index using an exclusive lock file and atomic rename; reads back the index to verify. The worktree is untouched.
- Snapshots are bounded (16 MB per index, 64 MB aggregate memory, 20 in-memory records, 30-minute expiry) and cleared on unlink/rebind. Restart loses snapshots.
- Added success, stale-worktree, approval-replay and non-local-route tests. Exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed Ubuntu/Windows hosted CI run 50409400879; PR #49 review/merge pending.


## Phase 23 — G3E approval-gated merged delivery branch cleanup (v1.6.207)
- **Scope:** Delete only the exact generated remote `panelforge/delivery/...` branch after its bound PR is confirmed merged and its merge commit is verified on the current default branch.
- **Eligibility:** Exact PR/repository/head/base identity; remote branch SHA still equals the delivered head; PR contains exactly one matching commit; branch is not protected; no other open PR uses the branch; merge commit ancestry is verified. Any unknown or changed state blocks cleanup.
- **Approval/write:** Separate two-minute one-use approval, full reassessment/fingerprint check immediately before one HTTPS Git push deletion using `--force-with-lease` against the approved SHA, no retry, and GET-only reconciliation. No local branch or default-branch changes.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, plus Phase 23 plan/specification, roadmap, changelog, issue register, feature catalogue, handover and archive records.
- **Branch:** `phase-23/jinky-git-branch-cleanup`; hosted Ubuntu/Windows CI and PR review pending.


## Phase 23 — G3F approval-gated default-branch fast-forward delivery (v1.6.208)
- **Scope:** Direct delivery only to a confirmed unprotected default branch with no active rulesets.
- **Eligibility:** Exact local/remote HEAD; authenticated repository identity and push role; explicit `protected: false` branch metadata; matching protection endpoint response; complete empty ruleset list; unchanged local staged/index/worktree state.
- **Approval/write:** Separate two-minute one-use approval. Commit is created from exact approved staged content with current default-branch HEAD as sole parent. One normal non-force HTTPS Git push; server-side fast-forward semantics reject concurrent updates. No retry; GET-only read-back and ancestry verification. Approving direct or PR delivery consumes the alternate pending approval for the same preparation. Local HEAD/index remain unchanged; fetch/fast-forward before the next delivery.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, plus Phase 23 plan/specification, roadmap, changelog, issue register, feature catalogue, handover and exact-source archive.
- **Branch/PR:** `phase-23/jinky-git-fast-forward-delivery`; PR #51 open; hosted Ubuntu/Windows validation pending.
- **Dependencies/models/downloads/transfers:** None.


## Phase 23 — G3F pushable commit correction (v1.6.209)
- The GitHub Git Data API-created commit was not guaranteed to exist in the local object database; pushing its SHA from the local repository was therefore unreliable.
- Build the exact approved staged tree locally with git write-tree and an unreferenced commit object with git commit-tree, using the authenticated GitHub user's noreply identity and exact remote HEAD as sole parent. Verify tree and parent before push.
- Re-read staged content and local fingerprints immediately before one normal non-force HTTPS push. No branch/ref, HEAD or index movement; no PR creation, force-push, ref API update or retry. Reconcile with GET-only read-back and ancestry comparison.
- Corrected stale policy assertion and ruleset fixture collision; added active-ruleset blocking coverage. First CI run 50416885672 failed on both platforms at the Local/Remote Git test step; fresh Ubuntu/Windows validation pending on PR #51.

- Follow-up hosted run [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) found the new test expected HTTP 201 for diff preview; the established route correctly returns 200. Corrected the test assertion. Fresh Ubuntu/Windows validation is required.

- Hosted run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) safely blocked the remote update when exact commit-parent verification failed due to an incorrectly escaped whitespace parser. Corrected service and test parsing to split the exact space-delimited Git output; the two-field parent check remains mandatory. Fresh Ubuntu/Windows validation required.


## Phase 23 — G3F merge closeout (v1.6.209)
- **Merge:** PR #51 merged into main as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`.
- **Validated head:** `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu and Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318), including TypeScript, all configured tests and production builds.
- **Implementation:** Explicitly approved direct fast-forward delivery on confirmed unprotected default branches with no active rulesets; local tree/commit object construction, exact-parent verification, immediate pre-push revalidation, one normal non-force push and GET-only reconciliation.
- **Boundary:** Protected/unknown policy remains on PR delivery. No local branch/ref, HEAD or index movement. Desktop/runtime acceptance remains deferred until the full roadmap build.
- **Post-merge CI:** No separate workflow run was returned for the merge commit at closeout; the exact merged PR head has passed both hosted platforms.


## Phase 23 — v1.6.210 AudioDeck project creation adapter

### Source files
- `server/services/jinky-audio-deck-task-adapter.ts` — bounded project-name/production-type contract, loopback-only request to the existing AudioDeck project API, response identity validation and direct executor.
- `server/services/jinky-task-services.ts` — idempotent executor registration at Jinky task-service startup.
- `server/services/jinky-creative-capabilities.ts` — exposes `create-project` and the `project` output format.
- `tests/jinky-audio-deck-task-adapter.test.ts` — input validation, loopback restrictions, exact request, response matching, cancellation and one-use user-review approval requirements.
- `package.json` — dedicated adapter test script.
- `.github/workflows/panelforge-validation.yml` — runs the new test on Ubuntu and Windows.

### Safety boundary
- Existing server-held one-use task approval remains mandatory. The executor calls only the local loopback AudioDeck API and does not retry.
- Creates a new empty project only. It does not modify existing projects, add script rows/speakers, import media, generate speech, start FFmpeg or change resource settings.
- No dependency/model/download/transfer changes; no Jinky voice, Music Studio or Gina_AI changes.

### Delivery and validation
- Implementation branch: `phase-23/jinky-audiodeck-project-creation`.
- GitHub source writes/read-back only at this checkpoint. Hosted Ubuntu/Windows CI pending; no local tests/build or Windows runtime acceptance claimed.
- Exact source and record snapshots are indexed in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.210.md`.

## Phase 23 — AudioDeck project creation merged and hosted-CI validated (v1.6.211)

- **Merged:** PR [#52](https://github.com/Whippet-UK/PanelForge/pull/52) merged to `main` as `adeb82dc102e9c4d3ff58ba152c997b2a598bb69`.
- **Exact tested head:** `af9ec0b3bf00006f147f4348472d35660ee52266`.
- **Hosted CI:** [Run 50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738) passed on Ubuntu and Windows. Both jobs completed TypeScript validation, AudioDeck API/bundle tests, configured Jinky and task regression suites, the new AudioDeck project-creation adapter test and production build.
- **Review:** No requested reviewers or inline review threads; mergeability reported clean.
- **Capability:** `audio-deck:create-project` reuses the loopback project API and existing one-use user-review approval. It creates a new empty project only.
- **Not included:** Editing existing projects, scene/script/speaker creation, media import, speech generation, FFmpeg, dependencies/models/downloads/transfers, Gina_AI or Jinky voice changes.
- **Validation boundary:** Hosted CI only; no local test/build and no Windows desktop/runtime acceptance. Phase 21 runtime acceptance remains separate.

## Phase 23 — read-only AudioDeck project summary (v1.6.212)

- Added a dedicated local `GET /api/unified-audio-deck/projects/:id/summary` endpoint that returns metadata and bounded production counts only; it never returns script text, speaker details, asset identifiers or storage paths.
- Added the distinct `audio-deck-read:project-summary` Jinky capability with `read` permission. It accepts only an exact AudioDeck project UUID and requires no write approval.
- Adapter uses loopback HTTP only, no-store, a 128 KiB response limit, 10-second timeout, caller cancellation and no retry. Invalid identity/schema/counts/states fail closed.
- Added tests for privacy-preserving API output, adapter validation, routing, cancellation, error handling and no-approval planner behavior; included in dual-platform CI.
- No dependencies/models/downloads/transfers or cross-studio writes.
- Initial run [50422260182](https://github.com/Whippet-UK/PanelForge/actions/runs/50422260182) found a TypeScript narrowing error for the summary counts record; the adapter now explicitly narrows the records before indexing. Corrected run [50422367635](https://github.com/Whippet-UK/PanelForge/actions/runs/50422367635) passed Ubuntu but was cancelled after the final archive/documentation refresh moved the PR head. Exact PR head `01de4031b4948697192a67fbfbb48254ff445d32` passed all 38 workflow steps on Ubuntu and Windows in [run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302). PR [#54](https://github.com/Whippet-UK/PanelForge/pull/54) merged by squash as `a823c077f9baa88181788655c3b621c87587897b`. No local tests/build or Windows desktop/runtime acceptance claimed.


## Phase 23 — read-only AudioDeck generation-job status (v1.6.213)

- Added `GET /api/unified-audio-deck/projects/:id/jobs/:jobId/summary` with exact project/job UUID validation and no-store response semantics.
- The service returns only job ID, state, creation/start/finish timestamps and completed/total chunk counts. It excludes generation input, spoken text, speaker/scene/script-row IDs, events, errors, take IDs and output asset references.
- Added `audio-deck-read:job-status` to the existing read-only capability. The operation has no write approval and cannot start, retry, cancel or mutate jobs.
- Added loopback-only adapter with 64 KiB response cap, 10-second timeout, cancellation, no retry and strict identity/state/timestamp/chunk validation.
- Added adapter/planner tests and API privacy tests; registered test in dual-platform CI. No dependencies/models/downloads/transfers.
- Initial run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu but Windows exposed an existing export-job status-file rename race (`EPERM`) during concurrent status polling and progress writes. The export service now serializes reads and writes through one per-job queue and removes abandoned temporary files after failed writes. Fresh exact-head dual-platform validation is pending. No local tests/build or Windows desktop/runtime acceptance claimed.


## Phase 23 — read-only AudioDeck project index (v1.6.214)

### Intent
Give Jinky a safe way to discover AudioDeck project IDs and basic counts without using the existing full-project listing response.

### Files in this batch
- `server/services/unified-audio-deck-services.ts` — bounded local project-index endpoint.
- `server/services/jinky-audio-deck-project-index-adapter.ts` — new read-only task adapter.
- `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts` — executor registration and routing.
- `src/data/featureCatalog.ts` — in-app Help entry.
- `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-project-index-adapter.test.ts` — API privacy and adapter/planner tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — test script and dual-platform CI registration.
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and versioned archive records.

### Safety and validation
- Read-only; no approval ticket. At most 50 entries, 200 project reads from 1,000 candidate files, 8 MiB per-file ceiling; explicit truncation/unreadable counts.
- Only project ID/name/type/timestamps and scene/script-row/speaker/job counts are returned. No script text, speaker details, generation inputs, event/error details, output assets or paths.
- No dependencies, models, downloads or transfers.
- GitHub source writes/read-back only so far. No local tests/build; hosted Ubuntu/Windows CI pending. Windows desktop/runtime acceptance is not claimed.


## Phase 23 — AudioDeck project index merge closeout (v1.6.215)

- PR [#57](https://github.com/Whippet-UK/PanelForge/pull/57) squash merged as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- Exact PR head `822487b60ab463162b6f6addc6e3de39cc9a6985` passed all Ubuntu and Windows workflow steps in [run 50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756), including TypeScript, AudioDeck API privacy, Jinky project-index adapter/planner tests, configured regression suites and production builds.
- Post-merge main run [50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) queued; final results pending verification.
- No local tests/build, dependency/model/download/transfer changes or Windows desktop/runtime acceptance.

## Phase 23 — AudioDeck backup recovery status (v1.6.216)

### Intent
Expose a safe, read-only answer to whether a project has a validated recovery backup, without returning backup content or triggering restoration.

### Files in this batch
- `server/services/unified-audio-deck-services.ts` — hardened local recovery metadata endpoint.
- `server/services/jinky-audio-deck-recovery-status-adapter.ts` — exact-ID read-only adapter.
- `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts` — executor registration, capability and planner routing.
- `src/data/featureCatalog.ts` — in-app Help entry.
- `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-recovery-status-adapter.test.ts` — API privacy/size and adapter/planner tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, handover and versioned archives.

### Safety and validation
- Read-only; no approval ticket. No backup content is returned or restored.
- Backup file must be regular, remain inside managed storage and be no larger than 8 MiB for inspection. Identity/schema, bounded collections, script/timeline and asset references are validated.
- Adapter: exact project UUID, 64 KiB response cap, loopback HTTP, 10-second timeout, cancellation, no retries and strict output schema.
- No dependencies, models, downloads or transfers.
- GitHub source writes/read-back only so far. Hosted Ubuntu/Windows validation pending; no local tests/build or Windows desktop/runtime acceptance claimed.


## Phase 23 — approval-gated AudioDeck scene creation (v1.6.217)

- **Purpose:** Let Jinky add a scene to an existing AudioDeck project without exposing the full project document or broad project-edit capability.
- **API:** Local `POST /api/unified-audio-deck/projects/:id/scenes`; exact project UUID; only title (1–160 chars) and optional notes (≤1,000 chars); 1,000-scene cap; append occurs under the existing per-project lock; returns only scene metadata and project timestamp.
- **Jinky operation:** `audio-deck:add-scene`, registered under `audio-deck` with `user-review` permission. Existing task approval gateway requires explicit one-use approval.
- **Adapter safety:** Loopback HTTP only; strict input and output allowlists; 32 KiB response cap; 10-second timeout; cancellation; no retries; exact title/notes response matching.
- **Tests:** Added API success/bounds/not-found coverage; adapter validation, loopback, response, cancellation and approval tests; capability-routing assertion; registered focused test in dual-platform workflow.
- **Privacy and mutation boundary:** Only one scene record is added. No script rows, speakers, media/assets, timeline data or generation jobs are changed; no full project document is returned; no synthesis starts.
- **Status:** Implemented on `phase-23/jinky-audiodeck-add-scene`; hosted CI and PR pending. No local tests/build or Windows desktop acceptance claimed. No dependency/model/download/transfer changes.
- **Archives:** Complete source/test/configuration and project-record snapshots created as `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md`, indexed in the archive README.
- **Planner correction:** Narrowed project-index and project-summary keyword rules so an add-scene request resolves only to the approval-gated AudioDeck write capability, not unrelated read-only suggestions.
- **Hosted CI correction:** First PR run 50432697051 failed the creative capability routing test because the add-scene natural-language rule was missing from the planner table. Added the explicit rule and declared `scene` as an AudioDeck task output; issue JINKY-AUDIODECK-SCENE-001 records the evidence and correction. Fresh dual-platform validation pending.


## Phase 23 — approval-gated AudioDeck draft script-row creation (v1.6.218)

### Intent
Allow Jinky to add one draft script row to a selected AudioDeck scene through a narrow, reviewable operation rather than sending a whole-project PUT or exposing the project document to the task runner.

### Files in this batch
- server/services/unified-audio-deck-services.ts — local-only script-row endpoint with exact input allowlist, UUID checks, per-project locked append, per-scene ordering, 100,000-character API cap, 20,000-row cap and resulting-structure validation.
- server/services/jinky-audio-deck-add-script-row-adapter.ts — loopback-only task executor; 6,000-character task-plan-compatible text bound, strict response schema, metadata-only result, 16 KiB response cap, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration, operation metadata and planner routing.
- src/data/featureCatalog.ts — in-app AudioDeck Help instructions.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-add-script-row-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — API persistence/privacy, adapter validation and natural-language routing tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test command and Ubuntu/Windows workflow step.
- Phase 23 specification, roadmap, changelog, issue register, feature catalogue, handover and versioned archives.

### Safety and validation
- Requires the existing one-use task approval because the AudioDeck capability is user-review; executor registration does not grant approval.
- Creates a draft row only. Optional speaker must already exist. No ready-state transition, speaker mutation, media import, timeline edit, generation-job creation or speech synthesis.
- Script text is persisted in AudioDeck but omitted from the task result. The API returns only safe row metadata and timestamp.
- No dependencies, models, downloads or transfers.
- PR #61 merged as be885f84accb7336b3bf60e299258321e8c00510. Exact PR head passed all 44 Ubuntu/Windows steps in run 50435900099. No local tests/build or user-PC Windows runtime acceptance claimed.


## Phase 23 — approval-gated AudioDeck metadata-only speaker creation (v1.6.219)

### Intent
Let Jinky create a reusable speaker metadata record without conflating speaker identity with engine voice selection, voice cloning or synthesis.

### Files in this batch
- server/services/unified-audio-deck-services.ts — local-only speaker endpoint, exact field allowlist, name/language/accent validation, per-project locked append, 500-speaker cap and resulting-structure validation.
- server/services/jinky-audio-deck-add-speaker-adapter.ts — loopback-only executor, strict request/response validation, 16 KiB response cap, 10-second timeout, cancellation and no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration, operation metadata and natural-language planner routing.
- src/data/featureCatalog.ts — in-app AudioDeck Help instructions.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-add-speaker-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — API persistence/privacy, adapter validation and planner routing.
- package.json and .github/workflows/panelforge-validation.yml — focused test command and dual-platform CI step.

### Safety and validation
- Requires existing one-use task approval because the AudioDeck capability is user-review.
- Creates metadata only. No engine voice ID, reference samples, consent record, script row changes, timeline/media changes or synthesis.
- Returns speaker ID/name and optional language/accent only; no voice-reference or project content is exposed.
- No dependencies, models, downloads or transfers.
- PR #63 merged as 6750deef3948486fe19ede81b445cb22ed0d774c. Exact head passed all 45 Ubuntu/Windows steps in run 50437495373. Post-merge main run 50437804608 was pending at documentation snapshot time. No local tests/build or user-PC Windows runtime acceptance claimed.


## Phase 23 — read-only AudioDeck project outline (v1.6.220)

### Intent
Allow Jinky to resolve exact existing AudioDeck scene, script-row and speaker identifiers without exposing spoken text, private voice configuration or asset paths.

### Files in this batch
- server/services/unified-audio-deck-services.ts — local-only privacy-bounded outline endpoint with strict IDs/references and bounded pagination.
- server/services/jinky-audio-deck-project-outline-adapter.ts — read-only loopback adapter, strict schema, 256 KiB response ceiling, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration and read-only planner routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-project-outline-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — API privacy/pagination, adapter validation and routing tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI registration.
- Phase 23 specification, roadmap, changelog, delivery log, handover and exact-source/documentation archives.

### Safety and status
- Read-only audio-deck-read:project-outline; no approval ticket and no project mutation.
- Script text, pronunciation/delivery notes, speaker notes, voice IDs, reference samples/consent, generation input/events/errors, timeline content, asset identifiers and paths are excluded.
- Pagination: offset 0–20,000, page size 1–500; scenes 1,000 max; rows 20,000 max; speakers 500 max. Malformed IDs/references, duplicate IDs and inconsistent metadata fail closed.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md; the documentation archive is refreshed after the catalogue and archive index updates.

- Additional documentation files updated in this batch: docs/project/PROJECT_FEATURE_CATALOG.md and docs/retrospective/code-archives/README.md.

- **Validation correction:** Initial run 50439097920 failed the new outline API assertion on both platforms because the fixture omitted optional language/accent fields. Corrected the fixture and refreshed the exact source archive. Fresh dual-platform run pending; the endpoint was unchanged.


## Phase 23 — approval-gated AudioDeck script-row readiness (v1.6.221)

### Intent
Let Jinky mark one existing script row Ready after the user has reviewed its text in AudioDeck, without exposing the text to the task adapter or conflating review with speech synthesis.

### Files in this batch
- server/services/unified-audio-deck-services.ts — local-only locked readiness endpoint, strict UUID/request validation and metadata-only response.
- server/services/jinky-audio-deck-mark-script-row-ready-adapter.ts — one-use approval executor, loopback-only request, strict response schema, 16 KiB cap, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration, user-review operation and planner routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-mark-script-row-ready-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — API persistence/privacy/idempotency, adapter validation and planner tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, issue register if required, delivery log, project feature catalogue, handover and exact archives.

### Safety and status
- Requires a fresh one-use user-review approval. The user should review the spoken text in AudioDeck before requesting the Ready transition.
- Only the row's status changes. No script text, speaker/voice data, reference assets, media, timeline or generation job is changed; synthesis is not started.
- Exact project/row UUIDs, non-empty text, current scene/speaker references, strict request/response allowlists, loopback HTTP, 16 KiB cap, 10-second timeout, cancellation and no retries.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md; indexed in the archive README.

- **Idempotency refinement:** Repeated Ready requests now avoid project writes and preserve updatedAt; the API test asserts timestamp stability. Exact source archive refreshed after this correction.

- **Validation correction:** Initial PR #66 run 50439851896 failed downstream generation/bundle assertions because the shared test fixture remained Draft after the new Ready-transition test. Restored the fixture to Ready after validating the endpoint; production code unchanged. Fresh dual-platform validation pending.

- **Planner correction:** Initial PR #66 run 50440027197 showed the natural mark-ready phrase was not matched. Added the action → AudioDeck → row → Ready alternative; routing remains planning-only. Fresh dual-platform validation pending.

- **Planner/descriptor correction:** PR #66 run 50440027197 exposed the mark-ready regex in the capability descriptor array, which removed the AudioDeck descriptor and failed TypeScript. Restored the descriptor and placed the rule in planCreativeRequest with natural phrase order coverage. Fresh dual-platform validation pending.

- **UUID validation correction:** PR #66 run 50440485836 showed the mark-ready adapter's copied UUID regex omitted the variant group's remaining three hex characters. Corrected the complete 8-4-4-4-12 shape; fresh dual-platform validation pending.

- **Final validation and merge:** PR #65 merged as 3ac8b3265b251af2edc6c56c20df731be6a1308e after 46/46 Ubuntu and Windows steps passed in run 50439260349. PR #66 merged as 84738354f0f9212bdc08ba49f2a70abb3c767454 after 47/47 Ubuntu and Windows steps passed in run 50441223825. Post-merge main run 50441642488 also passed all 47 Ubuntu and 47 Windows steps; no local desktop/runtime acceptance claimed.


## Phase 23 — approval-gated AudioDeck speech generation (v1.6.222)

### Intent
Allow Jinky to queue one local Kokoro take for a Ready AudioDeck script row after a fresh one-use approval, while keeping spoken text and private generation details inside AudioDeck.

### Files in this batch
- server/services/jinky-audio-deck-generate-script-row-adapter.ts — strict UUID-only inputs, loopback POST, 32 KiB response cap, timeout/cancellation/no retries and safe response projection.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — executor registration, user-review operation, 2,048 MiB estimated RAM demand and sequential execution.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/jinky-audio-deck-generate-script-row-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — input/privacy/engine/response/cancellation and planner permission/resource tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact source/documentation archives.

### Safety and status
- Requires fresh one-use user-review approval; only exact project/row UUIDs accepted.
- Existing AudioDeck endpoint validates Ready/non-empty row, local Kokoro readiness and available voice. CPU generation/export is serial (concurrency 1).
- Adapter returns only job UUID/state/engine/timestamp and Unverified rights warning; no script text, voice IDs, speaker identity, events, take IDs or asset paths.
- 2,048 MiB estimated RAM demand; orchestrator measured resource preflight; 10-second timeout, cancellation, no retries and 32 KiB response ceiling.
- Exact model/voice rights remain Unverified. Inspect AudioDeck project job history before retrying after an ambiguous timeout.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md; indexed in the archive README.

- **Final validation and merge:** PR #70 merged as ad0fe421461fb718b4f55251288e72eb7e0ef736. Exact-head run 50443232039 and post-merge main run 50443557512 each passed 48/48 Ubuntu and 48/48 Windows steps. No local desktop/runtime acceptance claimed.


## Phase 23 — approval-gated fixed Blender sphere preset (v1.6.223)

### Intent
Make the already-designed fixed Blender primitive preset a working Jinky task without opening arbitrary Blender scripting or add-on execution.

### Files in this batch
- server/services/scripts/jinky_blender_primitive.py — fixed sphere, transparent Workbench PNG and GLB exporter; bounded modes only.
- server/services/jinky-blender-presets.ts — process cancellation, output bounds and project asset preflight.
- server/services/jinky-blender-sphere-preset-adapter.ts — exact UUID/mode validation, approval-gated executor, safe asset metadata projection.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — one-time executor registration and user-review capability with 4,096 MiB sequential resource demand.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/jinky-blender-sphere-preset-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — input, output, script-shipping, planner and resource tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Fresh one-use approval; exact project UUID and one of three fixed modes only.
- Factory startup, auto-execution disabled, fixed Python script, no shell/network/add-ons/user scripts.
- 180-second timeout, cancellation, one active Blender preset, output file/type/size checks, 50 MiB per asset and 500 project-asset ceiling.
- Private storage paths excluded; licensing Unverified. Blender runtime/version and actual Windows output smoke test remain unverified.
- No Blender package/executable or other dependency installed; no models/downloads/transfers.
- Hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md; indexed in the archive README.


## Phase 23 — read-only Music Studio status (v1.6.224)

### Intent
Allow Jinky to check local Music Studio/ACE-Step availability and installed model inventory without starting jobs or exposing private local paths.

### Files in this batch
- server/services/jinky-music-studio-status-adapter.ts — read-only loopback status adapter with strict output projection, timeout/cancellation/no retries and 64 KiB response cap.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — read-only capability registration and intent routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/jinky-music-studio-status-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — health, offline, privacy, cancellation and routing coverage.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Read permission only; empty inputs; no model load/unload, generation, import or mutation.
- Loopback-only, 7-second timeout, cancellation, no retries, 64 KiB response cap.
- Provider URL, model paths, worker path, local audio paths, job logs and output paths excluded.
- Model availability does not establish licence or redistribution rights.
- No generation executor, dependencies, models, downloads or transfers added. Hosted CI pending; no local runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md; indexed in the archive README.

- **Planner correction:** Initial PR #75 run 50445417667 showed the inspect-status planner rule lacked a matching declared descriptor operation. Added inspect-status to the read-only capability. Fresh dual-platform validation pending.


## Phase 23 — approval-gated AudioDeck speech-job cancellation (v1.6.225)

### Intent
Allow the user to stop a queued or running local AudioDeck speech job safely, including aborting the in-flight local Kokoro sidecar request, without exposing script/voice data or falsely reporting a finalizing job as cancelled.

### Files in this batch
- server/services/unified-audio-deck-services.ts — per-job AbortController lifecycle, cancel endpoint, safe terminal status and worker cancellation checkpoints.
- server/services/audiodeck-engine-adapters.ts — optional AbortSignal propagated to Kokoro sidecar fetch.
- server/services/jinky-audio-deck-cancel-generation-adapter.ts — exact UUID inputs, loopback-only POST, strict status allowlist, 16 KiB cap, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — one-use user-review operation registration and planner routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-cancel-generation-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — queued cancellation, idempotency/privacy, adapter validation and routing; adapter suite also checks AbortSignal propagation to Kokoro.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Fresh one-use user-review approval required. Only exact project/job UUIDs accepted; request body must be empty.
- Queued/running jobs can be cancelled; signal propagates to sidecar fetch and between chunks. Completed checkpoints remain local.
- Cancellation/finalization share the per-project lock. Finalizing jobs return 409; terminal jobs remain unchanged. Cancelled state cannot be overwritten by worker completion/failure.
- No script text, voice IDs, generation inputs, errors, asset paths or output content returned. Loopback only, strict schemas, 16 KiB cap, 10-second task timeout, no retries.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.225.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.225.md; indexed in the archive README.

- **Validation correction:** PR #77 initial run 50446832908 exposed an unsupported availability literal and a missing optional timestamp in the API test type. Both TypeScript issues corrected; runtime behavior unchanged. Fresh exact-head CI pending.

- **Integration test isolation correction:** The cancellation test now uses the real generation API and is ordered after existing generation/bundle assertions, preventing server-managed job state from affecting the bundle fixture. Production endpoint unchanged; fresh exact-head CI pending.


## Phase 23 — read-only Blender executable status inspection (v1.6.226)

### Intent
Let Jinky check whether the configured local Blender executable exists before proposing a Blender operation, without launching Blender or exposing the configured executable path.

### Files in this batch
- server/services/jinky-task-services.ts — local-only GET /api/jinky/blender/status and adapter registration.
- server/services/jinky-blender-status-adapter.ts — read-only blender-read:blender-status adapter with strict allowlists, loopback-only transport, 16 KiB cap, five-second timeout, cancellation and no retries.
- server/services/jinky-creative-capabilities.ts — read-only low-resource capability and planner routing.
- tests/jinky-blender-status-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — schema, privacy, response ceiling, cancellation and routing tests.
- package.json and .github/workflows/panelforge-validation.yml — focused test and Ubuntu/Windows CI registration.
- src/data/featureCatalog.ts — in-app capability catalogue guidance.
- Phase 23 specification, roadmap, changelog, delivery log, handover and exact archives.

### Safety and status
- Read-only; no approval needed to inspect executable existence. The subsequent Blender preset still requires separate one-use approval.
- Only available boolean and short reason returned; no executable path, project files, add-ons, exporters, version, rendering or process launch.
- 64 MiB estimate, loopback-only, strict empty inputs/output schema, 16 KiB cap, five-second timeout, cancellation and no retries.
- No dependencies, models, downloads or transfers. Source writes/read-back only; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.226.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.226.md; indexed in the archive README.

- **Planner correction:** Initial PR #78 routing test found Blender status requests also resolved to the generic 3D capability. Generic Blender routing now excludes status/health/availability/executable intent; fresh exact-head CI pending.

- **Status adapter test correction:** Removed the forbidden executablePath field from the success fixture; the dedicated negative test still verifies strict rejection. Fresh exact-head CI pending.


## Phase 23 — approval-gated AudioDeck speech-job cancellation (v1.6.224)

### Intent
Allow the user to stop a queued or running local AudioDeck speech job safely, including aborting the in-flight local Kokoro sidecar request, without exposing script/voice data or falsely reporting a finalizing job as cancelled.

### Files in this batch
- server/services/unified-audio-deck-services.ts — per-job AbortController lifecycle, cancel endpoint, safe terminal status and worker cancellation checkpoints.
- server/services/audiodeck-engine-adapters.ts — optional AbortSignal propagated to Kokoro sidecar fetch.
- server/services/jinky-audio-deck-cancel-generation-adapter.ts — exact UUID inputs, loopback-only POST, strict status allowlist, 16 KiB cap, timeout/cancellation/no retries.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — one-use user-review operation registration and planner routing.
- src/data/featureCatalog.ts — in-app Help explanation.
- tests/unified-audio-deck-api.test.ts, tests/jinky-audio-deck-cancel-generation-adapter.test.ts and tests/jinky-creative-capabilities.test.ts — queued cancellation, idempotency/privacy, adapter validation and routing; adapter suite also checks AbortSignal propagation to Kokoro.
- package.json and .github/workflows/panelforge-validation.yml — focused test script and Ubuntu/Windows CI step.
- Phase 23 specification, roadmap, changelog, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Fresh one-use user-review approval required. Only exact project/job UUIDs accepted; request body must be empty.
- Queued/running jobs can be cancelled; signal propagates to sidecar fetch and between chunks. Completed checkpoints remain local.
- Cancellation/finalization share the per-project lock. Finalizing jobs return 409; terminal jobs remain unchanged. Cancelled state cannot be overwritten by worker completion/failure.
- No script text, voice IDs, generation inputs, errors, asset paths or output content returned. Loopback only, strict schemas, 16 KiB cap, 10-second task timeout, no retries.
- No dependencies, models, downloads or transfers. Source writes/read-back only at this checkpoint; hosted CI pending; no local tests/build or Windows desktop/runtime acceptance claimed.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md; indexed in the archive README.

- Exact archives created: docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md and docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md; indexed in the archive README.


## Phase 23 — approval-gated MusicGen Small task and cancellation (v1.6.227)

### Intent
Expose one bounded Jinky Music Studio generation path without releasing the exclusive GPU lease before the underlying process exits, and make cancellation available independently of the generation resource gate.

### Files in this batch
- server/services/music-studio-services.ts — worker-exit metadata, active-job lock retention through child exit and shared-asset publication, non-cancellable finalization and strict worker cancellation eligibility.
- server/services/jinky-music-studio-generate-adapter.ts — one-use-approved MusicGen Small-only adapter, strict prompt/options schema, local loopback API and job polling through terminal worker exit/asset registration.
- server/services/jinky-music-studio-cancel-adapter.ts — low-resource exact-job cancellation adapter that waits for worker exit.
- server/services/jinky-task-services.ts and server/services/jinky-creative-capabilities.ts — operation registration, separate generation/control capabilities, planner routing and resource estimates.
- src/data/featureCatalog.ts and docs/project/PROJECT_FEATURE_CATALOG.md — Music Studio and Jinky Help explanations, ACE-Step cancellation limitation and licence/resource warnings.
- tests/jinky-music-studio-generate-adapter.test.ts; tests/jinky-music-studio-cancel-adapter.test.ts; tests/music-studio-cancellation.test.ts; tests/jinky-creative-capabilities.test.ts — input allowlists, local-only dispatch, private-field filtering, worker-exit wait, cancellation eligibility and planner/resource routing.
- package.json and .github/workflows/panelforge-validation.yml — focused tests and Ubuntu/Windows CI steps.
- Phase 23 specification, roadmap, changelog, issue history, delivery log, feature catalogue, handover and exact archives.

### Safety and status
- Generation accepts only cached `facebook/musicgen-small`, prompt/style/mood/tempo and 1–30 seconds; one-use user-review approval is required. Missing weights fail closed; no downloads.
- Declared 4,096 MiB RAM/VRAM, exclusive GPU, sequential execution. The task executor holds the GPU lease until the worker exits and shared-asset registration completes; this lease coordinates Jinky tasks only, not direct studio UI workers or external applications.
- Cancellation is a separate 128 MiB user-review operation; it accepts only an exact job UUID and cancels only the MusicGen child process. The active Music Studio slot is not released until the child close event.
- Finalizing jobs cannot be interrupted. ACE-Step is excluded because its documented API does not expose cancellation.
- No prompt logs, output paths, URLs, local model paths or storage paths are returned to Jinky. Model/output rights remain Unverified.
- No dependencies, models, downloads, transfers or Gina_AI changes. GitHub writes/read-back only; no local tests/build or Windows/RTX runtime acceptance. Hosted Ubuntu/Windows CI pending.


## AI Studio import normalization checkpoint (v1.6.228 — local pending batch, NOT committed/uploaded to GitHub)

### Intent
Confirm the imported `Whippet-UK/PanelForge` app builds and serves cleanly in the AI Studio cloud preview environment and record the minimal normalization changes under `AGENTS.md`.

### Files in this local pending batch
- `bun.lock` — deleted (standardize on npm for AI Studio).
- `.env.example` — added missing env var placeholder names referenced in source (`GEMINI_API_KEY`, `PORT`, and optional local service paths).
- `docs/project/PROJECT_CHANGELOG.md` — appended `v1.6.228`.
- `docs/project/PHASE_DELIVERY_LOG.md` — appended this pending batch record.
- `docs/WORK_SESSION_HANDOVER.md` — appended AI Studio operating-contract and limitation checkpoint.
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md` and `docs/retrospective/code-archives/README.md` — exact snapshot of `.env.example`, deleted-file note for `bun.lock`, and archive index entry.

### Status
- **Git/GitHub status:** Not committed, pushed, or uploaded. `.git` is absent inside this AI Studio container.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** `tsc --noEmit`, Vite build, `GET /` (`200`), and `GET /api/health` (`200`) passed in the Linux preview container. Unit/API tests, hosted CI, and Windows/local sidecar acceptance were not run.


## Phase 23 — read-only Jinkymark Render Studio status inspection (v1.6.229 — local pending batch, push handled externally)

### Intent
Give Jinky a safe, read-only health and model-inventory inspection adapter for **Jinkymark Render Studio (SD WebUI Forge)** matching the existing Music Studio, GIF Story, and Blender read-only adapters.

### Files in this local pending batch
- `server/services/jinky-render-studio-status-adapter.ts` — new loopback-only read-only adapter with strict schema validation and path/URL stripping.
- `server.ts` — added local-only `no-store` `GET /api/local-sd/status` endpoint targeting loopback `http://127.0.0.1:7860`.
- `server/services/jinky-creative-capabilities.ts` — registered `render-studio-read` capability (`read` permission, 128 MiB estimate), planner rule, and status-intent guard.
- `server/services/jinky-task-services.ts` — registered `registerJinkyRenderStudioStatusExecutor()`.
- `tests/jinky-render-studio-status-adapter.test.ts` — new unit tests for input rejection, loopback enforcement, privacy stripping, offline handling, malformed/inconsistent payload rejection, oversized response limit, and cancellation.
- `tests/jinky-creative-capabilities.test.ts` — added routing/permission test for Render Studio/Forge status checks.
- `package.json` — added `test:jinky-render-studio-status` script.
- `.github/workflows/panelforge-validation.yml` — added CI step for `test:jinky-render-studio-status`.
- `src/data/featureCatalog.ts` and `docs/project/PROJECT_FEATURE_CATALOG.md` — documented read-only Render Studio status inspection.
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.229.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** `test:jinky-render-studio-status` (4/4), `test:jinky-creative-capabilities` (24/24), `test:jinky-task-services` (2/2), `tsc --noEmit`, and Vite build passed. Live Windows SD WebUI Forge acceptance and hosted CI remain pending.


## Phase 23 — compact licence UI, wireframe avatar wiring & read-only Image Studio / Asset Registry adapters (v1.6.230 — local pending batch, push handled externally)

### Intent
Shrink the oversized licence notice into a compact collapsible summary bar, wire up the previously unused 2D `WireframeVoiceAvatar` inside Jinky, fix responsive header clipping for the Display Window button, and deliver two more least-privilege read-only Phase 23 studio adapters.

### Files in this local pending batch
- `src/components/common/ModelLicenseNotice.tsx` — compact single-line collapsible summary bar with deduplicated expanded details.
- `src/components/WireframeVoiceAvatar.tsx` — repositioned missing-portrait fallback hint to bottom edge to prevent HUD overlap.
- `src/components/jinky/JinkyServiceWorkspace.tsx` — persisted `Avatar` / `Avatar On` toggle and docked/floating `WireframeVoiceAvatar` wired with `autoTapSpeechAudio` and `isThinking`.
- `src/App.tsx` — responsive header spacing so the Display Window button does not clip on medium desktop viewports.
- `server/services/jinky-image-studio-status-adapter.ts` — new read-only ComfyUI status/GPU/checkpoint adapter stripping provider URLs.
- `server/services/jinky-creative-asset-inspect-adapter.ts` — new read-only Creative Asset Registry listing adapter with strict filter allowlist and `storagePath` stripping.
- `server/services/jinky-creative-capabilities.ts` — registered `image-studio-read` and `creative-asset-read` with planner rules and status guards.
- `server/services/jinky-task-services.ts` — registered both new task executors.
- `tests/jinky-image-studio-status-adapter.test.ts`, `tests/jinky-creative-asset-inspect-adapter.test.ts`, `tests/jinky-creative-capabilities.test.ts` — unit and routing tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — added `test:jinky-image-studio-status` and `test:jinky-creative-asset-inspect` scripts and CI steps.
- `src/data/featureCatalog.ts`, `docs/project/PROJECT_FEATURE_CATALOG.md` — documented new UI and read-only capabilities.
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.230.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Final container test/lint/build verification runs right after archiving. Live Windows sidecar acceptance and hosted CI remain pending.


## Phase 23 — asset SHA-256 verification & unified live studio health panel (v1.6.231 — local pending batch, push handled externally)

### Intent
Give Jinky read-only exact-version SHA-256 asset verification, aggregate live local studio health across one local-only endpoint, and surface both directly in the Creative Route Planner UI.

### Files in this local pending batch
- `server/services/jinky-creative-asset-verify-adapter.ts` — new read-only exact-version SHA-256 verification adapter.
- `server/services/jinky-studio-health.ts` — new read-only studio health aggregator across 6 local services.
- `server/services/jinky-creative-capabilities.ts` — added `verify-asset` operation and planner rule under `creative-asset-read`.
- `server/services/jinky-task-services.ts` — registered `verify-asset` executor and mounted `GET /api/jinky/studios/health`.
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` — added on-demand **Check studio health** and **Inspect shared assets** / **Verify** panels with `InfoTooltip`.
- `tests/jinky-creative-asset-verify-adapter.test.ts`, `tests/jinky-studio-health.test.ts`, `tests/jinky-creative-capabilities.test.ts` — unit and routing tests.
- `package.json`, `.github/workflows/panelforge-validation.yml` — added npm test scripts and CI workflow steps.
- `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.231.md`, and `docs/retrospective/code-archives/README.md`.

### Status
- **Git/GitHub status:** Local container edits only; pushing/PR delivery is handled externally by the user.
- **Dependencies/models/downloads/transfers:** None changed.
- **Validation:** Container test/lint/build/live probe runs immediately after archiving. Live Windows sidecar acceptance and hosted CI remain pending.


````

## `docs/WORK_SESSION_HANDOVER.md`

````markdown
# PanelForge Work Session Handover & Decision Continuity

**Record:** v1.6.122  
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

### Current action status — v1.6.122
- **User decision:** The user explicitly approved the Phase 21 implementation plan on 2026-12-17. Stage 21.1 only is authorised at this checkpoint.
- **Implemented in source:** Shared asset and AudioDeck project/job/take/resource-gate TypeScript contracts; local-only shared asset registry with safe managed-root registration, metadata/content endpoints and SHA-256 verification; Music Studio publishing for generated/imported outputs; local AudioDeck project create/list/read/update APIs with schema-v1 project documents, persisted generation-job collection and backup-on-update; server registration; ignored storage roots and documented environment overrides.
- **Repository paths:** `src/types/creativeAssets.ts`, `src/types/unifiedAudioDeck.ts`, `creative-asset-services.ts`, `unified-audio-deck-services.ts`, `server.ts`, `music-studio-services.ts`, `.env.example`, `.gitignore` plus roadmap/specification/catalogue/README/issue/delivery/changelog/archive records.
- **Storage:** Default registry `storage/creative-assets/registry.v1.json`; default projects `storage/unified-audio-deck/projects/`. Optional environment overrides: `PANELFORGE_CREATIVE_ASSETS_DIR`, `UNIFIED_AUDIO_DECK_PROJECTS_DIR`. Local data folders are Git-ignored.
- **Integrity/compatibility:** Registry stores exact file hashes, metadata, provenance and a private storage path; public records omit the path. Registration checks real paths against the owning studio root. Existing bytes are not moved/rewritten. Changed bytes at a registered path are rejected. Music Studio registration errors are logged as warnings and do not falsify generation success. AudioDeck project updates keep backups and reject unsupported schema versions without saving.
- **Not implemented:** AudioDeck UI, script/speaker editors, engine adapters, voice generation, timeline, conversion/export, full Asset Library UI. No dependencies, models, binaries, downloads or cross-project transfers. Jinky voice chat and Gina_AI remain untouched.
- **Validation:** GitHub file writes/read-back verified. Build, lint, automated API tests and Windows runtime/integration validation have not been run. Stage 21.1 remains in progress, not validated or complete.

### Next recommended action
1. Continue source-level review and correct any issues found as implementation proceeds.
2. **Testing preference:** The user has asked to run tests once implementation is complete. Defer the comprehensive lint/build/API/Windows validation pass until the planned feature implementation is finished; do not ask the user to run PowerShell unless a command is needed to fix an error.
3. Keep the acceptance-test checklist for registry path/symlink rejection, idempotent registration, hash mismatch, project CRUD, backup/recovery, unsupported schemas, Music Studio publishing and Jinky/Music Studio regression.
4. Complete the remaining Stage 21.1 implementation requirements before moving into later stages; no engine/model acquisition is part of this stage.
5. At the agreed final test window, run lint/build, automated API tests and Windows host integration checks using the user's preferred workflow.
6. Keep Phase 24 full Asset Library undecided, Phase 19 Video Studio on final-stage standby, and licensing work deferred.

## 7. Resume checklist
- [ ] Read AGENTS.md and this document.
- [ ] Verify current main head and compare it with the last recorded commit.
- [ ] Read the latest changelog and phase delivery entry.
- [ ] Read the active phase specification and roadmap status.
- [ ] Check issue history and dependency/transfer ledgers for blockers.
- [ ] Do not assume undocumented local/runtime work has happened.
- [ ] Continue from the exact next action above and update the handover as work proceeds.


## 8. Project-wide UI explanation requirement — approved 2026-12-17
- **User decision:** Approved adding clear explanations across PanelForge because many existing tabs and controls do not explain what they do.
- **Canonical standard:** `docs/UI_EXPLANATION_STANDARDS.md`.
- Use concise tab/section descriptions, inline helper text, mouseover/focus hints, contextual Help or fuller guides according to complexity; do not force everything into the Help drawer.
- The supplied Local GGUF Model Selector tooltip is the reference example: explain its discovery behaviour and why Jinky is stopped before a model switch.
- This applies to existing and future UI. Audit and improve incrementally; no claim is made that the current UI has already been fully audited or fixed.
- Essential warnings/instructions must not exist only on hover. Keep descriptions accurate, plain-language, keyboard-accessible where supported, and aligned with Help/catalogue/docs.
- **Next action:** Continue Phase 21 implementation as already approved, applying this standard to every new AudioDeck UI element and to existing UI touched during work. Schedule a systematic review of the remaining existing tabs/workspaces as a tracked UI discoverability work package. Do not start a broad UI rewrite or change unrelated feature behaviour as part of this documentation-only checkpoint.


## 9. Phase 21.2 checkpoint — v1.6.124
- **Latest verified main head before documentation closeout:** `ddca81944aba2eaf0636195b2fbe3ff867346589`; confirm again after the final documentation/archive commit.
- **Delivered source:** AudioDeck navigation/workspace; project create/open; scene/chapter creation; script-row create/edit/remove with speaker, language, pause and delivery-note fields; speaker profile create/edit/remove; assignment cleanup confirmation; manual project save using existing atomic backup API.
- **New component:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Modified source:** `src/types/unifiedAudioDeck.ts`, `unified-audio-deck-services.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`.
- **Compatibility:** Schema-v1 project reads default missing scriptRows to an empty array. Existing documents are not rewritten on read. Save persists scriptRows.
- **UI explanation requirement:** Workspace purpose, production type, project selector, scenes/chapters, script rows and speaker library include contextual explanations. UI states clearly that generation/cloning/timeline/export are not available yet.
- **Not included:** No voice engines/models/dependencies/downloads, no generation, no timeline, no export, no licence work, no Video Studio, no Gina_AI changes.
- **Validation:** GitHub write/read-back only. Build/lint/API/Windows runtime tests remain deferred to final test window per user preference. Do not claim the workspace is runtime-validated.
- **Next action:** Continue Stage 21.2 with script-row reorder and scene/speaker integrity safeguards plus fuller Help descriptions; then proceed to Stage 21.3 engine adapter/resource design only after Stage 21.2 source completion. Do not acquire engines/models until their later explicit selection/licence gate.


## 10. Phase 21.2 script/speaker integrity checkpoint — v1.6.125
- **Verified starting main head:** `22e63bfed0273d7af01e1a1e43df90b4b6889b9e`. Inspected `AGENTS.md`, `docs/project/PROJECT_CHANGELOG.md`, this handover, `docs/project/BUILD_ROADMAP.md`, Phase 21 plan, UI explanation standards, AudioDeck UI/types/API and feature catalogue before changes.
- **User instruction:** Finish the remaining Stage 21.2 Script and Speaker Management work.
- **Source changes:** Script-row reorder; pronunciation override editing (`word = spoken form`); Draft/Ready review state; scene rename/reorder/delete with confirmation for associated row removal; speaker assignment count and confirmed removal; backend validation of unique IDs, scene/speaker references, bounded fields, pause/status/override shape and continuous ordering.
- **UI explanation coverage:** Expanded descriptions for save behaviour, scene/chapter ordering, pronunciation overrides, draft/ready meaning and speaker assignments. Feature catalogue, README and Phase 21 docs updated.
- **Safety:** Deletions modify the current editor state and are persisted only on explicit Save. Server rejects malformed references and invalid ordering before writing.
- **Validation:** GitHub source writes/read-back only. No build, lint, automated API tests or Windows runtime checks; remain deferred until implementation is complete per user preference.
- **Dependencies/models/downloads/transfers:** None added. Jinky and Music Studio remain separate. Video Studio, licensing and Phase 24 full Asset Library remain deferred/undecided.
- **Next:** Verify final commit and exact source archive snapshots. Stage 21.2 source scope can then be marked implemented but not runtime-validated. Proceed to Stage 21.3 engine adapter/resource-management design only after confirming Phase 21 plan sequencing; do not download/install engines or models before the later engine/licensing gate.


### v1.6.125 final close-out details
- **Verified main head after source, documentation and first archive writes:** `55bfb77327955be0a1a5ea1630b76fd24bc9d5aa` (archive commit); branch was `main`.
- **Source commits:** AudioDeck workspace `b56702dd7916f008b1ebe97d91271e92b0bb9c2a`; backend validation and feature/docs batch began at `0a022f08e0a696b7480f8219a58095d3b4d6c1fa`.
- **Archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md` was created and read back. It contains the full snapshots of the workspace, service, catalogue, plan, roadmap, README, issue/delivery records, handover and changelog as they stood at archive creation.
- **Source read-back:** Workspace includes scene and row reordering, pronunciation overrides and scene deletion; service includes `validateScriptStructure` and calls it before asset-reference validation and persistence.
- **Stage 21.2 status:** Current planned Script and Speaker Management source scope is implemented. It is not runtime-validated. Final lint/build/API/Windows test pass remains deferred until all planned implementation is complete, as requested.
- **Next recommended action:** Begin Stage 21.3 design work: define voice-engine adapter interface, engine capability/consent/licence metadata hooks, resource arbitration and truthful live action events. Do not download/install models or engines in this design step. Keep licensing implementation deferred, Video Studio on standby and Phase 24 full Asset Library undecided.


## 11. Autonomous Phase 21 continuation — v1.6.126
- **User instruction (2026-12-17):** Continue without stopping until Unified AudioDeck is fully implemented and ready to proceed to Phase 22; add sensible recommendations/implementation details without requesting per-item confirmation.
- **Interpretation:** This authorises autonomous decisions within the already-approved Phase 21 scope. Preserve mandatory boundaries: no Video Studio implementation, no Phase 24 full Asset Library, licensing implementation remains deferred, Jinky conversational voice path must remain unaffected, and no unsupported commercial-use claims.
- **Verified starting main head:** `12a26085b16042ca6d7dc7dacd236b58a89a74ca`.
- **Inspected:** `AGENTS.md`, changelog, this handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standards, AudioDeck types/services/workspace, asset types/services, server registration, Jinky sidecar source/client, package manifest and dependency/licence inventory.
- **Important finding:** Existing Kokoro model/voice files are recorded as user-provided on the Windows host, but exact artefact rights remain Unverified. Existing Jinky sidecar offers loopback `/health` and `/tts` routes; it is CPU-pinned. Adapter discovery is read-only and does not start/stop or modify Jinky.
- **v1.6.126 source:** Added `VoiceEngineDescriptor` and licence-status types; added `audiodeck-engine-services.ts` for loopback-only Kokoro inventory and resource preflight; registered it in `server.ts`. The inventory reports actual sidecar readiness, voice IDs and inferred languages, with Unverified licence warning. Resource endpoint reports actual host RAM and leaves GPU metrics null. Added Engines & Resources UI tab and fixed the feature-catalogue quoting defect.
- **Files also documented:** Phase 21 plan, roadmap, README, feature catalogue and in-app catalogue, issue history, delivery log, changelog, handover and exact snapshot archive.
- **Dependencies/models/downloads/transfers:** None. No modifications to Jinky sidecar source, Music Studio, Gina_AI or local model files.
- **Validation:** GitHub source writes/read-back only; no build, lint, API or Windows runtime tests. Continue deferring comprehensive tests until all AudioDeck stages are implemented.
- **Next:** Continue Stage 21.3 with safe serialized CPU generation through the existing sidecar contract, persistent queue/take lifecycle, chunk recovery and output registration. Then Stage 21.5 timeline, Stage 21.6 export/recovery and Stage 21.7 cross-studio workflows. Revisit the full acceptance matrix before Phase 22 readiness.

## 12. AudioDeck autonomous implementation — v1.6.127
- User instruction: Continue without stopping until Unified AudioDeck is fully implemented and ready for Phase 22; make and document sensible decisions without asking for per-feature confirmation.
- Verified starting main head: 12a26085b16042ca6d7dc7dacd236b58a89a74ca. Read AGENTS.md, changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, dependency inventory and relevant source before this work.
- Implemented source stages: 21.3 typed local Kokoro CPU adapter and persistent resource modes; shared serial scheduler for generation/export; 21.4 unique take jobs with input snapshots, chunk checkpoints, restart recovery, retry and shared asset publishing; 21.5 non-destructive multitrack timeline, direct audio import, waveform/seek, synchronized mix preview and editing controls; 21.6 master/track/clip exports, detected encoder gating, portable ZIP export/import and validated backup restore; 21.7 Music Studio to AudioDeck handoff and documentation/help.
- Safety/rights: Existing Jinky Kokoro sidecar is used read-only through loopback HTTP. No Jinky source or lifecycle management changed. Model/voice rights remain Unverified. Takes and derived exports carry licensing status; non-commercial-only source restrictions propagate. Speaker reference attachments require a local rights/consent confirmation and do not clone or upload audio.
- Resource handling: AudioDeck generation and FFmpeg export share one serial CPU task queue. Host RAM and scheduler status are actual; GPU metrics remain null. Conservative is default; modes persist locally, but current CPU engine remains serial in all modes.
- Known limits: Only Kokoro CPU adapter; no Bark/XTTS, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library. Portable bundles are uncompressed and limited to 512 MB; browser timeline preview is limited to 40 MB of unique source audio.
- Dependencies/models/downloads/transfers: None. No changes to Gina_AI or model files.
- Validation: GitHub source write/read-back and static review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, model synthesis or hardware stress tests. Comprehensive validation remains deferred until implementation is complete.
- Exact source archive: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md.
- Next: Finish source audit for type/route/ZIP/export integration, update exact snapshots and verify latest main head. Then run the agreed final build/lint/API/FFmpeg/ZIP/Windows/model test matrix when implementation is complete. Phase 22 remains not started until the final AudioDeck validation gate passes.


## 13. AudioDeck final source audit — v1.6.128
- **Verified starting main head:** `0d466b2f7f00d66738438759b917dd03902ebb1d`. Re-read `AGENTS.md`, latest changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standard, AudioDeck types, engine adapter/resource manager/export service/project service, server registrations, workspace, timeline transport/waveform, Music Studio handoff and dependency inventory.
- **User instruction:** Continue autonomously until AudioDeck is fully implemented and ready for Phase 22; make sensible implementation decisions without per-feature confirmation.
- **Source finding/fix:** The Generate take UI previously queued against the persisted server project without first saving the editor state. This could synthesize stale text/settings or reject a row that appeared Ready only in the editor. Generation now saves the current project first and queues only after successful save. Pronunciation tooltip now accurately describes the whole-word, case-insensitive replacements performed before synthesis.
- **Other reviewed contracts:** Kokoro sidecar returns `audio/wav`; generation validates PCM WAV; engine remains loopback-only and CPU-only; task scheduler is serial; export is FFmpeg-gated; portable bundles are AudioDeck's own uncompressed stored-ZIP format; exact model/voice rights remain Unverified.
- **Validation limitation:** A local checkout could not be obtained in this execution environment (network DNS unavailable); no npm install, TypeScript lint, Vite build, API integration, FFmpeg, ZIP round-trip, Windows runtime, actual synthesis or hardware stress test has been run. GitHub source read-back/static review only. Do not claim runtime validation.
- **Next:** Continue source audit and close any remaining source-level defects; then arrange the final test window on the user's Windows machine. Do not proceed to Phase 22 until the required validation and acceptance checklist is passed. No dependency/model/download or Gina_AI/Jinky changes.


## 14. AudioDeck engine capability honesty follow-up — v1.6.129
- **Starting head:** `34dae98284ffc963b3c50dcb381c7ee624311dde`.
- **Finding:** The current Kokoro adapter consumes text, voice ID, language and speed. Speaker accent/voice notes and per-row delivery notes are retained in the project but are not passed to synthesis; the previous UI did not make that limitation explicit enough.
- **Change:** Added focused InfoTooltip explanations beside Accent / voice notes and Delivery notes. Clarified that they are production metadata for editors/future compatible engines, not current Kokoro performance controls. Updated README, feature catalogue and Phase 21 plan.
- **Validation:** GitHub read-back/static review only. No build/lint/runtime tests. Do not claim UI behavior validated.
- **Next:** Continue final source audit for project asset lineage, output rights propagation, export correctness and restart recovery. Then perform the full validation matrix; Phase 22 remains gated on successful final acceptance.

- Follow-up documentation alignment: `src/data/featureCatalog.ts` now states the actual synthesis controls; `docs/project/PROJECT_FEATURE_CATALOG.md` records the same boundary. Exact source archive and final head are recorded in the v1.6.129 archive/checkpoint.


## 15. AudioDeck voice inventory guard — v1.6.130
- **Starting head:** `db7d148e5e6d729964ccd96680b4934c2652b499`.
- **Finding:** Speaker profiles permit manual Kokoro voice IDs. An unavailable ID previously entered the generation queue and failed later during sidecar synthesis.
- **Change:** Generation now checks the selected/default voice ID against the live engine inventory when available and rejects unknown IDs before creating a take. User receives a prompt to refresh the inventory and choose an installed voice.
- **Validation:** GitHub source write/read-back only. No build/lint/API/Windows runtime/model tests.
- **Next:** Finish final source audit and record acceptance blockers. Phase 22 remains gated on the full final validation matrix.


## 16. Automated validation workflow — v1.6.131
- Added `.github/workflows/panelforge-validation.yml` with Node 22, `npm ci`, `npm run lint` and `npm run build`; triggers on main push/PR and supports manual dispatch. Permissions are read-only.
- GitHub reports workflow state `active`, but the repository currently reports zero workflow runs/check-runs for the relevant commit. No CI pass is claimed. The available GitHub connector can inspect runs but does not expose a workflow-dispatch action.
- Full acceptance still requires actual Windows runtime, Kokoro, FFmpeg, ZIP round-trip, resource/hardware and regression tests.


## 17. AudioDeck automated integration tests and first passing CI — v1.6.132
- **Starting head:** `60da20bddd0e1bb332d208eb5911a4ec166f09c1`.
- **CI-discovered issues and fixes:** First run exposed missing `playwright-core@1.66.0` lock metadata; corrected root dependency and exact registry integrity entry without adding/upgrading a dependency. Next TypeScript run exposed widened `engineLicenseStatus`; corrected with `as const`. Added API integration tests; initial test failures were test-harness issues (missing Creative Asset route registration and incomplete test response type), both corrected.
- **New tests:** Project create/save/reopen; invalid scene reference rejection; unavailable voice ID rejection before queueing; local adapter synthesis through a mock loopback Kokoro endpoint; WAV output registration and content resolution; portable bundle export/import and generated-asset remapping.
- **Verified CI:** Run `50006448839` passed. `npm ci` succeeded; `npm run lint` passed; `npm run test:audiodeck` passed 5 tests / 0 failures; `npm run build` passed; npm audit found 0 vulnerabilities.
- **Files:** `tests/unified-audio-deck-api.test.ts` created; `package.json`, `package-lock.json`, `.github/workflows/panelforge-validation.yml`, `unified-audio-deck-services.ts`, README and phase records updated.
- **Still not validated:** Windows runtime/startup, actual Kokoro model/voice files, real synthesis quality, FFmpeg export/encoder inventory, ZIP transfer with non-empty real media, backup restore/restart, long-job recovery, actual GPU/RAM telemetry and Jinky/Music Studio regression. No Phase 22 start until these pass.


## 18. Expanded AudioDeck API validation — v1.6.133
- Added assertions for invalid negative timeline positions and missing exact-version Creative Asset references.
- **Verified CI:** Run `50006735059` completed successfully. `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build` passed; npm audit reported 0 vulnerabilities.
- This is automated Linux coverage using a mock local Kokoro sidecar. It does not verify the user's actual Kokoro model/voice files, Windows paths, FFmpeg, physical GPU/RAM telemetry, long real synthesis, restart recovery under interruption or regressions in Jinky/Music Studio.
- **Next:** Final source and docs archive verification, then Windows acceptance checklist. Do not mark Phase 21 complete or start Phase 22 until the local integration gates are passed.


## 19. Windows path compatibility fix and dual-platform pass — v1.6.134
- **Finding:** Initial Windows CI failed project-bundle export with `Project file resolved outside its managed directory.` Linux CI passed. Cause: export service compared `fs.realpath` output with a non-canonical `path.resolve` string; download path validation also used a string prefix check.
- **Fix:** `audiodeck-export-services.ts` now resolves project/export roots with `realpath`, verifies the project file is the expected direct child via `path.relative` (case-aware on Windows), and validates download paths with relative containment rather than `startsWith`.
- **Verified CI:** Run `50007494174` passed on `ubuntu-latest` and `windows-latest`. Both jobs passed `npm ci`, `npm run lint`, 6/6 AudioDeck API tests, and `npm run build`; npm audit reported 0 vulnerabilities on both.
- **Scope of proof:** Windows hosted runner + temporary directories + mock loopback speech sidecar. This is not the user's own hardware or actual Kokoro/FFmpeg runtime.
- **Next:** Complete final source/docs archive and prepare the user's no-PowerShell Windows acceptance steps. Do not start Phase 22 until actual local runtime, FFmpeg, hardware and regression gates are passed.


## 20. Windows acceptance checklist and platform-scoped CI — v1.6.135
- Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, a complete actual-PC acceptance guide requiring no PowerShell. It covers engine/rights readiness, scripts/speakers, real Kokoro generation, timeline, Music Studio handoff, exports, bundle import, backup/restart, Jinky regression and hardware monitoring.
- Corrected workflow concurrency: matrix OS is only available at job scope, so the per-platform concurrency group is configured under `jobs.validate`. This prevents Linux and Windows from cancelling each other while superseding stale same-platform runs.
- **Latest verified dual-platform CI:** `50007868789` passed both Ubuntu and Windows jobs, including npm ci, TypeScript, 6/6 API tests and production build; npm audit 0 vulnerabilities on both.
- **Current phase status:** All seven AudioDeck implementation stages are source-implemented; Linux and Windows hosted CI pass. Actual local model/voice, FFmpeg, GPU/RAM, restart/recovery and Music Studio/Jinky regression acceptance is not yet done. Do not claim fully validated or begin Phase 22 until the checklist is completed on the user's PC.


## 21. Latest dual-platform CI confirmation — v1.6.136
- **Verified latest head at this checkpoint:** `439081648e14cccb776068e5425c269d0bb97e0a` (checklist/archive commit; final workflow run checked this commit).
- **Final workflow run:** `50008231138`, overall `success`. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build`; npm audit reported 0 vulnerabilities on both.
- Workflow concurrency is correctly scoped under the matrix job by ref + OS. Both platforms run independently; stale same-platform runs are superseded.
- **Remaining gate:** actual local Windows acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, including the user's real Kokoro installation/voice pack, FFmpeg encoders, project storage, backup/restart, resource behaviour and Jinky/Music Studio regression. No PowerShell required; use Start-PanelForge.bat and the UI.
- Phase 21 is source-complete and hosted-CI validated, but not yet fully accepted on the user's PC. Phase 22 remains gated until the checklist passes.


## 22. FFmpeg export integration coverage — v1.6.137
- Updated `.github/workflows/panelforge-validation.yml` to install FFmpeg on ephemeral GitHub runners only (Ubuntu apt, Windows Chocolatey) before validation. This does not add FFmpeg to PanelForge dependencies or the user's PC.
- Extended `tests/unified-audio-deck-api.test.ts`: after mock-sidecar WAV generation, add the exact asset to a timeline, query encoder availability, export/download master WAV, and conditionally export MP3/FLAC when encoders are reported.
- **Latest run:** `50008687699` Ubuntu job passed npm ci, TypeScript, 6/6 API tests including FFmpeg master WAV export, and production build. Windows job is still pending/queued; do not claim FFmpeg Windows export passed yet. Prior Windows run `50008231138` passed the six-test suite and build before FFmpeg was added.
- **Latest verified main head:** `ea5500369181d1cb339a02170f705b8b133f3777`.
- **Remaining:** Windows FFmpeg CI completion, then actual user-PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`. No PowerShell required. Phase 22 remains gated.


## 23. FFmpeg export test passed on Ubuntu and Windows — v1.6.138
- **Verified run:** `50009256331`, overall success. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed), and `npm run build`; npm audit 0 vulnerabilities on both.
- Test coverage includes project CRUD/validation, invalid timeline and missing asset references, installed voice ID preflight, mock loopback Kokoro WAV generation, generated asset registry/content resolution, FFmpeg master WAV export/download, and portable project bundle export/import including generated asset remapping.
- FFmpeg was installed only on ephemeral GitHub runners (apt on Ubuntu, Chocolatey on Windows); no project dependency or user-PC install.
- MP3/FLAC exports are tested conditionally if the runner's encoder inventory reports them.
- **Latest source head at this checkpoint:** `59749be195f21ef0989ccdf58e024a32c887f28f`.
- **Remaining final gate:** actual PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`: real Kokoro models/voice files and audio quality, user's FFmpeg encoders and playback, RTX/RAM/resource behaviour, backup/restart recovery, real shared asset handoff and Jinky/Music Studio regression. Use Start-PanelForge.bat and UI; no PowerShell required. Do not mark Phase 21 fully accepted or begin Phase 22 until this is complete.


## 24. Reconcile stale AudioDeck guide text — v1.6.139
- Updated README, PROJECT_FEATURE_CATALOG and CONNECTED_CREATIVE_ECOSYSTEM to remove contradictory current-status claims that AudioDeck had no UI, generation, timeline or export. Historical early checkpoints remain in place but are explicitly labelled historical/superseded.
- Current guides now describe script/speaker management, Kokoro CPU generation, takes/checkpoints, multitrack timeline, audio import, Music Studio handoff, export, portable bundles and recovery.
- Phase 24's general Asset Library remains proposed/undecided; it is not conflated with the implemented Creative Asset Registry.
- Hosted Linux/Windows CI including FFmpeg master WAV and bundle round-trip passed on run `50009256331`; actual local PC acceptance still required via `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`.


## 25. Phase 23 Jinky Creative Studio architecture approved — 2026-12-17

- **User approval:** The user approved the proposed Jinky modular 2D web studio/API bridge architecture and added a mandatory automatic-intent requirement: when asked to build a game, app, website, create a Blender asset/effect/render/model, or produce mixed media, Jinky should infer the task and select the suitable tools/agents without requiring manual tool selection.
- **Additional requirement:** Jinky must remain context/token efficient. Do not load every tool schema, agent prompt, project file or history record into every inference. Use a compact orchestrator prompt, lazy capability/tool discovery, project-scoped summaries, retrieval on demand, measured context budgets and persisted detailed logs.
- **Architecture:** Full specification is `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. The existing llama.cpp inference and streaming logic is protected. Extend the current Node/Express bridge first; specialist agents initially run as roles on the existing model rather than extra loaded models.
- **Studio scope:** 2D shell with Chat, Live Preview, Agent Flow and Image/Mask Studio; sandboxed app/game preview; lazy Three.js only for active 3D inspection; WebGL disposal on close; Blender operation-aware tool family; safe project builder/list/read tools; shared versioned asset handoffs.
- **Project continuity:** Every project has its own persistent history containing exact prompts, decisions, tool calls/results, file/asset changes, errors, validation, checkpoints and next actions. Continue Project retrieves the compact checkpoint, fetches relevant original records only as needed, verifies actual files/assets and resumes after chat clearing. Session deletion is separate from project files/assets and warns before removing unique project instructions/decisions.
- **Safety/resource rules:** managed project roots and path containment; no unrestricted shell tool; Blender execution treated as code execution with explicit isolation limitations; local-first data; CPU render fallback; no unnecessary model loads or GPU/WebGL contexts; truthful measured telemetry.
- **Repository state:** Documentation/specification only so far. New file `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` created. No existing inference code, runtime dependencies, models or downloads changed.
- **Sequencing:** This extends existing Phase 23; it does not waive Phase 21 local acceptance or change the existing Phase 22-before-23 roadmap sequence. Phase 19 Video Studio remains last/on standby; Phase 24 remains undecided.
- **Next action:** Verify the latest main head and existing source integration points, then prepare a file-level implementation plan and dependency/environment audit before changing runtime code.


## 26. Phase 23 multi-project workspace, website reference builder and repository research approved — 2026-12-17

- **User requirements:** Add New Project, Load Project and Save Project so multiple projects can be created, saved and switched between. Loading/saving must work with the Project History Agent and Continue Project. When no project is active, Jinky should operate as a general assistant for questions and research.
- **Website recreation:** User wants to provide a website URL and instructions describing what aspects to reference, what not to copy, local folders/files/images to use and other design requirements. Add a Website Reference & Builder that inspects permitted public pages, creates a design brief, selects only authorised local assets and builds an original responsive implementation. Public visibility does not confer rights to reuse code, copy, images, logos, fonts or distinctive branding; record licences/provenance and use original alternatives where rights are unknown.
- **Repository research:** Jinky should inspect GitHub repositories and other technical resources, including metadata, tree, manifests, scripts, targeted source, commits, diffs, issues and PRs where access allows. Read-only by default; no executing repository code, installing dependencies or making repository changes without explicit authorisation. Use connected GitHub permissions for private repos and targeted retrieval to limit context.
- **Operating modes:** General Assistant is separate from Project Workspace. A general chat may be explicitly promoted to a project with selected context; never silently mix general chat with project history.
- **Project lifecycle:** New/Load/Save, recent projects, dirty/saved state, checkpoint on switch, recovery after interruption, independent project IDs/files/assets/history and explicit separation between archive/delete/history-session deletion.
- **Full requirements and acceptance gates:** `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` sections 14–17.
- **Current state:** Requirements/documentation extension only. No runtime code, dependencies, model logic or installations changed. Next: continue the Phase 23 file-level implementation/dependency audit after preserving Phase 21/22 sequencing gates.


## 27. Phase 23 Stage 1 implementation — project workspace and history foundation — 2026-12-17

- **User approval:** The user approved the audit recommendation and explicitly authorised beginning staged Jinky implementation in PanelForge. The existing llama.cpp inference/model/streaming pipeline must remain intact.
- **Repository:** Whippet-UK/PanelForge, main. Implementation changes are pushed directly to main. The source audit established that Jinky is already inside PanelForge; Gina-AI-Assistant is a reference repository only and was not edited.
- **Implemented backend:** new jinky-project-services.ts provides local-only project create/list/open/save, session create/list, exact history events, checkpoint create/latest retrieval, session deletion and validated project workspace-root resolution. Each project owns workspace/ and assets/ folders plus metadata/history/checkpoints. Atomic metadata/checkpoint writes, bounded payloads, UUID validation and project/subdirectory containment checks are in place.
- **Existing workspace integration:** server.ts routes for browse/read/attached context/patch preview/approved patch apply accept projectId and resolve into that project's workspace. General Assistant without a project retains the existing configured workspace. Compact project brief/summary/next action are supplied as user-context alongside the preserved system prompt; user-authored project text is not elevated into system instructions.
- **Implemented UI:** new src/components/jinky/JinkyProjectManager.tsx; JinkyServiceWorkspace now shows General Assistant vs Project Workspace, New Project, Load, Save, Continue, session selection/new session/deletion and dirty/saved status. Project chat records exact prompts, completed assistant responses and turn/patch events. General chat stays separate in browser storage. Save creates a checkpoint. Continue loads the checkpoint's source session where available, checks the current root and src/ file inventory, and attaches up to five standard entry files within a bounded context budget.
- **History safety:** deleting a session never deletes project files/assets. UI warns if the session is the source session for the latest checkpoint; the compact checkpoint survives, but exact prompt/decision records in that session will be lost.
- **Tests/CI:** tests/jinky-project-services.test.ts; npm run test:jinky-projects; workflow now runs it on Ubuntu and Windows. Run 50026827373 passed both platforms' TypeScript validation, AudioDeck API tests, Jinky project/history/checkpoint tests and production builds. No local Windows runtime/model/hardware test has been performed.
- **Dependencies/models:** no new runtime packages, models, downloads, FastAPI process, WebSocket service or extra inference model. package.json adds only a test script. Existing llama.cpp, voice sidecar and model lifecycle are preserved.
- **Documentation updated:** README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, BUILD_ROADMAP.md and the Phase 23 specification. Full versioned changelog/delivery/archive registration follows in v1.6.142.
- **Not implemented yet:** project export/backup/restore, authorised local asset import, full asset registry and cross-studio hand-offs, automatic tool orchestration/tool execution loop, Blender, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspector, website reference builder, GitHub research and resource scheduler.
- **Phase sequencing:** Phase 21 local acceptance and Phase 22 remain outstanding; this user-authorised Jinky work does not mark them complete. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.
- **Exact next action:** implement safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic intent/tool orchestration contract. Keep context/tool discovery lazy and preserve the existing inference engine.


## 28. Jinky project storage privacy hardening — 2026-12-17

- Follow-up review identified that the default local project directory was not yet excluded by the repository's `.gitignore`.
- Added `storage/jinky-projects/` to `.gitignore` so project workspace files, assets, history and checkpoints cannot be accidentally included in ordinary Git commits.
- Added optional `JINKY_PROJECTS_DIR=` to `.env.example` for users who want the persistent project root outside the default location. The default remains local `storage/jinky-projects/`.
- No runtime source, dependency, model or inference logic changed. This is recorded separately as v1.6.143; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md`.
- Next work remains project export/backup/restore and integration with the existing global Creative Asset Registry.


## 29. Phase 23 Stage 2 — shared project asset registry integration — 2026-12-17

- Reused the existing creative-asset-services.ts global Creative Asset Registry; no duplicate registry. Project metadata now stores exact assetId/version references.
- Added getJinkyProjectAssetsRoot/importJinkyProjectAsset and local-only POST /api/jinky/projects/:projectId/assets/import. Individual selected files up to 50 MB are signature checked, copied to the project's assets/ folder, SHA-256 registered, and default to Unverified rights. Supported types: PNG/JPEG/WebP/AVIF/BMP/GIF, common audio/video, WOFF/WOFF2/TTF/OTF, TXT/MD and PDF. Active content formats such as HTML/JS/SVG are intentionally not accepted by this import endpoint.
- Added GET project assets, POST exact-version shared asset reference and DELETE project reference endpoints. Link/unlink never copy or delete the global source asset. Registry GET can filter by projectId. Projects have a 500-reference cap.
- JinkyProjectManager now shows a project asset tray, imports local files, lists rights/source/version/size, and links assets from the shared library. Asset import/link/unlink events are written to the active project history.
- Added/extended tests for local file import, signature/extension mismatch rejection, project metadata references, shared-registry filtering, linking an asset produced by Music Studio and unlinking while preserving the source file.
- Validation: GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/history/asset tests and production builds. No local runtime/hardware test has been performed.
- No new dependencies, models, downloads or inference services. Existing llama.cpp and voice stack unchanged.
- Next action: implement safe project export/backup/restore; then automatic intent/tool orchestration and studio-to-studio asset routing. Remaining Phase 23 panels/workflows and Phase21/22 acceptance statuses are still outstanding.


## 30. Phase 23 Stage 3 — portable project backup and restore — 2026-12-17

- Created jinky-project-archive-services.ts and registered it from server.ts. JinkyProjectManager adds Export Backup and Restore Backup; export saves the active project/checkpoint before download.
- Export writes a portable PanelForge ZIP containing project.json, workspace files, assets, linked shared asset bytes, history/sessions metadata and event logs, and checkpoints. Common secret files (.env, credential/key files), symlinks, node_modules and build/cache/venv directories are excluded and listed in the manifest where applicable.
- Restore accepts only the PanelForge stored-ZIP format (no compression/encryption/ZIP64), verifies CRC and SHA-256 manifests, validates archive paths and Windows-invalid names, rejects unexpected paths and creates a new project rather than overwriting the original.
- Restore remaps project ID, history session project ownership, checkpoint project IDs and exact asset IDs/versions; restored assets are registered again in the shared Creative Asset Registry with source studio and rights metadata preserved. User prompts/assistant responses remain in their original event records; asset references in event/checkpoint data are remapped.
- Limits: 500 MB uncompressed data, 5,000 ZIP entries and 500 asset refs. Common credentials/secrets and build caches are deliberately excluded; this is a PanelForge project backup, not a general ZIP extractor.
- Tests cover export/restore round-trip, original project preservation, restored workspace file, history prompt, checkpoint, remapped local and Music Studio assets, source asset preservation after unlink, .env exclusion and invalid ZIP rejection.
- Validation: GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds. Local Windows/model/hardware testing remains outstanding.
- No new dependencies, models, downloads or inference services. Existing llama.cpp, voice and model lifecycle remain intact.
- Next action: implement authorised local folder import and bounded website-reference/GitHub research workflows, then automatic intent/tool orchestration. Blender and the remaining studio panels remain outstanding.

## 31. Phase 23 — initial automatic website reference inspection (2026-12-17)

- **User approval carried forward:** staged Jinky implementation in PanelForge is authorised; preserve the existing llama.cpp inference/model/streaming pipeline and existing voice behaviour.
- **Repository:** Whippet-UK/PanelForge, main. Work was committed directly to main. Gina-AI-Assistant remains reference-only and was not edited.
- **Pre-change head:** `54b5adac82eb0ec1d65d3156e31bc484ef8a134c` after the initial website-reference test addition. Verify current main before any further writes.
- **Implemented:** `scraper.ts` now provides `/site <url>` and an exported intent matcher. The inspector uses the existing safe URL/Playwright path to collect bounded page structure, computed layout/style values, palette, typography, CSS variables, headings, controls, same-origin navigation and image metadata. No source HTML/CSS or image/font bytes are copied.
- **Automatic routing:** `server.ts` detects website build/recreation requests with a public HTTP(S) URL and routes them through the existing scrape-context path. The user does not need to type a slash command. Explicit `/site` remains available. Ordinary website questions and general research are excluded by the intent matcher.
- **Safety:** page observation is wrapped as untrusted context; Jinky is instructed to create an original implementation and not copy protected code, text, images, logos or distinctive branding without confirmed rights. Existing scraper public-DNS/redirect/anti-bot checks are reused. No access controls are bypassed.
- **Tests/CI:** created `tests/jinky-website-reference.test.ts` for positive routing, punctuation trimming, false-positive exclusions and invalid/missing URL handling; added `test:jinky-website-reference` and a GitHub Actions step. CI result for the current final documentation commit must be checked before claiming validation.
- **Dependencies/models:** no new dependency, model, download, FastAPI server, WebSocket, inference process or GPU workload. Existing Playwright Core and local browser are reused. No local Windows/browser/model runtime test has been performed.
- **Exact changed runtime paths:** `scraper.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-website-reference.test.ts`.
- **Documentation updated in this increment:** README, feature catalogue, in-app feature catalogue, BUILD_ROADMAP, Phase 23 specification, changelog, phase delivery log and this handover; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.146.md`.
- **Still outstanding:** authorised local folder import/discovery; original website generation workflow with user instruction/local asset mapping, preview and responsive review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automatic cross-studio output routing; resource scheduling and full Phase 23 acceptance.
- **Next action:** verify the current main head and hosted CI, then implement authorised local folder discovery and explicit asset candidate selection before completing the website builder. Continue to keep user-selected folders tightly scoped and do not scan the drive.

## 32. Phase 23 — explicitly selected local folder asset import (2026-12-17)

- **Implemented:** `src/components/jinky/JinkyProjectManager.tsx` now offers Import folder beside Import local assets. The browser's `webkitdirectory` picker requires the user to select the folder; there is no drive-wide scan or background filesystem discovery.
- **Import behaviour:** supported image/animation/audio/video/font files are filtered and uploaded sequentially through the existing local-only import endpoint. Unsupported files are skipped. The UI prechecks 50 MB per file and the 500-reference project cap. The server continues to enforce signature checks, managed-root containment, SHA-256 registration and Unverified rights.
- **Traceability:** the selected relative path is written to the project asset history event; the absolute local folder path is not recorded or sent to Jinky. Imported bytes remain managed project assets and use the existing shared registry.
- **Validation:** TypeScript and hosted Windows/Linux CI for this increment are pending. No actual local Windows browser folder-picker test has been performed.
- **Dependencies/models:** none added or downloaded; existing inference and voice paths unchanged.
- **Next action:** complete website builder asset candidate review/selection, let Jinky map chosen project assets into an original site implementation, and add contained responsive preview/review. Continue with GitHub research and the approved automatic tool-orchestration plan afterward.

### v1.6.147 final repository checkpoint
- Last verified `main` head before this handover/archive refresh: `aa261c05e99792f041f5a145bb56a58a8a8179b9`.
- Code changes in this increment are limited to `src/components/jinky/JinkyProjectManager.tsx`; docs and exact snapshots are recorded in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.147.md`.
- GitHub Actions runs triggered by rapid sequential documentation commits were cancelled by the workflow concurrency policy. The run for the asset-import code commit (`50034612918`) remained pending at last inspection; the latest archive-commit run (`50034794872`) was cancelled. **No passing CI result is claimed for v1.6.146 or v1.6.147.** Re-run/verify TypeScript, Jinky project tests, website-reference matcher tests and production build before marking these increments validated.
- No local Windows folder-picker/browser test was performed. User-facing behaviour remains implemented but unconfirmed until runtime acceptance.

## 33. Website asset planning — v1.6.148

- Added a project asset role planner for hero/supporting images, animation, background video and audio. Choices pin exact asset versions; compatible media only are offered.
- Plans are explicitly saved as website.assets.planned events in the active history session. Restoration uses the last 500 events returned by the existing history API; older plans may require selecting the original session or re-saving before they fall outside that window. Missing references are shown, not silently substituted.
- This is planning only: no generated site, preview or automatic model consumption of the plan yet. Next implement a contained original site generation and preview workflow consuming the plan, with explicit review and project history.
- Added focused role/restore tests and CI step. Validation pending; no local Windows runtime acceptance claimed. No dependencies or model changes.

### v1.6.148 checkpoint
- Versioned archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.148.md was created. Updating the legacy PROJECT_CODE_CHANGE_ARCHIVE.md index failed twice with a connector transport error; its pointer remains pending. Do not assume the index was updated.
- Latest observed validation run 50191734154 was queued; earlier runs were cancelled by concurrent commits. No passing result confirmed. Check the latest run before further documentation commits to avoid cancelling it.
- Next: implement original website generation consuming the saved role plan, then contained responsive preview and review. Verify runtime and history restoration, including the existing 500-event window.

## v1.6.149 — Website builder foundation

- Inspected AGENTS.md, changelog, connected ecosystem and UI standards, planner and asset types. Added jinky-website-builder.ts and tests/jinky-website-builder.test.ts on main. Builder accepts structured copy and pinned role references and produces static HTML/CSS plus required media filenames; it does not copy media or invoke a model.
- No tests executed in this environment; no runtime acceptance claimed. No dependencies, downloads or model changes. Exact source snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md.
- Next: validate builder and add CI test, connect structured generation to existing Jinky inference and saved asset plan, resolve actual pinned assets, provide responsive preview and explicit review/history persistence. Update UI help and catalogue when exposed. Check CI before claiming success. Video Studio remains deferred.

## v1.6.150 — Website draft preview

- Added JinkyWebsitePreview and connected it through the asset planner and project manager. Structured copy generates sandboxed HTML/CSS preview; width selector and explicit save are available. History stores draft and plan; planner restores latest plan event. Media is not loaded in preview. Updated help, catalogue and CI test command.
- No local tests or runtime acceptance performed. No dependencies, models, downloads or transfers changed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md.
- Next: verify CI, implement actual pinned media resolution and export through managed project storage, then connect local Jinky structured generation and explicit review. Preview uses max-width 100%, so desktop/tablet viewport can be constrained by the panel; improve fixed-width scrolling. Video Studio remains deferred.

## v1.6.151 — Website proposal, media and export

Implemented local model proposal with explicit review/apply, pinned media preview, fixed-width viewport scrolling and ZIP export using managed project assets. Corrected regex escaping in proposal cleanup and media MIME matching. No runtime tests were executed here. No models or dependencies installed. Next: inspect hosted CI, fix failures, then continue Phase 23 remaining orchestration and acceptance work. Video Studio remains deferred. Exact code snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## 34. v1.6.157 — Project tool API integration checkpoint (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`, branch `main`. Pre-change head: `e786e910e4212cf7b15bf14f898a68fdcf9ca993`. This source audit verified the branch head and the preceding GitHub Actions run `50195773029` passed Ubuntu and Windows.
- **Read/inspected:** AGENTS.md; current README, changelog, roadmap, delivery log, issue register, feature catalogue, dependency/download inventory, privacy/security/licence/third-party records; Phase 21/23 specifications, connected ecosystem, UI standards, Windows acceptance checklist; latest project handover; project tool runner, workspace tools/browser, project manager/action feed, server routes and CI workflow. The legacy 8 MB code archive remains on the existing per-version archive workaround; exact v1.6.157 snapshots are in the versioned archive.
- **Finding:** v1.6.156 UI called `/api/jinky/projects/:projectId/tools/run`, but no such route was registered. Create used a second unregistered workspace route. Existing isolated runner tests did not catch the missing HTTP integration.
- **Implemented:** added `jinky-project-tool-services.ts` and registered the local-only endpoint. Expanded the allowlist with create-only text-file creation; the existing workspace path/extension/size/containment rules and exclusive-create/no-overwrite behaviour are reused. The workspace browser now sends list/read/create to the same endpoint and persists actual tool summaries. Added filesystem and HTTP integration tests and CI steps.
- **Safety boundary:** no shell, arbitrary code execution, arbitrary overwrite, external network tool, dependency/model/download, GPU work, Gina_AI transfer or inference/voice change.
- **Files changed:** `jinky-project-tool-services.ts`, `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `README.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_CHANGELOG.md`, plus exact snapshots in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- **Dependencies/models/transfers:** none changed. `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` and `docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md` unchanged.
- **Validation:** GitHub Actions run `50197672890` completed successfully on Ubuntu and Windows. Both jobs passed TypeScript validation, the existing regression suite, the new filesystem runner and HTTP/local-request-denial integration tests, and production builds. No local Windows UI/runtime test performed; no user-visible behaviour marked runtime-confirmed.
- **Next exact action:** implement structured JSON-fallback tool planning/dispatch for the safe allowlist while preserving the existing llama.cpp streaming pipeline. Keep schemas lazy, bound calls/timeouts/retries, require explicit approval for writes/destructive/external actions, support cancellation, persist actual tool events and expose truthful activity. Native tool calling remains conditional on verified model/template support.


## 35. Documentation structure and mandatory AI entry point — v1.6.158 (2026-12-18)

- **User instruction:** Continue implementation and reorganise the root so AI agents have a small authoritative entry point while historical records remain available in retrospective folders.
- **Structure:** Root keeps `AGENTS.md`, `README.md` and `AI_START_HERE.md`. Current records move to `docs/project/`; compliance references to `docs/reference/`; installation guidance to `docs/user-guides/`; all exact-source version archives to `docs/retrospective/code-archives/`.
- **Mandatory AI behaviour:** Every agent reads AI_START_HERE, AGENTS, this handover, current roadmap, latest changelog and relevant specifications before editing. It follows all rules, verifies branch/head and recent history, preserves approval boundaries, records changes and updates this handover before stopping. Historical archives are consulted for specific investigations, not loaded wholesale each session.
- **Next implementation:** Structured JSON-fallback Jinky tool planning/dispatch. Existing v1.6.157 allowlist/API is present; model-driven dispatch is not yet implemented. Keep reads bounded, use explicit allowlists and no shell/arbitrary code/model-directed writes.
- **Validation:** Documentation-only tree reorganisation; verify paths and indexes after commit. No runtime code or dependency/model changes.
- **Next exact action:** Finish and validate the Jinky planner/dispatcher while preserving the current llama.cpp streaming path.


## 36. Structured Jinky project context reads — v1.6.159 (2026-12-18)

- **Implemented in source:** Added strict JSON-fallback read planner/parser and automatic read-only project context loading for project-scoped coding/build/plan turns. Mandatory project governance files are read when present; relevant dependency/transfer/phase/shared-asset/UI documents are added conditionally. Up to three additional listed files can be selected by the model.
- **Safety and bounds:** Only `workspace.list` and `workspace.read` are automatically dispatched. Every planned path must be in the real workspace listing; parser rejects malformed JSON, extra keys, duplicates, unknown paths and more than three model-selected reads. Total reads are capped at 12, context at 24,000 characters, planner request at 7 seconds. Failures skip automatic context and continue the normal answer. No model-directed writes, shell, arbitrary code or external actions.
- **Telemetry:** Server emits actual file paths, elapsed milliseconds and character counts through SSE. Frontend displays the reads in the Live Action Feed and persists the same metadata to project history; file contents are not logged.
- **Files:** `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`, this handover, roadmap, Phase 23 specification, feature catalogue, changelog and phase delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.159.md`.
- **Dependencies/models/transfers:** none. Existing llama.cpp streaming and voice paths remain unchanged. No Gina_AI files were touched.
- **Validation:** CI run `50199841309` was triggered by push and was in progress at handover update. Do not claim tests/build passed until both Ubuntu and Windows jobs complete. No local Windows UI/runtime test has been performed.
- **Remaining:** verify CI, then review tool cancellation and approval gates for any future write/destructive/external operations. Do not expand automatic dispatch beyond read-only tools without the explicit approval design.
- **Next exact action:** verify run `50199841309`, fix any test/type/build failures, then archive exact v1.6.159 source/document snapshots and update the final handover.

### Documentation path note
The current living records are in `docs/project/`; reference/compliance records are in `docs/reference/`; versioned archives are in `docs/retrospective/code-archives/`. Older checkpoint entries retain historical path names as they were recorded at the time. Use `AI_START_HERE.md` and `docs/README.md` for current navigation.


## 37. Validation fixes, large-document guidance reads and final root index — v1.6.160 (2026-12-18)

- **CI corrections:** Run `50199841309` first caught the unescaped apostrophe in the project policy prompt; run `50200273048` then caught the early `latestQuery` reference and missing debug subsystem registration. Fixed in `263af7578d5fab664e57c7ff07928e3399a981ba` and `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` respectively. Both failures are recorded in the issue register.
- **Large-document support:** `readWorkspaceText` now reads only the latest bounded 128 KB tail of Markdown/text files up to 2 MB; large non-Markdown/text files remain rejected. This allows the latest portion of the changelog to be read without unbounded context. Added regression coverage.
- **Always-on project guidance:** Automatic reads now also run when voice mode or web search is enabled. The server logs through the registered `Jinky / Project tools` category.
- **Root cleanup complete:** Root contains only `AGENTS.md`, `AI_START_HERE.md` and a short `README.md` navigation pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; indexes are `docs/README.md` and `AI_START_HERE.md`. All 51 historical code archives (main archive plus v1.6.108–v1.6.159) remain in `docs/retrospective/code-archives/`; no documents were deleted.
- **Validation:** CI run `50200498392` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression test (including the new JSON planner and large Markdown read tests), and production builds. No local Windows desktop/UI runtime test was performed.
- **Files:** `server.ts`, `jinky-workspace-tools.ts`, `tests/jinky-tool-runner.test.ts`, `README.md`, `docs/PROJECT_OVERVIEW.md`, `AI_START_HERE.md`, `docs/README.md`, this handover, issue register, changelog and delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming and voice paths preserved.
- **Next exact action:** design explicit approval gates for any future write/destructive/external tool actions, plus bounded cancellation/retry behaviour. Do not broaden automatic dispatch beyond read-only operations until those gates are implemented and tested.


## 38. v1.6.160 final close-out — 2026-12-18

- **Current root documents:** exactly three — `AGENTS.md`, `AI_START_HERE.md` and the short root `README.md` pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; documentation index is `docs/README.md`.
- **Archive retention:** 54 code archive documents are present under `docs/retrospective/code-archives/`: the main archive plus every numbered snapshot from v1.6.108 through v1.6.160. No archive or historical document was deleted.
- **Link audit:** relative links checked across root indexes, AI guide, project/reference/retrospective indexes, product overview, project roadmap/feature catalogue, phase specifications, handover and third-party notices. All checked links resolve.
- **Code commit:** `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` contains the final Jinky runtime implementation. Later commits are documentation, indexes and exact-source archive updates only.
- **Validation:** GitHub Actions run `50200498392` passed on Ubuntu and Windows. Both passed TypeScript validation, all configured regression suites including the new structured planner and large-Markdown-read tests, and production builds. No local Windows desktop/UI runtime acceptance was performed.
- **Exact archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md` contains exact snapshots of all modified source and documentation files, excluding the self-referential changelog and archive itself. Archive includes the final handover and delivery-log snapshots.
- **Current safety boundary:** automatic model-directed execution is read-only (`workspace.list`, `workspace.read`). No model-directed file writes, shell, arbitrary code, destructive operations or external actions. The existing llama.cpp streaming path is preserved.
- **Next exact action:** design and implement explicit user-approval gates for write/destructive/external tools, plus bounded cancellation and retry semantics. Keep automatic dispatch read-only until that approval design and tests are complete.


## 39. v1.6.161–v1.6.162 — Server source layout and approved project writes (2026-12-18)

- **User request:** Reorganise the root TypeScript files as the documents were reorganised, update dependencies/import addresses and continue the build.
- **Root source layout:** 22 server-only modules moved to `server/services/`. Root TypeScript now contains only `server.ts` and `vite.config.ts`, retained as runtime/build entry points. The 22 modules are enumerated in `docs/reference/SOURCE_CODE_LAYOUT.md` and the phase delivery log.
- **Updated references:** Root server imports, sibling service imports to shared `src/types`, four React component imports and all 12 tests. Package scripts still target `server.ts` and existing test paths. `tsconfig.json` aliases remain root-relative and need no change.
- **CI finding:** Run `50201569520` failed TypeScript validation because `jinky-project-archive-services.ts` retained a stale type path and four React components still imported root service paths. Corrected in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. Do not claim source reorganisation passed until corrected run `50201831086` finishes.
- **Approval gate:** Added local-only `tools/prepare` and `tools/approve` routes for `workspace.create`. Generic `tools/run` is now read-only. Prepare validates and stores exact inputs without writing; a short-lived, project-bound, one-use ticket must be explicitly approved after a browser confirmation showing path and byte count. Rejected, expired, replayed and cross-project tickets do not execute. Ticket map is capped at 100 and TTL is two minutes.
- **Tests added/updated:** API test covers write blocked on run route, no file created during prepare, cancellation, one-use replay rejection, successful approval and non-local request denial. Existing runner tests continue to cover workspace containment and no-overwrite semantics.
- **Not enabled:** no model-directed write, destructive operation, shell, arbitrary code, external action, or general patch tool. Automatic planner remains list/read only. Cancellation/retry for future long-running jobs remains the next build step.
- **Dependencies and protected systems:** `package.json`, lockfile and `tsconfig.json` unchanged; no npm packages, models or downloads changed. No external transfers and no Gina_AI files touched. Existing llama.cpp streaming/voice path preserved.
- **Validation:** CI run `50201831086` is running/pending after the import corrections and approval-gate changes. First run `50201569520` failed as documented. No local Windows UI/runtime acceptance performed.
- **Exact source archive:** v1.6.161 archive must contain exact moved module snapshots, server entry and updated imports; v1.6.162 archive must contain the approval-gate service, runner, browser and API test snapshots.
- **Next exact action:** completed by v1.6.163; see sections 40–41 for cancellation/retry implementation and final validation.


## 40. v1.6.163 — Project read cancellation and retry boundaries (2026-12-18)

- **Implemented:** Workspace list/read functions accept AbortSignal and check it between path traversal and file I/O stages. The local API route aborts read work when the response connection closes before completion.
- **Retry policy:** One bounded retry (100 ms) is permitted only for read-only list/read operations and only for transient I/O contention codes `EBUSY`, `EAGAIN`, `EMFILE`, `ENFILE`, `ETIMEDOUT`. No write operation is retried. Retry delay is abortable.
- **Tests:** Pre-cancelled operation, transient classification, single retry cap and write exclusion. The workspace browser also records explicit user-declined file-creation approvals in history.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming/voice paths unchanged.
- **Validation:** Run `50202237968` was cancelled by a subsequent documentation push. The replacement run `50202323542` completed successfully on Ubuntu and Windows with all configured tests and production builds. No local desktop/UI acceptance performed.
- **Next exact action:** superseded by section 41. Review the existing patch preview/apply route for one-use server approval tickets before expanding patch automation.


## 41. Final validation and archive close-out — v1.6.161–v1.6.163 (2026-12-18)

- **Current main head:** `ed29393f601d66cb61bd2a1aab84bfa215d56cd3` (documentation/archive close-out after the archive branch fast-forward).
- **Root TypeScript cleanup:** root has exactly two TypeScript files: `server.ts` (Express runtime entry) and `vite.config.ts` (Vite config). All 22 server service modules are in `server/services/`. React components remain under `src/components/`; tests remain under `tests/`.
- **Import/configuration updates:** root server imports, service sibling imports, shared type paths, four Jinky React component imports and 12 test imports were updated. `package.json`, `package-lock.json`, `tsconfig.json`, npm scripts and CI workflow did not need path changes. No dependency was added/removed/upgraded/downloaded.
- **Approval gate:** automatic model-directed tools remain list/read only. Generic `/tools/run` rejects write tools. Workspace creation requires prepare + exact-path/byte-count confirmation + a project-bound one-use approval ticket, expiring after two minutes. Cancellation, expiry, replay and cross-project use do not execute the write. UI records rejected approvals.
- **Cancellation/retry:** workspace list/read accept AbortSignal and check cancellation during traversal and I/O; local API aborts on client disconnect. Read-only list/read may retry once after a 100 ms cancellable delay for transient I/O contention. Writes are never retried.
- **Archive:** completed and indexed exact snapshots: v1.6.161, v1.6.162 and v1.6.163 under `docs/retrospective/code-archives/`. The archive README links all three.
- **Validation:** GitHub Actions run `50202323542` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression suite (including project tool API, approval flow, planner and cancellation/retry tests), and production builds. Earlier run `50202237968` was cancelled by the subsequent documentation push; it is not counted. Run `50202323542` is the final completed validation evidence. No local Windows desktop/UI runtime acceptance was performed.
- **Protected boundaries:** no new npm dependencies; no models, downloads, runtime folders or transfers changed; no Gina_AI files touched. Existing llama.cpp streaming and voice paths unchanged.
- **Remaining safety boundary:** no model-directed write, shell, arbitrary code, destructive action or external action. The existing reviewed patch UI still requires explicit confirmation and the server's `approved: true` check; adding a one-use server ticket to that separate patch route remains a possible hardening task before expanding patch automation.
- **Next exact action:** review the existing patch preview/apply route and add a project-bound, one-use approval ticket bound to the exact patch and source hashes, with tests for stale hashes, cancellation, replay and non-local requests. Keep automatic tool dispatch read-only. Do not add destructive or external tool families without a separate explicit design and user approval.


## 42. v1.6.164 — Reviewed patch approval tickets (2026-12-18)

- **Risk addressed:** The reviewed patch UI already required a confirmation dialog and the apply endpoint required `approved: true`, but that boolean did not prove the server was applying the exact diff the user reviewed.
- **Prepare:** Added local-only `/api/jinky/workspace/prepare-patch`. Server verifies current file hashes, validates the unified diff against the selected paths, performs `git apply --check` and stores the exact patch and base hashes without writing.
- **Approval:** UI shows exact changed paths and patch SHA-256, then asks the user. Apply endpoint accepts only an approval ID, decision and project ID. Server consumes a two-minute project-bound one-use ticket, rechecks the source hashes and revalidates the stored patch before applying.
- **Cancel/replay/expiry:** Decline consumes the ticket without writing. Expired, replayed, unknown and cross-project tickets are rejected. Stale source hashes abort before applying.
- **Files:** `server/services/jinky-patch-approval-services.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-patch-approval.test.ts`, `package.json`, CI workflow, this handover, Phase 23 spec, roadmap, issue/delivery records and exact archive.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Automatic model tools remain read-only; no shell, arbitrary code, destructive or external tools.
- **Validation:** GitHub Actions run `50203122840` is pending at the time of this checkpoint. No local Windows UI/runtime acceptance performed.
- **Next exact action:** verify CI; if green, continue Phase 23 with typed, capability-specific tools only after reviewing their permission and recovery contracts. Do not add new tool families or external actions without explicit user approval.


## 43. v1.6.164 validation correction

- **CI finding:** Run `50203122840` failed TypeScript validation on both platforms at `JinkyServiceWorkspace.tsx`: activity severity `warning` was not in the component's accepted union.
- **Fix:** Changed the declined-patch activity severity to `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`. The corrected complete component snapshot is appended to the v1.6.164 archive.
- **Scope:** no approval route, ticket, source-hash, package dependency or test logic changed.
- **Validation:** corrected run pending; no tests beyond TypeScript ran in failed run `50203122840`.
- **Next exact action:** merge the completed archive/docs branch and verify the replacement Ubuntu/Windows run. Fix any further test/build issues before claiming v1.6.164 validated.


## 44. v1.6.164 patch approval validation close-out (2026-12-18)

- **Code commit:** `fcc872f17aa037d4b8885e5f1b3c5deaaa9e2f0a`; activity severity type correction: `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- **Implementation:** Reviewed patches now use a two-minute, project-bound, one-use approval ticket. Prepare verifies selected file hashes, validates the diff and runs `git apply --check` without writing. The UI displays exact target paths and patch SHA-256. Apply consumes the ticket, rechecks base hashes and validates again before applying. Declined, expired, replayed, cross-project and stale-source tickets do not write.
- **Tests:** Added `tests/jinky-patch-approval.test.ts` for exact payload, one-use consumption, project binding, rejection and expiry; added the package script and CI step.
- **Validation:** GitHub Actions run `50203454695` completed successfully on Ubuntu and Windows. Both passed TypeScript, every configured regression suite including the new patch-approval tests, and production builds. Initial run `50203122840` failed only on unsupported activity severity; fixed in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3` and fully revalidated.
- **Dependencies/protected systems:** no package dependency changes, models, downloads, transfers or Gina_AI edits. Existing llama.cpp streaming/voice paths preserved.
- **Archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md` includes complete code snapshots and the corrected UI snapshot; `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md` includes exact active project-record snapshots.
- **Next exact action:** continue Phase 23 by selecting the next narrow typed project capability and documenting its permission, cancellation, resource and recovery contracts before implementation. Automatic model-directed tools remain list/read only; no shell, arbitrary code, destructive or external action.


## 45. v1.6.165 — Bounded GitHub repository activity research (2026-12-18)

- **Starting point:** verified `main` at `056b857e51f886fc1f88213ff92411fd0fa1b405`; branch `phase-23/github-research-activity` created from that head.
- **Scope:** continued the already-approved Phase 23 read-only GitHub repository research. Added activity summaries for up to five recent commits, five open pull requests and five open issues (PR-shaped items excluded from issue results). Included bounded subjects, authors/dates, draft status, labels and GitHub links.
- **Code paths:** `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`. The existing `/github` flow now tells Jinky to explain the activity evidence as well as repository structure and selected files.
- **Safety/limits:** existing HTTPS API client, AbortSignal cancellation, 12-second per-request timeout, 8 MiB response cap, eight selected files/32 KiB each/12,000 source characters, short-lived cache and sensitive-path exclusions remain. Activity lists are capped at five each; issue endpoint items representing PRs are excluded. No clone, code execution, dependency installation, branch mutation, commit, push or repository settings action.
- **Tests:** added pure summary tests for caps, malformed entries, PR exclusion and GitHub link validation. Test suite is already wired into Ubuntu/Windows CI.
- **Dependencies/models/transfers:** none. No Gina_AI files touched; llama.cpp/voice paths untouched.
- **Validation:** not run locally; PR CI pending. No Windows desktop/runtime acceptance claimed.
- **Exact snapshots:** source archive `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md`; documentation archive `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.
- **Next exact action:** create the PR, inspect both CI matrix jobs and fix any failures. If green, report the complete file list and ask before merging; keep repository research read-only.


### Handover correction — PR #4 merged during the session

The source/test batch was merged as PR [#4](https://github.com/Whippet-UK/PanelForge/pull/4) at merge commit `36d7b3504472f2ec0335e340b8f3b533940f0c07`. The merge occurred while the documentation/archive follow-up was being prepared on `phase-23/github-research-activity`; the branch is therefore one merge commit behind `main` and contains only the documentation/archive follow-up as its outstanding delta. GitHub Actions run `50204778957` is validating the merged source on Ubuntu and Windows. Do not report it green until the run completes.


## 46. v1.6.165 — PR and CI close-out checkpoint (2026-12-18)

- **Implementation PR:** [#4](https://github.com/Whippet-UK/PanelForge/pull/4) merged at `36d7b3504472f2ec0335e340b8f3b533940f0c07`.
- **Code validation:** PR run `50204726306` passed Ubuntu and Windows. Merge-commit run `50204778957` also passed Ubuntu and Windows, including TypeScript validation, the full configured regression suite (including GitHub research tests) and production builds.
- **Documentation/archive PR:** [#5](https://github.com/Whippet-UK/PanelForge/pull/5) is open and contains only project records, feature catalogue/help, exact source/documentation archives and archive indexing. Latest head: `e338c6db7fe99066da295ae9d8ae863f4c5e7c72`; latest workflow run `50205115878` is pending at this checkpoint.
- **No local validation:** no local test/build or Windows desktop runtime acceptance was performed. CI is the only validation evidence.
- **Next exact action:** check PR #5 workflow run `50205115878` on both platforms, fix any documentation/build checks if needed, then report its status and ask before merging PR #5.


## 47. AI-managed Git delivery rule and PR #5 continuation — 2026-12-18

- **User direction:** The user explicitly instructed that routine Git delivery belongs to the AI agent; they do not want to personally commit, push, open PRs or merge branches. The user said “carry on” after confirming this rule and authorising the outstanding PR #5 merge once checks pass.
- **Rule added:** `AGENTS.md` now requires every AI contributor to own branch/commit/push/PR/check/merge lifecycle, merge passing work to `main`, verify the resulting `main` SHA, and ask only for genuine product/scope/risk decisions or report hard blockers. Routine PR merges are not to be delegated to the user.
- **Branch:** `phase-23/github-research-activity`. New rule commit: `8128ba57b759ccd44d1099a56bd3897592621430`. Follow-up project-record commits were pushed to the same branch: changelog `e61dce974a4e409eb3411aa326e685d1ec88d48a`, issue register `355594a2a093fd6c385f71ab48851cabdf364a0f`, phase delivery log `5cdad843085b3f17707d6656828814d16dba67a2`.
- **PR:** #5, `v1.6.165 project records and exact archives`, remains the documentation/archive delivery PR. The current branch head has moved with these record updates; inspect the latest head and its Actions run before merging.
- **Validation observed:** For commit `8128ba57b759ccd44d1099a56bd3897592621430`, Ubuntu job passed (TypeScript, all configured tests including Jinky GitHub repository research, and production build). Windows job was still in progress at the last check. The prior PR head run `50205205277` was pending and is superseded. Do not treat the updated head as fully green until its Windows job completes.
- **Next action:** Finish the exact-source archive and this handover update, inspect the latest PR #5 head and workflow jobs, resolve any failures, then merge PR #5 once all required checks pass. Verify PR merged and `main` head SHA. Do not ask the user to perform the merge.
- **Scope:** No application code or dependencies/models/downloads changed in this rule update. The existing v1.6.165 implementation in PR #4 remains the already-merged code increment.


## 48. PR #5 merged and main verified — 2026-12-18

- **User instruction:** Routine Git operations are the AI agent's responsibility; the user should not be asked to personally commit, push, create or merge branches/PRs. This is now a mandatory rule in `AGENTS.md` for every AI contributor.
- **Delivery completed:** PR #5 (https://github.com/Whippet-UK/PanelForge/pull/5) was merged by the AI agent. Merge commit: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`.
- **Validation:** GitHub Actions run `50205923339` completed successfully on both Ubuntu and Windows. TypeScript validation, configured regression tests (including Jinky GitHub repository research), and production builds passed on both platforms.
- **Main verification:** Fetched `AGENTS.md` and `docs/WORK_SESSION_HANDOVER.md` from `main`; both contain the expected v1.6.166 rule and checkpoint. PR #5 is confirmed closed/merged.
- **No runtime claims:** No local Windows desktop runtime acceptance was performed. CI build/test success is not a substitute for user-visible runtime confirmation.
- **Dependencies/assets:** No dependency, model, download, binary or cross-project transfer changes.
- **Next action:** Continue Phase 23 within its approved read-only research scope. The next recommended increment is bounded PR/commit diff inspection and evidence-linked architecture-impact summaries; no repository mutation, code execution or dependency installation is implied.


## 49. Read-only GitHub pull request diff intelligence — v1.6.168

- **Prior delivery closeout:** PR #5 was merged by the agent into main as 7a5ebbeb76ac0c77824c60440e72247e2bd4acad. GitHub Actions run 50205923339 passed on Ubuntu and Windows; both platform TypeScript/test/production-build jobs succeeded. The AI-managed Git delivery rule is present in AGENTS.md on main.
- **User-approved continuation:** Continue Phase 23 advanced repository intelligence within the existing read-only boundary. This increment adds pull-request diff/commit/issue evidence; it does not enable repository mutation or code execution.
- **Working branch:** phase-23/github-pr-review. Current work adds a PR URL parser/inspector, bounded metadata/commit/changed-file/patch/issue summaries, sensitive-path patch withholding, /github PR routing and regression tests.
- **Files changed so far:** server/services/github-research-services.ts; server/services/scraper.ts; tests/jinky-github-research.test.ts; src/data/featureCatalog.ts; docs/project/PROJECT_FEATURE_CATALOG.md; docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; docs/project/BUILD_ROADMAP.md; docs/project/PROJECT_CHANGELOG.md; docs/project/PROJECT_ISSUES_AND_FIXES.md; docs/project/PHASE_DELIVERY_LOG.md; docs/WORK_SESSION_HANDOVER.md.
- **Safety/limits:** At most 12 commit summaries, 30 changed-file summaries, 900 patch characters per file/8,000 total, and six textual issue references. Sensitive paths do not expose patch excerpts. GitHub content is untrusted. No clone, checkout, execution, install, review/comment, commit, push or settings changes. A final prompt-boundary hardening pass escapes any repository-supplied untrusted-context closing delimiter before the text is wrapped for Jinky.
- **Validation:** Final PR-head GitHub Actions run 50207073870 passed on Ubuntu and Windows. Post-merge main run 50207297424 also passed on both. TypeScript validation, configured regression tests (including GitHub research tests) and production builds passed. No local Windows desktop runtime acceptance.
- **Dependencies/assets:** None changed; no models/downloads/transfers.
- **Next action:** Complete exact-source archives and archive index, inspect the resulting diff, then monitor hosted checks. Fix failures before merge. Merge to main once all required checks pass, then verify main head and update this handover. Do not ask the user to merge.


## 50. v1.6.168 GitHub pull request review merged and validated — 2026-12-18

- **PR:** #6 (https://github.com/Whippet-UK/PanelForge/pull/6) merged to main by the AI agent.
- **Merge commit:** 90d753176fcc24f7ec88bda1753072d0f758c01f.
- **Final PR-head validation:** GitHub Actions run 50207073870 passed on Ubuntu and Windows.
- **Post-merge validation:** GitHub Actions run 50207297424 passed on Ubuntu and Windows.
- **Checks:** TypeScript validation, configured regression suites including Jinky GitHub repository research tests, and production builds passed on both platforms.
- **Implemented:** /github accepts PR URLs and provides bounded PR metadata, up to 12 commit summaries, up to 30 changed-file summaries, up to 8,000 characters of patch excerpts, and up to six issue references. Sensitive paths do not expose patch excerpts; repository-controlled closing delimiters are escaped before untrusted-context wrapping.
- **Safety:** Read-only; no clone, checkout, execution, dependency installation, review/comment submission, commits, pushes or settings changes.
- **Runtime limitation:** No local Windows desktop runtime acceptance was performed. CI success does not prove end-user runtime behaviour.
- **Next recommended increment:** Commit-by-commit / branch comparison summaries and stronger architecture impact analysis, remaining read-only and evidence-linked. Do not add repo mutation or code execution without separate approval.


## 51. v1.6.170 — Jinky project-wide operator foundation (2026-12-18)

- **User decision:** The user approved expanding Phase 23 so Jinky can operate all supported PanelForge features from natural-language requests, manage authorised local files/transfers, diagnose and safely recover Git push/pull errors, optimise creative work for measured hardware, and use CUA only as the final implementation stage of this extension.
- **Repository baseline:** main was verified at 83953339338d6b92142bea7b6e53baa8e133a9a6. Working branch: phase-23/jinky-capability-operator.
- **Implemented in source:** Added server/services/jinky-capability-registry.ts with feature registration, metadata discovery, operation resolution and optional live health probes. Registered current PanelForge capabilities in jinky-creative-capabilities.ts, preserving the existing route-planner API. Added jinky-hardware-profile.ts reporting host OS/CPU/RAM and validated client display metrics. GPU/VRAM deliberately remains null/unavailable.
- **Tests added:** tests/jinky-capability-registry.test.ts, tests/jinky-hardware-profile.test.ts; the existing test:jinky-creative-capabilities script now runs all three suites.
- **Not implemented:** automatic model-driven task graphs/execution, live studio health adapters, hardware-aware queue/scheduler, general file edit/move/delete/transfer APIs, Git mutation/error recovery, full studio execution adapters and CUA. The registry is a foundation, not proof these capabilities work end-to-end.
- **CUA design order:** last within this Phase 23 extension; direct feature APIs remain preferred. Candidate native packages require exact version/licence/platform/security review and explicit dependency approval. None installed or downloaded.
- **Sequencing:** Phase 21 local acceptance remains open; Phase 22 remains undecided/unstarted; Phase 24 remains undecided; Video Studio remains last/on standby; licensing remains deferred. This Phase 23 extension does not waive those statuses.
- **Dependencies/transfers:** no dependency or lockfile change, model, download, binary or cross-project transfer. No Gina_AI files touched. Existing llama.cpp and voice paths unchanged.
- **Validation:** No local tests/build run. Hosted Ubuntu/Windows CI pending. No Windows desktop runtime acceptance claimed.
- **Exact next action:** finish exact source/documentation archives and archive index; inspect PR diff; run CI on Ubuntu and Windows; fix failures within scope; merge only when required checks pass and verify resulting main SHA. Then continue with typed task-plan/orchestrator contracts and direct studio service adapters, before file/Git capabilities and final CUA.


### v1.6.170 CI correction — 2026-12-18
- Initial PR run 50216219040 exposed a compatibility regression: registry alphabetical listing changed the existing mixed-deliverable route order. Ubuntu TypeScript and earlier suites passed; the creative-capability test failed.
- Corrected operation resolution to preserve registration order while keeping catalogue listing sorted. Source fix: 048d33d67bd9081071ee75fafb69b96d53e71320. Exact-source archive refreshed: e5b24412d1a67c8f415b097264915f4f70146bb1.
- Corrected-head PR workflow run 50216351173 is pending on Ubuntu and Windows. Do not merge until both jobs pass.

## 52. v1.6.170 close-out and v1.6.171 task-plan continuation — 2026-12-18

### v1.6.170 delivery verified
- PR #7, Phase 23: Jinky capability registry and hardware profile, merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- Corrected PR-head run 50216470047 and post-merge main run 50216874326 passed on Ubuntu and Windows. Both ran TypeScript validation, configured regression suites and production builds.
- No local Windows desktop runtime acceptance. GPU/VRAM remains unavailable in the initial host profile; no local GPU reading is claimed.

### v1.6.171 current work
- Branch: phase-23/task-plan-contracts, created from verified main at c47b92bb9b25c47daa932826c03344fba86d4eaf.
- Implemented: server/services/jinky-task-orchestrator.ts provides bounded JSON parsing and strict schema-v1 task-plan validation. It checks capability registration/availability, operations, output formats, node IDs, exact-version asset-reference shape, dependency integrity and cycles; returns a stable topological order, approval requirements, warnings and a declared sequential resource envelope.
- Tests: tests/jinky-task-orchestrator.test.ts covers parsing, limits, valid ordering, permission review, deferred/unknown capabilities, unsupported formats, dependency failures/cycles and exact-version reference validation including null input.
- Boundary: This is a plan preview/validator only. It does not execute nodes, call engines, run health probes, reserve resources, grant permissions, resolve asset references, mutate files, transfer assets, perform Git writes or invoke CUA.
- Files changed: server/services/jinky-task-orchestrator.ts, tests/jinky-task-orchestrator.test.ts, package.json, this handover, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, feature catalogue, archive index and the v1.6.171 exact-source/documentation archives.
- Dependencies/transfers: none. No models, downloads, binaries, package additions, lockfile changes, external transfers or Gina_AI edits. Existing Jinky inference/streaming and voice paths unchanged.
- Validation: No local test/build run. Hosted Ubuntu/Windows CI pending. No Windows desktop runtime acceptance.
- Next exact action: inspect the complete v1.6.171 diff and archive snapshots, verify both CI jobs, correct any failures, then merge only after both platforms pass and verify the resulting main SHA. Next implementation increment: the first direct, non-destructive studio service adapter with typed input validation, cancellation/progress and error reporting. Keep task execution approval-gated; file/Git operations follow later and CUA remains the final stage.

## 53. v1.6.172 — first direct studio adapter

- **Branch:** `phase-23/comfyui-readonly-adapter-clean`, based on verified `main` after PR #8 merge (`40d0a263fd0f3c481b627c78675b896677f08b8b`).
- **Implemented:** `server/services/jinky-studio-adapters.ts` provides read-only ComfyUI inspection of `/system_stats` and `/object_info/CheckpointLoaderSimple`; typed result/error contracts, URL validation, progress stages, caller cancellation and bounded timeout.
- **Integration:** `GET /api/image-studio/adapter/inspect` is local-only and aborts the upstream operation when its response closes. `image-studio` capability exposes the adapter as a health probe; the task-plan validator does not invoke it.
- **Tests:** `tests/jinky-studio-adapters.test.ts` covers origin validation, read-only request URLs, model sorting, GPU metadata, upstream errors, malformed model responses, timeout, pre-request cancellation and in-flight cancellation.
- **Boundary:** No generation, prompt queueing, file upload, VRAM purge, model mutation, output creation or execution scheduling. Existing Image Studio generation remains on its established route. No dependency or lockfile change.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test or Windows runtime acceptance claimed.
- **Next:** verify CI, inspect PR review and merge only after both platforms pass. Then add a separately approval-gated generation operation that reuses the existing Image Studio input validation, cancellation and output pipeline; do not let a validated plan bypass the user-facing generation controls.


## 54. v1.6.173 — approval-gated task execution contract

- **Branch:** `phase-23/approval-gated-task-execution`, based on verified main after PR #10 merge (`4b3f55b03ecf6fe9f396ea35097bd4294ef9d299`).
- **Implemented:** `server/services/jinky-task-execution.ts` revalidates task plans, enforces exact approvals for every non-read node, requires direct registered service executors, performs live capability health preflight, and executes sequentially in dependency order.
- **Safety:** Dependency outputs are passed to later nodes; progress is structured; cancellation and a failed node stop subsequent dispatch. No retries or parallel dispatch. Missing handlers fail closed.
- **Not enabled:** No image-generation executor or user-facing execution trigger is registered. Existing Image Studio generation remains on its established route and controls; the next increment must reuse that route's validation, cancellation and output handling.
- **Tests:** `tests/jinky-task-execution.test.ts` covers approval enforcement, dependency order/output passing, fail-stop behavior, health preflight, preview tampering, cancellation and missing executor handling. Added `npm run test:jinky-task-execution` to the Ubuntu/Windows workflow.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test, live ComfyUI generation or Windows runtime acceptance claimed.
- **Next:** validate the new tests on both platforms, then integrate a user-confirmed image-generation adapter into the existing Image Studio pipeline. Do not bypass the existing UI generation controls or silently start GPU work.


## 55. v1.6.174 — server-side task approval gateway

- **Branch:** `phase-23/server-task-approval-gateway`, based on verified main after PR #11 merge (`6a30e6018d17fcf2c9f857513bd67cc3707fb204`).
- **Implemented:** `server/services/jinky-task-approval-services.ts` stores sanitized validated previews in short-lived, one-use tickets. `server/services/jinky-task-services.ts` exposes local-only prepare/approve routes and delegates approved plans to the existing sequential executor.
- **Approval boundary:** The client submits a ticket ID and explicit boolean decision only. Approved node IDs are derived from server-held preview state. Expired, unknown, declined and replayed tickets cannot execute.
- **Execution boundary:** Request disconnect aborts execution; actual preflight/running/completion/failure progress is written to the existing debug activity log. No executor is registered in this increment, so unsupported operations fail closed and no studio generation starts.
- **Tests:** `tests/jinky-task-approval.test.ts` covers ticket lifecycle. Added `npm run test:jinky-task-approval` and a dedicated Ubuntu/Windows workflow step.
- **Dependencies/transfers:** No dependency or lockfile changes, no models/downloads, no external transfers and no Gina_AI changes.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test or Windows desktop runtime acceptance claimed.
- **Next:** operation-specific bounded task inputs; first direct Image Studio adapter reusing the existing generation route and its validation/cancellation/output handling; user-facing plan review and explicit approval; then measured resource scheduling, safe managed-file/transfer operations, Git delivery/recovery and final-stage CUA. Keep existing Phase 21/22/Video Studio/Phase 24 gates unchanged.


## 56. v1.6.175 — first approval-gated Image Studio operation

- **Branch:** `phase-23/image-studio-task-adapter`, based on verified main after PR #12 merge (`bed27d00ecd120ba8092635bc0bf31793bb41875`).
- **Previous milestone verified:** PR #12 merged as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head run `50221493189` and post-merge main run `50221674375` both passed Ubuntu and Windows TypeScript, configured regression suites and production builds.
- **Implemented in this branch:** Task nodes now include bounded plain-JSON operation inputs; approval tickets preserve the exact reviewed inputs. Added `image-studio:generate` as an approval-required operation and registered a direct adapter that reuses `POST /api/image-studio/generate` and `POST /api/image-studio/cancel`.
- **Safety:** One image per task; prompt and optional negative prompt bounded; dimensions 256–1536 in multiples of eight; steps 1–50; CFG 1–25; optional safe seed/sampler/scheduler; automatic VRAM purge is forced off. The adapter accepts loopback HTTP only, rejects untrusted input keys and oversized output responses, and propagates cancellation to the existing Image Studio cancel endpoint.
- **UI:** The creative route planner now offers plan preparation for Image Studio when that capability is suggested. It displays exact prompt/settings/resource metadata and requires an explicit Approve and generate action. It previews the returned PNG and provides a save link. Suggestion/preparation alone never starts GPU work.
- **Tests:** Added `tests/jinky-image-studio-task-adapter.test.ts`; extended task-plan, ticket and adapter tests. Dedicated test script/CI step added.
- **Not yet implemented:** Publish returned images into the shared Creative Asset Registry; stream detailed Image Studio per-step telemetry into Jinky Agent Flow; actual hardware-aware resource scheduling; other studio executors; general file/transfer APIs; Git mutation/recovery; final-stage CUA.
- **Dependencies/transfers:** No dependency/lockfile changes, models/downloads, external transfers or Gina_AI changes.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live ComfyUI generation or local Windows UI runtime acceptance claimed.
- **Next:** validate this increment, then publish generated outputs as exact-version shared assets with provenance and hash verification. Add resource preflight/scheduling and real per-step progress before enabling additional heavy creative executors.


### v1.6.175 API test extension
- Added `tests/jinky-task-services.test.ts` to exercise the actual local HTTP prepare/approve endpoints, including one-use replay rejection and missing-executor fail-closed behaviour. Added `npm run test:jinky-task-services` and its Ubuntu/Windows CI step. This test does not start ComfyUI or perform image generation.


### UI reachability correction
- Mounted `JinkyCreativeRoutePlanner` from the Jinky chat message renderer for completed image/artwork-related turns. The panel is now reachable in the actual workspace rather than only existing as an unreferenced component. `src/components/jinky/JinkyServiceWorkspace.tsx` is included in the v1.6.175 exact source archive.


## 57. v1.6.176 — shared asset registration for generated PNGs

- **Branch:** `phase-23/creative-asset-output-registration`, based on verified main after PR #13 merge (`56ce31312282b3ebb5a3c368c2cde1b09e796a23`).
- **Previous milestone:** PR #13 merged to main. PR-head run `50222635900` passed Ubuntu/Windows TypeScript, all configured tests and production builds. Post-merge main CI pending.
- **Implemented:** `registerCreativeAssetBuffer` writes a generated PNG into unique registry-managed storage, validates signature and 18 MB limit, enforces realpath containment, registers SHA-256 and returns a public exact-version record. The Image Studio task adapter validates/decode its PNG data URL and includes the shared asset record/reference in the task result.
- **UI:** Jinky displays the exact asset ID/version and SHA-256 alongside the generated preview/save link.
- **Safety:** No overwrite, no arbitrary path, no project auto-link, no licence assertion. Asset licence status is explicitly unverified. Existing project-link API remains an explicit separate action.
- **Tests:** Added `tests/creative-asset-buffer.test.ts`; extended adapter tests; added `npm run test:creative-asset-buffer` and Ubuntu/Windows workflow step.
- **Next:** Add explicit project pinning from the result panel, then detailed Image Studio progress telemetry and measured hardware-aware scheduling. Continue managed file/transfer, Git delivery/recovery, remaining studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live engine generation or downstream studio consumption claimed.


## 58. v1.6.177 — explicit project pinning of generated assets

- **Branch:** `phase-23/project-asset-linking-ui`, based on verified main after PR #14 merge (`bd467382edf364e60eac846a51acc313eaaa52c2`).
- **Previous milestone:** PR #14 merged. PR-head run `50223350717` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.
- **Implemented:** The Jinky result panel receives `activeProject.id`. After generated output is registered in the shared asset registry, the user can separately click "Link this exact version to active project". The API call uses the exact asset ID/version.
- **Consent boundary:** Asset generation/registration does not silently alter project metadata. Project linking is independent and explicit. If no project is active, the UI states that the asset remains global.
- **Tests:** Existing `tests/jinky-project-services.test.ts` covers exact-version linking, listing and preservation of shared asset/source bytes when unlinking. No new server test needed for this UI-only integration.
- **Next:** detailed Image Studio progress in Agent Flow; authoritative GPU/VRAM telemetry and resource scheduling; managed file/transfer operations; Git delivery/recovery; remaining studio adapters; final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live ComfyUI or Windows desktop UI runtime acceptance claimed.


## 59. v1.6.178 — measured task resource preflight (2026-12-18)

- **Branch:** `phase-23/measured-resource-preflight`, based on verified main `b974f802643e459ee74b05ff90ff5612c9b33a90` (after PR #15).
- **Implemented:** Added fresh measured RAM preflight and conditional authoritative VRAM checks before task dispatch. RAM headroom uses the greater of 1.5 GB or 12% total-memory reserve. Resource insufficiency blocks before executor invocation; unknown/stale GPU/VRAM remains unknown with warnings. Non-sequential plans fail closed. Execution results include the resource assessment.
- **Tests:** Added deterministic scheduler tests for adequate RAM/unknown VRAM, RAM shortage, known VRAM shortage, stale measurements and non-sequential plans; wired into Ubuntu/Windows CI.
- **Not claimed:** No memory reservation, concurrent queue, live GPU/VRAM provider, live ComfyUI generation or Windows desktop runtime acceptance.
- **Next:** Build an observable Agent Flow event stream for real task stages and Image Studio generation progress. Then connect authoritative GPU/VRAM measurements and implement managed file/transfer safety, Git delivery/recovery and additional studio adapters before the final CUA stage.
- **Validation:** PR-head CI pending. Do not merge until both Ubuntu and Windows checks pass; verify post-merge main CI.


## 60. v1.6.179 — live task progress and Agent Flow foundation (2026-12-18)

- **Branch:** `phase-23/live-task-progress-agent-flow`, based on verified main after PR #16 merge (`a1b901035d6a62258ba7d25597ea6afdf59779b7`).
- **Implemented:** Local `POST /api/jinky/tasks/approve/stream` emits actual task preflight/progress/completion/failure events as SSE. Existing JSON approval route remains. Client disconnect aborts task execution and the active adapter. Jinky creative panel renders a real event timeline and Stop task control.
- **Tests:** Extended task-services HTTP integration coverage with a registered test capability/executor; verifies streamed preflight, executor progress and final output.
- **Not claimed:** No full multi-agent canvas, persistent job queue/recovery, live ComfyUI generation or local Windows UI acceptance.
- **Next:** Complete the multi-node Agent Flow view and durable job lifecycle; then continue remaining direct studio adapters, managed file/transfer operations and Git delivery/recovery before final-stage CUA.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 61. v1.6.180 — live ComfyUI VRAM resource probe (2026-12-18)

- **Branch:** `phase-23/comfyui-vram-resource-probe`, based on verified main after PR #17 merge (`1baecf914b85c28eb822bf692ff7199ebd3ff885`).
- **Implemented:** Added optional capability-specific resource probes. Image Studio reads actual GPU name/total/free VRAM from the existing read-only ComfyUI `/system_stats` adapter during execution preflight. Known insufficient free VRAM blocks dispatch; absent data stays unknown. Host RAM preflight remains in place.
- **Tests:** Verify Image Studio exposes the resource probe and an injected low-VRAM reading blocks before the executor runs. Existing scheduler tests cover unknown/stale and capacity conditions.
- **Not claimed:** No live local ComfyUI/GPU reading, multi-GPU selection, SD WebUI/ACE-Step/Blender probes or concurrent job reservation.
- **Next:** Add engine-specific resource probes for the remaining GPU studios, then persistent resource-aware job lifecycle/queue and further direct adapters.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 62. v1.6.181 — persistent task history (2026-12-18)

- **Branch:** `phase-23/persistent-task-history`, based on verified main after PR #18 merge (`e85182b5da8b93ad919942b601708072bc4644ec`).
- **Implemented:** Approved task execution now creates a UUID record before dispatch; progress and terminal state are persisted. Local list/detail endpoints expose recent job history. Jinky creative panel displays the recent list and refreshes after completion/failure.
- **Storage/data minimisation:** Default `server/storage/jinky-task-jobs` (configurable via `JINKY_TASK_HISTORY_DIR`); max 100 records, 300 events/job; running jobs are not pruned. Stores generic task/capability/node metadata and stage events, not prompt/input payloads, base64 previews or generated bytes.
- **Tests:** Added store tests for concurrent ordered events, completion, local listing and data minimisation; extended HTTP test for SSE completion/history retrieval. CI command added for both platforms.
- **Not claimed:** No background queue, process-restart resumption, stale-running reconciliation or cross-process locking.
- **Next:** Implement stale-job recovery/cancellation reconciliation and multi-node Agent Flow graph presentation; then continue remaining studios and file/Git operations.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 63. v1.6.182 — interrupted task reconciliation (2026-12-18)

- **Branch:** `phase-23/task-history-reconciliation`, based on verified main after PR #19 merge (`eb184adc111bf47f66fd379be1918d2c9c694415`).
- **Implemented:** Persistent task records now include the originating server PID. A record still marked running from a different process is marked failed with `server-restarted` when read; the terminal event says final engine state could not be confirmed and tells the user to inspect the studio before retrying.
- **Safety:** No automatic retry, no process kill, no output deletion and no claim that the external engine was cancelled. Current-process running jobs remain running.
- **Tests:** Added a persisted previous-process fixture and assertions for failed status, error code and recovery event.
- **Not claimed:** No background task continuation, engine restart recovery, multi-process queue lock or resource reservation.
- **Next:** Add engine-specific recovery status where supported; continue the multi-node Agent Flow canvas, remaining studio adapters and managed file/Git workflows.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 64. v1.6.183 — Agent Flow dependency graph canvas (2026-12-18)

- **Branch:** `phase-23/agent-flow-graph-canvas`, based on verified main after PR #20 merge (`76a567888c22055546eedb851428f5ef7685d34e`).
- **Implemented:** Read-only SVG DAG canvas with deterministic left-to-right dependency layers, explicit edges, background pan, zoom/reset and node statuses driven by real SSE events. Integrated into the Image Studio approval preview.
- **Tests:** New pure layout tests cover dependency layers, sibling rows, fan-in edges, empty plans and unknown dependencies; test script added to both-platform CI.
- **Not claimed:** No graph editing/reconnection, multi-node natural-language planner UI, specialist role planner, resource lanes, replay or visual browser/desktop acceptance. Current planner still constructs a single Image Studio node.
- **Next:** Add multi-node plan authoring/approval and specialist role planning; then broaden studio adapters and file/Git workflows.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 65. v1.6.184 — exclusive GPU task leases

- **Branch:** `phase-23/exclusive-gpu-lease`, based on verified main after PR #21 / v1.6.183 mainline (`e39169fec655af823c842e69b2202a68fb4f5dad`).
- **Implemented:** Added `acquireJinkyExclusiveGpuLease` in the existing resource scheduler. Exclusive-GPU task nodes acquire a process-wide FIFO lease before their executor is invoked and release it in `finally`.
- **Cancellation/timeout:** Waiting nodes emit progress, use the existing abort signal to leave the queue, and time out after ten minutes with `resource-unavailable`. CPU/non-exclusive tasks bypass the queue.
- **Tests:** Scheduler FIFO ordering, cancelled waiters, non-GPU independence and task-executor integration.
- **Safety limit:** Process-local coordination only. Multiple PanelForge processes and external GPU consumers are not locked. Existing ComfyUI resource probe and measured host RAM preflight are unchanged.
- **Next:** provider-level GPU reservation/queue status if the engine exposes it; multi-node Agent Flow authoring/specialist roles; remaining studio adapters and managed file/Git workflows.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live GPU generation claimed.


## 66. v1.6.185 — user-authored multi-step Agent Flow

- **Branch:** `phase-23/multi-node-agent-flow-planning`, based on main after PR #23 merge (`0fc64631f002f39be3c22dbb137ccf0faa774007`).
- **Implemented:** Added `createJinkyImageStudioTaskPlan`, a pure bounded builder for one-to-four sequential Image Studio nodes. Every step receives a stable ID and explicit dependency on the preceding node.
- **UI:** Jinky now provides an editable list of individual image prompts, add/remove controls, and a full graph/prompt review before plan-level approval. The Agent Flow canvas displays the real dependency chain and progress.
- **Execution:** Reuses the existing server validation, one-use approval ticket, Image Studio executor, resource/health preflight, cancellation and asset registration. Node results are aggregated in the UI. Job history uses the reviewed plan summary.
- **Tests:** New pure plan-builder tests cover default values, dependency order, prompt trimming and one-to-four/6000-character bounds. Added dedicated Ubuntu/Windows CI step.
- **Limit:** Specialist role proposals, arbitrary graph editing/reconnection and multi-studio task execution are not included. Only registered direct executors can run; unsupported nodes fail closed.
- **Next:** specialist-role proposals as inert validated graph data, then more direct studio executors with independent approvals/tests; graph editing; managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop runtime acceptance claimed.


## 67. v1.6.186 — approved, version-backed workspace editing

- **Branch:** `phase-23/approved-workspace-editing`, based on main after PR #24 merge (`4116101b8ef6dda14853d4fef861c62ac11adc5a`).
- **Implemented:** Added `workspace.update` to the explicit project-tool allowlist. It requires a relative managed text path, replacement text under 128 KB and the SHA-256 returned by the current file preview.
- **Approval:** Update preparation stores a one-use project-bound ticket. Direct `tools/run` writes remain forbidden. User approval is required before execution.
- **Versioning:** Existing text is copied into `history/workspace-versions/<uuid>.json` with the prior SHA-256 before a staged file is atomically renamed into place. Stale hashes reject without overwriting. Same-file writes are serialized within the server process.
- **UI:** Workspace Browser now offers an Edit with backup action and a confirmation showing the path, size and current hash. Truncated large-file previews are not editable.
- **Archive:** Project backup/restore validates version-record identity/content/hash and remaps the project ID on restore.
- **Safety:** Sensitive credential/key names are hidden from listing and blocked for read/create/update. No deletion, move, rename, shell or transfer was introduced.
- **Tests:** Workspace version backup, stale-hash, cancellation, tool-runner dispatch, explicit approval API, sensitive path exclusion and backup/restore.
- **Next:** approved copy/move/rename and quarantine delete, then folder grants and upload/download; Git delivery/recovery; final CUA stage.
- **Validation:** hosted Ubuntu/Windows CI pending; no Windows UI runtime acceptance claimed.


## 68. v1.6.187 — approved no-overwrite workspace copy

- **Branch:** `phase-23/approved-workspace-copy`, based on main after PR #25 merge (`decfe5abfa719dc6f17b5d8f5d4aa5d33f541a1c`).
- **Implemented:** Added `workspace.copy` to the explicit project-tool allowlist. It accepts source path, destination path and the source preview SHA-256. The server verifies the hash during preparation and again when executing the one-use approval.
- **Semantics:** Source remains unchanged. Destination parent must exist. Destination is opened with exclusive create-only semantics; existing content is never overwritten or removed. Partial cleanup only applies after this operation created the file.
- **UI:** Workspace Browser offers a copy destination field and explicit confirmation with source/destination/size/hash.
- **Safety:** Text files only, allowlisted extensions, 128 KB, sensitive credential/key exclusions, realpath/symlink containment, no automatic retries.
- **Tests:** Copy function, stale source, same path, existing destination, tool runner and API approval.
- **Next:** move/rename with recoverable source version, quarantine delete/restore, folder grants and transfer capabilities.
- **Validation:** hosted Ubuntu/Windows CI pending; no Windows desktop runtime acceptance claimed.


## 69. v1.6.188 — approved managed workspace move and rename

- **Branch:** \`phase-23/approved-workspace-move-rename\`, based on main after PR #26 merge (\`cd3bb7b9eba913f1670b80fbb6706dfb21ec8f8b\`).
- **Implemented:** Added \`workspace.move\` and \`workspace.rename\` to the project-tool allowlist and the Workspace Browser.
- **Approval:** Both actions require a local-only, project-bound, one-use ticket. The request includes source path, destination path and the current preview SHA-256. Preparation checks the source preview; execution checks again.
- **Semantics:** Move may target another existing folder. Rename must remain in the current folder. Destination creation is exclusive and never overwrites. Source inode/content are rechecked before unlink; if verification fails, original source is retained.
- **Limits:** Allowlisted regular text files under 128 KB, same managed project workspace, existing destination parent, no symlinks/directories/sensitive paths/hidden/parent/absolute paths.
- **PR history:** PR #9 was superseded by merged #10; #22 was intentionally superseded by later resource scheduler work; #26 merged approved copy; duplicate draft #27 was closed before merge and replaced by this branch.
- **Next:** quarantine delete/restore with explicit approval, retention and durable recovery. No permanent or recursive delete.
- **Validation:** Hosted Ubuntu/Windows PR CI pending.


## 70. v1.6.189 — approved reversible workspace quarantine and restore

- **Delivery:** Merged to main via PR #30 as `fb28ae94794155bf0661b05504ab8500285cc4d2`; branch `phase-23/workspace-quarantine-restore-mainline` was based on main after PR #28 merged as `fa05b7e9dace1e938c18bfa7728cb9f14ccf8762`.
- **Implemented:** Added \`workspace.quarantine.list\`, \`workspace.quarantine\` and \`workspace.restore\`; Workspace Browser now lists recoverable records and exposes explicit quarantine/restore confirmations.
- **Approval:** Quarantine and restore require separate local-only, project-bound, one-use approval tickets. Direct run remains read-only except for listing quarantine metadata.
- **Durable record:** UTF-8 contents plus record UUID, project UUID, original relative path, timestamp, mode, size and SHA-256 are stored in \`history/workspace-quarantine\` before the source is unlinked.
- **Restore:** Revalidates project/schema/hash; requires the original parent folder to exist; creates the original file exclusively; never overwrites; removes metadata only after content verification.
- **Bounds:** Regular allowlisted UTF-8 text files under 128 KB; max 500 records per project. No permanent/recursive/directory deletion.
- **Portable backup:** Archive validation includes quarantine record path, project identity, mode, size and SHA-256. Import remaps the project ID before persisting records.
- **PR history:** PR #26 delivered workspace copy; #27 was a duplicate draft closed before merge; PR #28 delivered move/rename; PR #29 was a stacked duplicate closed after #28 merged; PR #30 delivered quarantine/restore and is merged to main.
- **Next:** Explicitly granted folder creation, then bounded import/export; keep external transfer and shell access excluded until separately designed and approved.
- **Validation:** Hosted Ubuntu and Windows CI passed on run 50235806858; no separate interactive Windows desktop runtime acceptance is claimed.

 
## 71. v1.6.190 — approved managed workspace folder creation

- **Delivery:** Merged to main via PR #31 as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`; feature branch `phase-23/approved-workspace-folder-creation` was created from main at `59d6044406376397f57d8c2e9ad38c8848c9819e` (PR head `4b960dfdc7e8652e16a0f42462dee40b33cdc417`).
- **Implemented:** Added `workspace.mkdir` to create exactly one new managed workspace folder. The parent must already exist; no recursive creation; existing folders are not reused.
- **Approval:** Folder creation is local-only, project-bound and one-use approval-gated. Direct `tools/run` execution remains denied for writes.
- **Path safety:** Relative paths only; hidden, parent, absolute, sensitive, reserved build/cache, Windows device names and trailing-dot/space segments are rejected. Parent containment rejects symlinks and escape from the managed workspace.
- **Discovery:** `workspace.list` returns folders plus files with a combined 500-entry/five-level bound; Workspace Browser displays empty folders and exposes a clear create-folder explanation and confirmation.
- **Portable backups:** Added optional validated `folders` metadata to the project ZIP manifest. Empty workspace folders survive backup/restore; earlier schema-version-1 archives without this field remain compatible. Import validates folder paths, collisions and bounds.
- **Tests added:** Folder primitive/listing, reserved-path validation, runner dispatch, direct-write denial, local one-use API approval and replay rejection, plus empty-folder archive round trip.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, and the four relevant Jinky workspace/project test files.
- **Exact archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.190.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.190.md`; indexed in the archive README.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). No separate interactive Windows desktop runtime acceptance is claimed.
- **Next:** Bounded workspace file import/export with strict formats, size limits, checksums and explicit approval. External network transfer and shell access remain excluded pending separate design.

 
## 72. v1.6.191 — approved bounded workspace text import and export

- **Delivery:** Merged to main via PR #32 as `0482e417dcb49af5019469f6d6cc85765cc842b9`; feature branch `phase-23/approved-workspace-text-import-export` was created from main at `38ea5e82c5bd936841f267b74c88dbacd3d6f55d` (PR head `3747083eed8cc690f65ed8510ba4ab9cbea7bef9`).
- **Implemented:** Added `workspace.import` for user-selected local UTF-8 text files up to 128 KB and `workspace.export` for user-initiated local downloads of bounded text files.
- **Import approval:** Import requires a local-only, project-bound, one-use approval. The summary contains destination path, exact byte size and SHA-256. Destination must be a validated relative workspace path with an existing parent; creation is exclusive and never overwrites.
- **Export integrity:** Export is read-only and local-only. Server requires the preview SHA-256 to match the current bytes; browser independently verifies the digest before downloading.
- **Boundaries:** Allowlisted text extensions only; reject invalid UTF-8, oversized files, hidden/sensitive/parent/absolute paths, Windows device names, trailing-dot/space segments and symlinks. Browser file picker/download only; no external transfer service, arbitrary local path access, binary/media import, shell or executable code.
- **Tests added:** Runner schema/size/UTF-8 checks, create-only import, exact export content/hash, direct import denial, local export route and one-use approval/replay rejection.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`.
- **Exact archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.191.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.191.md`; index update pending in the archive README.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). No separate interactive Windows desktop runtime acceptance is claimed.
- **Next:** Design bounded Git delivery/recovery around reviewable diffs and explicit per-operation approval. Keep push, merge, branch deletion and remote mutation gated; no model-generated shell or arbitrary command execution.


## 73. v1.6.192 — Jinky local Git repository binding and read-only preflight

- **User instruction:** The user asked to continue building PanelForge. The repository's latest approved next action was Phase 23 Git delivery G1; this increment implements only G1.
- **Verified baseline:** `main` was `bf6c3b5e897595034075fc9d9be8e132900b8965` (2026-12-18, Phase 23 Git delivery/recovery plan). Working branch: `phase-23/jinky-git-readonly-preflight`. Source hardening and documentation head before archive refresh: `c111ac60fbcea2c848a8a5516a839dd881be8f5c`.
- **Implemented in source:** Separate project-bound local Git binding registry; local-only bind/read/preflight/unlink endpoints; fixed-executable, fixed-argument `execFile` Git inspection; bounded command time/output/concurrency and client-disconnect cancellation; disabled terminal prompts and global/system Git config; redacted remote URLs; path allowlist and sensitive/application-folder exclusions; no-overwrite repository file semantics because G1 does not write to the repository.
- **UI:** Added Local Git repository panel to Project Workspace. It reports branch/HEAD, remote/upstream, local change counts, ahead/behind when locally available, shallow state and merge/rebase/cherry-pick state. Protection/remote permission are explicitly Unknown. Actions are recorded in project history and the panel Live Action Feed supports Clear and Collapse/Expand.
- **Exact paths:** `.env.example`, `.gitignore`, `.github/workflows/panelforge-validation.yml`, `package.json`, `server.ts`, `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-git-repository-services.test.ts`, `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, this handover and v1.6.192 archives/index.
- **Safety boundary:** No fetch, checkout, stash, stage, commit, push, PR, merge, reset, clean, branch deletion, hooks, shell or model-generated commands. GitHub research remains separate and read-only. G2–G4 remain unimplemented.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** Ubuntu TypeScript, full test suite (including G1) and production build passed. Windows TypeScript passed; the G1 bind test initially returned HTTP 400 on Windows because the global Git config null-device path differed; the runner now uses the Windows `NUL` device, and a test diagnostic now runs the same Git environment from the canonical repository path to isolate any remaining Windows-specific failure. No local lint/build or Git service test was run in this workspace. Actual Windows desktop runtime acceptance remains outstanding.
- **Next action:** Finish exact-source archives/index, open a PR against `main`, monitor both Ubuntu and Windows CI, fix any failures within G1 scope, and merge only after required checks pass. Then request/perform the documented actual-Windows acceptance of Git executable discovery, user-selected folder binding and redaction before treating G1 as fully accepted. Only after G1 acceptance should G2 diff review/staging be considered.


## v1.6.193 — G1 follow-up checkpoint (2026-12-18)

- **Repository/branch:** Whippet-UK/PanelForge, feature branch phase-23/jinky-git-readonly-preflight, PR #35. Base main at the approved G1 checkpoint bf6c3b5e897595034075fc9d9be8e132900b8965.
- **Starting evidence:** PR #35 implemented G1 repository binding and read-only preflight. Its hosted Ubuntu and Windows CI run 50254367595 passed TypeScript, the dedicated Git preflight test, configured regression suites and production build before this follow-up.
- **Review finding 1:** The first Git panel feed did not fully meet AGENTS.md's project-wide Live Action Feed contract. Updated JinkyGitRepositoryPanel.tsx to append chronological entries and show real active stage, elapsed time measured from request start, severity, expandable details, Clear and Collapse/Expand.
- **Review finding 2:** An unrecognised Git remote transport could fall through to raw-string display. Updated redactRemote to allowlist HTTP(S), SSH and Git schemes and use a generic redacted label for unsupported/malformed values. Added a custom-transport token-query regression test.
- **Files changed in this follow-up:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-repository-services.test.ts, roadmap, changelog, issue register, delivery log, this handover, and exact-source archives/index.
- **Scope:** G1 only; local-only and read-only. G2 diff preparation, G3 remote delivery and G4 recovery remain unimplemented. No new dependencies, models, downloads, binaries or cross-project transfers. Gina_AI and local model files untouched.
- **Validation:** Follow-up PR CI is pending; prior passing run does not validate these later commits. No local lint/build or actual Windows desktop runtime acceptance performed. Actual Windows acceptance remains required before G1 is treated as fully accepted.
- **Concurrent PR:** PR #34 is a competing G1 implementation with a much broader 357-commit/46-file diff containing unrelated CUA and expanded Git delivery code beyond the approved G1 boundary. PR #35 is the intended narrow G1 delivery. Do not merge PR #34; close it as superseded after verifying PR #35 remains intact.
- **Next action:** Check PR #35's latest Ubuntu/Windows CI, review the updated source and test, close PR #34 as superseded, then merge PR #35 only when required checks and project delivery gates are satisfied. Keep actual Windows runtime acceptance visible as outstanding. Begin G2 only after G1 acceptance.

### v1.6.193 delivery housekeeping
- Closed PR #34 as superseded after confirming its 357-commit/46-file diff included unrelated CUA and Git mutation features beyond the approved G1 boundary.
- PR #35 is now the sole open G1 delivery. The previous follow-up CI run 50255784882 was cancelled when the branch was updated; no passing CI claim is made for the latest head `1f41644eb40b6ab54c356560f3bc82bcec6162d8`.
- **Next:** Obtain a fresh passing Ubuntu/Windows CI run for the latest PR head, then continue through the documented actual-Windows acceptance gate.

- **Privacy hardening:** Removed the absolute repository path from the persisted git.repository.linked project-history event. Portable project backups now retain only repository name, opaque identity, selected remote name and read-only status; the actual path remains in the local-only binding registry/UI.


## Current G1 delivery state — 2026-12-18

- PR #34 is closed as superseded; PR #35 is the sole open G1 pull request.
- Latest PR #35 head: 28c40fbe31c23d5f87b0f1c3d9803896b4983b90. The earlier run 50255784882 was cancelled after subsequent branch updates; no CI run is associated with the latest head, so do not merge or claim validation yet.
- G1 follow-up now includes chronological timed activity feed, fail-closed remote URL redaction (including scp-style hostnames) and removal of absolute local paths from portable project-history events.
- The exact v1.6.193 code and documentation archives include the latest source/docs. Fresh Ubuntu/Windows CI and actual Windows desktop acceptance remain outstanding.

## Current verified delivery state — v1.6.194 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`, branch `main`, G1 merge commit `453e86671df922c56601b46ffd930e1a35abaad9`.
- **Merged work:** PR #35 (`Phase 23 G1: safe local Git repository preflight`) is merged. PR head tested: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- **CI:** GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), run #903, was triggered for PR #35's exact head and completed successfully. Both Ubuntu and Windows jobs passed TypeScript validation, dedicated Jinky local Git preflight tests, configured regression suites and production build.
- **Superseded historical notes:** Earlier v1.6.193 entries above correctly describe the state at that time; their references to pending PR CI/open PR #35 are historical and are superseded by this v1.6.194 checkpoint.
- **Current G1 boundary:** Local repository binding and read-only preflight only. No fetch, checkout, stash, stage, commit, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution.
- **Outstanding:** Actual interactive Windows desktop runtime acceptance has not been performed. Verify the configured/installed Git executable, user-selected allowed repository folder binding, safe read-only preflight, remote credential redaction, path privacy and Live Action Feed in the running Windows desktop app. Record actual observed results; do not infer them from CI.
- **Next action:** Complete and record Windows desktop G1 acceptance. Only then begin G2 bounded reviewable diff preparation and explicit approval-controlled staging. G3 remote delivery and G4 recovery remain deferred.
- **Dependencies/models/downloads/transfers:** None added; Gina_AI and local model files untouched.
- **Documentation checkpoint branch:** `docs/phase23-g1-merge-handover` (documentation-only). Exact documentation snapshots are indexed in `docs/retrospective/code-archives/README.md` and stored in `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md`.

## Current verified delivery state — v1.6.195 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; G1 merge commit on `main`: `453e86671df922c56601b46ffd930e1a35abaad9`.
- **G1 merged work:** PR #35 is merged. Exact tested PR head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed hosted Ubuntu and Windows CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), including TypeScript, dedicated G1 preflight tests, configured regression suites and production build.
- **User sequencing decision:** All hands-on desktop/runtime testing, including G1's Windows acceptance, is deferred until the entire PanelForge roadmap build is complete. Do not ask the user to test interim increments; do not treat the missing desktop test as a blocker to approved development. Do not mark runtime acceptance as passed.
- **Documentation correction PR:** PR #36 updates the G1 merge evidence and this sequencing decision. Its original head `2fc93f78c4df270ffd760f439be659fdd7572506` passed Ubuntu/Windows CI run [50258148144](https://github.com/Whippet-UK/PanelForge/actions/runs/50258148144); this v1.6.195 amendment needs fresh CI.
- **Current G1 boundary:** Local repository binding and read-only preflight only. No fetch, checkout, stash, stage, commit, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution.
- **Next implementation:** Begin G2 bounded diff preview/review and explicit one-use approval-controlled staging/commit preparation. Keep G3 remote delivery and G4 recovery separate; never smuggle remote writes or destructive operations into G2.
- **Final acceptance:** After the complete roadmap build, run the consolidated desktop acceptance against the completed workflows, including G1 Windows Git executable discovery, allowed-root repository binding, read-only preflight, credential/path redaction and Live Action Feed.
- **Automated quality gates remain active:** TypeScript, relevant tests, production build and Ubuntu/Windows hosted CI for each relevant change. Desktop deferral does not waive them.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.
- **Exact documentation snapshots:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md`.

## Current implementation checkpoint — v1.6.196 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; base main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9` and documentation sequencing decision merge `f02255845904e61a0bbe728b2fd4416937e378e3`.
- **Current branch:** `phase-23/jinky-git-diff-preview`.
- **G1:** PR #35 merged and exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu/Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650). Desktop acceptance is deferred by user until the complete roadmap build.
- **User sequencing decision:** No interim desktop/runtime testing. Complete the roadmap first, then run consolidated acceptance. This does not waive automated tests or Ubuntu/Windows hosted CI.
- **G2A implementation:** Added local-only changed-file candidates and bounded read-only diff preview. Users explicitly select both tracked and untracked text changes for preview. Hidden/secret/credential paths and likely secret-bearing content, binary, symlink, unsupported/non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB/file, 256 KB total, 128 KB per untracked source. Two-minute preview record binds repository/binding identity, HEAD, index/worktree fingerprints and selected untracked content hashes; state is rechecked after generation. Repositories with configured clean/smudge/process filters are rejected before status/diff inspection.
- **Files changed in G2A:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-diff-preview.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, plus versioned project records and exact archive.
- **Safety:** G2A is read-only. No `git add`, commit, fetch, push, PR, merge, reset, clean, branch deletion, shell or arbitrary command was added.
- **Validation:** Dedicated tests and workflow step added. Two successive CI TypeScript failures were diagnosed and fixed (request-validation syntax and an apostrophe in an error string); current-head Ubuntu/Windows CI must still pass. No local tests/build performed.
- **Next action:** Review G2A CI; fix any failures within scope. After passing, merge the G2A increment. Then implement G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. Keep G3 remote delivery and G4 recovery separately scoped.
- **Final acceptance:** Consolidated desktop/runtime checks for all roadmap workflows after complete roadmap build.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.

## Current implementation checkpoint — v1.6.196 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; base main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9` and documentation sequencing decision merge `f02255845904e61a0bbe728b2fd4416937e378e3`.
- **Current branch:** `phase-23/jinky-git-diff-preview`.
- **G1:** PR #35 merged and exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu/Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650). Desktop acceptance is deferred by user until the complete roadmap build.
- **User sequencing decision:** No interim desktop/runtime testing. Complete the roadmap first, then run consolidated acceptance. This does not waive automated tests or Ubuntu/Windows hosted CI.
- **G2A implementation:** Added local-only changed-file candidates and bounded read-only diff preview. Tracked text changes are previewed; untracked text requires explicit selection. Hidden/secret/credential, binary, symlink, unsupported/non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB/file, 256 KB total, 128 KB per untracked source. Two-minute preview record binds repository/binding identity, HEAD, index/worktree fingerprints and selected untracked content hashes; state is rechecked after generation.
- **Files changed in G2A:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-diff-preview.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, plus v1.6.196 project records and exact archives.
- **Safety:** G2A is read-only. No `git add`, commit, fetch, push, PR, merge, reset, clean, branch deletion, shell or arbitrary command was added.
- **Validation:** Dedicated tests and workflow step added. Two TypeScript CI syntax failures and an API_TOKEN detection gap were corrected. A Windows test then exposed an assertion mismatch with Git's compact untracked-directory status (`?? docs/`); the assertion is corrected. The exact current head must pass both Ubuntu and Windows CI. No local tests/build performed.
- **Next action:** Review G2A CI; fix any failures within scope. After passing, merge the G2A increment. Then implement G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. Keep G3 remote delivery and G4 recovery separately scoped.
- **Final acceptance:** Consolidated desktop/runtime checks for all roadmap workflows after complete roadmap build.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.

## Current implementation checkpoint — v1.6.197 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9`, desktop-testing deferral `f02255845904e61a0bbe728b2fd4416937e378e3`, and G2A merge `35094c22b143062a813ce614ffff28160d5b765c`.
- **Current branch:** `phase-23/jinky-git-stage-approval`.
- **G2A merged and validated:** PR #37 merged as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows hosted CI run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, all configured tests and production build.
- **G2B implementation:** One-use, project/repository/binding-bound staging approval. User explicitly selects the previewed paths, reviews a one-line commit subject, receives a pending approval ticket, then separately approves or declines. Ticket expires no later than the two-minute diff preview and binds HEAD, index/worktree fingerprints, exact selected paths and file snapshots.
- **Mutation boundary:** Only approved literal pathspecs are passed to `git add --`. No stage-all, commit, amend, fetch, push, PR, merge, reset, clean, branch deletion, hooks, shell or arbitrary command. A 10-minute in-memory commit-preparation draft is returned with `commitCreated: false`.
- **Staging bounds:** Selected tracked files max 5 MB each; total selected staging payload max 20 MB; selected untracked text retains 128 KB cap. External clean/smudge/process filters are rejected.
- **Validation:** Dedicated G2B test suite and Ubuntu/Windows workflow step added. The first CI run passed TypeScript but exposed a test-helper response-body double-read; corrected with a conditional status helper. The exact latest head requires fresh Ubuntu/Windows CI. No local tests/build or desktop runtime test performed.
- **Next action:** Complete CI validation, fix findings, merge G2B. Then implement G3 remote delivery separately, followed by G4 recovery.
- **User sequencing decision:** No interim desktop/runtime tests. Run consolidated desktop acceptance after the complete roadmap build; continue mandatory automated tests and Ubuntu/Windows CI throughout.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.



## Current implementation checkpoint — v1.6.198 (2026-12-18)

- **Verified main head:** `13f353820c0a6f8824e9e2548cd50292ad9c1d3e` — PR #38 G2B squash merge.
- **G2B merged:** PR #38, [Phase 23 G2B: one-use Git staging approval](https://github.com/Whippet-UK/PanelForge/pull/38), merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Exact tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`; Ubuntu and Windows hosted CI run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed TypeScript validation, all configured tests (including G2B staging approval) and production build.
- **Test correction:** Initial CI exposed two test assertions that consumed an HTTP response body as an assertion message and then parsed it again. Both assertions now check status without consuming the body before JSON parsing. The corrected exact head passed both platforms.
- **G2B capability:** Explicit two-step one-use approval stages only the selected literal paths from a current bounded preview. Approval binds project/repository/binding, preview, HEAD, index/worktree fingerprints, selected file snapshots and reviewed one-line commit subject. Ticket expiry is bounded by the two-minute preview. Staging is limited to 5 MB per tracked file and 20 MB total; selected untracked files retain the 128 KB cap.
- **Commit boundary:** A 10-minute in-memory commit-preparation draft records the reviewed message and staged paths. `commitCreated: false`; no commit, amend or remote action is performed.
- **Current next phase:** Begin G3 remote delivery design/implementation from the approved Phase 23 plan. Keep safe-fast-forward/default-branch rules, delivery-branch/PR fallback, remote identity and policy checks, bounded retry, required-check monitoring and merge verification separate and explicit. G4 recovery remains a later distinct stage.
- **Desktop acceptance:** Per user decision, all hands-on desktop/runtime testing remains deferred until the complete PanelForge roadmap build. It is not an interim blocker and has not been marked passed.
- **Dependencies/models/downloads/transfers:** None added; Gina_AI and local model files untouched.


## Current implementation checkpoint — v1.6.199 (2026-12-18)

- **G1/G2 complete:** G1, G2A and G2B are merged to main and hosted-CI validated. G2B merge is PR #38 commit `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`; exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu/Windows run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556).
- **Current branch:** `phase-23/jinky-git-remote-preflight`.
- **G3A implementation:** Adds a separate read-only remote preflight for public GitHub repositories. Supports standard GitHub HTTPS, SSH and SCP-style remote identities; normalizes them to canonical HTTPS and rejects embedded credentials, query/hash, unsupported hosts/transports and non-standard repository paths.
- **Transport safeguards:** Anonymous HTTPS only; explicitly disables Git credential helpers, disallows non-HTTPS protocols, enforces TLS verification, disables redirects, and rejects local URL rewrite, HTTP extraheader/proxy/cookie/client-certificate and included-config settings before remote inspection. Uses bounded `git ls-remote --symref --exit-code` only; no fetch or local/remote write.
- **Result:** Reports canonical owner/repository, remote symbolic default branch and HEAD SHA, local HEAD match and local cleanliness. Branch protection and write permission remain Unknown; every write capability remains false.
- **Not implemented:** Private remote authentication, push, delivery branch creation, PR creation, required-check monitoring, merge or branch cleanup. G3B must first establish an explicit secure credential model and authenticated permission/protection inspection. No embedded token or existing credential-helper path is used.
- **Next:** Validate G3A on Ubuntu and Windows, then proceed to the G3B credential/permission design without enabling writes until policy and approval gates are demonstrably enforceable.
- **Desktop acceptance:** Still deferred until complete roadmap build. No desktop runtime test has been performed.


## Current implementation checkpoint — v1.6.200 (2026-12-18)

- **Main:** G3A merged as PR #40, commit `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Exact tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`; Ubuntu and Windows hosted CI run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed TypeScript, all configured tests including the G3A remote-preflight cases, and production build.
- **G3A capability:** Read-only anonymous public GitHub remote verification. Standard GitHub HTTPS/SSH/SCP identities normalize to canonical HTTPS. Reports owner/repository, symbolic default branch, remote HEAD SHA and local HEAD match.
- **Transport safety:** Credential helpers disabled; only HTTPS allowed; TLS verification forced; redirects disabled. Reject embedded credentials, query/hash, unsupported hosts, unsafe local URL rewrite/HTTP auth/proxy/cookie/certificate/include configuration.
- **No write capability:** Branch protection and remote write permission remain Unknown. No fetch, push, delivery branch, PR, merge or branch deletion. Private remotes are not authenticated.
- **Next:** G3B must establish a short-lived, non-logged credential flow and authenticated permission/protection inspection before any remote write. Do not enable writes while either state is Unknown.
- **Desktop acceptance:** Remains deferred until the complete roadmap build.

## Current implementation checkpoint — v1.6.201 (2026-12-18)

- **Repository:** Whippet-UK/PanelForge; working branch `phase-23/jinky-git-authenticated-preflight`.
- **Verified base:** `main` at `1f2d89cbf2495e0c3a6e8a79ef1a12d5cb6491a7`, after G3A PR #40 merge and documentation closeout.
- **Current branch commits:** Initial G3B-1 source/test implementation `0fbab6d2062ac11c352ebeb610c7e5c7980c2ff8`; fail-closed policy correction `a711c88cac9b268449460f8b1c9968d33788a25e`; authenticated private-repository API support `59335925ac77beb98bcb04568e3aaebf18386e3b`; token-scope precision `ed783f65694cf3bc48c504997e316a41ea322c47`; final test-fixture correction `69fdb833a4a6362e4acb22a22f419bce2745e667`.
- **Inspected:** AI_START_HERE.md, AGENTS.md, work-session handover, roadmap, changelog, issue register, Phase 23 plan, feature catalogue, phase delivery log, source layout, current Git service/panel/tests/workflow, repository metadata and recent commits.
- **Implemented in source:** Local-only fine-grained PAT authentication; token held only in server memory for 10 minutes, auto-deleted, explicitly revocable and cleared on unlink. Authenticated repository identity/default branch/branch SHA/account push permission checks; branch protection and active ruleset reads. Unknown/denied/404 policy fails closed. No-store response headers; no token echo or persistence.
- **Private repository support:** G3B-1 reads the default-branch SHA through authenticated GitHub REST and does not require anonymous G3A `git ls-remote`; public and private GitHub remotes are supported.
- **UI:** Password token input, minimum permission guidance, token input cleared immediately on submit, authenticated policy result and explicit clear-session control.
- **Tests added:** Mock GitHub API tests for authenticated headers, no token echo, repo identity, push permission, policy fail-closed, session revoke, local-only boundary and unchanged local worktree.
- **Not implemented:** No commit, delivery branch, push, PR, merge or branch deletion. All write capability flags remain false. Pull Requests write permission cannot be proven without a mutation and remains a prerequisite for later PR creation.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, the Phase 23 plan, roadmap, changelog, issue register, phase delivery log, feature catalogue, this handover, archive index and v1.6.201 exact source/documentation archives.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** Hosted Ubuntu/Windows CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256) passed TypeScript, all configured test suites (including G3B-1 authenticated preflight) and production build on the exact current head. No local lint/test/build or desktop runtime acceptance performed. Desktop testing remains deferred until the complete roadmap build.
- **Pull request:** [PR #42](https://github.com/Whippet-UK/PanelForge/pull/42) is open against `main`; exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu/Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256).
- **Next action:** Complete review and merge PR #42 after required checks remain green. Then continue G3B-2 with separate one-use delivery approval for safe branch push and PR creation; do not merge feature PRs remotely as part of G3B-2.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

## Current implementation checkpoint — v1.6.202 (2026-12-18)

- **Main:** G3B-1 merged in PR #42 as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured test suites and production build.
- **G3B-1 delivered:** Local-only fine-grained PAT input; server-memory-only, project/repository-bound session with 10-minute TTL, automatic expiry, explicit revoke and unlink cleanup; authenticated repository identity/default-branch/branch SHA/account push role checks; branch protection and active ruleset reads; public/private GitHub remote support; fail-closed unknown/404 policy; UI and tests.
- **Credential limits:** Token is not persisted or returned. Metadata, Contents read and Administration read paths are verified. Account push permission is a repository role, not proof of token Contents write; token Contents write and Pull requests write remain unverified.
- **No remote writes:** Commit, delivery branch, push, PR, merge and branch deletion remain disabled.
- **Next:** G3B-2 safe delivery branch push and PR creation under separate one-use approval. Merge and branch cleanup remain separate later gates. Desktop acceptance remains deferred until complete roadmap build.

## Current implementation checkpoint — v1.6.203 (2026-12-18; G3B-2 implementation pending validation)

- **Verified main base:** `main` at `316bd16b0af937378909c0f5b45156e177f82dce` (G3B-1 and documentation closeout merged).
- **Working branch:** `phase-23/jinky-git-delivery-branch-pr`.
- **Scope:** G3B-2 one-use approved delivery branch and PR creation only. Source/UI/tests are being prepared; no PR has been opened or merged yet.
- **Design:** Require local named default branch HEAD to equal authenticated remote default-branch SHA. Bind a two-minute one-use approval to project, repository binding, auth session, commit preparation, HEAD, index/worktree fingerprints, exact staged paths, commit subject, generated branch and base. Revalidate immediately before writes.
- **Remote operation:** Create GitHub Git Data blobs/tree/commit from exact staged index content, create `panelforge/delivery/...` ref and open PR against default branch. Local HEAD is not changed; default branch is never updated.
- **Safety:** Exact staged paths only; no extra staged content; UTF-8 text only; 5 MB/file, 20 MB total; symlinks/submodules/special modes/binaries/secrets excluded. Active rules matching the delivery branch fail closed. Contents write and Pull requests write are tested only by the approved API operations. No blind retry; if branch is created but PR is not confirmed, retain branch and show compare URL. No merge or branch deletion.
- **Concurrency/lifecycle:** Per-repository mutation lock; rebind, unlink and token revocation invalidate pending delivery approvals. Token remains server-memory-only and is never returned.
- **Tests added:** Successful remote branch/PR creation, exact staged index, approval replay rejection, stale worktree rejection, Contents write denial, PR write denial/partial delivery and non-local route rejection.
- **Validation:** Hosted Ubuntu/Windows CI and PR review pending. No local tests/build or desktop runtime acceptance performed. Desktop acceptance remains deferred until the complete roadmap build.
- **No dependencies/models/downloads/transfers:** None added or changed.
- **Exact next action:** Commit source/UI/tests and these records on this branch, open a PR, run/monitor Ubuntu and Windows CI, fix failures within G3B-2 scope, then merge only after checks pass. G4 remains later and separate.

## Current implementation checkpoint — v1.6.203 (2026-12-18; G3B-2 merged)

- **Main:** PR #44 merged as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Exact tested PR head:** `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e`; Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394) passed TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) pending.
- **G3B-2 delivered:** Local-only one-use two-minute approval, session/project/repository/preparation binding, exact local HEAD/index/worktree checks, staged content hash verification, GitHub Git Data commit creation, dedicated delivery branch, PR creation and partial outcome reporting.
- **Important precondition:** Local named default branch HEAD must equal authenticated remote default-branch SHA. Diverged/local-only commits are rejected. The app does not create a local commit or update the default branch.
- **Safety:** Exact approved staged paths/content only; extra staged paths, stale hashes, unsupported modes, binaries/secrets and active delivery-branch rules fail closed. No blind ref/PR retry; retain branch if PR creation is unconfirmed. No in-product default-branch push, merge or branch deletion.
- **Next G3 work:** Safe policy-checked fast-forward delivery; required-check/review-aware PR merge with resulting SHA verification; branch cleanup only under separate approval. G4 recovery remains unimplemented.
- **Desktop acceptance:** Still deferred until complete roadmap build. No local test/build or desktop runtime acceptance performed in this session.


## Current implementation checkpoint — v1.6.204 (2026-12-18; G3C PR inspection in progress)

- Verified main base: be9731bf462eb291dacbeb4c39c758b3c40e0c97.
- Implementation PR: #46 (merged).
- Exact tested PR head: cbc722b7a685938a813d0794b45f16c095be7524.
- Merge commit / current main at G3C closeout: e7690193d69a243d1406c8b22211f4eaf9507f1c.
- Scope: G3C read-only inspection of the exact delivery PR created by the active authenticated session.
- Implemented: In-memory PR reference bound to project, repository, auth session, generated delivery branch, default branch and exact head SHA; lifecycle cleanup on auth expiry/revoke, re-authentication and unlink; local-only PR inspection route; PR identity validation; branch protection/ruleset reads; required status-context extraction; check-run and legacy status inspection; latest submitted review state per reviewer; capped/sanitised output; panel display and project history event.
- Safety: GET-only GitHub API calls. No merge, default-branch push, branch deletion or review-thread resolution. Merge and cleanup capabilities remain false. A later merge gate must independently revalidate all state and obtain a separate one-use approval.
- Tests added: Successful PR inspection with required checks (success/pending), review aggregation (including a later changes-requested review), exact PR head binding, GET-only API assertions and local-only route enforcement.
- Dependencies/models/downloads/transfers: None changed.
- Merged: PR #46 as e7690193d69a243d1406c8b22211f4eaf9507f1c. Exact tested head cbc722b7a685938a813d0794b45f16c095be7524 passed Ubuntu/Windows run [50399936121](https://github.com/Whippet-UK/PanelForge/actions/runs/50399936121); post-merge main run [50400661327](https://github.com/Whippet-UK/PanelForge/actions/runs/50400661327) passed both platforms.
- No local test/build or desktop runtime acceptance performed. Desktop acceptance remains deferred until the complete roadmap build.
- Next action: Implement the separately approved PR merge gate. Default-branch fast-forward delivery and branch cleanup remain distinct gates. G4 recovery remains unimplemented.
- Housekeeping note: The available GitHub connector has no branch-deletion action, so the merged implementation branch was retained; no remote branch deletion was attempted.


## Current implementation checkpoint — v1.6.205 (2026-12-18; G3D hosted validation passed; PR merge pending)

- **Verified starting main:** `72af3475a96872a5b539e755607b07609958a878` (G3C PR #46 closeout; hosted Ubuntu/Windows post-merge CI run `50400661327` passed).
- **Working branch:** `phase-23/jinky-git-pr-merge-gate`. **Implementation PR:** [#48](https://github.com/Whippet-UK/PanelForge/pull/48) (open; hosted Ubuntu/Windows CI passed).
- **Scope:** G3D approval-gated merge of the exact delivery PR associated with the active authenticated session. Default-branch fast-forward delivery, branch cleanup and G4 recovery remain separate/unimplemented.
- **Implemented source:** Local-only merge eligibility assessment; repository/PR/base/head/method binding; checks, reviews, stale-review policy and required review-thread resolution; fail-closed active ruleset handling; two-minute one-use approval; complete revalidation and fingerprint comparison before one SHA-pinned GitHub merge request; GET-only outcome reconciliation and target-branch ancestry verification.
- **UI:** Merge method selection, explicit prepare/approve/decline controls, and separate merge-performed/merge-verified outcome reporting inside Local Git. No direct default-branch push, force-push, branch deletion, review-thread resolution or merge bypass.
- **Tests added:** Eligible merge flow, GitHub-app-bound required-check blocking, unresolved review-thread blocking, local-only route enforcement and approval replay rejection; additional changed-state/ambiguous-outcome coverage remains a review item.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, Phase 23 plan, roadmap, changelog, issue register, phase delivery log and feature catalogue.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** PR #48 is open. Hosted Ubuntu/Windows CI run [50405660256](https://github.com/Whippet-UK/PanelForge/actions/runs/50405660256) passed on source commit `c53debeaf30e378c1ded93246d3d4435bbf47651`, including TypeScript, configured tests and production build. PR review and merge are pending. No local tests/build or desktop runtime acceptance performed.
- **Exact next action:** Review the full PR #48 diff and current required branch-protection/review state; merge only after all required checks and approvals pass. Keep `main` untouched until delivery PR checks pass.


## Current implementation checkpoint — v1.6.206 (2026-12-18; G4 recovery implementation in progress)

- **Verified base:** main at 6d537f62e5fe2a95bc1ba43fbaaec084e7b4b29c (G3D PR #48 merged; post-merge Ubuntu/Windows CI passed).
- **Working branch:** phase-23/jinky-git-recovery.
- **Scope:** First bounded G4 recovery increment for the local index mutation introduced by approved G2 staging.
- **Implemented:** Exact pre-staging Git index byte snapshot (16 MB per snapshot / 64 MB aggregate), branch/HEAD/index/worktree fingerprints, 30-minute memory-only snapshot (20 maximum), local-only recovery inspection, two-minute one-use prepare/approve flow, exact state revalidation, atomic lock-file restore and read-back verification.
- **UI:** Displays snapshot scope, expiry, changed-state eligibility and explicit restore approval. Clearly states the worktree is not changed and that snapshots are lost on PanelForge restart.
- **Tests:** Added success/index restore, unchanged worktree, replay rejection, stale worktree blocking and local-only route tests. Exact PR head 7c1f4f4f3c5e87a034d0e5a9a519eb22ec5f2084 passed hosted Ubuntu/Windows run 50409400879.
- **Not implemented:** Worktree restore, stash/apply, reset/clean, checkout/branch movement, commit undo, remote rollback or destructive conflict resolution.
- **Safety:** No shell or arbitrary commands, no remote writes, no new dependencies/models/downloads/transfers. Rebind/unlink clears recovery state.
- **Validation:** No local test/build or desktop runtime acceptance performed. Ubuntu/Windows hosted CI run 50409400879 passed on the exact PR head; PR #49 review/merge pending. Desktop acceptance remains deferred until the complete roadmap build.
- **Next:** Review full diff, run CI, correct failures, merge only after both platforms pass. Keep branch cleanup separate.


## Current implementation checkpoint — v1.6.207 (2026-12-18; G4 merged, G3E branch cleanup implementation in progress)

- **Verified main:** `859b382a08e6eb237f6db68c146bbd71363b887d` (G4 PR #49 merged).
- **G4 delivery:** PR #49 merged as `859b382a08e6eb237f6db68c146bbd71363b887d`. Exact PR head `545ec487cd77286beec601a73bf6b386e52d0fd1` passed Ubuntu/Windows CI run [50410092679](https://github.com/Whippet-UK/PanelForge/actions/runs/50410092679); post-merge main run [50410566667](https://github.com/Whippet-UK/PanelForge/actions/runs/50410566667) passed both platforms, including TypeScript, configured tests and production build.
- **Current branch:** `phase-23/jinky-git-branch-cleanup` (10 commits ahead of main at the start of this work; based exactly on verified main head above).
- **G3E implemented in source:** Separate local-only cleanup assessment and one-use approval; only generated `panelforge/delivery/...` branches; exact merged PR/head/base identity; branch head unchanged; exactly one PR commit matching delivered SHA; branch unprotected; no other open PR using branch; merge SHA ancestor of default branch; assessment fingerprint revalidated before one authenticated HTTPS Git push deletion using `--force-with-lease` against the exact approved branch SHA; a concurrent branch update is rejected atomically. No retries; GET-only ref reconciliation. Reports deletion performed and verified absence separately. The PAT is passed only through a child-process environment HTTP header, not command-line arguments.
- **UI:** Separate prepare/approve/decline actions appear only after a verified merge. Inline text explains remote-only deletion; no local branch or default branch is touched.
- **Tests added:** Successful cleanup, stale branch SHA blocks deletion, one-use replay rejection, cleanup blocked before PR merge, exact single lease-protected deletion attempt assertion, and local-only route enforcement.
- **Files changed so far:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`; documentation and exact-source archive updates are in this work batch.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** No local test/build or desktop runtime acceptance performed. Exact PR head `9c800ef9dc081d98f15c362c0fec0bd0ec508dcd` passed hosted Ubuntu/Windows run [50414447301](https://github.com/Whippet-UK/PanelForge/actions/runs/50414447301), including TypeScript, configured test suites and production builds. Initial run 50414310004 exposed and corrected a test-only wiring error.
- **Known limits:** The GitHub connector does not expose a branch-delete action; implementation is through the app's authenticated GitHub API path, with a separate one-use user approval. This work does not execute deletion during development. Default-branch fast-forward delivery remains a distinct unimplemented path.
- **Exact next action:** Review PR #50 and its required branch-policy/review state; merge only after required checks and approvals remain green. Then implement the separately planned G3 default-branch fast-forward delivery gate. Keep runtime acceptance deferred until the full roadmap build.
- **Archive limitation:** Attempted to append v1.6.207 to the monolithic `PROJECT_CODE_CHANGE_ARCHIVE.md` (8,292,384 characters); the GitHub connector failed at transport with `error reading a body from connection`. No monolithic append is claimed. The exact snapshots are stored in `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.207.md` and indexed in the archive README; retry the monolithic append only when a suitable large-file write path is available.



## Current implementation checkpoint — v1.6.208 (2026-12-19; G3E merged, G3F fast-forward delivery in progress)

- **Verified main:** `fb6c7b76651f3ecfed154991d2afb8f458030d3b` (PR #50 G3E merged).
- **G3E delivery:** PR #50 merged as `fb6c7b76651f3ecfed154991d2afb8f458030d3b`. Exact PR head `2e90b3ea66fa0322f9cdad3aadced0eda1ed2ea5` passed Ubuntu/Windows hosted CI run [50414944813](https://github.com/Whippet-UK/PanelForge/actions/runs/50414944813).
- **Current branch:** `phase-23/jinky-git-fast-forward-delivery`.
- **Implementation:** Added separate local-only prepare/approve/decline for direct default-branch delivery. Authenticated branch policy distinguishes protected/unprotected only when branch metadata and the corresponding protection endpoint agree; ruleset reads must be complete.
- **Eligibility:** Exact local HEAD = authenticated remote default-branch SHA; branch explicitly unprotected; protection endpoint confirms unprotected; zero active rulesets; unchanged repository binding, staged content, index and worktree.
- **Write:** Creates one GitHub commit from the exact approved staged index with the exact default-branch SHA as its sole parent. Performs one normal HTTPS Git push to the default branch without force options, hooks, follow-tags or submodule recursion. Git's fast-forward rules reject concurrent/non-fast-forward changes. Never retries. GET-only branch read-back and ancestry comparison verify whether the commit is reachable and distinguish command success from unknown attribution. Local HEAD/index remain unchanged; fetch and fast-forward the local branch before another delivery. Approving direct delivery invalidates any pending PR-delivery approval for the same preparation and vice versa.
- **UI:** Separate fast-forward assessment and one-use approval controls. Protected/unknown policy disables the direct action; the existing PR route remains available. Results distinguish confirmed update, reachable commit with unknown attribution, and unverified update.
- **Tests added:** Mock-backed unprotected branch flow, explicit approval, exact commit parent, one push callback, unchanged local HEAD/index and approval replay rejection. Existing protected branch fixtures now report `protected: true`.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, plus Phase 23 plan/specification, build roadmap, changelog, issue/fix register, feature catalogue, phase delivery log, archive index and exact-source archive.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** PR #51 open. Hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime acceptance claimed.
- **Known boundary:** This direct path is intentionally unavailable on protected or ruleset-governed branches; those repositories continue through G3B-2 delivery branch + PR and G3C/G3D review/merge gates. This is not a bypass or automatic merge.
- **Exact next action:** Review PR #51 source and CI; correct any failures, then merge only after Ubuntu and Windows checks pass. Refresh the handover with the merge SHA and post-merge CI. Keep desktop acceptance deferred until the complete roadmap build.



## Current implementation checkpoint — v1.6.209 (2026-12-19; G3F transport correction in progress)

- **Working branch:** `phase-23/jinky-git-fast-forward-delivery`; PR #51 remains open against main.
- **Correction:** G3F now constructs the approved staged tree with git write-tree and an unreferenced commit object with git commit-tree, using the authenticated GitHub user's noreply identity and exact remote HEAD as sole parent. This ensures the normal Git push can transmit the commit's object graph. No local branch/ref, HEAD or index is created or moved.
- **Final pre-push checks:** Re-read staged content, local branch/HEAD/index/worktree state, repository binding, auth session, branch protection/rulesets and remote default-branch SHA immediately before the push. One normal non-force HTTPS push; no retry; GET-only reconciliation.
- **Tests:** Fixed the stale policy-message assertion and exact ruleset URL fixture; added an active-ruleset block assertion and checks for exact local commit ancestry, one push callback, unchanged local HEAD/index and approval replay rejection.
- **Hosted CI:** First run [50416885672](https://github.com/Whippet-UK/PanelForge/actions/runs/50416885672) failed on Ubuntu and Windows at the Local/Remote Git preflight test step. Both identified test-fixture issues have been corrected; a fresh Ubuntu/Windows run is still required. No local test/build or desktop runtime acceptance is claimed.
- **Dependencies/models/downloads/transfers:** None.
- **Exact next action:** Trigger and monitor fresh Ubuntu/Windows hosted validation on the corrected PR #51 head; fix any remaining failures before merge. Keep desktop acceptance deferred until the full roadmap build.


### G3F hosted-test follow-up
- Run [50418159219](https://github.com/Whippet-UK/PanelForge/actions/runs/50418159219) exposed a test-only expectation error: the established diff-preview endpoint returns HTTP 200, not 201. Corrected the G3F test to match the existing route contract.
- The earlier two test-only defects (policy-error assertion and ruleset fixture scope) are also corrected. All three are test-only; TypeScript validation passed on Ubuntu before the Git preflight suite reached the G3F case and failed at the preview status assertion.
- Fresh Ubuntu/Windows hosted validation is pending; do not merge until both pass.


### G3F commit-parent verification correction
- Hosted run [50418440941](https://github.com/Whippet-UK/PanelForge/actions/runs/50418440941) passed TypeScript and reached the G3F approval test, where exact commit-parent verification safely blocked the push. The service used an incorrectly escaped whitespace regex to split git rev-list output.
- Replaced the parser and its test with explicit splitting of Git's space-delimited output. The exact two-field check still requires the created commit SHA followed by the approved parent SHA.
- No remote ref update was attempted in the failed test. Fresh Ubuntu/Windows hosted validation is required before PR #51 can merge.



## Current main checkpoint — v1.6.209 (2026-12-19; G3F merged)

- **Main merge:** PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`.
- **Tested PR head:** `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed hosted Ubuntu and Windows CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318), including TypeScript, configured test suites and production builds.
- **G3F complete:** Approval-gated direct fast-forward delivery is available only for explicitly unprotected default branches with no active rulesets. The exact staged tree and unreferenced commit object are created locally; exact parent/tree are verified; staged content, local state, binding, session, policy and remote HEAD are revalidated immediately before one normal non-force push. No retry; GET-only reconciliation. Local branch/ref, HEAD and index remain unchanged.
- **Fallback:** Protected, ruleset-governed, stale or unknown policy remains on the delivery-branch/PR route. Direct and PR-delivery approvals for the same preparation are mutually exclusive.
- **CI history:** Runs 50416885672, 50418159219 and 50418440941 exposed test-fixture/parent-parser defects, all corrected before run 50418741318 passed both platforms. No separate post-merge workflow run was returned for the merge commit at closeout.
- **Desktop/runtime:** Still deferred until the complete roadmap build; no local test/build or desktop runtime acceptance is claimed.
- **Exact next action:** Continue with the next uncompleted item in the Phase 23/overall roadmap, preserving the protected-branch PR fallback and the no-force/no-retry boundaries.


## Current implementation checkpoint — v1.6.210 (2026-12-19; AudioDeck task adapter)

- **Verified base:** `main` at `4d18a711c05ac847340d3164f3bccd50e416ae82`, following G3F merge closeout and archive refresh.
- **Working branch:** `phase-23/jinky-audiodeck-project-creation`.
- **Implemented:** Added the first approval-gated AudioDeck task operation, `audio-deck:create-project`. It accepts a bounded name and supported production type, reuses the existing local project-creation API, validates the returned project identity and reports only the new empty project.
- **Safety:** Existing task-plan user-review permission and one-use server approval remain mandatory. Loopback HTTP only; no automatic retry; no changes to existing projects, script rows, speakers, assets, generation, FFmpeg, Jinky voice, Music Studio or Gina_AI.
- **Files:** `server/services/jinky-audio-deck-task-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `tests/jinky-audio-deck-task-adapter.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, changelog, feature catalogues, phase delivery log, handover and exact-source archive.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** GitHub source writes and read-back only. The dedicated test is included in the dual-platform workflow; hosted CI has not yet run. No local lint/test/build or Windows runtime acceptance claimed.
- **Next action:** Open a PR from the working branch, monitor Ubuntu and Windows validation, correct any in-scope failures, and merge only after both required jobs pass. Then update this handover with the exact PR, tested head, CI run and resulting main SHA. Continue Phase 23 with direct-service adapters and authorised file/transfer work; keep CUA as the final implementation stage.

### v1.6.211 — 2026-12-19 — Phase 23 AudioDeck adapter merge closeout

- **Verified starting/main commit:** `adeb82dc102e9c4d3ff58ba152c997b2a598bb69` (squash merge of PR #52).
- **Merged implementation:** `audio-deck:create-project` on `main`; PR [#52](https://github.com/Whippet-UK/PanelForge/pull/52), merged as `adeb82dc102e9c4d3ff58ba152c997b2a598bb69`.
- **Exact tested head:** `af9ec0b3bf00006f147f4348472d35660ee52266`; hosted validation [run 50420588738](https://github.com/Whippet-UK/PanelForge/actions/runs/50420588738) passed all steps on both `ubuntu-latest` and `windows-latest`, including TypeScript validation, the AudioDeck adapter tests, configured regression suites and production build.
- **Review state:** No requested reviews and no inline review threads were present; GitHub reported the PR mergeable/clean before the squash merge.
- **Implementation boundary:** Creates an empty AudioDeck project only, using the existing local API and existing one-use user-review approval. No existing project edits, scenes/script rows/speakers, asset import, speech generation, FFmpeg, dependencies, models, downloads or transfers.
- **Verification limits:** GitHub-hosted CI passed. No local checkout/test/build was performed in this session. This is not user-confirmed Windows desktop/runtime acceptance. The Phase 21 runtime acceptance gate remains separate.
- **Last verified main commit:** `adeb82dc102e9c4d3ff58ba152c997b2a598bb69` at the start of documentation closeout; verify the latest main head after the closeout PR merges.
- **Current Phase 23 direction:** Continue bounded direct-service Jinky integrations with the existing capability/approval model. Before selecting the next adapter, inspect the latest Phase 23 specification and capability registry and choose the next lowest-risk AudioDeck operation that reuses an existing local API. Keep CUA as the final implementation stage. Do not infer approval for StreamInject; preserve its undecided status. Do not claim Phase 21 desktop acceptance.
- **Next exact action:** Review `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `server/services/jinky-creative-capabilities.ts`, and the AudioDeck API/service routes to identify and implement the next small, approval-gated AudioDeck action. Update this handover and exact-source archive in the same delivery.

### v1.6.212 — 2026-12-19 — Read-only AudioDeck project summary merged

- **Verified starting main head:** `1ba14e545b9625576299773456c957452e6be601` (PR #53 documentation closeout).
- **Implementation branch:** `phase-23/jinky-audiodeck-project-summary-v2`.
- **Merged PR:** [#54](https://github.com/Whippet-UK/PanelForge/pull/54), squash commit `a823c077f9baa88181788655c3b621c87587897b`.
- **Exact tested PR head:** `01de4031b4948697192a67fbfbb48254ff445d32`; [workflow run 50422731302](https://github.com/Whippet-UK/PanelForge/actions/runs/50422731302) passed all 38 steps on both Ubuntu and Windows, including TypeScript, AudioDeck API privacy coverage, Jinky summary adapter/planner tests, regression suites and production build.
- **Implemented:** Dedicated local summary API `GET /api/unified-audio-deck/projects/:id/summary`; distinct read-only `audio-deck-read:project-summary` capability; loopback adapter accepting only an exact project UUID; summary-only response validation; focused API/adapter/planner tests; package and dual-platform workflow registration; Phase 23 spec, feature catalogue, roadmap, changelog, delivery log, Help catalogue and source/documentation archives.
- **Privacy boundary:** AudioDeck calculates counts and job-state totals locally. Script text, speaker details, asset identifiers, storage paths and timeline clip content are not returned by the summary endpoint or passed into the Jinky task adapter.
- **Limits:** Adapter rejects response bodies larger than 128 KiB; AudioDeck rejects source collections or aggregate timeline clips above 20,000; 10-second timeout; cancellation; no retries; no writes or approval tickets.
- **Review:** No requested reviews or inline review threads were present. GitHub reported the PR mergeable before merge.
- **Verification limits:** No local checkout/tests/build performed. Hosted CI passed on both platforms, but this is not user-confirmed Windows desktop/runtime acceptance. Phase 21 runtime acceptance remains a separate gate.
- **Dependencies/models/downloads/transfers:** None.
- **Last verified main commit:** `a823c077f9baa88181788655c3b621c87587897b` (PR #54 merge); verify the latest main head after this documentation closeout.
- **Next exact action:** Continue Phase 23 with the next bounded direct-service Jinky integration after reviewing the capability registry and existing AudioDeck APIs. Keep CUA as the final implementation stage; StreamInject remains undecided. Do not claim Phase 21 desktop acceptance.


### v1.6.213 — 2026-12-19 — Read-only AudioDeck generation-job status in progress

- **Verified starting main head:** `5f5fe687190d7fa8dda72d62c5f5223791d0216a` (PR #55 documentation closeout).
- **Current branch:** `phase-23/jinky-audiodeck-job-status`.
- **Implemented on branch:** Dedicated local `GET /api/unified-audio-deck/projects/:id/jobs/:jobId/summary`; exact UUID validation for project and job; separate `job-status` operation under the existing read-only `audio-deck-read` capability; loopback adapter; service registration; API/adapter/planner tests; package and Ubuntu/Windows workflow registration; Phase 23 specification, feature catalogue, roadmap, changelog, delivery log and in-app Help catalogue updates.
- **Privacy boundary:** Only job ID, state, creation/start/finish timestamps and completed/total chunk counts are returned. Generation input/spoken text, voice selection, speaker/scene/script-row IDs, event messages/details, errors, take IDs, output asset references and storage paths are excluded.
- **Safety limits:** 64 KiB adapter response cap; 10-second timeout; caller cancellation; no retries; exact job/project identity; known job states; bounded chunk counts; no write approval and no job start/retry/cancel/edit operation.
- **Validation:** No local checkout/tests/build performed. Initial hosted run [50423779737](https://github.com/Whippet-UK/PanelForge/actions/runs/50423779737) passed Ubuntu; Windows exposed an existing export-job status-file rename race (`EPERM`) when status polling overlapped progress writes. The export service now serializes status reads and writes through the same per-job queue and cleans up failed temporary files. Fresh exact-head Ubuntu/Windows validation is pending. Windows desktop/runtime acceptance is not claimed. Previous PR #54 CI success does not validate this new job-status operation.
- **Dependencies/models/downloads/transfers:** None.
- **Next exact action:** Refresh exact source/documentation archives, open a PR, run Ubuntu/Windows CI, fix any in-scope failures, and merge only after both platforms pass. Keep CUA last, StreamInject undecided and Phase 21 runtime acceptance as a separate user gate.


### v1.6.214 — 2026-12-19 — AudioDeck project index implementation in progress

- **Verified main base:** `2ddd3c03014c22f04d8ca44dbbc5377902034e7f`, the squash merge of PR [#56](https://github.com/Whippet-UK/PanelForge/pull/56).
- **PR #56 closeout:** Exact tested head `ff5ae46ae94d3c05daea4cf486e0ce40414cb1ca` passed Ubuntu and Windows hosted CI run [50424100794](https://github.com/Whippet-UK/PanelForge/actions/runs/50424100794), including TypeScript, AudioDeck API and Jinky regression tests and production builds. PR #56 merged as `2ddd3c03014c22f04d8ca44dbbc5377902034e7f). The initial Windows export status-file rename race was corrected by serializing per-job reads and writes; the fresh Windows run passed.
- **Current branch:** `phase-23/jinky-audiodeck-project-index`, created from the verified main merge commit.
- **Current increment:** Added local `GET /api/unified-audio-deck/projects/index`, bounded to 50 returned entries, 200 project reads from at most 1,000 candidate files, and an 8 MiB per-project-file ceiling. It returns only project UUID/name/type/timestamps and bounded scene/script-row/speaker/job counts, plus unreadable/truncated metadata.
- **Jinky integration:** Added `audio-deck-read:project-index` as a no-input, read-only operation. The loopback adapter validates UUIDs, unique entries, production types, timestamps and counts; 64 KiB response cap, 10-second timeout, cancellation and no retries. It cannot mutate projects or read full project content.
- **Tests/configuration:** Added API privacy coverage and adapter/planner tests; added package script and Ubuntu/Windows workflow step; registered the executor and capability and added the in-app Help entry.
- **Documentation:** Updated Phase 23 specification, build roadmap, changelog, phase delivery log and project feature catalogue. Complete exact source archive `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.214.md` and project-record archive `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.214.md` are created and indexed in the archive README.
- **Dependencies/models/downloads/transfers:** None. No Gina_AI, Jinky voice or Music Studio changes.
- **Validation limits:** GitHub source writes/read-back only; no local checkout, tests or production build. Hosted Ubuntu/Windows CI has not yet run for this branch. No Windows desktop/runtime acceptance is claimed.
- **Exact next action:** Verify the final branch head and archive snapshots, open PR, monitor both Ubuntu and Windows CI, correct any in-scope failures, and merge only after both pass. Keep CUA as the final implementation stage, StreamInject undecided and Phase 21 runtime acceptance separate.


### v1.6.215 — 2026-12-19 — AudioDeck project index merged

- **Implementation PR:** [#57](https://github.com/Whippet-UK/PanelForge/pull/57), squash merged as `004d0ff54b0708ff210e9401da7cf6896a2328b8`.
- **Exact tested PR head:** `822487b60ab463162b6f6addc6e3de39cc9a6985`; hosted Ubuntu and Windows validation [run 50425111756](https://github.com/Whippet-UK/PanelForge/actions/runs/50425111756) passed both jobs, including TypeScript, AudioDeck API/privacy coverage, Jinky project-index adapter/planner tests, configured regression suites and production builds.
- **Verified main head after merge:** `004d0ff54b0708ff210e9401da7cf6896a2328b8`. Post-merge push validation [run 50425444924](https://github.com/Whippet-UK/PanelForge/actions/runs/50425444924) was queued at closeout; verify its Ubuntu and Windows jobs before treating post-merge CI as complete.
- **Implemented:** Dedicated local `GET /api/unified-audio-deck/projects/index`; returns up to 50 safe project entries with UUID, name, production type, timestamps and bounded scene/script-row/speaker/job counts. Scans at most 200 project files from 1,000 candidates, skips individual files above 8 MiB and reports unreadable/truncated results.
- **Jinky operation:** `audio-deck-read:project-index`, empty input only, read-only, no approval ticket, no arbitrary filters/paths and no mutation. Adapter uses loopback HTTP, 64 KiB response cap, 10-second timeout, cancellation, no retry and strict response validation.
- **Privacy boundary:** No project document, script text, speaker details, voice selections, generation input, event/error details, take IDs, output asset references, timeline content or storage paths are returned.
- **Files delivered in PR #57:** `server/services/unified-audio-deck-services.ts`, `server/services/jinky-audio-deck-project-index-adapter.ts`, `server/services/jinky-task-services.ts`, `server/services/jinky-creative-capabilities.ts`, `src/data/featureCatalog.ts`, `tests/unified-audio-deck-api.test.ts`, `tests/jinky-audio-deck-project-index-adapter.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, Phase 23 specification, roadmap, changelog, delivery log, project feature catalogue, Help catalogue, handover and exact source/documentation archives.
- **Archive records:** `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.214.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.214.md` created and indexed.
- **Dependencies/models/downloads/transfers:** None. No local checkout/tests/build or Windows desktop/runtime acceptance. Phase 21 runtime acceptance remains separate; CUA remains final; StreamInject remains undecided.
- **Exact next action:** Verify post-merge run 50425444924 on Ubuntu and Windows. Then continue Phase 23 by inspecting the AudioDeck project schema, direct service APIs and capability/approval model to choose the next bounded operation.

### v1.6.216 — 2026-12-19 — AudioDeck backup recovery status in progress

- **Verified main base:** `18728a2f298696b4777350034b62296aac1c2e5b`, including the PR #58 documentation closeout. PR #57 implementation and PR #58 documentation closeout both passed Ubuntu and Windows hosted CI; PR #57 post-merge validation also passed both platforms.
- **Current branch:** `phase-23/jinky-audiodeck-recovery-status`.
- **Current increment:** Added Jinky read-only `audio-deck-read:recovery-status` for one exact AudioDeck project UUID. It reports whether a backup exists, its timestamp, optional safe project name/update/count metadata and whether AudioDeck's existing validation permits restore. It cannot restore or mutate a project and requires no write approval.
- **Endpoint hardening:** Local recovery route now uses no-store, requires a regular backup file resolving to its managed path, refuses backup files above 8 MiB, validates identity/schema, bounded scenes/script rows, script/timeline structure and exact asset references. Unsafe or oversized files are never marked restorable.
- **Adapter:** Loopback HTTP only; exact UUID input; 64 KiB response cap; strict allowlist/schema; 10-second timeout; cancellation; no retries; no backup content.
- **Tests/configuration:** Added API privacy and oversized-backup tests, adapter/planner tests, package test script, Ubuntu/Windows workflow step, capability registration and in-app Help catalogue.
- **Documentation:** Updated Phase 23 specification, roadmap, changelog and phase delivery log. Exact source/documentation archive snapshots are being prepared.
- **Dependencies/models/downloads/transfers:** None. No Gina_AI, Jinky voice or Music Studio changes.
- **Validation limits:** GitHub source writes/read-back only. No local checkout, tests or build. Hosted Ubuntu/Windows CI pending; no Windows desktop/runtime acceptance claimed.
- **Exact next action:** Finish exact source/documentation archive snapshots and index, inspect branch diff, open PR, monitor Ubuntu/Windows CI, fix any in-scope failures and merge only after both pass. Keep CUA final, StreamInject undecided and Phase 21 runtime acceptance separate.
- **CI correction:** The first PR workflow run found a TypeScript syntax error in the newly appended Help catalogue entry (an extra closing brace). The catalogue entry has been corrected and the exact source archive refreshed. A fresh workflow run for the updated head is required; no tests/build are claimed passed yet.


### v1.6.217 — 2026-12-19 — Approval-gated AudioDeck scene creation in progress

- **Verified base main:** `d10d6ffe4dbcbf85f17e615c81eaf6326188e30c`, squash merge of PR #59.
- **Post-merge validation:** Run [50431981433](https://github.com/Whippet-UK/PanelForge/actions/runs/50431981433) has now completed successfully on Ubuntu and Windows, including TypeScript validation, AudioDeck API/bundle tests, all configured Jinky regression suites and production builds. This is hosted CI, not user-PC Windows desktop/runtime acceptance.
- **Current branch:** `phase-23/jinky-audiodeck-add-scene`.
- **Current implementation:** Added local `POST /api/unified-audio-deck/projects/:id/scenes`; accepts exact project UUID, bounded title and optional notes, appends under AudioDeck's existing per-project lock, enforces a 1,000-scene cap and returns only new scene metadata. Added Jinky `audio-deck:add-scene` with `user-review` permission and the existing one-use task approval gateway.
- **Adapter safety:** Loopback HTTP only; strict input/output allowlists; 32 KiB response cap; 10-second timeout; cancellation; no retries; exact approved title/notes response matching. Does not edit script rows, speakers, assets/media, timeline or generation jobs and does not start synthesis.
- **Tests/configuration:** Added API validation and persistence tests, adapter validation/loopback/response/cancellation/approval tests, capability routing assertion, package script and Ubuntu/Windows workflow step.
- **Documentation/archive:** Phase 23 specification, roadmap, changelog, phase delivery log, project feature catalogue, in-app Help catalogue and this handover updated. Complete exact source snapshot `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md` and project-record snapshot `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md` are created and indexed in the archive README.
- **Verified branch head before consolidated handover/archive refresh:** `34ed47da109e3823c089b770ec8b4e7f0c3941a0`; source snapshot was refreshed after the planner correction, and the exact documentation snapshot is being refreshed to include the latest changelog, delivery log and handover.
- **Validation limits:** GitHub source write/read-back only; no local checkout/tests/build. Hosted CI for this feature and PR review/merge are pending. No actual Windows desktop/runtime acceptance is claimed.
- **Dependencies/models/downloads/transfers:** None. No Gina_AI, Jinky voice or Music Studio changes.
- **Planner correction:** Narrowed project-index and project-summary phrase rules so “add a scene to my AudioDeck project” routes only to the approval-gated `audio-deck:add-scene` operation.
- **CI correction:** Initial PR run [50432697051](https://github.com/Whippet-UK/PanelForge/actions/runs/50432697051) failed at Test creative capability routing because the add-scene rule was missing from the planner table. Added the rule and declared `scene` as an AudioDeck task output. Follow-up run [50432865940](https://github.com/Whippet-UK/PanelForge/actions/runs/50432865940) passed all Ubuntu steps including the production build, but its Windows job was cancelled when the subsequent issue/archive documentation refresh advanced the branch. The final exact-head run [50433126216](https://github.com/Whippet-UK/PanelForge/actions/runs/50433126216) is pending; no merge until both platforms pass. The final source archive has been refreshed after the correction.
- **Exact next action:** Verify the refreshed archive read-backs and final branch diff, open a PR, monitor Ubuntu/Windows CI, correct in-scope failures and merge only after both pass. Keep CUA last, StreamInject undecided and Phase 21 runtime acceptance separate.


## v1.6.218 — 2026-12-19 — AudioDeck script-row operation merged

- **Verified main:** PR #61 squash-merged as be885f84accb7336b3bf60e299258321e8c00510; main branch read-back confirmed this exact SHA immediately after merge.
- **Exact tested head:** a40736aeb859f58c942b373fa8507a9e289436bf.
- **Hosted CI:** Run 50435900099 passed all 44 steps on Ubuntu and all 44 steps on Windows, including TypeScript, AudioDeck API/bundle tests, Jinky regressions and production builds. This is hosted CI, not user-PC Windows desktop/runtime acceptance.
- **Implementation:** Added local POST /api/unified-audio-deck/projects/:id/script-rows and Jinky audio-deck:add-script-row. It adds one draft row to an exact existing scene, optionally references an existing speaker, appends under the project lock and returns metadata only. API text ceiling 100,000 chars; Jinky task-plan text ceiling 6,000 chars; 20,000-row project cap.
- **Safety:** Existing one-use user-review approval required. No ready-state change, speaker mutation, media import, timeline edit or speech generation. Loopback-only adapter, strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. No dependencies/models/downloads/transfers.
- **CI correction:** Initial run 50435759979 found TS18046 in the text validator; corrected value.trim() to value.text.trim(). The corrected exact-head run passed both platforms.
- **Archives:** Exact source archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.218.md and project-record snapshot PROJECT_DOCUMENTATION_ARCHIVE_v1.6.218.md are indexed in the archive README.
- **Previous closeout reconciled:** PR #60 scene creation is recorded as merged as f974f19b374df0fae1c44231baaaf7cc4a93bd96, with exact-head and post-merge dual-platform CI passes.
- **Next implementation:** Continue AudioDeck's bounded operation set with speaker creation (metadata-only, no voice reference sample or synthesis), then generation-job controls only after separate consent/resource/output validation work. In parallel, continue Phase 23's larger capability orchestration, file/transfer, studio integration and hardware scheduling work; CUA remains the final implementation stage. Phase 21 local runtime acceptance remains a separate final gate, StreamInject undecided and Video Studio last/on standby.


## v1.6.219 — 2026-12-19 — AudioDeck speaker metadata operation merged

- **Verified main:** PR #63 squash-merged as 6750deef3948486fe19ede81b445cb22ed0d774c; main branch read-back confirmed this exact SHA immediately after merge.
- **Exact tested head:** fe7cce6da56cfd5458731622d316656dfc93f915.
- **Hosted CI:** Run 50437495373 passed all 45 steps on Ubuntu and all 45 steps on Windows, including TypeScript, AudioDeck API/bundle tests, speaker adapter/planner tests, Jinky regressions and production builds. This is hosted CI, not user-PC Windows desktop/runtime acceptance.
- **Implementation:** Added local POST /api/unified-audio-deck/projects/:id/speakers and Jinky audio-deck:add-speaker. It creates a named speaker record with optional language/accent metadata under the project lock and returns only safe metadata.
- **Safety:** Existing one-use user-review approval required. No voiceProfileId, reference samples, consent record, script/timeline/media mutation or speech generation. Loopback-only adapter, strict schemas, 16 KiB response cap, 10-second timeout, cancellation and no retries. No dependencies/models/downloads/transfers.
- **CI correction:** Initial run 50437230394 exposed a mismatch between unsafe-response classification and the test expectation. Added a dedicated unknown-speaker-field rejection and isolated the fixture; corrected exact-head run passed both platforms.
- **Previous docs closeout:** PR #62 merged as 701e77d0d576a53cf07aa05b0800e4e74d8c43a0; its post-merge main run 50436957567 passed all 44 Ubuntu and 44 Windows steps.
- **Next implementation:** Add a bounded read-only AudioDeck project outline (scene IDs/titles, script-row IDs/order/status and safe speaker IDs/names/language/accent only) so Jinky can target existing scenes and speakers without exposing script text, voice IDs, reference samples or asset paths. Then add an approval-gated script-row readiness operation and separately validated generation flow. Continue broader Phase 23 orchestration, studio adapters, file/transfer and hardware scheduling; CUA remains final. Phase 21 local runtime acceptance remains a separate gate, StreamInject undecided, Video Studio last/on standby.


## v1.6.220 — 2026-12-19 — Read-only AudioDeck project outline

- **Verified starting main:** 91d8ce5a05577bc44a514bb2a03083bbd37c6189 (PR #64 documentation closeout). PR #64's pull-request workflow run 50438140651 passed all configured steps on Ubuntu and Windows and was squash-merged as 91d8ce5a05577bc44a514bb2a03083bbd37c6189. Post-merge main run 50438644836 was in progress when implementation began.
- **Working branch:** phase-23/jinky-audiodeck-project-outline.
- **Implemented in source:** local read-only AudioDeck project outline endpoint; bounded/paginated scene, script-row and speaker metadata; strict loopback adapter; read-only capability registration and natural-language routing; API/adapter/planner tests; dual-platform workflow registration; in-app Help explanation.
- **Privacy boundary:** Spoken text, pronunciation/delivery notes, speaker notes, voice IDs, reference samples/consent, generation inputs/events/errors, timeline content, asset identifiers and paths are excluded. No write approval or mutation is exposed.
- **Limits:** 1,000 scenes, 20,000 script rows, 500 speakers; script-row page size 1–500 and offset 0–20,000; adapter response 256 KiB; 10-second timeout; cancellation; no retry.
- **Dependencies/models/downloads/transfers:** None. No Jinky inference/voice path, Gina_AI, Music Studio or AudioDeck synthesis changes.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript run, tests or build. Hosted Ubuntu/Windows CI must pass on exact PR head; no user-PC Windows desktop/runtime acceptance is claimed.
- **Next:** Finish the documentation and exact-source/documentation archives, inspect the full branch diff, open PR, monitor both CI jobs, correct any in-scope failures, merge only after both pass, and verify post-merge main. Then implement the separately bounded AudioDeck script-row Ready transition and generation workflow only with explicit resource/output/consent safeguards. Continue the remaining Phase 23 orchestrator, studio adapters, file/transfer and hardware scheduler work. CUA remains the final Phase 23 implementation stage; StreamInject remains undecided; Phase 19 Video Studio stays on standby and Phase 24 undecided.

- **Archive/index closeout:** Created exact source archive docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md and documentation archive docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md. Updated docs/project/PROJECT_FEATURE_CATALOG.md and docs/retrospective/code-archives/README.md; refreshed the documentation archive after these updates. Current branch still requires full diff review, PR and dual-platform CI.

- **Exact changed-path inventory:** .github/workflows/panelforge-validation.yml; docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; docs/WORK_SESSION_HANDOVER.md; docs/project/BUILD_ROADMAP.md; docs/project/PHASE_DELIVERY_LOG.md; docs/project/PROJECT_CHANGELOG.md; docs/project/PROJECT_FEATURE_CATALOG.md; docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md; docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md; docs/retrospective/code-archives/README.md; package.json; server/services/jinky-audio-deck-project-outline-adapter.ts; server/services/jinky-creative-capabilities.ts; server/services/jinky-task-services.ts; server/services/unified-audio-deck-services.ts; src/data/featureCatalog.ts; tests/jinky-audio-deck-project-outline-adapter.test.ts; tests/jinky-creative-capabilities.test.ts; tests/unified-audio-deck-api.test.ts.

- **CI correction:** Initial PR #65 run 50439097920 failed the AudioDeck API subtest on both platforms because the fixture omitted optional speaker language/accent metadata while the assertion expected those keys. Corrected the fixture and refreshed PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md. This was a test-fixture mismatch, not an endpoint failure; exact-head rerun is pending.


## v1.6.221 — 2026-12-19 — Approval-gated AudioDeck script-row readiness

- **Verified starting main:** 3ac8b3265b251af2edc6c56c20df731be6a1308e (PR #65 merged). Its exact-head run 50439260349 passed all 46 Ubuntu steps and all 46 Windows steps. Post-merge main run 50439521128 was in progress when this batch began.
- **Working branch:** phase-23/jinky-audiodeck-mark-ready.
- **Implemented in source:** local POST readiness endpoint; locked, idempotent status transition; strict loopback adapter; audio-deck user-review operation registration and planner routing; API/adapter/planner tests; dual-platform workflow step; in-app Help explanation.
- **Approval and privacy:** Requires a fresh one-use approval. User should review script text in AudioDeck before requesting Ready. The operation takes only project/row UUIDs and returns row metadata; it does not return text or start synthesis.
- **Mutation boundary:** Only draft/ready review status changes. No script text, speaker/voice configuration, reference assets, media, timeline or generation jobs change.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript run, tests or build. Exact PR-head Ubuntu/Windows hosted CI pending; no user-PC Windows desktop/runtime acceptance claimed.
- **Dependencies/models/downloads/transfers:** None. Jinky inference/voice, Gina_AI, Music Studio and Kokoro synthesis paths are untouched.
- **Next:** Complete documentation and exact source/documentation archives, review full diff, open PR, monitor both hosted CI jobs, correct any in-scope failures, merge only after both pass and verify post-merge main. Then proceed to the separate approval-gated AudioDeck speech-generation task with live engine readiness, measured RAM/queue safeguards, cancellation, output validation and Unverified rights warnings. Continue broader Phase 23 orchestrator, remaining studio adapters, authorised transfers, hardware probes and final CUA stage.

- **Archive closeout:** Created and indexed exact source archive docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md and documentation archive docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md. The documentation archive will be refreshed after this handover closeout.

- **Readiness idempotency correction:** Replaced the generic mutation helper with the existing per-project lock and conditional write. If a row is already Ready, the endpoint returns the current metadata without rewriting the project or changing updatedAt. Added an API assertion for timestamp stability and refreshed the exact source archive.
- **PR #66:** https://github.com/Whippet-UK/PanelForge/pull/66 is open. Final source head is changing with this documentation closeout; require hosted Ubuntu/Windows validation on the final exact head before merge.

- **CI fixture correction:** Initial PR #66 run 50439851896 passed the new Ready-transition subtest but later generation and bundle tests failed because the shared in-memory fixture remained Draft. Restored its Ready status after the transition assertion so later tests continue to exercise generation. Production endpoint unchanged; exact-head rerun pending.

- **Planner correction:** Initial PR #66 run 50440027197 failed the new natural-language routing test because 'Mark this AudioDeck script row Ready' was not matched. Added the missing word-order alternative; planner only suggests the capability and does not execute it. Exact-head rerun pending.

- **Planner/descriptor correction:** PR #66 run 50440027197 failed TypeScript because the new regex was inserted in the capability descriptor list and replaced the AudioDeck descriptor; the routing test also exposed the missing natural word order. Restored the complete AudioDeck descriptor and moved the rule into planCreativeRequest with three phrase orderings. Exact-head rerun pending.

- **UUID validation correction:** PR #66 run 50440485836 failed the new mark-ready adapter tests because its UUID regex omitted the three hex characters after the variant nibble. Corrected the validator to the standard 8-4-4-4-12 shape. Fresh exact-head dual-platform validation pending.


## Closeout update — 2026-12-19 — AudioDeck outline and readiness merged

- PR #65 merged to main as 3ac8b3265b251af2edc6c56c20df731be6a1308e. Exact-head run 50439260349 passed all 46 Ubuntu and 46 Windows steps.
- PR #66 merged to main as 84738354f0f9212bdc08ba49f2a70abb3c767454. Exact-head 5fdf2c6452e0196205878862a58fd69064a39a3b passed all 47 Ubuntu and 47 Windows steps in run 50441223825, including TypeScript, AudioDeck API/bundle, all Jinky adapter/planner suites and production builds.
- Main is at 84738354f0f9212bdc08ba49f2a70abb3c767454. Post-merge main validation run 50441642488 passed all 47 Ubuntu and 47 Windows steps.
- The read-only project outline and approval-gated Ready transition are delivered. The Ready operation is status-only and never starts synthesis. Exact source archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md and documentation archive PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md are present in docs/retrospective/code-archives/.
- Next Phase 23 unit: add the separate approval-gated speech-generation task only after safe cancellation, engine readiness, measured resource/queue safeguards, output validation and Unverified rights warnings are in place. Continue broader orchestrator/studio/transfer/hardware/CUA requirements; Phase 23 is not complete yet.


## v1.6.222 — 2026-12-19 — Approval-gated AudioDeck speech generation

- **Verified starting main:** 84738354f0f9212bdc08ba49f2a70abb3c767454 (PR #66 merged). Post-merge main run 50441642488 passed all 47 Ubuntu and 47 Windows steps.
- **Working branch:** phase-23/audiodeck-generation-mainline (rebased onto the current main line after PR #68 advanced main).
- **Implemented in source:** UUID-only Jinky generation adapter; approved audio-deck:generate-script-row capability; strict safe job result; 2,048 MiB estimated RAM demand and sequential execution; task registration; API/adapter/planner tests; Ubuntu/Windows workflow step; in-app Help guidance.
- **Execution safety:** Fresh one-use user-review approval required. Existing AudioDeck endpoint validates Ready/non-empty row, local Kokoro engine readiness and voice availability when enumerated. CPU-heavy tasks use the existing serial AudioDeck scheduler. Adapter timeout 10 seconds, cancellation, no retries, 32 KiB response cap.
- **Privacy/licensing:** Only job ID/state/engine/timestamp and Unverified warning returned to Jinky. Script text, voice IDs, speaker identity, events, take IDs and asset paths stay local. Model/voice rights remain Unverified; no commercial-use/redistribution permission assumed.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript run, tests/build or user-PC Windows desktop/runtime acceptance. Exact PR-head Ubuntu/Windows hosted CI pending.
- **Dependencies/models/downloads/transfers:** None. Jinky inference/voice and Gina_AI unchanged.
- **Next:** Complete exact source/documentation archives, review diff, open PR, fix any CI findings, merge only after both hosted platforms pass, and verify post-merge main. Continue Phase 23 with any remaining orchestrator, other studio adapters, authorised transfer, hardware probe and final CUA requirements. CUA remains final; StreamInject undecided; Phase 19 Video Studio standby; Phase 24 undecided.

- **Archive closeout:** Created exact source archive docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and exact documentation archive docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md; both are indexed in docs/retrospective/code-archives/README.md. Documentation archive will be refreshed after final closeout updates.


## Closeout update — 2026-12-19 — AudioDeck speech generation merged

- PR #70 merged to main as ad0fe421461fb718b4f55251288e72eb7e0ef736. Exact-head run 50443232039 passed all 48 Ubuntu and 48 Windows steps. Post-merge main run 50443557512 also passed all 48 Ubuntu and 48 Windows steps.
- The approval-gated generation operation is delivered as audio-deck:generate-script-row. It accepts only project/row UUIDs, requires fresh one-use user-review approval, reuses local Kokoro readiness/voice checks, declares 2,048 MiB estimated RAM demand and serial execution, and returns only safe job metadata plus Unverified rights warning.
- No local checkout, desktop runtime, or user-PC Windows acceptance is claimed. No new models, downloads, dependencies, external transfers, Jinky inference/voice changes or Gina_AI changes.
- Exact source and documentation archives are docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md and PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md.
- Next Phase 23 unit: review the remaining project requirements and advance the next unimplemented bounded studio/task adapter. CUA remains the final Phase 23 implementation stage; StreamInject remains undecided; Phase 19 Video Studio standby; Phase 24 undecided. Phase 23 is not complete yet.


## v1.6.223 — 2026-12-19 — Approval-gated fixed Blender sphere preset

- **Verified starting main:** ad0fe421461fb718b4f55251288e72eb7e0ef736 (PR #70 merged); exact-head and post-merge main runs 50443232039 and 50443557512 passed all 48 Ubuntu and 48 Windows steps.
- **Working branch:** phase-23/jinky-blender-sphere-task.
- **Implemented:** added the previously missing fixed Blender script at server/services/scripts/jinky_blender_primitive.py; wired Jinky blender:create-sphere-preset with exact project UUID and one of three fixed modes; added one-use user-review approval, 4,096 MiB RAM demand, sequential scheduling, output registration and privacy-safe asset results.
- **Safety:** factory startup, auto-execution disabled, no arbitrary scripts/add-ons/shell/network, 180-second timeout, cancellation, one active Blender job, output file validation, 50 MiB per asset and project asset ceiling. Storage paths are not returned; rights remain Unverified.
- **Validation:** GitHub source writes/read-back only. No Blender executable installed, no local Python/Blender runtime, no actual Windows render/export smoke test. Exact PR-head Ubuntu/Windows CI pending; no desktop/runtime acceptance claimed.
- **Archives:** docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md and PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md.
- **Next:** finish archives, inspect diff, open PR, validate both platforms and merge only on passing CI. Broader Blender authoring/simulation remains out of scope. Continue remaining Phase 23 studio adapters, file/transfer safety and hardware probes; CUA remains final stage. StreamInject undecided; Phase 19 Video Studio standby; Phase 24 undecided.


## v1.6.224 — 2026-12-19 — Read-only Music Studio status for Jinky

- **Verified starting main:** 7d5b5e2d905e4efbb2dcdb5982d871701813663d (PR #73 Blender preset merged; hosted Ubuntu and Windows validation passed 49/49 each).
- **Working branch:** phase-23/jinky-music-studio-status.
- **Implemented:** read-only music-studio-read:inspect-status adapter using existing local Music Studio/ACE-Step status API; empty inputs, safe health/model inventory projection, loopback-only, 7-second timeout, cancellation, no retries, 64 KiB response cap.
- **Privacy:** provider URL, model paths, worker path, local audio paths, logs and output paths excluded. No model load/unload, generation or import. Model availability does not imply licence rights.
- **Validation:** GitHub source writes/read-back only. Exact PR-head Ubuntu/Windows hosted CI pending; no local runtime acceptance claimed.
- **Archives:** docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md and PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md.
- **Next:** finish archives, review full diff, open PR, correct in-scope failures and merge only after both CI platforms pass. Continue Music Studio's separate generation executor only after its no-cancellation behavior and sequential GPU/resource safeguards are handled; then remaining studio adapters, output routing and final CUA stage. Phase 23 remains underway; StreamInject undecided; Phase 19 Video Studio standby; Phase 24 undecided.

- **Initial CI correction:** PR #75 run 50445417667 exposed a missing `inspect-status` operation in the read-only Music Studio descriptor. Added the operation, retained read-only permission, recorded the issue and refreshed exact source/documentation archives. Fresh exact-head CI rerun pending.


## v1.6.225 — 2026-12-19 — AudioDeck generation cancellation on latest main

- **Verified starting main:** PR #75 merged read-only Music Studio/ACE-Step status inspection as 1a312de19e46d1d16ea892a6dae0cd8f2223a1d0. The earlier cancellation PR #76 was closed after this mainline update; cancellation was ported onto the latest main as phase-23/jinky-audiodeck-cancel-generation-final-main.
- **Implemented in source:** local cancel endpoint; per-job AbortController registry; signal propagation into local Kokoro sidecar; checks between chunks and before finalization; serialized cancellation/finalization gate under the per-project lock; safe Cancelled status and checkpoint retention; separate 128 MiB audio-deck-control capability with one-use user-review approval; strict adapter; API/adapter/planner and sidecar-abort tests; Ubuntu/Windows workflow step; in-app Help.
- **Mainline preserved:** AudioDeck outline/readiness/generation, Blender sphere preset and read-only Music Studio status remain present. No Music Studio planner/capability changes.
- **Safety:** Queued/running jobs can be cancelled; finalizing jobs return 409; terminal jobs unchanged. Cancellation is not gated by the 2,048 MiB speech-generation estimate. No script text, voice IDs, generation inputs, error details, asset paths or output content returned.
- **Dependencies/models/downloads/transfers:** None. Jinky inference/voice, Gina_AI and Music Studio synthesis untouched.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript run, tests or build. Exact PR-head Ubuntu/Windows CI pending; no user-PC Windows desktop/runtime acceptance claimed.
- **Next:** Finish exact v1.6.225 source/documentation archives, review current-main diff, open PR, monitor both hosted CI jobs, fix in-scope failures, merge only after both pass and verify post-merge main. Continue remaining Phase 23 orchestration, remaining studio adapters, authorised transfers, hardware probes and final CUA requirements. CUA remains final; StreamInject undecided; Phase 19 Video Studio standby; Phase 24 undecided.

- **CI correction:** PR #77 initial run 50446832908 failed TypeScript on both platforms: audio-deck-control used unsupported availability available, and the cancellation API test's inline response type omitted optional finishedAt. Corrected availability to partial and the type to include createdAt/optional finishedAt; fresh exact-head rerun pending.

- **API test isolation correction:** PR #77 run 50447149928/50447430563 showed the cancellation integration test contaminated the subsequent bundle assertion because project PUT preserves server-managed generation jobs. Reworked it to queue a real long multi-chunk generation job and moved it after existing generation/bundle assertions. Production endpoint unchanged; fresh exact-head CI pending.


## v1.6.226 — 2026-12-19 — Read-only Blender executable status inspection

- **Verified starting main:** Current main includes PR #75 Music Studio status inspection and PR #77 AudioDeck cancellation (post-merge CI verification recorded in prior handover entries). Working branch: phase-23/jinky-blender-status-inspection.
- **Implemented:** Local-only GET /api/jinky/blender/status; read-only blender-read:blender-status capability; strict loopback adapter; 64 MiB estimate; 16 KiB response cap; five-second timeout; no retries; adapter/planner tests; Ubuntu/Windows workflow registration; in-app catalogue note.
- **Safety:** Returns only whether configured executable exists and a short reason. No path disclosure, Blender process launch, project/add-on/exporter inspection, version check or render.
- **Validation:** GitHub source writes/read-back only. No local checkout, TypeScript, tests/build or Windows desktop/runtime acceptance. Exact PR-head hosted Ubuntu/Windows CI pending.
- **Next:** Archive exact v1.6.226 source/docs, open PR, monitor both platforms, fix in-scope failures, merge only after CI passes and verify post-merge main. Continue remaining Blender operations, dedicated Image/Mask Studio, Live Preview/3D inspection, cross-studio asset routing and final CUA.

- **CI correction:** PR #78 initial run 50448535256 passed TypeScript but the routing test showed Blender status requests also matched the generic 3D generation capability. Added a negative status-intent guard to the generic Blender/3D rule; exact-head rerun pending.

- **CI correction:** PR #78 run 50448809498 failed the Blender status success test because its mock response included executablePath, which the adapter correctly rejects. Removed that field from the valid fixture; the separate unsafe-response test retains the rejection assertion. Exact-head rerun pending.


## v1.6.224 closeout — AudioDeck cancellation merged

- PR #77 merged to main as f97ea21ed245a7e7d015c9e909f0f82893cba495. Exact-head run 50445682854 passed all 50 Ubuntu and 50 Windows steps; post-merge main run 50448019663 passed all 51 Ubuntu and 51 Windows steps.
- Cancellation is a dedicated audio-deck-control capability (128 MiB estimated RAM), separate from the 2,048 MiB Kokoro generation capability. It remains available under resource pressure and still requires one-use user-review approval.
- The merged implementation includes loopback cancel API, AbortController/sidecar propagation, per-project lock serialization with finalization, checkpoint retention, safe job status, adapter/planner/API tests and CI coverage. No local desktop/runtime test is claimed.
- Main currently includes the cancellation merge; subsequent PR #78 Blender status inspection also merged and its main validation passed. Phase 23 is still in progress, not complete.



## v1.6.227 — 2026-12-19 — MusicGen Small task and cancellation checkpoint

- **Verified starting main:** `4c39d5952f3fbabc46e9d1b87795dfff9774ae6c`; PR #79 post-merge validation run 50451212325 passed on Ubuntu and Windows.
- **Working branch:** `phase-23/jinky-musicgen-cancelable-task` (created from the verified main head).
- **User direction:** The user asked to continue Phase 23 without stopping and authorised reasonable suggestions. This checkpoint implements the next bounded task-safety increment; it does not authorise deferred phases, downloads or cross-project transfers.
- **Implemented in source:** Jinky MusicGen Small-only generation adapter; separate low-resource cancellation adapter; strict local API schemas; task executor polls through terminal state, child-process exit and shared-asset publication to retain the exclusive GPU lease; Music Studio retains its active heavy-job lock until worker close; cancellation finalization is not interruptible; capability/resource/planner registration and focused tests/CI steps.
- **Scope boundary:** Only already-cached `facebook/musicgen-small`, prompt/style/mood/tempo and 1–30 seconds. ACE-Step generation/source transformations and Demucs are not exposed to Jinky because the documented ACE-Step API has no cancellation endpoint. Existing Music Studio UI workflows remain separate.
- **Exact paths changed:** `server/services/music-studio-services.ts`; `server/services/jinky-music-studio-generate-adapter.ts`; `server/services/jinky-music-studio-cancel-adapter.ts`; `server/services/jinky-task-services.ts`; `server/services/jinky-creative-capabilities.ts`; `src/data/featureCatalog.ts`; `docs/project/PROJECT_FEATURE_CATALOG.md`; `tests/jinky-music-studio-generate-adapter.test.ts`; `tests/jinky-music-studio-cancel-adapter.test.ts`; `tests/music-studio-cancellation.test.ts`; `tests/jinky-creative-capabilities.test.ts`; `package.json`; `.github/workflows/panelforge-validation.yml`; `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`; `docs/project/BUILD_ROADMAP.md`; `docs/project/PROJECT_CHANGELOG.md`; `docs/project/PROJECT_ISSUES_AND_FIXES.md`; `docs/project/PHASE_DELIVERY_LOG.md`; this handover; exact archives and archive index.
- **Dependencies/models/downloads/transfers:** None. No weights were downloaded; the operation fails if cached MusicGen Small weights are absent. No Gina_AI files/models or external project data were touched.
- **Validation:** GitHub file writes and read-back only so far. No local checkout, TypeScript validation, tests, production build, process-kill integration test or Windows/RTX 3070 Ti runtime acceptance. Hosted Ubuntu/Windows CI is required before merge.
- **Known limitations:** ACE-Step's current documented API provides `/release_task` and `/query_result` but no cancellation route; Jinky does not expose ACE-Step task creation. The exclusive GPU lease is process-local to Jinky task execution and does not coordinate direct studio UI workers or external applications. Hardware preflight remains advisory when live VRAM telemetry is unavailable. Exact model/output licensing remains Unverified.
- **PR / current state:** PR [#80](https://github.com/Whippet-UK/PanelForge/pull/80) is open. The source and documentation archives are present and read back. A final safety adjustment now keeps the exclusive GPU lease reserved if job-status polling becomes unavailable; the branch has advanced beyond the first CI head, so the initial run must not be used for merge approval. Re-check the exact latest PR-head Ubuntu/Windows run after this handover/archive refresh.
- **Next action:** Review any exact-head CI failures, fix in-scope issues, and merge PR #80 only after both Ubuntu and Windows jobs pass. Then continue remaining Phase 23 work: other bounded studio adapters, Blender operation breadth, dedicated Image/Mask Studio, complete Live Preview/3D inspection, shared-asset routing, measured hardware/recovery safeguards and final CUA. Phase 23 is not complete.


## v1.6.228 — 2026-12-19 — AI Studio import checkpoint & AGENTS compliance

- **Repository / Git limitation:** Imported from `Whippet-UK/PanelForge` into an AI Studio cloud preview container. Running `git status` and `git log` returned `fatal: not a git repository (or any of the parent directories): .git`. Branch/head SHA verification, commits, pushes, PR updates/merges (including PR #80 noted in `v1.6.227`), and GitHub Actions CI monitoring cannot be performed from this container.
- **Mandatory reading completed:** `AI_START_HERE.md`, `AGENTS.md`, `docs/WORK_SESSION_HANDOVER.md` (head & tail), `docs/project/BUILD_ROADMAP.md` (head & tail), `docs/project/PROJECT_CHANGELOG.md` (head & tail), `docs/project/PROJECT_ISSUES_AND_FIXES.md` (tail), `docs/project/PHASE_DELIVERY_LOG.md` (tail), `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` (tail), `docs/reference/SOURCE_CODE_LAYOUT.md`, and `docs/retrospective/code-archives/README.md` (tail).
- **Status of changes from initial import normalization:**
  - Deleted `bun.lock` to standardize on npm in AI Studio (`package.json` dependencies unchanged).
  - Updated `.env.example` with missing env var placeholders discovered via source scan (`GEMINI_API_KEY`, `PORT`, `BLENDER_PATH`, `GH_TOKEN`, `GIFSTORY_COMFY_CLIENT_ID`, `GIFSTORY_COMFY_CONSOLE`, `GIF_STORY_PYTHON`, `GINA_COMFYUI_DIR`, `HF_HOME`, `HF_HUB_CACHE`, `JINKY_GIT_ALLOWED_ROOTS`, `JINKY_GIT_BINDINGS_DIR`, `JINKY_SCRAPER_BROWSER_PATH`, `JINKY_TASK_HISTORY_DIR`, `JINKY_VOICE_PYTHON`, `PANELFORGE_GIT_EXECUTABLE`, `PANELFORGE_LIVE_URL`, `PLAYWRIGHT_EXECUTABLE_PATH`, `TORCH_HOME`).
  - No application source (`server.ts`, `server/services/`, `src/`, `tests/`), UI, branding, dependencies, models, downloads, transfers, or `C:\Gina_AI` references were altered.
- **Validation performed (container Linux, Node `v22.24.0`, npm `10.9.9`):**
  - `npm run lint` (`tsc --noEmit`) passed.
  - Vite production build (`compile_applet`) passed.
  - Live server responded HTTP `200` on `GET /` and `GET /api/health` (`{"ok":true,"hasGeminiKey":false}`).
- **Not tested / unverified:** Automated `npm run test:*` suites, GitHub Actions Ubuntu/Windows CI, PR #80 merge state, Windows host runtime, RTX 3070 Ti GPU behavior, and local sidecars (LHM, RTSS/PresentMon, `llama-server`, ComfyUI, SD WebUI Forge, ACE-Step, Blender, Kokoro).
- **Note on Turn 1 process gap:** `bun.lock` deletion and `.env.example` update occurred before reading `AI_START_HERE.md` / `AGENTS.md` and without first archiving the prior `bun.lock` bytes. This checkpoint restores record compliance; `bun.lock` removal and `.env.example` update are captured in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md`.
- **Records updated (local pending batch, NOT committed/pushed):** `.env.example`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, `docs/retrospective/code-archives/README.md`, `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md`.
- **Exact next action:** Before any new feature or code work, confirm the intended scope (for example, continuing Phase 23 specifications such as `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, UI discoverability work per `docs/UI_EXPLANATION_STANDARDS.md`, or syncing these container changes back through a Git-enabled workflow / reviewing PR #80 outside this container). Always consult the relevant spec in `AI_START_HERE.md`'s reading order before editing code.


## v1.6.229 — 2026-12-19 — Read-only Jinkymark Render Studio (SD WebUI Forge) status inspection

- **User instruction:** Continue the build and ignore Git pushing (the user handles pushing externally).
- **Implemented:**
  - Local-only `no-store` `GET /api/local-sd/status` endpoint in `server.ts` probing loopback `http://127.0.0.1:7860` without caller-supplied URLs.
  - `server/services/jinky-render-studio-status-adapter.ts` (`render-studio-read:inspect-status`) with loopback origin check, empty inputs, 7s timeout, cancellation, no retries, 64 KiB cap, strict bounded list parsing (`models`, `samplers`, `loras`, `activeModel`), privacy stripping, and licence reminder.
  - Capability descriptor (`read` permission, 128 MiB estimate), planner rule, and status-intent guard in `server/services/jinky-creative-capabilities.ts`.
  - Task executor registration in `server/services/jinky-task-services.ts`.
  - Tests in `tests/jinky-render-studio-status-adapter.test.ts` and `tests/jinky-creative-capabilities.test.ts`, script in `package.json`, CI step in `.github/workflows/panelforge-validation.yml`, and Help/catalogue updates in `src/data/featureCatalog.ts` and `docs/project/PROJECT_FEATURE_CATALOG.md`.
- **Dependencies/models/downloads/transfers:** None. No `C:\Gina_AI` changes, no model switching, no generation started.
- **Validation performed:** `npm run test:jinky-render-studio-status` (4/4), `npm run test:jinky-creative-capabilities` (24/24), `npm run test:jinky-task-services` (2/2), `tsc --noEmit`, and Vite production build passed in the Linux preview container.
- **Not validated:** Live Windows **SD WebUI Forge** connection and hosted Ubuntu/Windows CI.
- **Exact next action:** Consider adding a read-only `image-studio-read:inspect-status` adapter wrapping `inspectComfyUi` (exposing safe GPU/VRAM/checkpoint availability without leaking provider URLs) or advancing a bounded Creative Asset Registry read/inspect adapter (`creative-asset-registry` list/verify) under Phase 23. Keep Phase 19 Video Studio on standby, Phase 24 undecided, and CUA final.


## v1.6.230 — 2026-12-19 — Compact licence UI, wireframe avatar wiring & read-only Image Studio / Asset Registry adapters

- **User direction:** Continue Phase 23, connect the wireframe avatar, and shrink the oversized licence check UI (user screenshot showed 4 stacked verbose amber cards under Jinky's voice bar and slightly clipped top-right Display Window button).
- **Implemented:**
  - Compact collapsible `ModelLicenseNotice` bar (`aria-expanded`, `aria-controls`, visible non-hover summary warning/counts, deduplicated expanded list).
  - Wired `WireframeVoiceAvatar` into `JinkyServiceWorkspace` with persisted `Avatar` / `Avatar On` toggle, `autoTapSpeechAudio={true}`, `isThinking={generating && !voiceSpeaking}`, docked above Live Action Feed with floating HUD support; adjusted missing-portrait hint position in `WireframeVoiceAvatar.tsx`.
  - Tightened `src/App.tsx` header spacing/labels below `xl` to prevent Display Window button clipping.
  - Added `server/services/jinky-image-studio-status-adapter.ts` (`image-studio-read:inspect-status`, 128 MiB estimate) and `server/services/jinky-creative-asset-inspect-adapter.ts` (`creative-asset-read:inspect-assets`, 64 MiB estimate), registered capabilities/guards in `jinky-creative-capabilities.ts` and executors in `jinky-task-services.ts`.
  - Added unit/routing tests (`tests/jinky-image-studio-status-adapter.test.ts`, `tests/jinky-creative-asset-inspect-adapter.test.ts`, `tests/jinky-creative-capabilities.test.ts`), npm scripts, CI workflow steps, and Help/catalogue updates.
- **Dependencies/models/downloads/transfers:** None. No `C:\Gina_AI` changes, no portrait image generated (animated wireframe sphere placeholder renders cleanly until the user drops `/public/assets/wireframe-avatar.png` or uploads a portrait in Settings).
- **Not validated / gated outside container:** Live Windows runtime acceptance (SD WebUI Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), GitHub Actions CI (push handled externally), dependency approval for any 3D GLB Inspector package (`three`), broader studio write/mask workflows, and final-stage CUA.
- **Exact next action:** On Windows, verify Kokoro TTS lip-sync with the wired `WireframeVoiceAvatar` (and optionally add `/public/assets/wireframe-avatar.png` or upload a portrait via Settings -> Swap portrait), run live probes for `GET /api/local-sd/status`, ComfyUI `image-studio-read`, and `creative-asset-read`, and push/run hosted Ubuntu+Windows CI externally. Keep Phase 19 Video Studio on standby, Phase 24 undecided, and CUA final.


## v1.6.231 — 2026-12-19 — Asset SHA-256 verification adapter & unified live studio health panel

- **Implemented:**
  - `server/services/jinky-creative-asset-verify-adapter.ts` (`creative-asset-read:verify-asset`) with strict `{ assetId, version }` validation, 16 KiB response cap, 7s timeout, cancellation, digest consistency checks, and zero path leakage.
  - `server/services/jinky-studio-health.ts` and local-only `no-store` `GET /api/jinky/studios/health` aggregating real read-only status across Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, and Asset Registry count.
  - Surfaced on-demand **Check studio health** and **Inspect shared assets** (with per-asset **Verify** SHA-256 button) + `InfoTooltip` inside `src/components/jinky/JinkyCreativeRoutePlanner.tsx`.
  - Added tests (`tests/jinky-creative-asset-verify-adapter.test.ts`, `tests/jinky-studio-health.test.ts`, `tests/jinky-creative-capabilities.test.ts`), npm scripts, CI workflow steps, and doc/archive updates.
- **Dependencies/models/downloads/transfers:** None. No `C:\Gina_AI` changes.
- **Not validated / gated outside container:** Live Windows runtime acceptance (Forge, ComfyUI, Kokoro voice lip-sync, ACE-Step, Blender, RTX 3070 Ti), GitHub Actions CI (push handled externally), dependency approval for any 3D GLB Inspector package (`three`), broader studio write/mask workflows, and final-stage CUA.
- **Exact next action:** Run Windows desktop acceptance across local sidecars + Kokoro avatar lip-sync, decide whether to approve any new dependency for 3D GLB inspection, and push/run hosted Ubuntu+Windows CI externally. Keep Phase 19 Video Studio on standby, Phase 24 undecided, and CUA final.


````

## `docs/retrospective/code-archives/README.md`

````markdown
# Versioned exact-source archives

Exact historical snapshots previously stored in the repository root are retained here. Treat them as immutable evidence, not current source. Use the changelog to identify a relevant version.


## Recent source layout and Jinky tool safety increments

- [v1.6.161 — Server TypeScript source relocation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md)
- [v1.6.162 — Corrected service imports and explicit project-write approval](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md)
- [v1.6.163 — Cancellable project reads and bounded transient retries](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md)

- [v1.6.164 — One-use approval for reviewed patches](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md)

- [v1.6.164 — Documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md)


- [v1.6.165 — Bounded GitHub repository activity research](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md)
- [v1.6.165 — Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md)

- [v1.6.166 — AI-managed Git delivery rule and project records](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md)

- [v1.6.167 — PR #5 merge and main delivery closeout](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.167.md)

- [v1.6.168 — Bounded GitHub pull request diff intelligence](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md)
- [v1.6.168 — GitHub pull request review documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md)
- [v1.6.169 — GitHub PR review merge and main verification](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.169.md)

- [v1.6.170 — Jinky capability registry and measured hardware profile](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.170.md)
- [v1.6.170 — Jinky operator specification and project record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.170.md)

- [v1.6.171 — Typed Jinky task-plan validation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.171.md)
- [v1.6.171 — Project specification and delivery record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.171.md)

- [v1.6.172 — Read-only ComfyUI studio adapter](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.172.md)
- [v1.6.172 — Project specification and delivery record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.172.md)

- [v1.6.173 — Approval-gated sequential task execution](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.173.md)
- [v1.6.173 — Phase 23 execution contract and project record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.173.md)


- [v1.6.174 — Server-side one-use Jinky task approval gateway](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.174.md)
- [v1.6.174 — Task approval API and Phase 23 project record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.174.md)


- [v1.6.175 — Approval-gated Image Studio generation adapter](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.175.md)
- [v1.6.175 — Phase 23 Image Studio adapter and UI documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.175.md)


- [v1.6.176 — Generated Image Studio output registration](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.176.md)
- [v1.6.176 — Phase 23 shared-asset registration documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.176.md)


- [v1.6.177 — Explicit project pinning UI for generated assets](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.177.md)
- [v1.6.177 — Phase 23 project asset-linking documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.177.md)

- [v1.6.178 — Measured Jinky task resource preflight](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.178.md)
- [v1.6.178 — Phase 23 resource preflight documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.178.md)

- [v1.6.179 — Live Jinky task progress and Agent Flow foundation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.179.md)
- [v1.6.179 — Phase 23 Agent Flow progress documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.179.md)

- [v1.6.180 — Live ComfyUI VRAM resource probe](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.180.md)
- [v1.6.180 — Phase 23 live GPU resource documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.180.md)

- [v1.6.181 — Persistent Jinky task history](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.181.md)
- [v1.6.181 — Phase 23 persistent task history documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.181.md)

- [v1.6.182 — Interrupted Jinky task reconciliation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.182.md)
- [v1.6.182 — Phase 23 task recovery documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.182.md)

- [v1.6.183 — Pannable Jinky Agent Flow graph canvas](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.183.md)
- [v1.6.183 — Phase 23 Agent Flow graph documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.183.md)


- [v1.6.184 — Exclusive GPU task leases](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.184.md)
- [v1.6.184 — Phase 23 exclusive GPU coordination documentation](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.184.md)


- [v1.6.185 — User-authored multi-step Agent Flow planning](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.185.md)
- [v1.6.185 — Phase 23 multi-step Agent Flow documentation](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.185.md)


- [v1.6.186 — Approved, version-backed workspace editing](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.186.md)
- [v1.6.186 — Phase 23 workspace editing documentation](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.186.md)


- [v1.6.187 — Approved no-overwrite workspace copy](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.187.md)
- [v1.6.187 — Phase 23 workspace copy documentation](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.187.md)


## v1.6.188 — approved workspace move and rename

- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.188.md` — exact move/rename service, runner, approval gateway, Workspace Browser UI and regression tests.
- `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.188.md` — exact Phase 23 specification, roadmap, delivery log, changelog, issue register, feature catalogue and handover snapshots.


## v1.6.189 — approved reversible workspace quarantine and restore

- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.189.md` — exact quarantine/restore services, runner, approval gateway, portable archive handling, Workspace Browser UI and regression tests.
- `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.189.md` — exact Phase 23 specification, roadmap, delivery log, changelog, issue register, feature catalogue and handover snapshots.

- [v1.6.190 — Approved managed workspace folder creation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.190.md)
- [v1.6.190 — Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.190.md)

- [v1.6.191 — Approved bounded workspace text import and export](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.191.md)
- [v1.6.191 — Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.191.md)


## v1.6.192 — Jinky local Git repository binding and read-only preflight

- [Exact source snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.192.md) — complete Git binding/preflight service, Jinky UI, server integration, test suite and configuration snapshots.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.192.md) — exact Phase 23 plan, roadmap, project overview/catalogue, delivery log and handover at this increment.


## v1.6.193 — G1 activity feed and remote-redaction hardening

- [Exact source snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.193.md) — Git repository service, Jinky Git panel and G1 regression tests.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.193.md) — roadmap, changelog, issue register, phase delivery log and handover.

## v1.6.194 — G1 hosted validation and merge checkpoint

- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md) — exact documentation state for the G1 hosted Ubuntu/Windows CI pass, PR #35 merge and remaining Windows desktop runtime acceptance gate.

## v1.6.195 — Roadmap-wide desktop acceptance deferral

- [Exact documentation snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md) — records the user's decision to defer all desktop/runtime testing until the complete PanelForge roadmap is built, and authorises progression to G2 while preserving automated CI and operation-specific approval gates.

## v1.6.196 — Jinky G2A bounded diff preview

- [Exact source, test and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md) — G2A local-only candidate discovery, bounded read-only diff preview, tests, UI and workflow.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.196.md) — exact G2A roadmap, plan, issue, feature catalogue, delivery log and handover records.

## v1.6.197 — G2A merge and G2B staging approval

- [Exact source and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.197.md) — G2B one-use staging approval, literal path staging, UI, tests and CI workflow.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.197.md) — G2A merge evidence, G2B status, safety boundaries, roadmap and handover.


## v1.6.198 — G2B merge and hosted validation

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.198.md) — G2B one-use approval, literal-path staging, UI, corrected test assertions and workflow configuration.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.198.md) — exact G2B merge evidence, validation, safety boundary, roadmap, issue and handover records.undefined

## v1.6.201 — G3B-1 authenticated GitHub policy preflight

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.201.md) — memory-only fine-grained PAT session, authenticated repository/policy preflight, Local Git panel UI and mock API tests.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.201.md) — Phase 23 plan, roadmap, issue/delivery records, feature catalogue and handover state.

## v1.6.202 — G3B-1 merge and hosted validation

- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.202.md) — G3B-1 PR #42 merge evidence, CI validation, updated roadmap/plan, issue register and handover.

## v1.6.203 — G3B-2 implementation in progress

- [Exact source and record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.203.md) — one-use delivery approval, exact staged-index GitHub branch/PR operation, UI, tests and updated project records. Hosted CI and PR review pending.

## v1.6.203 — G3B-2 merge closeout

- [Exact source and record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.203.md) — G3B-2 implementation, tests, PR #44 merge and CI evidence, Phase 23 plan/roadmap, issue and handover updates.


## v1.6.204 — G3C read-only PR checks and review inspection

- [Exact source and project-record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.204.md) — verified PR/session binding, read-only check/review/policy inspection, Local Git panel, tests, Phase 23 plan and project records.


## v1.6.205 — G3D approval-gated pull-request merge

- [Exact source and project-record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.205.md) — session-bound merge assessment, one-use approval, SHA-pinned merge/reconciliation, Local Git panel, tests and updated project records.


- [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.206.md](./PROJECT_CODE_CHANGE_ARCHIVE_v1.6.206.md) — Phase 23 G4 local Git index recovery source, UI, tests and project records.


## v1.6.207 — G3E approval-gated merged delivery branch cleanup
- [Exact source and project-record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.207.md) — remote branch cleanup assessment, one-use approval, UI, tests, G4 merge closeout and G3E implementation handover.


- [v1.6.208 — G3F approval-gated default-branch fast-forward delivery](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.208.md)


## v1.6.209 — G3F pushable commit and CI corrections
- [Exact source, tests and project-record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.209.md) — locally constructed pushable commit object, exact ancestry/fingerprint revalidation, active-ruleset test and corrected hosted-test fixtures.

- **Merge closeout:** PR #51 merged as `708f9c53dd5e4bee7cf53af894c8c609b7214b1d`; exact PR head `dca72fc665ce6146d96280936c3b70e3047d0bf5` passed Ubuntu/Windows hosted CI run [50418741318](https://github.com/Whippet-UK/PanelForge/actions/runs/50418741318).


## v1.6.210 — Jinky approval-gated AudioDeck project creation
- [Exact source and project-record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.210.md) — bounded AudioDeck create-project executor, one-use approval integration, dual-platform test registration and updated Phase 23 records.

## v1.6.211 — AudioDeck project creation merge closeout
- [Exact documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.211.md) — complete handover, changelog, phase delivery log and roadmap after PR #52 merged and hosted Ubuntu/Windows CI passed.

## v1.6.212 — Read-only Jinky AudioDeck project summaries
- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.212.md) — dedicated summary API, read-only Jinky capability/adapter, API and adapter tests, workflow and in-app Help catalogue.
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.212.md) — refreshed after PR #54 merged, including the exact tested head, Ubuntu/Windows CI result, merge SHA and corrected 128 KiB adapter response limit; includes Phase 23 specification, feature catalogue, changelog, phase delivery log, roadmap and handover.


## v1.6.213 — Read-only Jinky AudioDeck generation-job status
- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.213.md) — dedicated job-status API and adapter, capability/task registration, API and adapter/planner tests, Windows-safe export status read/write serialization, package/workflow and in-app Help catalogue.
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.213.md) — Phase 23 specification, feature catalogue, changelog, phase delivery log, roadmap and handover.


## v1.6.214 — Read-only Jinky AudioDeck project index
- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.214.md) — bounded local project-index endpoint, Jinky read-only adapter/capability, API privacy and adapter/planner tests, package/workflow and in-app Help catalogue.
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.214.md) — Phase 23 specification, roadmap, changelog, phase delivery log, project feature catalogue and handover.

## v1.6.215 — AudioDeck project index merge closeout
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.215.md) — updated handover, changelog, roadmap and phase delivery log with PR #57, exact tested head, merge SHA and post-merge CI checkpoint.

## v1.6.216 — Read-only Jinky AudioDeck backup recovery status
- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.216.md) — bounded recovery endpoint, Jinky read-only adapter/capability/planner, API privacy and adapter tests, Help catalogue, package script and dual-platform CI.
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.216.md) — Phase 23 specification, roadmap, changelog, delivery log and work-session handover.


## v1.6.217 — Approval-gated Jinky AudioDeck scene creation

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.217.md) — locked AudioDeck scene endpoint, Jinky adapter/capability registration, strict validation, focused API/adapter/planner tests and dual-platform workflow.
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.217.md) — Phase 23 specification, roadmap, changelog, phase delivery log, project feature catalogue and work-session handover.


## v1.6.218 — Approval-gated Jinky AudioDeck script-row creation and merge closeout
- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.218.md) — AudioDeck draft script-row API, Jinky adapter/capability/task registration, planner routing, feature catalogue, API/adapter tests and dual-platform CI.
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.218.md) — Phase 23 specification, roadmap, changelog, delivery log, issue register, feature catalogue and work-session handover after PR #61 merge and dual-platform validation.


## v1.6.219 — Approval-gated Jinky AudioDeck metadata-only speaker creation
- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.219.md) — AudioDeck speaker API, Jinky adapter/capability/task registration, planner routing, feature catalogue, API/adapter tests and dual-platform CI.
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.219.md) — Phase 23 specification, roadmap, changelog, delivery log, issue register, feature catalogue and work-session handover after PR #63 merge and dual-platform validation.


## v1.6.220 — Read-only Jinky AudioDeck project outline
- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.220.md) — bounded AudioDeck outline endpoint, Jinky read-only adapter/routing, API and adapter tests, in-app Help and Ubuntu/Windows workflow.
- [Exact project-documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.220.md) — Phase 23 specification, roadmap, changelog, delivery log, feature catalogue and work-session handover.


## v1.6.221 — Approval-gated AudioDeck script-row readiness
- Exact source/test/configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.221.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.221.md.


## v1.6.222 — Approval-gated AudioDeck speech generation
- Exact source, tests and configuration snapshots: [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.222.md).
- Exact project documentation snapshots: [PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.222.md).


## v1.6.223 — Approval-gated fixed Blender sphere preset
- Exact source, tests and configuration snapshots: [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.223.md).
- Exact project documentation snapshots: [PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.223.md).


## v1.6.224 — Read-only Music Studio status
- Exact source, tests and configuration snapshots: [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md).
- Exact project documentation snapshots: [PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md).


## v1.6.225 — Approval-gated AudioDeck speech-job cancellation on latest main
- Exact source/test/configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.225.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.225.md.


## v1.6.226 — Read-only Blender executable status inspection
- Exact source/test/configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.226.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.226.md.


## v1.6.224 — AudioDeck speech-job cancellation on current mainline
- Exact source/test/configuration snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.224.md.
- Exact project documentation snapshots: PROJECT_DOCUMENTATION_ARCHIVE_v1.6.224.md.



## v1.6.227 — Approval-gated MusicGen Small generation and worker cancellation
- Exact source, tests and configuration snapshots: [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.227.md](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.227.md).
- Exact project documentation snapshots: [PROJECT_DOCUMENTATION_ARCHIVE_v1.6.227.md](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.227.md).

## v1.6.228 — AI Studio import normalization checkpoint
- Exact configuration snapshot and deleted-file note: [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.228.md).

## v1.6.229 — Read-only Jinkymark Render Studio (SD WebUI Forge) status inspection
- Exact source, test, and configuration snapshots: [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.229.md](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.229.md).

## v1.6.230 — Compact licence UI, wireframe avatar wiring & read-only Image Studio / Asset Registry adapters
- Exact source, test, and configuration snapshots: [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.230.md](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.230.md).

## v1.6.231 — Asset SHA-256 verification adapter & unified live studio health panel
- Exact source, test, and configuration snapshots: [PROJECT_CODE_CHANGE_ARCHIVE_v1.6.231.md](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.231.md).


````


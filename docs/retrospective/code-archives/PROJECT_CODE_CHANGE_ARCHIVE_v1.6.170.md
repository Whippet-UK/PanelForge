# PanelForge exact source archive — v1.6.170

**Date:** 2026-12-18 UTC
**Purpose:** Preserve exact source snapshots for the Jinky capability registry and measured hardware profile increment.



## Exact snapshot: server/services/jinky-capability-registry.ts

```typescript
import type { CreativeAssetMediaFamily } from '../../src/types/creativeAssets.ts';

export type CapabilityAvailability = 'implemented' | 'partial' | 'deferred';
export type CapabilityPermission = 'read' | 'project-write' | 'asset-write' | 'external-write' | 'desktop-control' | 'user-review';
export type CapabilityExecution = 'in-process' | 'local-service' | 'browser' | 'desktop' | 'external-provider';
export type ResourceClass = 'low' | 'moderate' | 'high';

export interface CapabilityResourceDemand {
  estimatedRamMb?: number;
  estimatedVramMb?: number;
  exclusiveGpu?: boolean;
  canRunSequentially: boolean;
}

export interface CreativeCapability {
  id: string;
  purpose: string;
  outputs: readonly string[];
  accepts: readonly CreativeAssetMediaFamily[];
  operations: readonly string[];
  dependencies: readonly string[];
  execution: CapabilityExecution;
  resource: ResourceClass;
  resourceDemand: CapabilityResourceDemand;
  availability: CapabilityAvailability;
  permission: CapabilityPermission;
  notes: string;
  /** Optional live probe. Missing probes remain unknown, never assumed healthy. */
  healthCheck?: () => Promise<'available' | 'unavailable'>;
}

const capabilities = new Map<string, CreativeCapability>();

function validateCapability(capability: CreativeCapability): void {
  if (!/^[a-z0-9][a-z0-9._-]{1,79}$/.test(capability.id)) throw new Error('Capability ID must be a stable lowercase identifier.');
  if (!capability.purpose.trim() || !capability.operations.length) throw new Error('Capability purpose and at least one operation are required.');
  if (!capability.outputs.length) throw new Error('Capability must declare at least one output format or result type.');
  if (!capability.resourceDemand || typeof capability.resourceDemand.canRunSequentially !== 'boolean') throw new Error('Capability resource demand is incomplete.');
}

/** Feature modules register descriptors at startup; no conversational workflow is hard-coded here. */
export function registerCreativeCapability(capability: CreativeCapability): () => void {
  validateCapability(capability);
  if (capabilities.has(capability.id)) throw new Error(`Capability "${capability.id}" is already registered.`);
  capabilities.set(capability.id, capability);
  return () => {
    if (capabilities.get(capability.id) === capability) capabilities.delete(capability.id);
  };
}

export function listRegisteredCreativeCapabilities(): CreativeCapability[] {
  return [...capabilities.values()].sort((a, b) => a.id.localeCompare(b.id));
}

export function getRegisteredCreativeCapability(id: string): CreativeCapability | null {
  return capabilities.get(id) ?? null;
}

/** Resolve model/planner-selected operation IDs against registered metadata. */
export function resolveCreativeCapabilities(operationIds: readonly string[], includeDeferred = false): CreativeCapability[] {
  const requested = new Set(operationIds.map(value => value.trim().toLowerCase()).filter(Boolean));
  return listRegisteredCreativeCapabilities().filter(capability =>
    capability.operations.some(operation => requested.has(operation)) &&
    (includeDeferred || capability.availability !== 'deferred')
  );
}

export async function inspectCapabilityHealth(capability: CreativeCapability): Promise<'available' | 'unavailable' | 'unknown'> {
  if (!capability.healthCheck) return 'unknown';
  try { return await capability.healthCheck(); }
  catch { return 'unavailable'; }
}

```


## Exact snapshot: server/services/jinky-hardware-profile.ts

```typescript
import os from 'node:os';

export interface ClientDisplayProfile {
  width: number;
  height: number;
  devicePixelRatio: number;
}

export interface JinkyHardwareProfile {
  measuredAt: string;
  platform: string;
  architecture: string;
  cpu: { model: string | null; logicalCores: number; availableParallelism: number };
  memory: { totalBytes: number; freeBytes: number; usedBytes: number };
  gpu: { name: string | null; vramTotalMb: number | null; vramFreeMb: number | null; source: 'unavailable' };
  display: ClientDisplayProfile | null;
}

/** Returns only measurements exposed by the current Node host and validated client display data. */
export function getJinkyHardwareProfile(display?: unknown): JinkyHardwareProfile {
  const cpus = os.cpus();
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  let safeDisplay: ClientDisplayProfile | null = null;
  if (display && typeof display === 'object' && !Array.isArray(display)) {
    const candidate = display as Record<string, unknown>;
    const width = Number(candidate.width);
    const height = Number(candidate.height);
    const devicePixelRatio = Number(candidate.devicePixelRatio);
    if (Number.isInteger(width) && width >= 320 && width <= 16384 &&
        Number.isInteger(height) && height >= 240 && height <= 16384 &&
        Number.isFinite(devicePixelRatio) && devicePixelRatio >= 0.5 && devicePixelRatio <= 8) {
      safeDisplay = { width, height, devicePixelRatio };
    }
  }
  return {
    measuredAt: new Date().toISOString(),
    platform: os.platform(),
    architecture: os.arch(),
    cpu: {
      model: cpus[0]?.model?.trim() || null,
      logicalCores: cpus.length,
      availableParallelism: typeof os.availableParallelism === 'function' ? os.availableParallelism() : cpus.length,
    },
    memory: { totalBytes, freeBytes, usedBytes: Math.max(0, totalBytes - freeBytes) },
    // GPU/VRAM is deliberately unavailable until a live, authoritative provider is connected.
    gpu: { name: null, vramTotalMb: null, vramFreeMb: null, source: 'unavailable' },
    display: safeDisplay,
  };
}

```


## Exact snapshot: server/services/jinky-creative-capabilities.ts

```typescript
import type { CreativeAssetMediaFamily } from '../../src/types/creativeAssets.ts';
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
  capability('music-studio', 'Music generation, source transformation and stem workflows', ['music', 'soundtrack', 'audio'], ['wav', 'audio'], ['audio', 'music'], 'high', 'implemented', 'user-review', 'local-service', ['ACE-Step', 'MusicGen'], 'Requires the configured local music engine.', { estimatedRamMb: 4096, estimatedVramMb: 4096, exclusiveGpu: true, canRunSequentially: true }),
  capability('audio-deck', 'Narration, voice production and multitrack audio editing', ['narration', 'voiceover', 'mix', 'audio'], ['wav', 'audio'], ['audio', 'music', 'text'], 'moderate', 'partial', 'user-review', 'local-service', ['Kokoro', 'FFmpeg'], 'Local speech engine and FFmpeg availability must be checked.', { estimatedRamMb: 2048, canRunSequentially: true }),
  capability('render-studio', 'Local diffusion image generation and editing', ['image', 'image-edit'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['SD WebUI Forge'], 'Requires the configured local image engine.', { estimatedRamMb: 2048, estimatedVramMb: 6000, exclusiveGpu: true, canRunSequentially: true }),
  capability('image-studio', 'ComfyUI image generation, editing, inpainting and upscaling', ['image', 'image-edit', 'upscale'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI'], 'Requires compatible local ComfyUI models and nodes.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('gif-story', 'Storyboard stills, animation, interpolation and GIF/MP4/APNG export', ['animation', 'storyboard', 'gif', 'animated-story'], ['gif', 'mp4', 'apng', 'png'], ['image', 'animation', 'audio', 'text'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI', 'FFmpeg', 'RIFE'], 'Prefer MP4 for long/high-frame-rate delivery; GIF size can grow rapidly.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }),
  capability('sensor-panel', 'Live hardware telemetry, dashboards and sensor exports', ['hardware-monitoring', 'dashboard', 'telemetry'], ['csv', 'panelforge-workspace'], ['other', 'text'], 'low', 'implemented', 'read', 'local-service', ['LibreHardwareMonitor', 'RTSS'], 'Only live provider readings are reported; unavailable sensors remain unavailable.'),
  capability('gauge-studio', 'SVG gauge packs and sprite-sheet slicing', ['gauge', 'sprite-sheet', 'vector-asset'], ['svg', 'png'], ['image', 'animation'], 'low', 'implemented', 'project-write', 'in-process', [], 'Generated outputs remain project assets until explicitly saved or exported.'),
  capability('vector-textures', 'Parametric vector bezels and procedural textures', ['vector', 'texture', 'design-asset'], ['svg', 'css', 'dxf', 'png'], ['image', 'text'], 'moderate', 'implemented', 'user-review', 'in-process', [], 'Output formats depend on the selected generator.'),
  capability('font-studio', 'Local font import and typography management', ['font', 'typography'], ['ttf', 'otf', 'woff2'], ['other'], 'low', 'implemented', 'user-review', 'in-process', [], 'Font licensing and redistribution rights require user review.'),
  capability('blender', 'Fixed local Blender primitive asset preset', ['3d', 'model', '3d-asset'], ['glb', 'png'], ['image'], 'high', 'partial', 'user-review', 'local-service', ['Blender'], 'Only the fixed sphere preset is implemented; general Blender operation plans are not available.', { estimatedRamMb: 4096, estimatedVramMb: 4096, exclusiveGpu: true, canRunSequentially: true }),
  capability('game-builder', 'Fixed offline 2D platformer starter', ['game', '2d-game'], ['html', 'javascript', 'zip'], ['image', 'audio', 'music'], 'moderate', 'partial', 'project-write', 'in-process', [], 'Starter template only; arbitrary model-generated execution is not enabled.'),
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

```


## Exact snapshot: tests/jinky-capability-registry.test.ts

```typescript
import test from 'node:test';
import assert from 'node:assert/strict';
import { getRegisteredCreativeCapability, listRegisteredCreativeCapabilities, registerCreativeCapability, resolveCreativeCapabilities } from '../server/services/jinky-capability-registry.ts';
import { CREATIVE_CAPABILITIES } from '../server/services/jinky-creative-capabilities.ts';

test('existing PanelForge features register discoverable capability metadata', () => {
  const ids = listRegisteredCreativeCapabilities().map(item => item.id);
  assert.ok(ids.includes('gif-story'));
  assert.ok(ids.includes('image-studio'));
  assert.ok(ids.includes('creative-asset-registry'));
  assert.ok(ids.includes('computer-use'));
  assert.equal(getRegisteredCreativeCapability('computer-use')?.availability, 'deferred');
  assert.equal(CREATIVE_CAPABILITIES.length, ids.length);
});

test('operation resolution deduplicates operations and excludes deferred tools by default', () => {
  const active = resolveCreativeCapabilities(['animation', 'gif', 'animation']);
  assert.ok(active.some(item => item.id === 'gif-story'));
  assert.ok(!active.some(item => item.id === 'video-studio'));
  assert.ok(resolveCreativeCapabilities(['video-production'], true).some(item => item.id === 'video-studio'));
});

test('new feature modules can register and unregister their capability', () => {
  const item = {
    id: 'test.capability', purpose: 'Test adapter', outputs: ['test'], accepts: ['text'] as const,
    operations: ['test-operation'], dependencies: [], execution: 'in-process' as const,
    resource: 'low' as const, resourceDemand: { canRunSequentially: true },
    availability: 'implemented' as const, permission: 'read' as const, notes: 'Test only.',
  };
  const unregister = registerCreativeCapability(item);
  assert.equal(getRegisteredCreativeCapability(item.id), item);
  assert.throws(() => registerCreativeCapability(item), /already registered/);
  unregister();
  assert.equal(getRegisteredCreativeCapability(item.id), null);
});

```


## Exact snapshot: tests/jinky-hardware-profile.test.ts

```typescript
import test from 'node:test';
import assert from 'node:assert/strict';
import { getJinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';

test('hardware profile reports measured host CPU and memory without inventing GPU values', () => {
  const profile = getJinkyHardwareProfile();
  assert.ok(profile.cpu.logicalCores > 0);
  assert.ok(profile.memory.totalBytes > 0);
  assert.ok(profile.memory.freeBytes >= 0);
  assert.equal(profile.gpu.name, null);
  assert.equal(profile.gpu.vramTotalMb, null);
  assert.equal(profile.gpu.source, 'unavailable');
  assert.equal(profile.display, null);
});

test('client display dimensions are accepted only within safe bounds', () => {
  assert.deepEqual(getJinkyHardwareProfile({ width: 1920, height: 1080, devicePixelRatio: 1.5 }).display,
    { width: 1920, height: 1080, devicePixelRatio: 1.5 });
  assert.equal(getJinkyHardwareProfile({ width: 99999, height: 1080, devicePixelRatio: 1 }).display, null);
  assert.equal(getJinkyHardwareProfile({ width: 1920, height: 1080, devicePixelRatio: 0 }).display, null);
});

```


## Exact snapshot: package.json

```json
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
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts"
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

```

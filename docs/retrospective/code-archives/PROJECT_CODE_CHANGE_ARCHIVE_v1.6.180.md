# v1.6.180 — Code and configuration archive

Exact complete source snapshots for the live ComfyUI VRAM resource probe increment. Archive file is self-referential and is not embedded in itself.


## `server/services/jinky-capability-registry.ts`

`````text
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
  /** Optional authoritative resource telemetry from the capability's actual engine. */
  resourceProbe?: () => Promise<{ gpu: { name: string | null; vramTotalMb: number | null; vramFreeMb: number | null; source: 'comfyui' } | null }>; 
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
  return [...capabilities.values()].filter(capability =>
    capability.operations.some(operation => requested.has(operation)) &&
    (includeDeferred || capability.availability !== 'deferred')
  );
}

export async function inspectCapabilityResources(capability: CreativeCapability): Promise<{ gpu: { name: string | null; vramTotalMb: number | null; vramFreeMb: number | null; source: 'comfyui' } | null } | null> {
  if (!capability.resourceProbe) return null;
  try { return await capability.resourceProbe(); }
  catch { return null; }
}

export async function inspectCapabilityHealth(capability: CreativeCapability): Promise<'available' | 'unavailable' | 'unknown'> {
  if (!capability.healthCheck) return 'unknown';
  try { return await capability.healthCheck(); }
  catch { return 'unavailable'; }
}

`````

## `server/services/jinky-hardware-profile.ts`

`````text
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
  gpu: { name: string | null; vramTotalMb: number | null; vramFreeMb: number | null; source: 'unavailable' | 'comfyui' };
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

`````

## `server/services/jinky-creative-capabilities.ts`

`````text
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
  capability('music-studio', 'Music generation, source transformation and stem workflows', ['music', 'soundtrack', 'audio'], ['wav', 'audio'], ['audio', 'music'], 'high', 'implemented', 'user-review', 'local-service', ['ACE-Step', 'MusicGen'], 'Requires the configured local music engine.', { estimatedRamMb: 4096, estimatedVramMb: 4096, exclusiveGpu: true, canRunSequentially: true }),
  capability('audio-deck', 'Narration, voice production and multitrack audio editing', ['narration', 'voiceover', 'mix', 'audio'], ['wav', 'audio'], ['audio', 'music', 'text'], 'moderate', 'partial', 'user-review', 'local-service', ['Kokoro', 'FFmpeg'], 'Local speech engine and FFmpeg availability must be checked.', { estimatedRamMb: 2048, canRunSequentially: true }),
  capability('render-studio', 'Local diffusion image generation and editing', ['image', 'image-edit'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['SD WebUI Forge'], 'Requires the configured local image engine.', { estimatedRamMb: 2048, estimatedVramMb: 6000, exclusiveGpu: true, canRunSequentially: true }),
  { ...capability('image-studio', 'ComfyUI image generation, editing, inpainting and upscaling', ['image', 'image-edit', 'upscale', 'generate'], ['png', 'webp'], ['image'], 'high', 'implemented', 'user-review', 'local-service', ['ComfyUI'], 'Requires compatible local ComfyUI models and nodes.', { estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true }), healthCheck: async () => (await inspectComfyUi({ timeoutMs: 1500 })).available ? 'available' : 'unavailable',
    resourceProbe: async () => {
      const inspection = await inspectComfyUi({ timeoutMs: 1500 });
      return { gpu: inspection.gpu ? { ...inspection.gpu, source: 'comfyui' as const } : null };
    } },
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

`````

## `server/services/jinky-task-execution.ts`

`````text
import { validateJinkyTaskPlan, type JinkyTaskPlanNode, type JinkyTaskPlanPreview } from './jinky-task-orchestrator.ts';
import { getRegisteredCreativeCapability, inspectCapabilityHealth, inspectCapabilityResources } from './jinky-capability-registry.ts';
import { getJinkyHardwareProfile } from './jinky-hardware-profile.ts';
import { assessJinkyTaskResources, type JinkyResourceAssessment } from './jinky-resource-scheduler.ts';

export type JinkyTaskExecutionStage = 'preflight' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface JinkyTaskExecutionProgress {
  stage: JinkyTaskExecutionStage;
  nodeId?: string;
  capabilityId?: string;
  message: string;
  completedNodeIds: string[];
  totalNodes: number;
}

export interface JinkyTaskNodeExecutionContext {
  signal?: AbortSignal;
  dependencyResults: ReadonlyMap<string, unknown>;
  onProgress: (message: string) => void;
}

export type JinkyTaskNodeExecutor = (
  node: Readonly<JinkyTaskPlanNode>,
  context: JinkyTaskNodeExecutionContext,
) => Promise<unknown>;

export interface JinkyTaskExecutionOptions {
  approvedNodeIds: readonly string[];
  signal?: AbortSignal;
  onProgress?: (progress: JinkyTaskExecutionProgress) => void;
}

export interface JinkyTaskExecutionResult {
  ok: true;
  summary: string;
  executionOrder: string[];
  completedNodeIds: string[];
  outputs: Record<string, unknown>;
  resourceAssessment: JinkyResourceAssessment;
}

export class JinkyTaskExecutionError extends Error {
  constructor(
    public readonly code: 'invalid-plan' | 'approval-required' | 'approval-mismatch' | 'executor-unavailable' | 'capability-unavailable' | 'resource-unavailable' | 'cancelled' | 'node-failed',
    message: string,
    public readonly nodeId?: string,
    public readonly causeValue?: unknown,
  ) {
    super(message);
    this.name = 'JinkyTaskExecutionError';
  }
}

const executors = new Map<string, JinkyTaskNodeExecutor>();
const executorKey = (capabilityId: string, operation: string) => `${capabilityId}:${operation}`;

/** Register a direct service adapter. Registration never grants permission to execute it. */
export function registerJinkyTaskExecutor(
  capabilityId: string,
  operation: string,
  executor: JinkyTaskNodeExecutor,
): () => void {
  const key = executorKey(capabilityId, operation);
  if (!getRegisteredCreativeCapability(capabilityId)) throw new Error(`Cannot register an executor for unknown capability ${capabilityId}.`);
  if (!getRegisteredCreativeCapability(capabilityId)?.operations.includes(operation)) throw new Error(`Capability ${capabilityId} does not declare operation ${operation}.`);
  if (executors.has(key)) throw new Error(`An executor is already registered for ${key}.`);
  executors.set(key, executor);
  return () => { if (executors.get(key) === executor) executors.delete(key); };
}

function emit(
  options: JinkyTaskExecutionOptions,
  stage: JinkyTaskExecutionStage,
  message: string,
  completedNodeIds: string[],
  totalNodes: number,
  node?: JinkyTaskPlanNode,
): void {
  options.onProgress?.({
    stage,
    ...(node ? { nodeId: node.id, capabilityId: node.capabilityId } : {}),
    message: message.slice(0, 500),
    completedNodeIds: [...completedNodeIds],
    totalNodes,
  });
}

/**
 * Execute a validated graph sequentially. Revalidation, exact per-node approvals,
 * handler availability and live health preflight all complete before the first
 * handler is invoked. No implicit retries or parallel dispatch are performed.
 */
export async function executeJinkyTaskPlan(
  preview: JinkyTaskPlanPreview,
  options: JinkyTaskExecutionOptions,
): Promise<JinkyTaskExecutionResult> {
  const validated = validateJinkyTaskPlan(preview?.plan);
  if (!validated.ok) throw new JinkyTaskExecutionError('invalid-plan', validated.errors.join(' '));
  if (validated.executionOrder.join('|') !== preview.executionOrder?.join('|')) {
    throw new JinkyTaskExecutionError('invalid-plan', 'Task plan preview execution order does not match the validated graph.');
  }

  const required = new Set(validated.approvalsRequired.map(item => item.nodeId));
  const supplied = new Set(options.approvedNodeIds);
  if (supplied.size !== options.approvedNodeIds.length || [...supplied].some(id => !/^[a-z][a-z0-9-]{0,39}$/.test(id))) {
    throw new JinkyTaskExecutionError('approval-mismatch', 'Approval list contains duplicate or invalid node IDs.');
  }
  if ([...required].some(id => !supplied.has(id))) {
    throw new JinkyTaskExecutionError('approval-required', 'Every write or user-review node requires explicit approval before execution.');
  }
  if ([...supplied].some(id => !required.has(id))) {
    throw new JinkyTaskExecutionError('approval-mismatch', 'Approval list contains a node that does not require approval in this plan.');
  }

  const nodes = new Map(validated.plan.nodes.map(node => [node.id, node]));
  const handlers = new Map<string, JinkyTaskNodeExecutor>();
  for (const id of validated.executionOrder) {
    const node = nodes.get(id)!;
    const handler = executors.get(executorKey(node.capabilityId, node.operation));
    if (!handler) throw new JinkyTaskExecutionError('executor-unavailable', `No direct executor is registered for ${node.capabilityId}:${node.operation}.`, id);
    handlers.set(id, handler);
  }

  const completedNodeIds: string[] = [];
  emit(options, 'preflight', 'Checking capability availability and live resource telemetry before dispatch.', completedNodeIds, nodes.size);
  if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled before preflight.');

  const health = new Map<string, 'available' | 'unavailable' | 'unknown'>();
  const gpuReadings: Array<{ name: string | null; vramTotalMb: number | null; vramFreeMb: number | null }> = [];
  for (const id of validated.executionOrder) {
    if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled during preflight.');
    const node = nodes.get(id)!;
    if (!health.has(node.capabilityId)) {
      const capability = getRegisteredCreativeCapability(node.capabilityId);
      if (!capability) throw new JinkyTaskExecutionError('invalid-plan', `Capability ${node.capabilityId} is no longer registered.`, id);
      const state = await inspectCapabilityHealth(capability);
      health.set(node.capabilityId, state);
      if (state === 'unavailable') {
        throw new JinkyTaskExecutionError('capability-unavailable', `Capability ${node.capabilityId} is unavailable; no task nodes were started.`, id);
      }
      const telemetry = await inspectCapabilityResources(capability);
      if (telemetry?.gpu) gpuReadings.push(telemetry.gpu);
    }
  }

  const baseProfile = getJinkyHardwareProfile();
  const gpu = gpuReadings.length ? {
    name: [...new Set(gpuReadings.map(item => item.name).filter((name): name is string => Boolean(name)))].join(' / ').slice(0, 160) || null,
    vramTotalMb: gpuReadings.every(item => item.vramTotalMb !== null)
      ? Math.min(...gpuReadings.map(item => item.vramTotalMb as number)) : null,
    vramFreeMb: gpuReadings.every(item => item.vramFreeMb !== null)
      ? Math.min(...gpuReadings.map(item => item.vramFreeMb as number)) : null,
    source: 'comfyui' as const,
  } : baseProfile.gpu;
  const resourceAssessment = assessJinkyTaskResources(validated.declaredPeakDemand, {
    profile: { ...baseProfile, gpu },
  });
  if (resourceAssessment.status === 'blocked') {
    throw new JinkyTaskExecutionError('resource-unavailable', resourceAssessment.blockers.join(' '));
  }
  if (resourceAssessment.warnings.length) {
    emit(options, 'preflight', resourceAssessment.warnings.join(' '), completedNodeIds, nodes.size);
  }

  const results = new Map<string, unknown>();
  for (const id of validated.executionOrder) {
    const node = nodes.get(id)!;
    if (options.signal?.aborted) {
      emit(options, 'cancelled', 'Task execution cancelled; no further nodes will start.', completedNodeIds, nodes.size, node);
      throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled.', id);
    }
    emit(options, 'running', `Starting ${node.capabilityId}:${node.operation}.`, completedNodeIds, nodes.size, node);
    try {
      const output = await handlers.get(id)!(node, {
        signal: options.signal,
        dependencyResults: results,
        onProgress: message => emit(options, 'running', message, completedNodeIds, nodes.size, node),
      });
      if (options.signal?.aborted) {
        emit(options, 'cancelled', 'Task execution cancelled; handler returned after cancellation.', completedNodeIds, nodes.size, node);
        throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled.', id);
      }
      results.set(id, output);
      completedNodeIds.push(id);
      emit(options, 'completed', `Completed ${node.capabilityId}:${node.operation}.`, completedNodeIds, nodes.size, node);
    } catch (error) {
      if (error instanceof JinkyTaskExecutionError) throw error;
      emit(options, 'failed', `Node ${id} failed; dependent and subsequent nodes were not started.`, completedNodeIds, nodes.size, node);
      throw new JinkyTaskExecutionError('node-failed', error instanceof Error ? error.message.slice(0, 400) : 'Task node failed.', id, error);
    }
  }

  return {
    ok: true,
    summary: validated.plan.summary,
    executionOrder: [...validated.executionOrder],
    completedNodeIds,
    outputs: Object.fromEntries(results),
    resourceAssessment,
  };
}

`````

## `server/services/jinky-resource-scheduler.ts`

`````text
import { getJinkyHardwareProfile, type JinkyHardwareProfile } from './jinky-hardware-profile.ts';

export interface JinkyResourceDemand {
  estimatedRamMb: number | null;
  estimatedVramMb: number | null;
  exclusiveGpu: boolean;
  sequentialOnly: boolean;
}

export interface JinkyResourceAssessment {
  status: 'ready' | 'warning' | 'blocked';
  measuredAt: string;
  availableRamMb: number | null;
  usableRamMb: number | null;
  requiredRamMb: number | null;
  availableVramMb: number | null;
  requiredVramMb: number | null;
  warnings: string[];
  blockers: string[];
}

export interface JinkyResourceAssessmentOptions {
  profile?: JinkyHardwareProfile;
  minimumFreeRamMb?: number;
  reserveFraction?: number;
  maxMeasurementAgeMs?: number;
  now?: number;
}

/**
 * Compare declared sequential peak demand with fresh host measurements.
 * Unknown GPU/VRAM stays unknown: it warns, but is never fabricated or treated
 * as free capacity. This is a preflight guard, not a reservation or guarantee.
 */
export function assessJinkyTaskResources(
  demand: JinkyResourceDemand,
  options: JinkyResourceAssessmentOptions = {},
): JinkyResourceAssessment {
  const profile = options.profile ?? getJinkyHardwareProfile();
  const warnings: string[] = [];
  const blockers: string[] = [];
  const now = options.now ?? Date.now();
  const measuredAt = Date.parse(profile.measuredAt);
  const maxAge = options.maxMeasurementAgeMs ?? 60_000;
  const fresh = Number.isFinite(measuredAt) && measuredAt <= now + 5_000 && now - measuredAt <= maxAge;

  if (!fresh) warnings.push('Hardware measurements are stale or have an invalid timestamp; capacity cannot be confirmed.');
  if (!demand.sequentialOnly) blockers.push('The task plan is not marked sequential-only; parallel resource demand is not supported.');
  if (demand.estimatedRamMb !== null && (!Number.isFinite(demand.estimatedRamMb) || demand.estimatedRamMb < 0)) {
    blockers.push('The declared RAM demand is invalid.');
  }
  if (demand.estimatedVramMb !== null && (!Number.isFinite(demand.estimatedVramMb) || demand.estimatedVramMb < 0)) {
    blockers.push('The declared VRAM demand is invalid.');
  }

  const totalRamMb = Number.isFinite(profile.memory.totalBytes) && profile.memory.totalBytes > 0
    ? profile.memory.totalBytes / 1024 / 1024 : null;
  const freeRamMb = Number.isFinite(profile.memory.freeBytes) && profile.memory.freeBytes >= 0
    ? profile.memory.freeBytes / 1024 / 1024 : null;
  const reserveMb = options.minimumFreeRamMb ?? 1536;
  const reserveFraction = options.reserveFraction ?? 0.12;
  const safetyReserveMb = totalRamMb === null ? reserveMb : Math.max(reserveMb, totalRamMb * reserveFraction);
  const usableRamMb = fresh && freeRamMb !== null ? Math.max(0, freeRamMb - safetyReserveMb) : null;

  if (demand.estimatedRamMb === null) warnings.push('RAM demand is not declared; this task cannot be checked against a known estimate.');
  else if (usableRamMb === null) warnings.push('Fresh host RAM measurements are unavailable; RAM capacity cannot be confirmed.');
  else if (demand.estimatedRamMb > usableRamMb) {
    blockers.push(`Task requires ${Math.ceil(demand.estimatedRamMb)} MB RAM, but only ${Math.floor(usableRamMb)} MB is available above the safety reserve.`);
  }

  const freeVramMb = profile.gpu.vramFreeMb;
  if (demand.estimatedVramMb !== null && demand.estimatedVramMb > 0) {
    if (!fresh || freeVramMb === null || !Number.isFinite(freeVramMb) || freeVramMb < 0) {
      warnings.push('GPU/VRAM capacity is unknown; no VRAM headroom is assumed. The task remains sequential and requires its engine health check.');
    } else if (demand.estimatedVramMb > freeVramMb) {
      blockers.push(`Task requires ${Math.ceil(demand.estimatedVramMb)} MB VRAM, but the measured free amount is ${Math.floor(freeVramMb)} MB.`);
    }
  } else if (demand.exclusiveGpu) {
    warnings.push('The task declares exclusive GPU use, but no VRAM estimate is available.');
  }

  if (!fresh && blockers.length === 0) warnings.push('Resource preflight is advisory because current measurements are stale.');
  return {
    status: blockers.length ? 'blocked' : warnings.length ? 'warning' : 'ready',
    measuredAt: profile.measuredAt,
    availableRamMb: !fresh || freeRamMb === null ? null : Math.floor(freeRamMb),
    usableRamMb: usableRamMb === null ? null : Math.floor(usableRamMb),
    requiredRamMb: demand.estimatedRamMb,
    availableVramMb: fresh && freeVramMb !== null && Number.isFinite(freeVramMb) ? Math.floor(freeVramMb) : null,
    requiredVramMb: demand.estimatedVramMb,
    warnings: [...new Set(warnings)],
    blockers,
  };
}

`````

## `tests/jinky-resource-scheduler.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessJinkyTaskResources } from '../server/services/jinky-resource-scheduler.ts';
import type { JinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';

const profile = (overrides: Partial<JinkyHardwareProfile> = {}): JinkyHardwareProfile => ({
  measuredAt: new Date(1_000_000).toISOString(),
  platform: 'win32',
  architecture: 'x64',
  cpu: { model: 'Test CPU', logicalCores: 8, availableParallelism: 8 },
  memory: { totalBytes: 16 * 1024 ** 3, freeBytes: 8 * 1024 ** 3, usedBytes: 8 * 1024 ** 3 },
  gpu: { name: null, vramTotalMb: null, vramFreeMb: null, source: 'unavailable' },
  display: null,
  ...overrides,
});

const demand = {
  estimatedRamMb: 2048,
  estimatedVramMb: 4096,
  exclusiveGpu: true,
  sequentialOnly: true,
};

test('allows sequential work when fresh measured RAM has sufficient headroom and VRAM remains unknown', () => {
  const result = assessJinkyTaskResources(demand, { profile: profile(), now: 1_000_000 });
  assert.equal(result.status, 'warning');
  assert.equal(result.availableRamMb, 8192);
  assert.equal(result.requiredRamMb, 2048);
  assert.equal(result.availableVramMb, null);
  assert.match(result.warnings.join(' '), /VRAM capacity is unknown/);
  assert.deepEqual(result.blockers, []);
});

test('blocks dispatch when declared RAM demand exceeds measured headroom', () => {
  const result = assessJinkyTaskResources({ ...demand, estimatedRamMb: 9000 }, {
    profile: profile(), now: 1_000_000,
  });
  assert.equal(result.status, 'blocked');
  assert.match(result.blockers.join(' '), /requires 9000 MB RAM/);
});

test('blocks dispatch when measured free VRAM is below declared demand', () => {
  const measured = profile({
    gpu: { name: 'Test GPU', vramTotalMb: 8192, vramFreeMb: 2048, source: 'comfyui' },
  });
  const result = assessJinkyTaskResources(demand, { profile: measured, now: 1_000_000 });
  assert.equal(result.status, 'blocked');
  assert.match(result.blockers.join(' '), /requires 4096 MB VRAM/);
});

test('stale measurements are advisory and never presented as current capacity', () => {
  const result = assessJinkyTaskResources(demand, {
    profile: profile(), now: 1_000_000 + 120_000,
  });
  assert.equal(result.status, 'warning');
  assert.equal(result.availableRamMb, null);
  assert.equal(result.usableRamMb, null);
  assert.equal(result.availableVramMb, null);
  assert.match(result.warnings.join(' '), /stale/);
});

test('rejects plans that are not explicitly sequential-only', () => {
  const result = assessJinkyTaskResources({ ...demand, sequentialOnly: false }, {
    profile: profile(), now: 1_000_000,
  });
  assert.equal(result.status, 'blocked');
  assert.match(result.blockers.join(' '), /not marked sequential-only/);
});

`````

## `tests/jinky-task-execution.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerCreativeCapability } from '../server/services/jinky-capability-registry.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError, registerJinkyTaskExecutor } from '../server/services/jinky-task-execution.ts';

function capability(id = 'execution-test', healthCheck?: () => Promise<'available' | 'unavailable'>) {
  return registerCreativeCapability({
    id, purpose: 'Execution test capability', operations: ['run'], outputs: ['result'], accepts: ['text'],
    dependencies: [], execution: 'in-process', resource: 'low',
    resourceDemand: { canRunSequentially: true }, availability: 'implemented',
    permission: 'project-write', notes: 'Test-only capability.', healthCheck,
  });
}

function preview(nodes: Array<Record<string, unknown>>) {
  const result = validateJinkyTaskPlan({ schemaVersion: 1, summary: 'Run an approved test graph.', nodes });
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result;
}

const node = (id: string, dependsOn: string[] = []) => ({
  id, capabilityId: 'execution-test', operation: 'run', purpose: `Execute ${id}.`, dependsOn,
});

test('requires explicit approval for every write node before invoking an executor', async () => {
  const unregisterCapability = capability();
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; return 'ok'; });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: [] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'approval-required',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('executes dependency order sequentially and passes exact dependency results', async () => {
  const unregisterCapability = capability();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async (task, context) => {
    seen.push(task.id);
    if (task.id === 'second') assert.equal(context.dependencyResults.get('first'), 'output:first');
    context.onProgress(`Working on ${task.id}`);
    return `output:${task.id}`;
  });
  try {
    const result = await executeJinkyTaskPlan(preview([node('second', ['first']), node('first')]), {
      approvedNodeIds: ['first', 'second'],
    });
    assert.deepEqual(seen, ['first', 'second']);
    assert.deepEqual(result.completedNodeIds, ['first', 'second']);
    assert.equal(result.outputs.second, 'output:second');
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('stops after a node failure and never starts its dependants', async () => {
  const unregisterCapability = capability();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async task => {
    seen.push(task.id);
    if (task.id === 'first') throw new Error('simulated adapter failure');
    return 'unexpected';
  });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first'), node('second', ['first'])]), {
        approvedNodeIds: ['first', 'second'],
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'node-failed' && error.nodeId === 'first',
    );
    assert.deepEqual(seen, ['first']);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('performs live capability health preflight before any dispatch', async () => {
  const unregisterCapability = capability('execution-test', async () => 'unavailable');
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'capability-unavailable',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('rejects an altered preview order rather than trusting caller-supplied metadata', async () => {
  const unregisterCapability = capability();
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => 'ok');
  try {
    const valid = preview([node('first')]);
    await assert.rejects(
      executeJinkyTaskPlan({ ...valid, executionOrder: ['forged'] }, { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'invalid-plan',
    );
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('cancellation prevents later nodes from starting', async () => {
  const unregisterCapability = capability();
  const controller = new AbortController();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async task => {
    seen.push(task.id);
    controller.abort();
    return 'finished';
  });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first'), node('second')]), {
        approvedNodeIds: ['first', 'second'], signal: controller.signal,
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'cancelled',
    );
    assert.deepEqual(seen, ['first']);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('refuses to start a plan when a direct capability executor is missing', async () => {
  const unregisterCapability = capability();
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'executor-unavailable',
    );
  } finally { unregisterCapability(); }
});


test('blocks dispatch when a capability reports insufficient live ComfyUI VRAM', async () => {
  const unregisterCapability = registerCreativeCapability({
    id: 'execution-vram-test', purpose: 'VRAM preflight test', operations: ['run'], outputs: ['result'],
    accepts: ['text'], dependencies: [], execution: 'in-process', resource: 'low',
    resourceDemand: { estimatedRamMb: 0, estimatedVramMb: 2048, exclusiveGpu: true, canRunSequentially: true },
    availability: 'implemented', permission: 'project-write', notes: 'Test-only capability.',
    resourceProbe: async () => ({ gpu: { name: 'Test GPU', vramTotalMb: 8192, vramFreeMb: 1024, source: 'comfyui' } }),
  });
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-vram-test', 'run', async () => { calls += 1; return 'unexpected'; });
  const plan = validateJinkyTaskPlan({
    schemaVersion: 1, summary: 'Block on insufficient live VRAM.',
    nodes: [{ id: 'first', capabilityId: 'execution-vram-test', operation: 'run', purpose: 'Use a test GPU.' }],
  });
  if (!plan.ok) throw new Error(plan.errors.join(' '));
  try {
    await assert.rejects(
      executeJinkyTaskPlan(plan, { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'resource-unavailable',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

`````

## `tests/jinky-creative-capabilities.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { findCreativeCapabilities, planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';

test('routes mixed deliverables without executing tools', () => {
  const routes = planCreativeRequest('Build a website with music and narration');
  assert.deepEqual(routes.map(r => r.id), ['website-draft', 'music-studio', 'audio-deck']);
});
test('reports deferred capabilities and deduplicates', () => {
  assert.equal(findCreativeCapabilities('  VIDEO ')[0].availability, 'deferred');
  assert.equal(planCreativeRequest('video movie').length, 1);
  assert.deepEqual(planCreativeRequest('hello'), []);
});


test('Image Studio exposes an engine-backed resource probe without claiming static GPU availability', () => {
  const imageStudio = findCreativeCapabilities('generate').find(item => item.id === 'image-studio');
  assert.ok(imageStudio);
  assert.equal(typeof imageStudio.resourceProbe, 'function');
});

`````

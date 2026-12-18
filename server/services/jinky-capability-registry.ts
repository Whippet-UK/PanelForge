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
  /** Optional bounded operation-specific input guidance for the local task planner. */
  operationGuidance?: Readonly<Record<string, string>>;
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

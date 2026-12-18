import './jinky-creative-capabilities.ts';
import { getRegisteredCreativeCapability, type CapabilityPermission, type CreativeCapability } from './jinky-capability-registry.ts';
import type { CreativeAssetReference } from '../../src/types/creativeAssets.ts';

export const MAX_JINKY_TASK_PLAN_NODES = 12;
export const MAX_JINKY_TASK_PLAN_JSON_CHARS = 16_000;

export interface JinkyTaskPlanNode {
  id: string;
  capabilityId: string;
  operation: string;
  purpose: string;
  dependsOn: string[];
  inputAssets: CreativeAssetReference[];
  outputFormats: string[];
  inputs: Record<string, unknown>;
}

export interface JinkyTaskPlan {
  schemaVersion: 1;
  summary: string;
  nodes: JinkyTaskPlanNode[];
}

export interface JinkyTaskPlanApproval {
  nodeId: string;
  capabilityId: string;
  permission: Exclude<CapabilityPermission, 'read'>;
}

export interface JinkyTaskPlanPreview {
  ok: true;
  plan: JinkyTaskPlan;
  executionOrder: string[];
  approvalsRequired: JinkyTaskPlanApproval[];
  warnings: string[];
  declaredPeakDemand: {
    estimatedRamMb: number | null;
    estimatedVramMb: number | null;
    exclusiveGpu: boolean;
    sequentialOnly: true;
  };
}

export interface JinkyTaskPlanRejection {
  ok: false;
  errors: string[];
}

const PLAN_KEYS = new Set(['schemaVersion', 'summary', 'nodes']);
const NODE_KEYS = new Set(['id', 'capabilityId', 'operation', 'purpose', 'dependsOn', 'inputAssets', 'outputFormats', 'inputs']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function onlyKeys(value: Record<string, unknown>, allowed: Set<string>): boolean {
  return Object.keys(value).every(key => allowed.has(key));
}

/** Parse a bounded JSON task plan. The model output is data, never executable code. */
export function parseJinkyTaskPlan(raw: string): unknown {
  if (typeof raw !== 'string' || !raw.trim()) throw new Error('Planner returned no task plan.');
  if (raw.length > MAX_JINKY_TASK_PLAN_JSON_CHARS) throw new Error('Task plan exceeded the size limit.');
  const cleaned = raw.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
  let parsed: unknown;
  try { parsed = JSON.parse(cleaned); }
  catch { throw new Error('Planner response was not valid JSON.'); }
  return parsed;
}

function isSafeTaskInputValue(value: unknown, depth = 0): boolean {
  if (depth > 4) return false;
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return value.length <= 6000;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length <= 12 && value.every(item => isSafeTaskInputValue(item, depth + 1));
  if (!isRecord(value) || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) return false;
  const keys = Object.keys(value);
  return keys.length <= 24 && keys.every(key =>
    /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/.test(key) &&
    !['__proto__', 'prototype', 'constructor'].includes(key) &&
    isSafeTaskInputValue(value[key], depth + 1)
  );
}

function topologicalOrder(nodes: JinkyTaskPlanNode[]): string[] | null {
  const byId = new Map<string, JinkyTaskPlanNode>(nodes.map(node => [node.id, node] as const));
  const indegree = new Map<string, number>(nodes.map(node => [node.id, node.dependsOn.length] as const));
  const dependants = new Map<string, string[]>();
  for (const node of nodes) {
    for (const dependency of node.dependsOn) {
      const next = dependants.get(dependency) ?? [];
      next.push(node.id);
      dependants.set(dependency, next);
    }
  }
  const ready = nodes.filter(node => indegree.get(node.id) === 0).map(node => node.id);
  const ordered: string[] = [];
  while (ready.length) {
    const id = ready.shift()!;
    ordered.push(id);
    for (const dependant of dependants.get(id) ?? []) {
      const remaining = (indegree.get(dependant) ?? 0) - 1;
      indegree.set(dependant, remaining);
      if (remaining === 0) ready.push(dependant);
    }
  }
  return ordered.length === byId.size ? ordered : null;
}

/**
 * Validate a proposed task graph against registered capability metadata.
 * This creates a reviewable plan only: it does not probe engines, grant permissions,
 * reserve resources, call studio services, or execute any node.
 */
export function validateJinkyTaskPlan(value: unknown): JinkyTaskPlanPreview | JinkyTaskPlanRejection {
  const errors: string[] = [];
  if (!isRecord(value) || !onlyKeys(value, PLAN_KEYS)) return { ok: false, errors: ['Task plan must be an object containing only schemaVersion, summary and nodes.'] };
  if (value.schemaVersion !== 1) errors.push('Unsupported task plan schema version.');
  if (typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > 500) errors.push('Task plan summary must contain 1–500 characters.');
  if (!Array.isArray(value.nodes) || value.nodes.length < 1 || value.nodes.length > MAX_JINKY_TASK_PLAN_NODES) {
    errors.push(`Task plan must contain 1–${MAX_JINKY_TASK_PLAN_NODES} nodes.`);
  }
  if (errors.length) return { ok: false, errors };

  const nodes: JinkyTaskPlanNode[] = [];
  const ids = new Set<string>();
  for (let index = 0; index < (value.nodes as unknown[]).length; index++) {
    const candidate = (value.nodes as unknown[])[index];
    if (!isRecord(candidate) || !onlyKeys(candidate, NODE_KEYS)) {
      errors.push(`Node ${index + 1} contains unsupported fields or is not an object.`);
      continue;
    }
    const { id, capabilityId, operation, purpose } = candidate;
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(id)) errors.push(`Node ${index + 1} has an invalid ID.`);
    else if (ids.has(id)) errors.push(`Duplicate task node ID: ${id}.`);
    else ids.add(id);
    if (typeof capabilityId !== 'string' || capabilityId.length > 80) errors.push(`Node ${index + 1} has an invalid capability ID.`);
    if (typeof operation !== 'string' || !operation.trim() || operation.length > 80) errors.push(`Node ${index + 1} has an invalid operation.`);
    if (typeof purpose !== 'string' || !purpose.trim() || purpose.length > 300) errors.push(`Node ${index + 1} has an invalid purpose.`);
    const dependsOn = candidate.dependsOn === undefined ? [] : candidate.dependsOn;
    if (!Array.isArray(dependsOn) || dependsOn.length > MAX_JINKY_TASK_PLAN_NODES || dependsOn.some(item => typeof item !== 'string')) {
      errors.push(`Node ${index + 1} has invalid dependencies.`);
    }
    const inputAssets = candidate.inputAssets === undefined ? [] : candidate.inputAssets;
    const validInputAssets = Array.isArray(inputAssets) && inputAssets.length <= 12 && inputAssets.every(ref =>
      isRecord(ref) && onlyKeys(ref, new Set(['assetId', 'version'])) &&
      typeof ref.assetId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(ref.assetId) &&
      Number.isSafeInteger(ref.version) && (ref.version as number) >= 1
    );
    if (!validInputAssets) errors.push(`Node ${index + 1} has invalid exact-version asset references.`);
    const outputFormats = candidate.outputFormats === undefined ? [] : candidate.outputFormats;
    const inputs = candidate.inputs === undefined ? {} : candidate.inputs;
    const validInputs = isRecord(inputs) && isSafeTaskInputValue(inputs) && JSON.stringify(inputs).length <= 8000;
    if (!validInputs) errors.push(`Node ${index + 1} has invalid or oversized operation inputs.`);
    const validOutputFormats = Array.isArray(outputFormats) && outputFormats.length <= 12 &&
      outputFormats.every(item => typeof item === 'string' && /^[a-z0-9][a-z0-9.+_-]{0,39}$/i.test(item));
    if (!validOutputFormats) errors.push(`Node ${index + 1} has invalid output formats.`);
    const validDependencies = Array.isArray(dependsOn) && dependsOn.length <= MAX_JINKY_TASK_PLAN_NODES &&
      dependsOn.every(item => typeof item === 'string');
    if (typeof id === 'string' && typeof capabilityId === 'string' && typeof operation === 'string' && typeof purpose === 'string' &&
        validDependencies && validInputAssets && validOutputFormats && validInputs) {
      nodes.push({
        id, capabilityId, operation: operation.trim().toLowerCase(), purpose: purpose.trim(),
        dependsOn: [...(dependsOn as string[])],
        inputAssets: (inputAssets as CreativeAssetReference[]).map(ref => ({ assetId: ref.assetId, version: ref.version })),
        outputFormats: (outputFormats as string[]).map(item => item.toLowerCase()),
        inputs: JSON.parse(JSON.stringify(inputs)) as Record<string, unknown>,
      });
    }
  }
  if (errors.length) return { ok: false, errors };

  const byId = new Map<string, JinkyTaskPlanNode>(nodes.map(node => [node.id, node] as const));
  for (const node of nodes) {
    if (new Set(node.dependsOn).size !== node.dependsOn.length) errors.push(`Node ${node.id} contains duplicate dependencies.`);
    for (const dependency of node.dependsOn) {
      if (dependency === node.id) errors.push(`Node ${node.id} cannot depend on itself.`);
      else if (!byId.has(dependency)) errors.push(`Node ${node.id} references missing dependency ${dependency}.`);
    }
  }
  if (errors.length) return { ok: false, errors };

  const approvalsRequired: JinkyTaskPlanApproval[] = [];
  const warnings: string[] = [];
  let estimatedRamMb = 0;
  let estimatedVramMb = 0;
  let hasRamEstimate = false;
  let hasVramEstimate = false;
  let exclusiveGpu = false;

  for (const node of nodes) {
    const capability: CreativeCapability | null = getRegisteredCreativeCapability(node.capabilityId);
    if (!capability) { errors.push(`Node ${node.id} references unregistered capability ${node.capabilityId}.`); continue; }
    if (capability.availability === 'deferred') { errors.push(`Node ${node.id} selects deferred capability ${capability.id}.`); continue; }
    if (!capability.operations.includes(node.operation)) errors.push(`Capability ${capability.id} does not support operation ${node.operation}.`);
    for (const format of node.outputFormats) {
      if (!capability.outputs.some(output => output.toLowerCase() === format)) errors.push(`Capability ${capability.id} does not declare output format ${format}.`);
    }
    if (!capability.resourceDemand.canRunSequentially) errors.push(`Capability ${capability.id} cannot be included in a sequential-only plan.`);
    if (capability.availability === 'partial') warnings.push(`Capability ${capability.id} is only partially implemented.`);
    warnings.push(capability.healthCheck
      ? `Capability ${capability.id} has a health probe, but plan validation does not execute it.`
      : `Capability ${capability.id} has no live health probe; availability is unknown.`);
    if (capability.permission !== 'read') approvalsRequired.push({ nodeId: node.id, capabilityId: capability.id, permission: capability.permission });
    if (capability.resourceDemand.estimatedRamMb !== undefined) {
      if (!Number.isFinite(capability.resourceDemand.estimatedRamMb) || capability.resourceDemand.estimatedRamMb < 0) {
        errors.push(`Capability ${capability.id} has invalid RAM demand metadata.`);
      } else {
        hasRamEstimate = true;
        estimatedRamMb = Math.max(estimatedRamMb, capability.resourceDemand.estimatedRamMb);
      }
    }
    if (capability.resourceDemand.estimatedVramMb !== undefined) {
      if (!Number.isFinite(capability.resourceDemand.estimatedVramMb) || capability.resourceDemand.estimatedVramMb < 0) {
        errors.push(`Capability ${capability.id} has invalid VRAM demand metadata.`);
      } else {
        hasVramEstimate = true;
        estimatedVramMb = Math.max(estimatedVramMb, capability.resourceDemand.estimatedVramMb);
      }
    }
    exclusiveGpu ||= capability.resourceDemand.exclusiveGpu === true;
  }
  if (errors.length) return { ok: false, errors };

  const executionOrder = topologicalOrder(nodes);
  if (!executionOrder) return { ok: false, errors: ['Task plan contains a dependency cycle.'] };
  return {
    ok: true,
    plan: { schemaVersion: 1, summary: (value.summary as string).trim(), nodes },
    executionOrder,
    approvalsRequired,
    warnings: [...new Set(warnings)],
    declaredPeakDemand: {
      estimatedRamMb: hasRamEstimate ? estimatedRamMb : null,
      estimatedVramMb: hasVramEstimate ? estimatedVramMb : null,
      exclusiveGpu,
      sequentialOnly: true,
    },
  };
}

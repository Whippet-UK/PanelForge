# PanelForge v1.6.171 — exact source snapshots

These are the complete file contents for every source/configuration file created or modified in this increment. The archive does not embed itself.

## server/services/jinky-task-orchestrator.ts

```ts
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
const NODE_KEYS = new Set(['id', 'capabilityId', 'operation', 'purpose', 'dependsOn', 'inputAssets', 'outputFormats']);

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
    const validOutputFormats = Array.isArray(outputFormats) && outputFormats.length <= 12 &&
      outputFormats.every(item => typeof item === 'string' && /^[a-z0-9][a-z0-9.+_-]{0,39}$/i.test(item));
    if (!validOutputFormats) errors.push(`Node ${index + 1} has invalid output formats.`);
    const validDependencies = Array.isArray(dependsOn) && dependsOn.length <= MAX_JINKY_TASK_PLAN_NODES &&
      dependsOn.every(item => typeof item === 'string');
    if (typeof id === 'string' && typeof capabilityId === 'string' && typeof operation === 'string' && typeof purpose === 'string' &&
        validDependencies && validInputAssets && validOutputFormats) {
      nodes.push({
        id, capabilityId, operation: operation.trim().toLowerCase(), purpose: purpose.trim(),
        dependsOn: [...(dependsOn as string[])],
        inputAssets: (inputAssets as CreativeAssetReference[]).map(ref => ({ assetId: ref.assetId, version: ref.version })),
        outputFormats: (outputFormats as string[]).map(item => item.toLowerCase()),
      });
    }
  }
  if (errors.length) return { ok: false, errors };

  const byId = new Map(nodes.map(node => [node.id, node]));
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

```

## tests/jinky-task-orchestrator.test.ts

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJinkyTaskPlan, validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';
import { registerCreativeCapability } from '../server/services/jinky-capability-registry.ts';

const validPlan = {
  schemaVersion: 1,
  summary: 'Create an image, then prepare an animation.',
  nodes: [
    { id: 'animate', capabilityId: 'gif-story', operation: 'animation', purpose: 'Animate the approved still.', dependsOn: ['still'], outputFormats: ['mp4'] },
    { id: 'still', capabilityId: 'image-studio', operation: 'image', purpose: 'Create a storyboard still.', dependsOn: [], outputFormats: ['png'] },
  ],
};

test('parses bounded JSON and JSON-fenced task plans', () => {
  assert.deepEqual(parseJinkyTaskPlan(JSON.stringify(validPlan)), validPlan);
  assert.deepEqual(parseJinkyTaskPlan('```json\n' + JSON.stringify(validPlan) + '\n```'), validPlan);
  assert.throws(() => parseJinkyTaskPlan('x'.repeat(16_001)), /size limit/);
  assert.throws(() => parseJinkyTaskPlan('not json'), /valid JSON/);
});

test('validates capabilities, exact output formats and stable dependency order', () => {
  const result = validateJinkyTaskPlan(validPlan);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.executionOrder, ['still', 'animate']);
  assert.deepEqual(result.approvalsRequired.map(item => item.nodeId), ['animate', 'still']);
  assert.equal(result.declaredPeakDemand.sequentialOnly, true);
  assert.equal(result.declaredPeakDemand.estimatedVramMb, 7000);
  assert.ok(result.warnings.some(item => item.includes('no live health probe')));
});

test('rejects unregistered, deferred, unsupported and malformed capabilities', () => {
  const cases = [
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'missing', operation: 'x', purpose: 'x' }] },
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'computer-use', operation: 'computer-use', purpose: 'x' }] },
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'image-studio', operation: 'not-image', purpose: 'x' }] },
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'image-studio', operation: 'image', purpose: 'x', outputFormats: ['exe'] }] },
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'image-studio', operation: 'image', purpose: 'x', surprise: true }] },
  ];
  for (const value of cases) assert.equal(validateJinkyTaskPlan(value).ok, false);
});

test('rejects missing dependencies, duplicate dependencies and dependency cycles', () => {
  assert.equal(validateJinkyTaskPlan({ ...validPlan, nodes: [{ ...validPlan.nodes[0], dependsOn: ['absent'] }] }).ok, false);
  assert.equal(validateJinkyTaskPlan({ ...validPlan, nodes: [{ ...validPlan.nodes[0], dependsOn: ['still', 'still'] }, validPlan.nodes[1]] }).ok, false);
  const cycle = { ...validPlan, nodes: [
    { ...validPlan.nodes[0], dependsOn: ['still'] },
    { ...validPlan.nodes[1], dependsOn: ['animate'] },
  ] };
  assert.equal(validateJinkyTaskPlan(cycle).ok, false);
});

test('keeps asset references version-pinned and rejects invalid versions', () => {
  const plan = { ...validPlan, nodes: [{ id: 'still', capabilityId: 'image-studio', operation: 'image', purpose: 'Use a source.', inputAssets: [{ assetId: 'asset-123', version: 2 }] }] };
  const result = validateJinkyTaskPlan(plan);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.plan.nodes[0].inputAssets, [{ assetId: 'asset-123', version: 2 }]);
  assert.equal(validateJinkyTaskPlan({ ...plan, nodes: [{ ...plan.nodes[0], inputAssets: [{ assetId: 'asset-123', version: 0 }] }] }).ok, false);
  assert.equal(validateJinkyTaskPlan({ ...plan, nodes: [{ ...plan.nodes[0], inputAssets: [null] }] }).ok, false);
});

test('preserves the task-plan review boundary and reports partial capabilities', () => {
  const result = validateJinkyTaskPlan({ ...validPlan, nodes: [{ id: 'draft', capabilityId: 'website-builder', operation: 'web-app', purpose: 'Draft a site.' }] });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.ok(result.approvalsRequired.some(item => item.permission === 'project-write'));
    assert.ok(result.warnings.some(item => item.includes('partially implemented')));
  }
});

test('rejects plans that violate the sequential resource contract', () => {
  const unregister = registerCreativeCapability({
    id: 'parallel-only', purpose: 'Parallel-only test capability', outputs: ['result'], accepts: ['text'] as const,
    operations: ['parallel-test'], dependencies: [], execution: 'in-process', resource: 'low',
    resourceDemand: { canRunSequentially: false }, availability: 'implemented', permission: 'read', notes: 'Test only.',
  });
  try {
    const result = validateJinkyTaskPlan({ schemaVersion: 1, summary: 'Parallel test.', nodes: [
      { id: 'parallel', capabilityId: 'parallel-only', operation: 'parallel-test', purpose: 'Test the scheduling guard.' },
    ] });
    assert.equal(result.ok, false);
  } finally { unregister(); }
});

test('rejects task plans with more than the supported node limit', () => {
  const nodes = Array.from({ length: 13 }, (_, index) => ({
    id: 'node-' + index, capabilityId: 'image-studio', operation: 'image', purpose: 'Create a still.',
  }));
  assert.equal(validateJinkyTaskPlan({ schemaVersion: 1, summary: 'Too many nodes.', nodes }).ok, false);
});

```

## package.json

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
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts tests/jinky-task-orchestrator.test.ts"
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

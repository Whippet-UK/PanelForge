# v1.6.178 — Code and configuration archive

Exact complete repository snapshots at the v1.6.178 delivery branch. Archive files are self-referential records and are not embedded in themselves.


## `server/services/jinky-hardware-profile.ts`

`````text
import os from 'node:os';
import { inspectComfyUi, type ComfyUiInspectionOptions } from './jinky-studio-adapters.ts';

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


/** Add live GPU/VRAM measurements from the configured ComfyUI host when available. */
export async function getJinkyHardwareProfileWithGpu(
  display?: unknown,
  options: ComfyUiInspectionOptions = {},
): Promise<JinkyHardwareProfile> {
  const base = getJinkyHardwareProfile(display);
  try {
    const inspection = await inspectComfyUi(options);
    return {
      ...base,
      gpu: inspection.gpu
        ? { ...inspection.gpu, source: 'comfyui' }
        : base.gpu,
    };
  } catch (error) {
    if (options.signal?.aborted) throw error;
    // CPU/RAM are still valid host measurements; an unavailable GPU remains unknown.
    return base;
  }
}

`````


## `server/services/jinky-resource-scheduler.ts`

`````text
import type { CreativeCapability } from './jinky-capability-registry.ts';
import type { JinkyHardwareProfile } from './jinky-hardware-profile.ts';

export type JinkyResourceDemand = NonNullable<CreativeCapability['resourceDemand']>;
export interface JinkyResourceAssessment {
  status: 'ready' | 'insufficient' | 'unknown';
  availableRamMb: number;
  requiredRamMb: number | null;
  availableVramMb: number | null;
  requiredVramMb: number | null;
  reasons: string[];
  warnings: string[];
}

const MB = 1024 * 1024;
const RAM_RESERVE_MB = 512;
const VRAM_RESERVE_MB = 256;
const GPU_QUEUE_TIMEOUT_MS = 10 * 60 * 1000;

/** Compare declared demand with measured host values; unknown telemetry is never invented. */
export function assessJinkyResourceDemand(
  demand: JinkyResourceDemand | undefined,
  profile: JinkyHardwareProfile,
): JinkyResourceAssessment {
  const availableRamMb = Math.floor(profile.memory.freeBytes / MB);
  const requiredRamMb = typeof demand?.estimatedRamMb === 'number' && demand.estimatedRamMb > 0
    ? Math.ceil(demand.estimatedRamMb + RAM_RESERVE_MB) : null;
  const availableVramMb = profile.gpu.vramFreeMb;
  const requiredVramMb = typeof demand?.estimatedVramMb === 'number' && demand.estimatedVramMb > 0
    ? Math.ceil(demand.estimatedVramMb + VRAM_RESERVE_MB) : null;
  const reasons: string[] = [];
  const warnings: string[] = [];
  let status: JinkyResourceAssessment['status'] = 'ready';

  if (requiredRamMb !== null && availableRamMb < requiredRamMb) {
    status = 'insufficient';
    reasons.push(`Insufficient free system RAM: ${availableRamMb} MB available; ${requiredRamMb} MB required including reserve.`);
  }
  if (requiredVramMb !== null) {
    if (availableVramMb === null) {
      if (status !== 'insufficient') status = 'unknown';
      warnings.push('GPU/VRAM telemetry is unavailable; engine health alone cannot confirm memory headroom.');
    } else if (availableVramMb < requiredVramMb) {
      status = 'insufficient';
      reasons.push(`Insufficient free GPU VRAM: ${availableVramMb} MB available; ${requiredVramMb} MB required including reserve.`);
    }
  }
  if (demand?.exclusiveGpu && requiredVramMb === null) {
    if (status !== 'insufficient') status = 'unknown';
    warnings.push('This capability requires exclusive GPU scheduling, but no VRAM estimate is registered.');
  }
  return { status, availableRamMb, requiredRamMb, availableVramMb, requiredVramMb, reasons, warnings };
}

interface GpuWaiter {
  resolve: (release: () => void) => void;
  reject: (error: Error) => void;
  signal?: AbortSignal;
  onAbort: () => void;
  timer: ReturnType<typeof setTimeout>;
}

let gpuLeaseActive = false;
const gpuWaiters: GpuWaiter[] = [];

function abortError(): Error {
  const error = new Error('Task was cancelled while waiting for the exclusive GPU slot.');
  error.name = 'AbortError';
  return error;
}

function makeRelease(): () => void {
  let released = false;
  return () => {
    if (released) return;
    released = true;
    while (gpuWaiters.length > 0) {
      const waiter = gpuWaiters.shift()!;
      clearTimeout(waiter.timer);
      waiter.signal?.removeEventListener('abort', waiter.onAbort);
      if (waiter.signal?.aborted) {
        waiter.reject(abortError());
        continue;
      }
      waiter.resolve(makeRelease());
      return;
    }
    gpuLeaseActive = false;
  };
}

/** FIFO, cancellation-aware lease for exclusive GPU work across concurrent task plans. */
export async function acquireJinkyResourceLease(
  demand: JinkyResourceDemand | undefined,
  signal?: AbortSignal,
  onWait?: () => void,
): Promise<() => void> {
  if (!demand?.exclusiveGpu) return () => undefined;
  if (signal?.aborted) throw abortError();
  if (!gpuLeaseActive && gpuWaiters.length === 0) {
    gpuLeaseActive = true;
    return makeRelease();
  }
  onWait?.();
  return new Promise<() => void>((resolve, reject) => {
    let waiter: GpuWaiter;
    const onAbort = () => {
      const index = gpuWaiters.indexOf(waiter);
      if (index >= 0) gpuWaiters.splice(index, 1);
      clearTimeout(waiter.timer);
      signal?.removeEventListener('abort', onAbort);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      const index = gpuWaiters.indexOf(waiter);
      if (index >= 0) gpuWaiters.splice(index, 1);
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Timed out waiting for the exclusive GPU resource slot.'));
    }, GPU_QUEUE_TIMEOUT_MS);
    waiter = { resolve, reject, signal, onAbort, timer };
    gpuWaiters.push(waiter);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
  });
}

`````


## `server/services/jinky-task-execution.ts`

`````text
import { validateJinkyTaskPlan, type JinkyTaskPlanNode, type JinkyTaskPlanPreview } from './jinky-task-orchestrator.ts';
import { getRegisteredCreativeCapability, inspectCapabilityHealth } from './jinky-capability-registry.ts';
import { getJinkyHardwareProfileWithGpu, type JinkyHardwareProfile } from './jinky-hardware-profile.ts';
import { acquireJinkyResourceLease, assessJinkyResourceDemand, type JinkyResourceAssessment } from './jinky-resource-scheduler.ts';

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
  /** Internal test seam; never populated from an HTTP request. */
  hardwareProfileProvider?: () => Promise<JinkyHardwareProfile>;
}

export interface JinkyTaskExecutionResult {
  ok: true;
  summary: string;
  executionOrder: string[];
  completedNodeIds: string[];
  outputs: Record<string, unknown>;
  resourceAssessments: Record<string, JinkyResourceAssessment>;
}

export class JinkyTaskExecutionError extends Error {
  constructor(
    public readonly code: 'invalid-plan' | 'approval-required' | 'approval-mismatch' | 'executor-unavailable' | 'capability-unavailable' | 'cancelled' | 'node-failed',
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
  emit(options, 'preflight', 'Checking capability availability before dispatch.', completedNodeIds, nodes.size);
  if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled before preflight.');

  const health = new Map<string, 'available' | 'unavailable' | 'unknown'>();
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
    }
  }

  const resourceAssessments = new Map<string, JinkyResourceAssessment>();
  const resourceCapabilities = [...new Set(validated.executionOrder.map(id => nodes.get(id)!.capabilityId))]
    .map(capabilityId => getRegisteredCreativeCapability(capabilityId)!)
    .filter(capability => Boolean(capability.resourceDemand?.estimatedRamMb || capability.resourceDemand?.estimatedVramMb || capability.resourceDemand?.exclusiveGpu));
  if (resourceCapabilities.length > 0) {
    let profile: JinkyHardwareProfile;
    try {
      profile = options.hardwareProfileProvider
        ? await options.hardwareProfileProvider()
        : await getJinkyHardwareProfileWithGpu(undefined, { signal: options.signal, timeoutMs: 1500 });
    } catch (error) {
      if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled during resource preflight.');
      throw new JinkyTaskExecutionError('capability-unavailable', error instanceof Error ? error.message.slice(0, 300) : 'Hardware resource preflight failed.');
    }
    for (const capability of resourceCapabilities) {
      if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled during resource preflight.');
      const assessment = assessJinkyResourceDemand(capability.resourceDemand, profile);
      resourceAssessments.set(capability.id, assessment);
      if (assessment.status === 'insufficient') {
        throw new JinkyTaskExecutionError('capability-unavailable', assessment.reasons.join(' '), undefined);
      }
      if (assessment.status === 'unknown' && capability.resourceDemand?.exclusiveGpu) {
        throw new JinkyTaskExecutionError(
          'capability-unavailable',
          `GPU resource preflight cannot verify safe VRAM headroom for ${capability.id}: ${assessment.warnings.join(' ')} No GPU work was dispatched.`,
        );
      }
      if (assessment.status === 'unknown') {
        emit(options, 'preflight', assessment.warnings.join(' '), completedNodeIds, nodes.size);
      } else {
        emit(options, 'preflight', `${capability.id} resource preflight passed: ${assessment.availableRamMb} MB free RAM, ${assessment.availableVramMb === null ? 'VRAM unknown' : assessment.availableVramMb + ' MB free VRAM'}.`, completedNodeIds, nodes.size);
      }
    }
  }

  const results = new Map<string, unknown>();
  for (const id of validated.executionOrder) {
    const node = nodes.get(id)!;
    if (options.signal?.aborted) {
      emit(options, 'cancelled', 'Task execution cancelled; no further nodes will start.', completedNodeIds, nodes.size, node);
      throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled.', id);
    }
    emit(options, 'running', `Starting ${node.capabilityId}:${node.operation}.`, completedNodeIds, nodes.size, node);
    const capability = getRegisteredCreativeCapability(node.capabilityId);
    let releaseResource: () => void = () => undefined;
    try {
      releaseResource = await acquireJinkyResourceLease(
        capability?.resourceDemand,
        options.signal,
        () => emit(options, 'running', 'Waiting for the exclusive GPU resource slot; other GPU work is being allowed to finish.', completedNodeIds, nodes.size, node),
      );
      if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled while waiting for resources.', id);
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
      if (options.signal?.aborted || (error instanceof Error && error.name === 'AbortError')) {
        throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled while waiting for resources.', id);
      }
      emit(options, 'failed', `Node ${id} failed; dependent and subsequent nodes were not started.`, completedNodeIds, nodes.size, node);
      throw new JinkyTaskExecutionError('node-failed', error instanceof Error ? error.message.slice(0, 400) : 'Task node failed.', id, error);
    } finally {
      releaseResource();
    }
  }

  return {
    ok: true,
    summary: validated.plan.summary,
    executionOrder: [...validated.executionOrder],
    completedNodeIds,
    outputs: Object.fromEntries(results),
    resourceAssessments: Object.fromEntries(resourceAssessments),
  };
}

`````


## `tests/jinky-hardware-profile.test.ts`

`````text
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


test('async hardware profile reports GPU and VRAM only from live ComfyUI system statistics', async () => {
  const fetchImpl: typeof fetch = async input => {
    if (String(input).endsWith('/system_stats')) {
      return new Response(JSON.stringify({ devices: [{
        name: 'NVIDIA GeForce RTX 3070 Ti',
        vram_total: 8192 * 1024 * 1024,
        vram_free: 7600 * 1024 * 1024,
      }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ CheckpointLoaderSimple: { input: { required: { ckpt_name: [['model.safetensors']] } } } }), { status: 200 });
  };
  const { getJinkyHardwareProfileWithGpu } = await import('../server/services/jinky-hardware-profile.ts');
  const profile = await getJinkyHardwareProfileWithGpu(
    { width: 1920, height: 1080, devicePixelRatio: 1 },
    { fetchImpl },
  );
  assert.equal(profile.gpu.name, 'NVIDIA GeForce RTX 3070 Ti');
  assert.equal(profile.gpu.vramTotalMb, 8192);
  assert.equal(profile.gpu.vramFreeMb, 7600);
  assert.equal(profile.gpu.source, 'comfyui');
  assert.deepEqual(profile.display, { width: 1920, height: 1080, devicePixelRatio: 1 });
});

test('async hardware profile leaves GPU values unknown when ComfyUI telemetry is unavailable', async () => {
  const fetchImpl: typeof fetch = async () => new Response('offline', { status: 503 });
  const { getJinkyHardwareProfileWithGpu } = await import('../server/services/jinky-hardware-profile.ts');
  const profile = await getJinkyHardwareProfileWithGpu(undefined, { fetchImpl });
  assert.equal(profile.gpu.name, null);
  assert.equal(profile.gpu.vramFreeMb, null);
  assert.equal(profile.gpu.source, 'unavailable');
});

`````


## `tests/jinky-task-execution.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerCreativeCapability } from '../server/services/jinky-capability-registry.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError, registerJinkyTaskExecutor } from '../server/services/jinky-task-execution.ts';
import { getJinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';

function capability(id = 'execution-test', healthCheck?: () => Promise<'available' | 'unavailable'>, resourceDemand: Record<string, unknown> = { canRunSequentially: true }) {
  return registerCreativeCapability({
    id, purpose: 'Execution test capability', operations: ['run'], outputs: ['result'], accepts: ['text'],
    dependencies: [], execution: 'in-process', resource: 'low',
    resourceDemand: resourceDemand as any, availability: 'implemented',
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


test('measured resource preflight blocks an operation before any handler dispatch', async () => {
  const unregisterCapability = capability('execution-test', undefined, {
    estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true,
  });
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; return 'ok'; });
  const measured = getJinkyHardwareProfile();
  measured.memory.freeBytes = 4000 * 1024 * 1024;
  measured.gpu = { name: 'NVIDIA GPU', vramTotalMb: 8192, vramFreeMb: 8000, source: 'comfyui' };
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), {
        approvedNodeIds: ['first'],
        hardwareProfileProvider: async () => measured,
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'capability-unavailable',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('unknown VRAM fails closed for exclusive GPU work before handler dispatch', async () => {
  const unregisterCapability = capability('execution-test', undefined, {
    estimatedRamMb: 1, estimatedVramMb: 100, exclusiveGpu: true, canRunSequentially: true,
  });
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; return 'ok'; });
  const measured = getJinkyHardwareProfile();
  measured.memory.freeBytes = 12 * 1024 * 1024 * 1024;
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), {
        approvedNodeIds: ['first'],
        hardwareProfileProvider: async () => measured,
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError &&
        error.code === 'capability-unavailable' && /cannot verify safe VRAM headroom/.test(error.message),
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

`````


## `tests/jinky-resource-scheduler.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { getJinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';
import { acquireJinkyResourceLease, assessJinkyResourceDemand } from '../server/services/jinky-resource-scheduler.ts';
import type { CreativeCapability } from '../server/services/jinky-capability-registry.ts';

const MB = 1024 * 1024;
const demand: NonNullable<CreativeCapability['resourceDemand']> = {
  estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true,
};

function profile(freeRamMb: number, freeVramMb: number | null) {
  const value = getJinkyHardwareProfile();
  value.memory.freeBytes = freeRamMb * MB;
  value.gpu = {
    name: freeVramMb === null ? null : 'NVIDIA GeForce RTX 3070 Ti',
    vramTotalMb: freeVramMb === null ? null : 8192,
    vramFreeMb: freeVramMb,
    source: freeVramMb === null ? 'unavailable' : 'comfyui',
  };
  return value;
}

test('resource assessment uses measured RAM and VRAM plus explicit safety reserves', () => {
  const ready = assessJinkyResourceDemand(demand, profile(12_000, 7600));
  assert.equal(ready.status, 'ready');
  assert.equal(ready.requiredRamMb, 4608);
  assert.equal(ready.requiredVramMb, 7256);
  const lowVram = assessJinkyResourceDemand(demand, profile(12_000, 7200));
  assert.equal(lowVram.status, 'insufficient');
  assert.match(lowVram.reasons.join(' '), /free GPU VRAM/);
  const lowRam = assessJinkyResourceDemand(demand, profile(4000, 7600));
  assert.equal(lowRam.status, 'insufficient');
  assert.match(lowRam.reasons.join(' '), /free system RAM/);
});

test('unknown GPU telemetry stays unknown and is surfaced rather than fabricated', () => {
  const result = assessJinkyResourceDemand(demand, profile(12_000, null));
  assert.equal(result.status, 'unknown');
  assert.equal(result.availableVramMb, null);
  assert.ok(result.warnings.some(item => item.includes('telemetry is unavailable')));
});

test('exclusive GPU leases serialize concurrent plans in FIFO order', async () => {
  const releaseFirst = await acquireJinkyResourceLease(demand);
  let secondAcquired = false;
  const secondPromise = acquireJinkyResourceLease(demand).then(release => {
    secondAcquired = true;
    return release;
  });
  await Promise.resolve();
  assert.equal(secondAcquired, false);
  releaseFirst();
  const releaseSecond = await secondPromise;
  assert.equal(secondAcquired, true);
  releaseSecond();
});

test('a cancelled GPU waiter is removed without releasing the active lease', async () => {
  const releaseFirst = await acquireJinkyResourceLease(demand);
  const controller = new AbortController();
  const pending = acquireJinkyResourceLease(demand, controller.signal);
  controller.abort();
  await assert.rejects(pending, /cancelled/i);
  const controller2 = new AbortController();
  const next = acquireJinkyResourceLease(demand, controller2.signal);
  releaseFirst();
  const releaseNext = await next;
  releaseNext();
});

test('non-exclusive tasks do not occupy the GPU lease', async () => {
  const release = await acquireJinkyResourceLease({ canRunSequentially: true });
  const releaseGpu = await acquireJinkyResourceLease(demand);
  release();
  releaseGpu();
});

`````


## `src/components/jinky/JinkyCreativeRoutePlanner.tsx`

`````text
import React, { useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';

type PreparedTask = {
  approvalId: string;
  preview: {
    plan: { summary: string; nodes: Array<{ id: string; purpose: string; inputs: Record<string, unknown> }> };
    approvalsRequired: Array<{ nodeId: string; permission: string }>;
    warnings: string[];
    declaredPeakDemand: { estimatedVramMb: number | null; estimatedRamMb: number | null; exclusiveGpu: boolean };
  };
};

type GeneratedImage = { dataUrl: string; filename: string };
type RegisteredAsset = { assetId: string; version: number; name: string; sha256: string };
type ResourceAssessment = { status: 'ready' | 'insufficient' | 'unknown'; availableRamMb: number; requiredRamMb: number | null; availableVramMb: number | null; requiredVramMb: number | null; warnings: string[] };

export const JinkyCreativeRoutePlanner: React.FC<{ initialBrief: string; projectId?: string }> = ({ initialBrief, projectId }) => {
  const [brief, setBrief] = useState(initialBrief);
  const [routes, setRoutes] = useState<ReturnType<typeof planCreativeRequest> | null>(null);
  const [prepared, setPrepared] = useState<PreparedTask | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskMessage, setTaskMessage] = useState('');
  const [taskError, setTaskError] = useState('');
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [assets, setAssets] = useState<RegisteredAsset[]>([]);
  const [projectLinkBusy, setProjectLinkBusy] = useState(false);
  const [projectLinkMessage, setProjectLinkMessage] = useState('');
  const [projectLinkError, setProjectLinkError] = useState('');
  const [resourceAssessment, setResourceAssessment] = useState<ResourceAssessment | null>(null);

  const prepareImageTask = async () => {
    setTaskBusy(true);
    setTaskError('');
    setTaskMessage('');
    setImages([]);
    setAssets([]);
    setResourceAssessment(null);
    setProjectLinkMessage('');
    setProjectLinkError('');
    try {
      const response = await fetch('/api/jinky/tasks/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: {
            schemaVersion: 1,
            summary: 'Generate one image in the existing Image Studio pipeline.',
            nodes: [{
              id: 'image-generation',
              capabilityId: 'image-studio',
              operation: 'generate',
              purpose: 'Generate one PNG from the reviewed prompt.',
              dependsOn: [],
              inputAssets: [],
              outputFormats: ['png'],
              inputs: { prompt: brief.trim(), width: 1024, height: 1024, steps: 25, cfg: 6.5 },
            }],
          },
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
    setTaskMessage(approved ? 'Approval accepted. Checking ComfyUI and starting the approved task…' : 'Declining the task…');
    try {
      const response = await fetch('/api/jinky/tasks/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'The task could not be completed.');
      if (!approved) {
        setTaskMessage('Declined. The one-use approval ticket has been consumed; no nodes were started.');
        setPrepared(null);
        return;
      }
      const output = payload?.result?.outputs?.['image-generation'];
      if (!Array.isArray(output?.images)) throw new Error('The task completed without a usable image output.');
      setImages(output.images);
      setAssets(Array.isArray(output.assets) ? output.assets : []);
      setResourceAssessment(payload?.result?.resourceAssessments?.['image-studio'] ?? null);
      setTaskMessage(Array.isArray(output.assets) && output.assets.length ? 'Image Studio generation completed. The PNG is registered as a versioned shared asset.' : 'Image Studio generation completed; the shared asset record was not returned. Save the PNG preview.');
      setPrepared(null);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'The task could not be completed.');
      setPrepared(null);
    } finally {
      setTaskBusy(false);
    }
  };

  const linkAssetToProject = async (asset: RegisteredAsset) => {
    if (!projectId) return;
    setProjectLinkBusy(true);
    setProjectLinkError('');
    setProjectLinkMessage('');
    try {
      const response = await fetch(`/api/jinky/projects/${encodeURIComponent(projectId)}/assets/reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: asset.assetId, version: asset.version }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'The asset could not be linked to this project.');
      setProjectLinkMessage(`Linked exact asset version v${asset.version} to the active project.`);
    } catch (error) {
      setProjectLinkError(error instanceof Error ? error.message : 'The asset could not be linked to this project.');
    } finally {
      setProjectLinkBusy(false);
    }
  };

  const hasImageStudio = Boolean(routes?.some(route => route.id === 'image-studio'));

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Creative route planner</summary>
    <p className="mt-2 text-[10px] text-slate-400">Suggest compatible studio capabilities for a mixed-media brief. Suggestions do not start engines or modify files. Availability describes implementation state, not live engine health.</p>
    <label className="mt-2 block text-[10px] text-slate-400">Creative brief
      <textarea value={brief} onChange={e => { setBrief(e.target.value); setRoutes(null); setPrepared(null); setImages([]); setAssets([]); setTaskMessage(''); setTaskError(''); setProjectLinkMessage(''); setProjectLinkError(''); }} maxLength={6000} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
    </label>
    <button type="button" disabled={!brief.trim() || taskBusy} onClick={() => { setRoutes(planCreativeRequest(brief)); setPrepared(null); setImages([]); setTaskMessage(''); setTaskError(''); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Suggest routes</button>
    {routes && (routes.length ? <ul className="mt-2 space-y-1 text-[10px] text-slate-300">{routes.map(route => <li key={route.id} className="rounded border border-slate-700 p-2"><strong>{route.purpose}</strong> · {route.availability} · {route.resource}<p>{route.notes}</p></li>)}</ul> : <p className="mt-2 text-[10px] text-slate-400">No matching capability found. Refine the brief.</p>)}
    {routes && hasImageStudio && <section className="mt-3 rounded border border-sky-800/60 bg-sky-950/20 p-2">
      <h4 className="text-xs font-semibold text-slate-100">Approval-gated Image Studio generation</h4>
      <p className="mt-1 text-[10px] text-slate-300">Prepare a one-image task using the existing ComfyUI generation route. Defaults: 1024×1024, 25 steps, CFG 6.5. The adapter does not upload references, change models or purge VRAM. Generation starts only after you review and approve the exact plan.</p>
      {!prepared && <button type="button" disabled={taskBusy || !brief.trim()} onClick={prepareImageTask} className="mt-2 rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare generation for approval'}</button>}
      {prepared && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] font-semibold text-slate-100">{prepared.preview.plan.summary}</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-[10px] text-slate-300">{String(prepared.preview.plan.nodes[0]?.inputs.prompt || '')}</p>
        <p className="mt-1 text-[10px] text-slate-400">1024×1024 · 1 image · 25 steps · CFG 6.5 · VRAM purge off</p>
        <p className="mt-1 text-[10px] text-amber-200">Requires explicit approval ({prepared.preview.approvalsRequired.map(item => item.permission).join(', ') || 'review'}). Estimated VRAM metadata: {prepared.preview.declaredPeakDemand.estimatedVramMb === null ? 'unknown' : prepared.preview.declaredPeakDemand.estimatedVramMb + ' MB'}; this is a declared estimate, not live telemetry.</p>
        {prepared.preview.warnings.map((warning, index) => <p key={index} className="mt-1 text-[10px] text-slate-400">{warning}</p>)}
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={taskBusy} onClick={() => decideTask(true)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Approve and generate</button>
          <button type="button" disabled={taskBusy} onClick={() => decideTask(false)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Decline</button>
        </div>
      </div>}
      {taskMessage && <p className="mt-2 text-[10px] text-slate-300">{taskMessage}</p>}
      {taskError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{taskError}</p>}
      {resourceAssessment && <p className={`mt-2 text-[10px] ${resourceAssessment.status === 'ready' ? 'text-emerald-200' : 'text-amber-200'}`}>Measured preflight: {resourceAssessment.availableRamMb} MB free RAM{resourceAssessment.availableVramMb === null ? ' · GPU/VRAM telemetry unknown' : ` · ${resourceAssessment.availableVramMb} MB free VRAM`}{resourceAssessment.requiredVramMb === null ? '' : ` · ${resourceAssessment.requiredVramMb} MB required with reserve`}. {resourceAssessment.warnings.join(' ')}</p>}
      {assets.map(asset => <div key={asset.assetId + ':' + asset.version} className="mt-2 rounded border border-emerald-900/60 p-2">
        <p className="break-all text-[10px] text-emerald-200">Saved in Creative Asset Registry: {asset.name} · v{asset.version} · {asset.assetId} · SHA-256 {asset.sha256}</p>
        {projectId
          ? <button type="button" disabled={projectLinkBusy} onClick={() => linkAssetToProject(asset)} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">{projectLinkBusy ? 'Linking…' : 'Link this exact version to active project'}</button>
          : <p className="mt-2 text-[10px] text-slate-400">No active project. The asset remains available in the shared registry.</p>}
        {projectLinkMessage && <p className="mt-1 text-[10px] text-emerald-200">{projectLinkMessage}</p>}
        {projectLinkError && <p role="alert" className="mt-1 text-[10px] text-rose-300">{projectLinkError}</p>}
      </div>)}
      {images.map((image, index) => <figure key={image.filename + index} className="mt-3">
        <img src={image.dataUrl} alt="Generated Image Studio output" className="max-h-96 max-w-full rounded border border-slate-700 object-contain" />
        <figcaption className="mt-1 text-[10px] text-slate-400">{image.filename} · <a href={image.dataUrl} download={image.filename} className="text-sky-300 underline">Save PNG</a></figcaption>
      </figure>)}
    </section>}
  </details>;
};

`````


## `package.json`

`````text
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
    "test:jinky-resource-scheduler": "tsx --test tests/jinky-resource-scheduler.test.ts",
    "test:jinky-task-approval": "tsx --test tests/jinky-task-approval.test.ts",
    "test:jinky-image-studio-task-adapter": "tsx --test tests/jinky-image-studio-task-adapter.test.ts",
    "test:jinky-task-services": "tsx --test tests/jinky-task-services.test.ts",
    "test:creative-asset-buffer": "tsx --test tests/creative-asset-buffer.test.ts"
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

`````


## `.github/workflows/panelforge-validation.yml`

`````text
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
      group: panelforge-validation-${{ github.ref }}-${{ matrix.os }}
      cancel-in-progress: true
    name: TypeScript, AudioDeck API and production build (${{ matrix.os }})
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
    runs-on: ${{ matrix.os }}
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
      - name: Install FFmpeg (Ubuntu)
        if: runner.os == 'Linux'
        run: sudo apt-get update && sudo apt-get install -y ffmpeg
      - name: Install FFmpeg (Windows)
        if: runner.os == 'Windows'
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
      - name: Test measured hardware resource scheduler
        run: npm run test:jinky-resource-scheduler
      - name: Test server-side task approval tickets
        run: npm run test:jinky-task-approval
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Test approval-gated Image Studio task adapter
        run: npm run test:jinky-image-studio-task-adapter
      - name: Test local Jinky task approval API
        run: npm run test:jinky-task-services
      - name: Test generated Creative Asset registration
        run: npm run test:creative-asset-buffer
      - name: Production build
        run: npm run build

`````

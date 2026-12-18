# v1.6.184 — Code and configuration archive

Exact complete repository snapshots at the v1.6.184 delivery branch. Archive files are self-referential records and are not embedded in themselves.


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


interface ExclusiveGpuWaiter {
  resolve: (release: () => void) => void;
  reject: (error: Error) => void;
  signal?: AbortSignal;
  onAbort: () => void;
  timer: ReturnType<typeof setTimeout>;
}

const EXCLUSIVE_GPU_QUEUE_TIMEOUT_MS = 10 * 60 * 1000;
let exclusiveGpuActive = false;
const exclusiveGpuQueue: ExclusiveGpuWaiter[] = [];

function gpuWaitAbortError(): Error {
  const error = new Error('Task was cancelled while waiting for the exclusive GPU slot.');
  error.name = 'AbortError';
  return error;
}

function createGpuRelease(): () => void {
  let released = false;
  return () => {
    if (released) return;
    released = true;
    while (exclusiveGpuQueue.length > 0) {
      const waiter = exclusiveGpuQueue.shift()!;
      clearTimeout(waiter.timer);
      waiter.signal?.removeEventListener('abort', waiter.onAbort);
      if (waiter.signal?.aborted) {
        waiter.reject(gpuWaitAbortError());
        continue;
      }
      waiter.resolve(createGpuRelease());
      return;
    }
    exclusiveGpuActive = false;
  };
}

/**
 * Process-wide FIFO lease for exclusive GPU nodes. It serializes competing task
 * plans within this PanelForge server process; it is not a cross-process lock.
 */
export async function acquireJinkyExclusiveGpuLease(
  demand: Pick<JinkyResourceDemand, 'exclusiveGpu'> | undefined,
  signal?: AbortSignal,
  onWait?: () => void,
): Promise<() => void> {
  if (!demand?.exclusiveGpu) return () => undefined;
  if (signal?.aborted) throw gpuWaitAbortError();
  if (!exclusiveGpuActive && exclusiveGpuQueue.length === 0) {
    exclusiveGpuActive = true;
    return createGpuRelease();
  }
  onWait?.();
  return new Promise<() => void>((resolve, reject) => {
    let waiter: ExclusiveGpuWaiter;
    const onAbort = () => {
      const index = exclusiveGpuQueue.indexOf(waiter);
      if (index >= 0) exclusiveGpuQueue.splice(index, 1);
      clearTimeout(waiter.timer);
      signal?.removeEventListener('abort', onAbort);
      reject(gpuWaitAbortError());
    };
    const timer = setTimeout(() => {
      const index = exclusiveGpuQueue.indexOf(waiter);
      if (index >= 0) exclusiveGpuQueue.splice(index, 1);
      signal?.removeEventListener('abort', onAbort);
      const error = new Error('Timed out waiting for the exclusive GPU resource slot.');
      error.name = 'TimeoutError';
      reject(error);
    }, EXCLUSIVE_GPU_QUEUE_TIMEOUT_MS);
    waiter = { resolve, reject, signal, onAbort, timer };
    exclusiveGpuQueue.push(waiter);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
  });
}

`````


## `server/services/jinky-task-execution.ts`

`````text
import { validateJinkyTaskPlan, type JinkyTaskPlanNode, type JinkyTaskPlanPreview } from './jinky-task-orchestrator.ts';
import { getRegisteredCreativeCapability, inspectCapabilityHealth, inspectCapabilityResources } from './jinky-capability-registry.ts';
import { getJinkyHardwareProfile } from './jinky-hardware-profile.ts';
import { acquireJinkyExclusiveGpuLease, assessJinkyTaskResources, type JinkyResourceAssessment } from './jinky-resource-scheduler.ts';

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
    const capability = getRegisteredCreativeCapability(node.capabilityId);
    let releaseGpu: () => void = () => undefined;
    try {
      releaseGpu = await acquireJinkyExclusiveGpuLease(
        capability?.resourceDemand,
        options.signal,
        () => emit(options, 'running', 'Waiting for the exclusive GPU slot; another approved task is using the GPU.', completedNodeIds, nodes.size, node),
      );
      if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled while waiting for GPU resources.', id);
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
        throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled while waiting for GPU resources.', id);
      }
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new JinkyTaskExecutionError('resource-unavailable', error.message, id, error);
      }
      emit(options, 'failed', `Node ${id} failed; dependent and subsequent nodes were not started.`, completedNodeIds, nodes.size, node);
      throw new JinkyTaskExecutionError('node-failed', error instanceof Error ? error.message.slice(0, 400) : 'Task node failed.', id, error);
    } finally {
      releaseGpu();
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


## `tests/jinky-resource-scheduler.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { acquireJinkyExclusiveGpuLease, assessJinkyTaskResources } from '../server/services/jinky-resource-scheduler.ts';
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


test('exclusive GPU leases serialize concurrent approved task plans in FIFO order', async () => {
  const releaseFirst = await acquireJinkyExclusiveGpuLease(demand);
  const order: string[] = [];
  const second = acquireJinkyExclusiveGpuLease(demand).then(release => {
    order.push('second');
    return release;
  });
  const third = acquireJinkyExclusiveGpuLease(demand).then(release => {
    order.push('third');
    return release;
  });
  await Promise.resolve();
  assert.deepEqual(order, []);
  releaseFirst();
  const releaseSecond = await second;
  assert.deepEqual(order, ['second']);
  releaseSecond();
  const releaseThird = await third;
  assert.deepEqual(order, ['second', 'third']);
  releaseThird();
});

test('exclusive GPU queue supports cancellation without releasing the active task lease', async () => {
  const releaseFirst = await acquireJinkyExclusiveGpuLease(demand);
  const controller = new AbortController();
  const pending = acquireJinkyExclusiveGpuLease(demand, controller.signal);
  controller.abort();
  await assert.rejects(pending, error => error instanceof Error && error.name === 'AbortError');
  const next = acquireJinkyExclusiveGpuLease(demand);
  releaseFirst();
  const releaseNext = await next;
  releaseNext();
});

test('non-GPU tasks do not wait for or occupy the exclusive GPU lease', async () => {
  const releaseGpu = await acquireJinkyExclusiveGpuLease(demand);
  const releaseCpu = await acquireJinkyExclusiveGpuLease({ exclusiveGpu: false });
  releaseCpu();
  releaseGpu();
});

`````


## `tests/jinky-task-execution.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerCreativeCapability } from '../server/services/jinky-capability-registry.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError, registerJinkyTaskExecutor } from '../server/services/jinky-task-execution.ts';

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


test('task execution waits for another approved exclusive-GPU task to release its lease', async () => {
  const unregisterCapability = capability('execution-test', undefined, {
    estimatedRamMb: 1, exclusiveGpu: true, canRunSequentially: true,
  });
  let calls = 0;
  let announceFirst!: () => void;
  let releaseFirst!: () => void;
  const firstStarted = new Promise<void>(resolve => { announceFirst = resolve; });
  const firstGate = new Promise<void>(resolve => { releaseFirst = resolve; });
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => {
    calls += 1;
    if (calls === 1) {
      announceFirst();
      await firstGate;
    }
    return 'ok';
  });
  try {
    const first = executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: ['first'] });
    await firstStarted;
    const second = executeJinkyTaskPlan(preview([node('second')]), { approvedNodeIds: ['second'] });
    await Promise.resolve();
    assert.equal(calls, 1, 'second GPU executor must wait while first lease is held');
    releaseFirst();
    await Promise.all([first, second]);
    assert.equal(calls, 2);
  } finally {
    releaseFirst?.();
    unregisterExecutor();
    unregisterCapability();
  }
});

`````

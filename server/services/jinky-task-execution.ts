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

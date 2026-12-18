import { validateJinkyTaskPlan, type JinkyTaskPlanNode, type JinkyTaskPlanPreview } from './jinky-task-orchestrator.ts';
import { getRegisteredCreativeCapability, inspectCapabilityHealth, inspectCapabilityResources } from './jinky-capability-registry.ts';
import { getJinkyHardwareProfileWithTelemetry } from './jinky-hardware-profile.ts';
import { acquireJinkyExclusiveGpuLease, assessJinkyTaskResources, type JinkyResourceAssessment } from './jinky-resource-scheduler.ts';
import { resolveCreativeAssetFile } from './creative-asset-services.ts';
import type { JinkyTaskPlan } from './jinky-task-orchestrator.ts';

const TASK_AUDIO_MIME_TYPES = new Set(['audio/wav','audio/x-wav','audio/mpeg','audio/ogg','audio/flac','audio/mp4','audio/aac','audio/webm']);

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
const inputValidators = new Map<string, (node: Readonly<JinkyTaskPlanNode>) => void>();
const executorKey = (capabilityId: string, operation: string) => `${capabilityId}:${operation}`;

/** Register a direct service adapter. Registration never grants permission to execute it. */
export function registerJinkyTaskExecutor(
  capabilityId: string,
  operation: string,
  executor: JinkyTaskNodeExecutor,
  validateInputs?: (node: Readonly<JinkyTaskPlanNode>) => void,
): () => void {
  const key = executorKey(capabilityId, operation);
  if (!getRegisteredCreativeCapability(capabilityId)) throw new Error(`Cannot register an executor for unknown capability ${capabilityId}.`);
  if (!getRegisteredCreativeCapability(capabilityId)?.operations.includes(operation)) throw new Error(`Capability ${capabilityId} does not declare operation ${operation}.`);
  if (executors.has(key)) throw new Error(`An executor is already registered for ${key}.`);
  executors.set(key, executor);
  if (validateInputs) inputValidators.set(key, validateInputs);
  return () => { if (executors.get(key) === executor) { executors.delete(key); inputValidators.delete(key); } };
}

/** Resolve exact asset versions and reject unsupported/mismatched media before approval and dispatch. */
export async function verifyJinkyTaskInputAssets(plan: JinkyTaskPlan): Promise<void> {
  for (const node of plan.nodes) {
    const sourceNodeIds = node.capabilityId === 'audio-mixer' && node.operation === 'mix' && Array.isArray(node.inputs.sourceNodeIds)
      ? node.inputs.sourceNodeIds.filter((value): value is string => typeof value === 'string') : [];
    if (!node.inputAssets.length && !sourceNodeIds.length) continue;
    if (node.capabilityId !== 'audio-mixer' || node.operation !== 'mix') {
      throw new Error('Only AudioDeck mixdown currently accepts source asset references.');
    }
    if (node.inputAssets.length + sourceNodeIds.length < 2 || node.inputAssets.length + sourceNodeIds.length > 8) throw new Error('AudioDeck mixdown requires 2–8 exact audio source references.');
    for (const sourceNodeId of sourceNodeIds) {
      if (!node.dependsOn.includes(sourceNodeId)) throw new Error('AudioDeck sourceNodeIds must also appear in dependsOn.');
      const sourceNode = plan.nodes.find(candidate => candidate.id === sourceNodeId);
      const sourceKey = sourceNode ? sourceNode.capabilityId + ':' + sourceNode.operation : '';
      if (!sourceNode || !['music-studio:music','audio-deck:narration','audio-mixer:mix'].includes(sourceKey) ||
          !sourceNode.outputFormats.some(format => format === 'wav' || format === 'audio')) {
        throw new Error('AudioDeck can consume only WAV/audio outputs from Music Studio, AudioDeck narration or an earlier AudioDeck mixdown.');
      }
    }
    let totalBytes = 0;
    for (const reference of node.inputAssets) {
      const { record } = await resolveCreativeAssetFile(reference.assetId, reference.version);
      if (!['audio', 'music'].includes(record.mediaFamily) || !TASK_AUDIO_MIME_TYPES.has(record.mimeType.toLowerCase())) {
        throw new Error('AudioDeck mixdown accepts only registered audio/music assets.');
      }
      if (record.sizeBytes > 50 * 1024 * 1024) throw new Error('Each AudioDeck source asset is limited to 50 MB.');
      totalBytes += record.sizeBytes;
    }
    if (totalBytes > 200 * 1024 * 1024) throw new Error('AudioDeck mixdown source assets are limited to 200 MB total.');
  }
}

/** Revalidate adapter-specific input contracts before approval and again at dispatch. */
export function validateRegisteredJinkyTaskPlanInputs(plan: { nodes: readonly JinkyTaskPlanNode[] }): void {
  for (const node of plan.nodes) {
    const validator = inputValidators.get(executorKey(node.capabilityId, node.operation));
    if (!validator) continue;
    try { validator(node); }
    catch (error) {
      throw new Error('Task node ' + node.id + ' has invalid ' + node.capabilityId + ':' + node.operation + ' inputs: ' + (error instanceof Error ? error.message : 'input validation failed.'));
    }
  }
}

/** Exact capability operations with a direct executor registered in this process. */
export function listRegisteredJinkyTaskExecutors(): Array<{ capabilityId: string; operation: string }> {
  return [...executors.keys()].map(key => {
    const separator = key.indexOf(':');
    return { capabilityId: key.slice(0, separator), operation: key.slice(separator + 1) };
  }).sort((a, b) => a.capabilityId.localeCompare(b.capabilityId) || a.operation.localeCompare(b.operation));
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

  try { validateRegisteredJinkyTaskPlanInputs(validated.plan); await verifyJinkyTaskInputAssets(validated.plan); }
  catch (error) { throw new JinkyTaskExecutionError('invalid-plan', error instanceof Error ? error.message : 'Task input validation failed.'); }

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

  const baseProfile = await getJinkyHardwareProfileWithTelemetry();
  const comfyName = [...new Set(gpuReadings.map(item => item.name).filter((name): name is string => Boolean(name)))].join(' / ').slice(0, 160) || null;
  const comfyTotal = gpuReadings.length && gpuReadings.every(item => item.vramTotalMb !== null)
    ? Math.min(...gpuReadings.map(item => item.vramTotalMb as number)) : null;
  const comfyFree = gpuReadings.length && gpuReadings.every(item => item.vramFreeMb !== null)
    ? Math.min(...gpuReadings.map(item => item.vramFreeMb as number)) : null;
  const hasComfyTelemetry = Boolean(comfyName || comfyTotal !== null || comfyFree !== null);
  const hasLhmTelemetry = baseProfile.gpu.source === 'librehardwaremonitor';
  const gpu = {
    name: comfyName || baseProfile.gpu.name,
    vramTotalMb: comfyTotal ?? baseProfile.gpu.vramTotalMb,
    vramFreeMb: comfyFree ?? baseProfile.gpu.vramFreeMb,
    source: hasComfyTelemetry && hasLhmTelemetry ? 'combined' as const
      : hasComfyTelemetry ? 'comfyui' as const : baseProfile.gpu.source,
  };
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

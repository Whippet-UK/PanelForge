/**
 * Jinky task resume planner (Phase 23 — resumable checkpoints, v1.6.301).
 *
 * Turns a persisted task-job record into an honest, READ-ONLY description of where an interrupted
 * run stands and what a continuation would involve. It never executes anything and grants no
 * permission:
 *  - no step is re-run automatically; every remaining step needs a fresh one-use approval;
 *  - a step that was in flight when the run stopped is "unconfirmed" (it may have finished, partly
 *    run, or never started in the studio) and must be checked in the studio before it is retried;
 *  - the job history does not store step outputs, so this plan cannot claim completed results are
 *    still usable by later steps.
 *
 * The structural record type below mirrors the fields used from JinkyTaskJobRecord so this module
 * stays pure and independently testable.
 */

export interface JinkyResumeSourceEvent {
  stage: 'preflight' | 'running' | 'completed' | 'failed' | 'cancelled';
  nodeId: string | null;
}

export interface JinkyResumeNodeOutputAsset {
  assetId: string;
  version: number;
  name: string;
  mediaFamily: string;
  sha256: string;
  sizeBytes: number;
}

export interface JinkyResumeNodeOutput {
  capabilityId: string;
  operation: string;
  recordedAt: string;
  jobId?: string;
  message?: string;
  assets: JinkyResumeNodeOutputAsset[];
}

export interface JinkyResumeSourceRecord {
  id: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  errorCode: string | null;
  nodeIds: string[];
  completedNodeIds: string[];
  events: JinkyResumeSourceEvent[];
  capabilityIds?: string[];
  nodeOutputs?: Record<string, JinkyResumeNodeOutput>;
}

export type JinkyResumeNodeState = 'completed' | 'failed' | 'unconfirmed' | 'not-started';

export interface JinkyResumeNode {
  nodeId: string;
  state: JinkyResumeNodeState;
  /** What a person should do about this step before continuing. */
  guidance: string;
  /** Retained public metadata for completed steps when recorded by the job store. */
  output?: JinkyResumeNodeOutput;
}

export interface JinkyTaskResumePlan {
  jobId: string;
  jobStatus: JinkyResumeSourceRecord['status'];
  /** True when a continuation could be planned (advisory only; nothing is started). */
  resumable: boolean;
  reason: string;
  nodes: JinkyResumeNode[];
  completedNodeIds: string[];
  /** Completed nodes that have retained output records (still verify asset availability before skipping). */
  skippableVerifiedNodeIds: string[];
  /** Steps that did not complete, in the recorded plan order. */
  remainingNodeIds: string[];
  /** Steps whose real state must be checked in the studio before any retry. */
  verifyFirstNodeIds: string[];
  /** Always true: continuing needs new approvals, never reuse of old ones. */
  requiresFreshApproval: true;
  /** Always false: this plan never starts or re-runs work. */
  autoExecutes: false;
  /** True when at least one completed node has retained public output metadata. */
  outputsRetained: boolean;
  notes: string[];
}

export interface JinkyTaskRunNodeComparison {
  nodeId: string;
  baseState: JinkyResumeNodeState | 'absent';
  candidateState: JinkyResumeNodeState | 'absent';
  changed: boolean;
  baseAssetCount: number;
  candidateAssetCount: number;
  outputFingerprintChanged: boolean;
}

export interface JinkyTaskRunComparison {
  baseJobId: string;
  candidateJobId: string;
  sameNodeOrder: boolean;
  sameCapabilities: boolean;
  statusChange: `${JinkyResumeSourceRecord['status']} -> ${JinkyResumeSourceRecord['status']}`;
  nodes: JinkyTaskRunNodeComparison[];
  summary: string;
}

const PRE_RUN_REJECTION_CODES = new Set(['invalid-plan']);

const LEGACY_NO_OUTPUTS_NOTE =
  'Task history keeps step status, not step outputs. A remaining step that depends on a completed step cannot be rebuilt from this record; review the plan before approving it again.';
const RETAINED_OUTPUTS_NOTE =
  'Public asset references (ID, version, SHA-256) were retained for completed steps. Confirm each referenced asset still passes integrity verification before skipping that step in a fresh plan.';

/** The step that was in flight when the run stopped: the last "running" event for a non-completed node. */
function findInFlightNode(record: JinkyResumeSourceRecord, completed: ReadonlySet<string>, known: ReadonlySet<string>): string | null {
  for (let i = record.events.length - 1; i >= 0; i -= 1) {
    const event = record.events[i];
    if (event.stage === 'running' && event.nodeId && known.has(event.nodeId) && !completed.has(event.nodeId)) {
      return event.nodeId;
    }
  }
  return null;
}

export function planJinkyTaskResume(record: JinkyResumeSourceRecord): JinkyTaskResumePlan {
  const orderedIds: string[] = [];
  const known = new Set<string>();
  for (const id of record.nodeIds) {
    if (typeof id === 'string' && id && !known.has(id)) {
      known.add(id);
      orderedIds.push(id);
    }
  }
  const completed = new Set(record.completedNodeIds.filter((id) => known.has(id)));
  const inFlight = record.status === 'running' ? null : findInFlightNode(record, completed, known);
  const retainedMap = record.nodeOutputs && typeof record.nodeOutputs === 'object' ? record.nodeOutputs : undefined;

  const nodes: JinkyResumeNode[] = orderedIds.map((nodeId) => {
    if (completed.has(nodeId)) {
      const output = retainedMap?.[nodeId];
      return {
        nodeId,
        state: 'completed',
        guidance: output
          ? output.assets.length > 0
            ? `Completed with ${output.assets.length} retained public asset reference(s). Verify integrity in the Creative Asset Registry before skipping in a new plan.`
            : 'Completed with retained status summary (no file assets). Confirm its state in the studio before skipping.'
          : 'Completed. Not repeated by a continuation; confirm its output still exists in the studio or Creative Asset Registry.',
        ...(output ? { output } : {}),
      };
    }
    if (nodeId === inFlight) {
      if (record.errorCode === 'node-failed') {
        return {
          nodeId,
          state: 'failed',
          guidance: 'This step reported a failure. Read the failure message, fix the cause, and check the studio for partial output before retrying.',
        };
      }
      return {
        nodeId,
        state: 'unconfirmed',
        guidance: 'This step was running when the task stopped, so its real outcome is unknown. Check the studio job and its output before retrying.',
      };
    }
    return { nodeId, state: 'not-started', guidance: 'Did not start. Needs a fresh approval to run.' };
  });

  const completedNodeIds = nodes.filter((n) => n.state === 'completed').map((n) => n.nodeId);
  const skippableVerifiedNodeIds = nodes.filter((n) => n.state === 'completed' && Boolean(n.output)).map((n) => n.nodeId);
  const remainingNodeIds = nodes.filter((n) => n.state !== 'completed').map((n) => n.nodeId);
  const verifyFirstNodeIds = nodes.filter((n) => n.state === 'unconfirmed' || n.state === 'failed').map((n) => n.nodeId);
  const outputsRetained = skippableVerifiedNodeIds.length > 0;

  let resumable = false;
  let reason: string;
  if (record.status === 'running') {
    reason = 'The task is still running in this PanelForge session; wait for it to finish or cancel it first.';
  } else if (record.status === 'completed') {
    reason = 'The task already completed; there is nothing to continue.';
  } else if (record.errorCode && PRE_RUN_REJECTION_CODES.has(record.errorCode)) {
    reason = 'The plan was rejected before any step ran. Correct the plan and prepare it again instead of continuing.';
  } else if (remainingNodeIds.length === 0) {
    reason = 'Every recorded step is already marked complete.';
  } else {
    resumable = true;
    reason =
      record.status === 'cancelled'
        ? `The task was cancelled with ${remainingNodeIds.length} of ${orderedIds.length} step${orderedIds.length === 1 ? '' : 's'} not completed.`
        : `The task stopped with ${remainingNodeIds.length} of ${orderedIds.length} step${orderedIds.length === 1 ? '' : 's'} not completed${
            record.errorCode ? ` (${record.errorCode})` : ''
          }.`;
  }

  const notes: string[] = [
    'Nothing is re-run automatically. Each remaining step needs a fresh one-use approval.',
    outputsRetained ? RETAINED_OUTPUTS_NOTE : LEGACY_NO_OUTPUTS_NOTE,
  ];
  if (verifyFirstNodeIds.length > 0) {
    notes.push(`Check these steps in their studio before retrying: ${verifyFirstNodeIds.join(', ')}.`);
  }

  return {
    jobId: record.id,
    jobStatus: record.status,
    resumable,
    reason,
    nodes,
    completedNodeIds,
    skippableVerifiedNodeIds,
    remainingNodeIds,
    verifyFirstNodeIds,
    requiresFreshApproval: true,
    autoExecutes: false,
    outputsRetained,
    notes,
  };
}

function outputFingerprint(output?: JinkyResumeNodeOutput): string {
  if (!output) return '';
  return output.assets.map((a) => `${a.assetId}@${a.version}:${a.sha256}`).sort().join('|');
}

/** Pure side-by-side comparison of two persisted Jinky task runs (advisory only). */
export function compareJinkyTaskRuns(
  base: JinkyResumeSourceRecord,
  candidate: JinkyResumeSourceRecord,
): JinkyTaskRunComparison {
  const basePlan = planJinkyTaskResume(base);
  const candidatePlan = planJinkyTaskResume(candidate);
  const baseNodeMap = new Map(basePlan.nodes.map((n) => [n.nodeId, n]));
  const candidateNodeMap = new Map(candidatePlan.nodes.map((n) => [n.nodeId, n]));
  const orderedUnion: string[] = [];
  const seen = new Set<string>();
  for (const id of [...basePlan.nodes.map((n) => n.nodeId), ...candidatePlan.nodes.map((n) => n.nodeId)]) {
    if (!seen.has(id)) {
      seen.add(id);
      orderedUnion.push(id);
    }
  }

  const nodes: JinkyTaskRunNodeComparison[] = orderedUnion.map((nodeId) => {
    const b = baseNodeMap.get(nodeId);
    const c = candidateNodeMap.get(nodeId);
    const baseState: JinkyResumeNodeState | 'absent' = b ? b.state : 'absent';
    const candidateState: JinkyResumeNodeState | 'absent' = c ? c.state : 'absent';
    const bFp = outputFingerprint(b?.output);
    const cFp = outputFingerprint(c?.output);
    const outputFingerprintChanged = Boolean((bFp || cFp) && bFp !== cFp);
    return {
      nodeId,
      baseState,
      candidateState,
      changed: baseState !== candidateState || outputFingerprintChanged,
      baseAssetCount: b?.output?.assets.length ?? 0,
      candidateAssetCount: c?.output?.assets.length ?? 0,
      outputFingerprintChanged,
    };
  });

  const baseCaps = [...new Set(base.capabilityIds ?? [])].sort().join(',');
  const candCaps = [...new Set(candidate.capabilityIds ?? [])].sort().join(',');
  const sameNodeOrder =
    basePlan.nodes.length === candidatePlan.nodes.length &&
    basePlan.nodes.every((n, idx) => candidatePlan.nodes[idx]?.nodeId === n.nodeId);

  const improved = nodes.filter((n) => n.baseState !== 'completed' && n.candidateState === 'completed').length;
  const regressed = nodes.filter((n) => n.baseState === 'completed' && n.candidateState !== 'completed').length;
  const hashChanged = nodes.filter((n) => n.outputFingerprintChanged).length;
  const unchanged = nodes.filter((n) => !n.changed).length;
  const parts: string[] = [];
  if (improved > 0) parts.push(`${improved} completed newly`);
  if (regressed > 0) parts.push(`${regressed} no longer complete`);
  if (hashChanged > 0) parts.push(`${hashChanged} output changed`);
  if (unchanged > 0) parts.push(`${unchanged} unchanged`);

  return {
    baseJobId: base.id,
    candidateJobId: candidate.id,
    sameNodeOrder,
    sameCapabilities: baseCaps === candCaps,
    statusChange: `${base.status} -> ${candidate.status}`,
    nodes,
    summary: parts.length > 0 ? parts.join(', ') : 'No steps recorded.',
  };
}

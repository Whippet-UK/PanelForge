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

export interface JinkyResumeSourceRecord {
  id: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  errorCode: string | null;
  nodeIds: string[];
  completedNodeIds: string[];
  events: JinkyResumeSourceEvent[];
}

export type JinkyResumeNodeState = 'completed' | 'failed' | 'unconfirmed' | 'not-started';

export interface JinkyResumeNode {
  nodeId: string;
  state: JinkyResumeNodeState;
  /** What a person should do about this step before continuing. */
  guidance: string;
}

export interface JinkyTaskResumePlan {
  jobId: string;
  jobStatus: JinkyResumeSourceRecord['status'];
  /** True when a continuation could be planned (advisory only; nothing is started). */
  resumable: boolean;
  reason: string;
  nodes: JinkyResumeNode[];
  completedNodeIds: string[];
  /** Steps that did not complete, in the recorded plan order. */
  remainingNodeIds: string[];
  /** Steps whose real state must be checked in the studio before any retry. */
  verifyFirstNodeIds: string[];
  /** Always true: continuing needs new approvals, never reuse of old ones. */
  requiresFreshApproval: true;
  /** Always false: this plan never starts or re-runs work. */
  autoExecutes: false;
  /** Always false: task history does not retain step outputs. */
  outputsRetained: false;
  notes: string[];
}

const PRE_RUN_REJECTION_CODES = new Set(['invalid-plan']);

const BASE_NOTES: readonly string[] = [
  'Nothing is re-run automatically. Each remaining step needs a fresh one-use approval.',
  'Task history keeps step status, not step outputs. A remaining step that depends on a completed step cannot be rebuilt from this record; review the plan before approving it again.',
];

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

  const nodes: JinkyResumeNode[] = orderedIds.map((nodeId) => {
    if (completed.has(nodeId)) {
      return {
        nodeId,
        state: 'completed',
        guidance: 'Completed. Not repeated by a continuation; confirm its output still exists in the studio or Creative Asset Registry.',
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
  const remainingNodeIds = nodes.filter((n) => n.state !== 'completed').map((n) => n.nodeId);
  const verifyFirstNodeIds = nodes.filter((n) => n.state === 'unconfirmed' || n.state === 'failed').map((n) => n.nodeId);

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

  const notes = [...BASE_NOTES];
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
    remainingNodeIds,
    verifyFirstNodeIds,
    requiresFreshApproval: true,
    autoExecutes: false,
    outputsRetained: false,
    notes,
  };
}

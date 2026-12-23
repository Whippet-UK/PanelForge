import { randomUUID } from 'node:crypto';
import type { JinkyTaskPlanPreview } from './jinky-task-orchestrator.ts';

export interface JinkyTaskApprovalMetadata {
  parentJobId?: string;
  skippedNodeIds?: string[];
}

const APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_APPROVALS = 100;
type PendingTaskApproval = {
  preview: JinkyTaskPlanPreview;
  metadata?: JinkyTaskApprovalMetadata;
  expiresAt: number;
};
const pending = new Map<string, PendingTaskApproval>();

function expire(now: number): void {
  for (const [id, entry] of pending) if (entry.expiresAt <= now) pending.delete(id);
}

/** Store a sanitized, validated preview for a short-lived, one-use approval decision. */
export function prepareJinkyTaskApproval(
  preview: JinkyTaskPlanPreview,
  now = Date.now(),
  metadata?: JinkyTaskApprovalMetadata,
) {
  expire(now);
  if (pending.size >= MAX_PENDING_APPROVALS) throw new Error('Too many pending task approvals. Try again shortly.');
  const approvalId = randomUUID();
  const copy: JinkyTaskPlanPreview = {
    ok: true,
    plan: {
      schemaVersion: 1,
      summary: preview.plan.summary,
      nodes: preview.plan.nodes.map(node => ({
        id: node.id, capabilityId: node.capabilityId, operation: node.operation, purpose: node.purpose,
        dependsOn: [...node.dependsOn],
        inputAssets: node.inputAssets.map(ref => ({ assetId: ref.assetId, version: ref.version })),
        outputFormats: [...node.outputFormats],
        inputs: JSON.parse(JSON.stringify(node.inputs)) as Record<string, unknown>,
      })),
    },
    executionOrder: [...preview.executionOrder],
    approvalsRequired: preview.approvalsRequired.map(item => ({ ...item })),
    warnings: [...preview.warnings],
    declaredPeakDemand: { ...preview.declaredPeakDemand },
  };
  const safeMetadata: JinkyTaskApprovalMetadata | undefined = metadata
    ? {
        ...(typeof metadata.parentJobId === 'string' ? { parentJobId: metadata.parentJobId } : {}),
        ...(Array.isArray(metadata.skippedNodeIds) ? { skippedNodeIds: [...metadata.skippedNodeIds] } : {}),
      }
    : undefined;
  pending.set(approvalId, { preview: copy, ...(safeMetadata ? { metadata: safeMetadata } : {}), expiresAt: now + APPROVAL_TTL_MS });
  return { approvalId, expiresInMs: APPROVAL_TTL_MS };
}

/** Consume a ticket exactly once; callers derive approved node IDs from the stored preview. */
export function consumeJinkyTaskApproval(approvalId: unknown, approved: boolean, now = Date.now()):
  | { status: 'approved'; preview: JinkyTaskPlanPreview; metadata?: JinkyTaskApprovalMetadata }
  | { status: 'rejected' }
  | { status: 'invalid' } {
  expire(now);
  if (typeof approvalId !== 'string') return { status: 'invalid' };
  const entry = pending.get(approvalId);
  if (!entry) return { status: 'invalid' };
  pending.delete(approvalId);
  if (!approved) return { status: 'rejected' };
  return { status: 'approved', preview: entry.preview, ...(entry.metadata ? { metadata: entry.metadata } : {}) };
}

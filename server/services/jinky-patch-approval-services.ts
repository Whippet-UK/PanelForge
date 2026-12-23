import { randomUUID } from 'node:crypto';

export interface JinkyPatchApprovalPayload {
  projectId: string | null;
  files: Array<{ path: string; baseHash: string }>;
  patch: string;
}
type PendingPatchApproval = { payload: JinkyPatchApprovalPayload; expiresAt: number };
const APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_APPROVALS = 100;
const pending = new Map<string, PendingPatchApproval>();

function expire(now: number): void {
  for (const [id, entry] of pending) if (entry.expiresAt <= now) pending.delete(id);
}

/** Stores an exact validated patch and its base hashes without changing workspace files. */
export function prepareJinkyPatchApproval(payload: JinkyPatchApprovalPayload, now = Date.now()) {
  expire(now);
  if (!payload.patch || payload.patch.length > 256 * 1024 || payload.files.length < 1 || payload.files.length > 20) {
    throw new Error('Patch approval payload is outside the allowed bounds.');
  }
  if (pending.size >= MAX_PENDING_APPROVALS) throw new Error('Too many pending patch approvals. Try again shortly.');
  const approvalId = randomUUID();
  const copy: JinkyPatchApprovalPayload = {
    projectId: payload.projectId,
    files: payload.files.map(file => ({ path: file.path, baseHash: file.baseHash })),
    patch: payload.patch,
  };
  pending.set(approvalId, { payload: copy, expiresAt: now + APPROVAL_TTL_MS });
  return { approvalId, expiresInMs: APPROVAL_TTL_MS, files: copy.files.map(file => file.path) };
}

/** Consumes an approval exactly once; a ticket is bound to its original project. */
export function consumeJinkyPatchApproval(approvalId: unknown, projectId: string | null, approved: boolean, now = Date.now()):
  | { status: 'approved'; payload: JinkyPatchApprovalPayload }
  | { status: 'rejected' }
  | { status: 'invalid' } {
  expire(now);
  if (typeof approvalId !== 'string') return { status: 'invalid' };
  const entry = pending.get(approvalId);
  if (!entry || entry.payload.projectId !== projectId) return { status: 'invalid' };
  pending.delete(approvalId);
  if (!approved) return { status: 'rejected' };
  return { status: 'approved', payload: entry.payload };
}

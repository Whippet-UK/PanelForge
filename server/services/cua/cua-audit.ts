import { randomUUID } from 'node:crypto';
import type { CuaActionType } from './cua-action-schema.ts';

export interface CuaAuditMarker {
  label: string;
  normalizedX: number;
  normalizedY: number;
  monitorId: string;
}

export interface CuaAuditEntry {
  id: string;
  sessionId: string;
  step: number;
  timestamp: string;
  actionType: CuaActionType | 'redaction_blocked' | 'emergency_stop' | 'user_interrupted' | 'stuck_loop';
  /** Concise decision rationale only; hidden chain-of-thought is never stored. */
  rationale: string;
  outcome: 'executed' | 'dry_run' | 'declined' | 'blocked' | 'failed' | 'stopped';
  detail: string;
  redacted: boolean;
  frameSha256: string | null;
  marker: CuaAuditMarker | null;
}

const MAX_AUDIT_ENTRIES = 200;
const entries: CuaAuditEntry[] = [];

export function recordCuaAuditEntry(input: Omit<CuaAuditEntry, 'id' | 'timestamp'>): CuaAuditEntry {
  const entry: CuaAuditEntry = {
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    sessionId: input.sessionId.slice(0, 80),
    step: Math.max(0, Math.round(input.step)),
    actionType: input.actionType,
    rationale: input.rationale.trim().slice(0, 300),
    outcome: input.outcome,
    detail: input.detail.trim().slice(0, 400),
    redacted: Boolean(input.redacted),
    frameSha256: input.frameSha256 ? input.frameSha256.slice(0, 64) : null,
    marker: input.marker ? {
      label: input.marker.label.slice(0, 80),
      normalizedX: Math.min(1, Math.max(0, Number(input.marker.normalizedX.toFixed(4)))),
      normalizedY: Math.min(1, Math.max(0, Number(input.marker.normalizedY.toFixed(4)))),
      monitorId: input.marker.monitorId.slice(0, 64),
    } : null,
  };
  entries.push(entry);
  if (entries.length > MAX_AUDIT_ENTRIES) {
    entries.splice(0, entries.length - MAX_AUDIT_ENTRIES);
  }
  return entry;
}

export function listCuaAuditEntries(limit = 50): CuaAuditEntry[] {
  const safeLimit = Math.max(1, Math.min(MAX_AUDIT_ENTRIES, Math.floor(limit) || 50));
  return entries.slice(-safeLimit).reverse();
}

export function clearCuaAuditEntries(): void {
  entries.length = 0;
}

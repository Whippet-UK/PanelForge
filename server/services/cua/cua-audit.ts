import { randomUUID } from 'node:crypto';

export interface CuaAuditEntry {
  id: string;
  timestamp: string;
  actionType: string;
  decision: 'allowed' | 'confirmation-required' | 'blocked';
  outcome: 'pending' | 'success' | 'failed' | 'interrupted';
  summary: string;
  monitorId?: string;
}
const MAX_CUA_AUDIT = 2000;
const entries: CuaAuditEntry[] = [];

export function appendCuaAudit(entry: Omit<CuaAuditEntry, 'id' | 'timestamp'>): CuaAuditEntry {
  const saved: CuaAuditEntry = { ...entry, id: randomUUID(), timestamp: new Date().toISOString(), summary: entry.summary.slice(0, 500) };
  entries.push(saved);
  if (entries.length > MAX_CUA_AUDIT) entries.splice(0, entries.length - MAX_CUA_AUDIT);
  return saved;
}
export function updateCuaAudit(id: string, outcome: CuaAuditEntry['outcome'], summary?: string): void {
  const entry = entries.find(item => item.id === id);
  if (!entry) return;
  entry.outcome = outcome;
  if (summary) entry.summary = summary.slice(0, 500);
}
export function listCuaAudit(limit = 100): CuaAuditEntry[] {
  const bounded = Math.max(1, Math.min(500, Number.isFinite(limit) ? Math.floor(limit) : 100));
  return entries.slice(-bounded).map(item => ({ ...item }));
}

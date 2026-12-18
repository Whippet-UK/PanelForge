import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_CUA_AUDIT = 2000;
const MAX_AUDIT_FILE_BYTES = 2 * 1024 * 1024;
const auditDirectory = path.resolve(__dirname, '..', 'storage', 'cua');
const auditFile = path.join(auditDirectory, 'audit.jsonl');

export interface CuaAuditEntry {
  id: string;
  timestamp: string;
  actionType: string;
  decision: 'allowed' | 'confirmation-required' | 'blocked';
  outcome: 'pending' | 'success' | 'failed' | 'interrupted';
  summary: string;
  monitorId?: string;
  coordinates?: { x: number; y: number };
  screenSha256?: string;
}
const entries: CuaAuditEntry[] = [];
let persistChain: Promise<void> = Promise.resolve();
let loaded = false;
let loadPromise: Promise<void> | null = null;

function within(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}

async function persist(entry: CuaAuditEntry): Promise<void> {
  persistChain = persistChain.then(async () => {
    await fs.mkdir(auditDirectory, { recursive: true });
    const realDirectory = await fs.realpath(auditDirectory);
    if (!within(realDirectory, path.resolve(realDirectory, path.basename(auditFile)))) throw new Error('CUA audit path escaped its managed directory.');
    const realFile = path.join(realDirectory, path.basename(auditFile));
    const existing = await fs.lstat(realFile).catch(error => (error as NodeJS.ErrnoException).code === 'ENOENT' ? null : Promise.reject(error));
    if (existing?.isSymbolicLink() || (existing && !existing.isFile())) throw new Error('CUA audit target is not a regular managed file.');
    await fs.appendFile(realFile, JSON.stringify(entry) + '\n', { encoding: 'utf8', flag: 'a' });
    const stat = await fs.stat(realFile);
    if (stat.size > MAX_AUDIT_FILE_BYTES) {
      const lines = (await fs.readFile(realFile, 'utf8')).split(/\r?\n/).filter(Boolean).slice(-MAX_CUA_AUDIT);
      await fs.writeFile(realFile, lines.join('\n') + '\n', 'utf8');
    }
  }).catch(() => undefined);
  await persistChain;
}

export async function loadCuaAuditFromDisk(): Promise<void> {
  if (loaded) return;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(auditFile, 'utf8');
      const parsed = new Map<string, CuaAuditEntry>();
      for (const line of raw.split(/\r?\n/).filter(Boolean).slice(-MAX_CUA_AUDIT)) {
        try {
          const item = JSON.parse(line) as CuaAuditEntry;
          if (typeof item.id === 'string' && typeof item.timestamp === 'string' && typeof item.actionType === 'string' && typeof item.summary === 'string') parsed.set(item.id, item);
        } catch { /* ignore one corrupt audit row without discarding the remaining history */ }
      }
      entries.push(...parsed.values());
    } catch { /* first run has no audit file */ }
    loaded = true;
  })();
  await loadPromise;
}

export function appendCuaAudit(entry: Omit<CuaAuditEntry, 'id' | 'timestamp'>): CuaAuditEntry {
  const saved: CuaAuditEntry = { ...entry, id: randomUUID(), timestamp: new Date().toISOString(), summary: entry.summary.slice(0, 500) };
  entries.push(saved);
  if (entries.length > MAX_CUA_AUDIT) entries.splice(0, entries.length - MAX_CUA_AUDIT);
  void persist(saved);
  return saved;
}
export function updateCuaAudit(id: string, outcome: CuaAuditEntry['outcome'], summary?: string): void {
  const entry = entries.find(item => item.id === id);
  if (!entry) return;
  entry.outcome = outcome;
  if (summary) entry.summary = summary.slice(0, 500);
  void persist(entry);
}
export function listCuaAudit(limit = 100): CuaAuditEntry[] {
  const bounded = Math.max(1, Math.min(500, Number.isFinite(limit) ? Math.floor(limit) : 100));
  return entries.slice(-bounded).map(item => ({ ...item }));
}

import { useEffect, useState } from 'react';
import { DebugLogSubsystem, reportClientDebugLog } from './debugLog';

export type WorkspaceLogScope =
  | 'gifstory'
  | 'imagestudio'
  | 'designer'
  | 'gauges'
  | 'vector'
  | 'fonts'
  | 'bridge'
  | 'sensors'
  | 'musicstudio'
  | 'voicegen'
  | 'videostudio';

export type WorkspaceLogTone = 'normal' | 'success' | 'warn' | 'error';

export interface WorkspaceLogSubItem {
  label: string;
  detail?: string;
  tone?: WorkspaceLogTone;
}

export interface WorkspaceLogEntry {
  id: string;
  scope: WorkspaceLogScope;
  time: string;
  timestampMs: number;
  source?: string;
  title: string;
  detail?: string;
  tone: WorkspaceLogTone;
  items?: WorkspaceLogSubItem[];
}

export interface WorkspaceLiveChecklistStep {
  id: string;
  label: string;
  status: 'pending' | 'active' | 'done' | 'error' | 'skipped';
  detail?: string;
}

export interface WorkspaceActiveRun {
  active: boolean;
  stepLabel: string;
  startedAt: number | null;
  steps?: WorkspaceLiveChecklistStep[];
}

const MAX_ENTRIES_PER_SCOPE = 350;

const scopeEntries = new Map<WorkspaceLogScope, WorkspaceLogEntry[]>();
const scopeRuns = new Map<WorkspaceLogScope, WorkspaceActiveRun>();
const listeners = new Map<WorkspaceLogScope, Set<() => void>>();

function formatClockTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${ms}`;
}

function notifyScope(scope: WorkspaceLogScope): void {
  const set = listeners.get(scope);
  if (!set) return;
  for (const cb of set) cb();
}

function subsystemForScope(scope: WorkspaceLogScope, source?: string): DebugLogSubsystem {
  switch (scope) {
    case 'bridge': {
      const normalized = (source ?? '').trim().toUpperCase();
      if (normalized === 'FPS' || normalized === 'RTSS' || normalized === 'PRESENTMON') {
        return 'RTSS/PresentMon FPS';
      }
      return 'LHM';
    }
    case 'sensors':
      return 'LHM';
    case 'vector':
      return 'SD WebUI Forge';
    case 'imagestudio':
      return 'Image Studio';
    case 'musicstudio':
      return 'Music Studio';
    case 'gifstory':
      return 'Browser';
    case 'videostudio':
      return 'GIF Story / ComfyUI';
    default:
      return 'Browser';
  }
}

export function pushWorkspaceActivity(params: {
  scope: WorkspaceLogScope;
  title: string;
  detail?: string;
  tone?: WorkspaceLogTone;
  source?: string;
  items?: WorkspaceLogSubItem[];
  mirrorToDebugBar?: boolean;
}): WorkspaceLogEntry {
  const ts = Date.now();
  const entry: WorkspaceLogEntry = {
    id: `${params.scope}-${ts}-${Math.random().toString(36).slice(2, 7)}`,
    scope: params.scope,
    time: formatClockTime(ts),
    timestampMs: ts,
    source: params.source,
    title: params.title,
    detail: params.detail,
    tone: params.tone ?? 'normal',
    items: params.items,
  };

  const prev = scopeEntries.get(params.scope) ?? [];
  const next = [...prev, entry];
  if (next.length > MAX_ENTRIES_PER_SCOPE) {
    next.splice(0, next.length - MAX_ENTRIES_PER_SCOPE);
  }
  scopeEntries.set(params.scope, next);
  notifyScope(params.scope);

  if (params.mirrorToDebugBar !== false && (params.mirrorToDebugBar || entry.tone === 'error' || entry.tone === 'warn')) {
    const severity = entry.tone === 'error' ? 'error' : entry.tone === 'warn' ? 'warn' : 'info';
    void reportClientDebugLog({
      subsystem: subsystemForScope(params.scope, params.source),
      severity,
      message: `[${params.scope}] ${entry.title}`,
      detail: entry.detail,
    });
  }

  return entry;
}

export function clearWorkspaceActivity(scope: WorkspaceLogScope): void {
  scopeEntries.set(scope, []);
  notifyScope(scope);
}

export function setWorkspaceActiveRun(scope: WorkspaceLogScope, run: WorkspaceActiveRun): void {
  scopeRuns.set(scope, run);
  notifyScope(scope);
}

export function getWorkspaceActivitySnapshot(scope: WorkspaceLogScope): {
  entries: WorkspaceLogEntry[];
  run: WorkspaceActiveRun;
} {
  return {
    entries: scopeEntries.get(scope) ?? [],
    run: scopeRuns.get(scope) ?? { active: false, stepLabel: '', startedAt: null },
  };
}

export function useWorkspaceActivity(scope: WorkspaceLogScope) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let set = listeners.get(scope);
    if (!set) {
      set = new Set();
      listeners.set(scope, set);
    }
    const cb = () => setTick((t) => t + 1);
    set.add(cb);
    return () => {
      set?.delete(cb);
    };
  }, [scope]);

  void tick;
  return getWorkspaceActivitySnapshot(scope);
}

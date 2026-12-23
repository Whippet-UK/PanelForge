import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { JinkyTaskExecutionProgress } from './jinky-task-execution.ts';
import type { JinkyTaskPlan } from './jinky-task-orchestrator.ts';

export type JinkyTaskJobStatus = 'running' | 'completed' | 'failed' | 'cancelled';

export interface JinkyTaskJobEvent {
  sequence: number;
  at: string;
  stage: JinkyTaskExecutionProgress['stage'];
  nodeId: string | null;
  message: string;
  completedNodeIds: string[];
  totalNodes: number;
}

export interface JinkyTaskNodeOutputAsset {
  assetId: string;
  version: number;
  name: string;
  mediaFamily: string;
  sha256: string;
  sizeBytes: number;
}

export interface JinkyTaskNodeOutputSummary {
  capabilityId: string;
  operation: string;
  recordedAt: string;
  jobId?: string;
  message?: string;
  assets: JinkyTaskNodeOutputAsset[];
}

export interface JinkyTaskJobRecord {
  id: string;
  processId: number;
  summary: string;
  capabilityIds: string[];
  nodeIds: string[];
  status: JinkyTaskJobStatus;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  completedNodeIds: string[];
  totalNodes: number;
  events: JinkyTaskJobEvent[];
  errorCode: string | null;
  nodeOutputs?: Record<string, JinkyTaskNodeOutputSummary>;
  parentJobId?: string;
  skippedNodeIds?: string[];
  planSnapshot?: JinkyTaskPlan;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const jobs = new Map<string, JinkyTaskJobRecord>();
const writes = new Map<string, Promise<void>>();
const mutations = new Map<string, Promise<void>>();
const MAX_JOBS = 100;
const MAX_EVENTS = 300;
const JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SENSITIVE_INPUT_KEY = /^(api[-_]?key|token|secret|password|auth|authorization|cookie|storagepath|filepath|dataurl|base64)$/i;

function sanitizePlanInputValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return undefined;
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return value;
  if (typeof value === 'string') {
    if (/^data:[a-z0-9/+.-]+;base64,/i.test(value) || value.length > 6000) return undefined;
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 12).map(item => sanitizePlanInputValue(item, depth + 1)).filter(item => item !== undefined);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>).slice(0, 24)) {
      if (SENSITIVE_INPUT_KEY.test(k) || ['__proto__', 'prototype', 'constructor'].includes(k)) continue;
      const sanitized = sanitizePlanInputValue(v, depth + 1);
      if (sanitized !== undefined) out[k] = sanitized;
    }
    return out;
  }
  return undefined;
}

/**
 * Strip data URLs, base64 payloads, private paths and secret keys from a validated task plan
 * before storing it as a continuation snapshot in task history.
 */
export function sanitizeJinkyTaskPlanSnapshot(plan: JinkyTaskPlan): JinkyTaskPlan {
  return {
    schemaVersion: 1,
    summary: String(plan.summary || '').slice(0, 500),
    nodes: plan.nodes.slice(0, 12).map(node => ({
      id: node.id,
      capabilityId: node.capabilityId,
      operation: node.operation,
      purpose: String(node.purpose || '').slice(0, 300),
      dependsOn: [...node.dependsOn],
      inputAssets: node.inputAssets.map(ref => ({ assetId: ref.assetId, version: ref.version })),
      outputFormats: [...node.outputFormats],
      inputs: (sanitizePlanInputValue(node.inputs) as Record<string, unknown>) || {},
    })),
  };
}

function storageRoot(): string {
  return path.resolve(process.env.JINKY_TASK_HISTORY_DIR || path.join(__dirname, '..', 'storage', 'jinky-task-jobs'));
}

function jobPath(id: string): string {
  if (!JOB_ID.test(id)) throw new Error('Invalid task job identifier.');
  return path.join(storageRoot(), id + '.json');
}

function publicSnapshot(record: JinkyTaskJobRecord): JinkyTaskJobRecord {
  return JSON.parse(JSON.stringify(record)) as JinkyTaskJobRecord;
}

async function persist(record: JinkyTaskJobRecord): Promise<void> {
  const root = storageRoot();
  await fs.mkdir(root, { recursive: true });
  const target = jobPath(record.id);
  const temporary = path.join(root, record.id + '.' + randomUUID() + '.tmp');
  const content = JSON.stringify(publicSnapshot(record), null, 2) + '\n';
  const previous = writes.get(record.id) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(async () => {
    await fs.writeFile(temporary, content, { flag: 'wx' });
    try { await fs.rename(temporary, target); }
    catch (error) { await fs.rm(temporary, { force: true }); throw error; }
  });
  writes.set(record.id, next);
  try { await next; }
  finally { if (writes.get(record.id) === next) writes.delete(record.id); }
}

export async function createJinkyTaskJob(input: {
  summary: string;
  capabilityIds: string[];
  nodeIds: string[];
  parentJobId?: string;
  skippedNodeIds?: string[];
  planSnapshot?: JinkyTaskPlan;
}): Promise<JinkyTaskJobRecord> {
  const now = new Date().toISOString();
  const record: JinkyTaskJobRecord = {
    id: randomUUID(),
    processId: process.pid,
    summary: input.summary.slice(0, 240),
    capabilityIds: [...new Set(input.capabilityIds)].slice(0, 50),
    nodeIds: [...new Set(input.nodeIds)].slice(0, 50),
    status: 'running',
    createdAt: now,
    updatedAt: now,
    finishedAt: null,
    completedNodeIds: [],
    totalNodes: Math.min(input.nodeIds.length, 50),
    events: [],
    errorCode: null,
    ...(input.parentJobId && JOB_ID.test(input.parentJobId) ? { parentJobId: input.parentJobId } : {}),
    ...(Array.isArray(input.skippedNodeIds) && input.skippedNodeIds.length > 0
      ? { skippedNodeIds: [...new Set(input.skippedNodeIds.filter(id => typeof id === 'string' && id))].slice(0, 50) }
      : {}),
    ...(input.planSnapshot ? { planSnapshot: sanitizeJinkyTaskPlanSnapshot(input.planSnapshot) } : {}),
  };
  await persist(record);
  jobs.set(record.id, record);
  await pruneJinkyTaskJobs();
  return publicSnapshot(record);
}

export async function appendJinkyTaskJobProgress(id: string, progress: JinkyTaskExecutionProgress): Promise<void> {
  await mutateRunningJob(id, record => {
    record.updatedAt = new Date().toISOString();
    record.completedNodeIds = [...new Set(progress.completedNodeIds)].slice(0, record.totalNodes);
    record.events.push({
      sequence: record.events.length + 1,
      at: record.updatedAt,
      stage: progress.stage,
      nodeId: progress.nodeId ?? null,
      message: progress.message.slice(0, 1200),
      completedNodeIds: record.completedNodeIds,
      totalNodes: record.totalNodes,
    });
    if (record.events.length > MAX_EVENTS) record.events.splice(0, record.events.length - MAX_EVENTS);
  });
}

export async function finishJinkyTaskJob(
  id: string,
  status: Exclude<JinkyTaskJobStatus, 'running'>,
  details: { completedNodeIds?: string[]; errorCode?: string | null; message?: string } = {},
): Promise<void> {
  await mutateRunningJob(id, record => {
    record.status = status;
    record.updatedAt = new Date().toISOString();
    record.finishedAt = record.updatedAt;
    if (details.completedNodeIds) record.completedNodeIds = [...new Set(details.completedNodeIds)].slice(0, record.totalNodes);
    record.errorCode = details.errorCode ?? null;
    if (details.message) {
      record.events.push({
        sequence: record.events.length + 1,
        at: record.updatedAt,
        stage: status === 'completed' ? 'completed' : status === 'cancelled' ? 'cancelled' : 'failed',
        nodeId: null,
        message: details.message.slice(0, 1200),
        completedNodeIds: record.completedNodeIds,
        totalNodes: record.totalNodes,
      });
    }
    if (record.events.length > MAX_EVENTS) record.events.splice(0, record.events.length - MAX_EVENTS);
  });
}

const SAFE_ASSET_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;
const SAFE_SHA256 = /^[a-f0-9]{64}$/i;
const SAFE_JOB_REF = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/;

/**
 * Extract only bounded, public asset/status metadata from a completed node output.
 * Never stores storagePath, dataUrl, base64 payloads, prompts, or arbitrary nested blobs.
 */
export function sanitizeJinkyNodeOutputSummary(info: {
  capabilityId: string;
  operation: string;
  output: unknown;
}): JinkyTaskNodeOutputSummary {
  const summary: JinkyTaskNodeOutputSummary = {
    capabilityId: String(info.capabilityId || '').slice(0, 80),
    operation: String(info.operation || '').slice(0, 80),
    recordedAt: new Date().toISOString(),
    assets: [],
  };
  if (!info.output || typeof info.output !== 'object' || Array.isArray(info.output)) {
    return summary;
  }
  const raw = info.output as Record<string, unknown>;
  if (typeof raw.jobId === 'string' && SAFE_JOB_REF.test(raw.jobId)) {
    summary.jobId = raw.jobId;
  }
  if (typeof raw.message === 'string' && raw.message.trim()) {
    summary.message = raw.message.trim().slice(0, 240);
  }
  const rawAssets = Array.isArray(raw.assets)
    ? raw.assets
    : (raw.asset && typeof raw.asset === 'object' && !Array.isArray(raw.asset) ? [raw.asset] : []);
  const assets: JinkyTaskNodeOutputAsset[] = [];
  for (const item of rawAssets.slice(0, 20)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const entry = item as Record<string, unknown>;
    if (
      typeof entry.assetId !== 'string' ||
      !SAFE_ASSET_ID.test(entry.assetId) ||
      typeof entry.version !== 'number' ||
      !Number.isSafeInteger(entry.version) ||
      entry.version < 1 ||
      typeof entry.name !== 'string' ||
      !entry.name.trim() ||
      typeof entry.sha256 !== 'string' ||
      !SAFE_SHA256.test(entry.sha256)
    ) {
      continue;
    }
    assets.push({
      assetId: entry.assetId,
      version: entry.version,
      name: path.basename(entry.name.trim()).slice(0, 120),
      mediaFamily: typeof entry.mediaFamily === 'string' ? entry.mediaFamily.slice(0, 40) : 'other',
      sha256: entry.sha256.toLowerCase(),
      sizeBytes: typeof entry.sizeBytes === 'number' && Number.isSafeInteger(entry.sizeBytes) && entry.sizeBytes >= 0 ? entry.sizeBytes : 0,
    });
  }
  summary.assets = assets;
  return summary;
}

export async function recordJinkyTaskNodeOutput(
  id: string,
  nodeId: string,
  summary: JinkyTaskNodeOutputSummary,
): Promise<void> {
  if (!nodeId || typeof nodeId !== 'string') return;
  await mutateRunningJob(id, record => {
    if (!record.nodeIds.includes(nodeId)) return;
    record.updatedAt = new Date().toISOString();
    if (!record.nodeOutputs) record.nodeOutputs = {};
    record.nodeOutputs[nodeId] = {
      capabilityId: String(summary.capabilityId || '').slice(0, 80),
      operation: String(summary.operation || '').slice(0, 80),
      recordedAt: summary.recordedAt || record.updatedAt,
      ...(summary.jobId && SAFE_JOB_REF.test(summary.jobId) ? { jobId: summary.jobId } : {}),
      ...(typeof summary.message === 'string' && summary.message.trim() ? { message: summary.message.trim().slice(0, 240) } : {}),
      assets: Array.isArray(summary.assets) ? summary.assets.slice(0, 20).map(a => ({
        assetId: a.assetId,
        version: a.version,
        name: path.basename(String(a.name || '')).slice(0, 120),
        mediaFamily: String(a.mediaFamily || 'other').slice(0, 40),
        sha256: String(a.sha256 || '').toLowerCase(),
        sizeBytes: Number.isSafeInteger(a.sizeBytes) && a.sizeBytes >= 0 ? a.sizeBytes : 0,
      })) : [],
    };
  });
}

async function mutateRunningJob(id: string, mutate: (record: JinkyTaskJobRecord) => void): Promise<void> {
  if (!JOB_ID.test(id)) return;
  const previous = mutations.get(id) ?? Promise.resolve();
  const next = previous.catch(() => undefined).then(async () => {
    const record = await getJinkyTaskJob(id);
    if (!record || record.status !== 'running') return;
    mutate(record);
    jobs.set(id, record);
    await persist(record);
  });
  mutations.set(id, next);
  try { await next; }
  finally { if (mutations.get(id) === next) mutations.delete(id); }
}

async function reconcileInterruptedJob(record: JinkyTaskJobRecord): Promise<JinkyTaskJobRecord> {
  if (record.status !== 'running' || record.processId === process.pid) return record;
  record.status = 'failed';
  record.updatedAt = new Date().toISOString();
  record.finishedAt = record.updatedAt;
  record.errorCode = 'server-restarted';
  record.events.push({
    sequence: record.events.length + 1,
    at: record.updatedAt,
    stage: 'failed',
    nodeId: null,
    message: 'PanelForge restarted while this task was active; its final state could not be confirmed. Check the studio job before retrying.',
    completedNodeIds: record.completedNodeIds,
    totalNodes: record.totalNodes,
  });
  if (record.events.length > MAX_EVENTS) record.events.splice(0, record.events.length - MAX_EVENTS);
  jobs.set(record.id, record);
  await persist(record);
  return record;
}

export async function getJinkyTaskJob(id: string): Promise<JinkyTaskJobRecord | null> {
  if (!JOB_ID.test(id)) return null;
  const cached = jobs.get(id);
  if (cached) return publicSnapshot(await reconcileInterruptedJob(cached));
  try {
    const parsed = JSON.parse(await fs.readFile(jobPath(id), 'utf8')) as JinkyTaskJobRecord;
    if (parsed.id !== id || !Array.isArray(parsed.events) || !Array.isArray(parsed.nodeIds)) return null;
    jobs.set(id, parsed);
    return publicSnapshot(await reconcileInterruptedJob(parsed));
  } catch { return null; }
}

export async function listJinkyTaskJobs(limit = 30): Promise<JinkyTaskJobRecord[]> {
  const root = storageRoot();
  let entries;
  try { entries = await fs.readdir(root, { withFileTypes: true }); }
  catch { return []; }
  const files = entries.filter(entry => entry.isFile() && JOB_ID.test(entry.name.replace(/\.json$/i, '')) && entry.name.endsWith('.json'));
  const records: JinkyTaskJobRecord[] = [];
  for (const entry of files) {
    const record = await getJinkyTaskJob(entry.name.slice(0, -5));
    if (record) records.push(record);
  }
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, Math.max(1, Math.min(1000, limit)));
}

async function pruneJinkyTaskJobs(): Promise<void> {
  const records = await listJinkyTaskJobs(1000);
  if (records.length <= MAX_JOBS) return;
  const root = storageRoot();
  const runningCount = records.filter(record => record.status === 'running').length;
  const completedToKeep = Math.max(0, MAX_JOBS - runningCount);
  const removable = records.filter(record => record.status !== 'running');
  for (const record of removable.slice(completedToKeep)) {
    jobs.delete(record.id);
    try { await fs.rm(path.join(root, record.id + '.json'), { force: true }); } catch { /* pruning is best effort */ }
  }
}

export async function deleteJinkyTaskJob(id: string): Promise<'deleted' | 'running' | 'not-found'> {
  if (!JOB_ID.test(id)) return 'not-found';
  const existing = await getJinkyTaskJob(id);
  if (!existing) return 'not-found';
  if (existing.status === 'running') return 'running';
  jobs.delete(id);
  await fs.rm(jobPath(id), { force: true });
  return 'deleted';
}

export async function clearJinkyTaskJobs(): Promise<{ clearedCount: number; keptRunningCount: number }> {
  const records = await listJinkyTaskJobs(1000);
  const root = storageRoot();
  let clearedCount = 0;
  let keptRunningCount = 0;
  for (const record of records) {
    if (record.status === 'running') {
      keptRunningCount += 1;
      continue;
    }
    jobs.delete(record.id);
    try {
      await fs.rm(path.join(root, record.id + '.json'), { force: true });
      clearedCount += 1;
    } catch {
      // Leave record count truthful if filesystem deletion fails.
    }
  }
  return { clearedCount, keptRunningCount };
}

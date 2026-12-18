# v1.6.182 — Code and configuration archive

Exact complete source snapshots for interrupted Jinky task reconciliation. Archive file is self-referential and is not embedded in itself.


## `server/services/jinky-task-job-store.ts`

`````text
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { JinkyTaskExecutionProgress } from './jinky-task-execution.ts';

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
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const jobs = new Map<string, JinkyTaskJobRecord>();
const writes = new Map<string, Promise<void>>();
const mutations = new Map<string, Promise<void>>();
const MAX_JOBS = 100;
const MAX_EVENTS = 300;
const JOB_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

`````

## `tests/jinky-task-job-store.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  appendJinkyTaskJobProgress,
  createJinkyTaskJob,
  finishJinkyTaskJob,
  getJinkyTaskJob,
  listJinkyTaskJobs,
} from '../server/services/jinky-task-job-store.ts';

test('persists bounded task metadata and serializes progress events without storing plan inputs', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-task-history-'));
  const previous = process.env.JINKY_TASK_HISTORY_DIR;
  process.env.JINKY_TASK_HISTORY_DIR = directory;
  try {
    const job = await createJinkyTaskJob({
      summary: 'Approved creative task',
      capabilityIds: ['image-studio'],
      nodeIds: ['prepare', 'generate'],
    });
    await Promise.all([
      appendJinkyTaskJobProgress(job.id, {
        stage: 'preflight', message: 'Checking engine readiness.',
        completedNodeIds: [], totalNodes: 2,
      }),
      appendJinkyTaskJobProgress(job.id, {
        stage: 'running', nodeId: 'generate', message: 'Generating the approved image.',
        completedNodeIds: ['prepare'], totalNodes: 2,
      }),
    ]);
    await finishJinkyTaskJob(job.id, 'completed', {
      completedNodeIds: ['prepare', 'generate'], message: 'Task execution completed.',
    });

    const stored = await getJinkyTaskJob(job.id);
    assert.ok(stored);
    assert.equal(stored.status, 'completed');
    assert.deepEqual(stored.completedNodeIds, ['prepare', 'generate']);
    assert.deepEqual(stored.events.map(event => event.sequence), [1, 2, 3]);
    assert.equal(stored.events[0].stage, 'preflight');
    assert.equal(stored.events[1].stage, 'running');
    assert.equal(stored.events[2].stage, 'completed');

    const raw = await fs.readFile(path.join(directory, job.id + '.json'), 'utf8');
    assert.match(raw, /image-studio/);
    assert.doesNotMatch(raw, /private prompt|data:image|dataUrl|base64/i);
    assert.equal(await getJinkyTaskJob('../../outside'), null);
    const listed = await listJinkyTaskJobs(10);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, job.id);
  } finally {
    if (previous === undefined) delete process.env.JINKY_TASK_HISTORY_DIR;
    else process.env.JINKY_TASK_HISTORY_DIR = previous;
    await fs.rm(directory, { recursive: true, force: true });
  }
});


test('marks a persisted running job from a previous server process as interrupted', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-task-recovery-'));
  const previous = process.env.JINKY_TASK_HISTORY_DIR;
  process.env.JINKY_TASK_HISTORY_DIR = directory;
  const id = '11111111-1111-4111-8111-111111111111';
  try {
    await fs.writeFile(path.join(directory, id + '.json'), JSON.stringify({
      id, processId: process.pid - 1, summary: 'Approved creative task',
      capabilityIds: ['image-studio'], nodeIds: ['generate'], status: 'running',
      createdAt: '2026-12-17T00:00:00.000Z', updatedAt: '2026-12-17T00:00:01.000Z',
      finishedAt: null, completedNodeIds: [], totalNodes: 1, events: [], errorCode: null,
    }), { flag: 'wx' });

    const recovered = await getJinkyTaskJob(id);
    assert.ok(recovered);
    assert.equal(recovered.status, 'failed');
    assert.equal(recovered.errorCode, 'server-restarted');
    assert.ok(recovered.finishedAt);
    assert.match(recovered.events[recovered.events.length - 1]?.message || '', /final state could not be confirmed/);
  } finally {
    if (previous === undefined) delete process.env.JINKY_TASK_HISTORY_DIR;
    else process.env.JINKY_TASK_HISTORY_DIR = previous;
    await fs.rm(directory, { recursive: true, force: true });
  }
});

`````

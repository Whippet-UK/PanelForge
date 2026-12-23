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

test('retains sanitized public node output asset refs and strips private paths or blobs', async () => {
  const { recordJinkyTaskNodeOutput, sanitizeJinkyNodeOutputSummary } = await import('../server/services/jinky-task-job-store.ts');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-task-outputs-'));
  const previous = process.env.JINKY_TASK_HISTORY_DIR;
  process.env.JINKY_TASK_HISTORY_DIR = directory;
  try {
    const job = await createJinkyTaskJob({
      summary: 'Retained outputs task',
      capabilityIds: ['blender'],
      nodeIds: ['blender-step', 'publish-step'],
    });
    const sha = 'a'.repeat(64);
    const sanitized = sanitizeJinkyNodeOutputSummary({
      capabilityId: 'blender',
      operation: 'create-styled-asset',
      output: {
        jobId: '22222222-2222-4222-8222-222222222222',
        message: 'Done',
        dataUrl: 'data:image/png;base64,AAAA',
        prompt: 'private prompt text',
        assets: [
          {
            assetId: 'asset-cube-1',
            version: 2,
            name: 'C:/private/dir/cube_bevel_brushed_steel.png',
            mediaFamily: 'image',
            sha256: sha,
            sizeBytes: 4096,
            storagePath: 'C:/private/storage/cube.png',
          },
          { assetId: '../bad', version: 1, name: 'x.png', sha256: sha },
        ],
      },
    });
    await recordJinkyTaskNodeOutput(job.id, 'blender-step', sanitized);
    await recordJinkyTaskNodeOutput(job.id, 'unknown-node', sanitized);
    const stored = await getJinkyTaskJob(job.id);
    assert.ok(stored?.nodeOutputs?.['blender-step']);
    assert.equal(stored?.nodeOutputs?.['unknown-node'], undefined);
    assert.equal(stored!.nodeOutputs!['blender-step'].assets.length, 1);
    assert.equal(stored!.nodeOutputs!['blender-step'].assets[0].name, 'cube_bevel_brushed_steel.png');
    assert.equal(stored!.nodeOutputs!['blender-step'].assets[0].sha256, sha);
    const raw = await fs.readFile(path.join(directory, job.id + '.json'), 'utf8');
    assert.doesNotMatch(raw, /storagePath|dataUrl|base64|private prompt|C:\/private/i);
  } finally {
    if (previous === undefined) delete process.env.JINKY_TASK_HISTORY_DIR;
    else process.env.JINKY_TASK_HISTORY_DIR = previous;
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('stores sanitized planSnapshot and continuation lineage without secrets or data URLs', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-task-snapshot-'));
  const previous = process.env.JINKY_TASK_HISTORY_DIR;
  process.env.JINKY_TASK_HISTORY_DIR = directory;
  const parentId = '33333333-3333-4333-8333-333333333333';
  try {
    const job = await createJinkyTaskJob({
      summary: 'Continuation snapshot test',
      capabilityIds: ['image-studio'],
      nodeIds: ['step-a', 'step-b'],
      parentJobId: parentId,
      skippedNodeIds: ['step-a'],
      planSnapshot: {
        schemaVersion: 1,
        summary: 'Snapshot DAG',
        nodes: [{
          id: 'step-b',
          capabilityId: 'image-studio',
          operation: 'generate',
          purpose: 'Generate second frame',
          dependsOn: [],
          inputAssets: [],
          outputFormats: ['png'],
          inputs: {
            width: 512,
            token: 'must-strip',
            dataUrl: 'data:image/png;base64,AAAA',
            nested: { storagePath: 'C:/secret/file.png', label: 'kept' },
          },
        }],
      },
    });
    const stored = await getJinkyTaskJob(job.id);
    assert.ok(stored?.planSnapshot);
    assert.equal(stored!.parentJobId, parentId);
    assert.deepEqual(stored!.skippedNodeIds, ['step-a']);
    assert.equal(stored!.planSnapshot!.nodes[0].inputs.width, 512);
    assert.equal(stored!.planSnapshot!.nodes[0].inputs.token, undefined);
    assert.equal(stored!.planSnapshot!.nodes[0].inputs.dataUrl, undefined);
    const raw = await fs.readFile(path.join(directory, job.id + '.json'), 'utf8');
    assert.doesNotMatch(raw, /must-strip|data:image|base64|storagePath|C:\/secret/i);
  } finally {
    if (previous === undefined) delete process.env.JINKY_TASK_HISTORY_DIR;
    else process.env.JINKY_TASK_HISTORY_DIR = previous;
    await fs.rm(directory, { recursive: true, force: true });
  }
});

test('deleteJinkyTaskJob and clearJinkyTaskJobs remove finished jobs while keeping running jobs', async () => {
  const { clearJinkyTaskJobs, deleteJinkyTaskJob } = await import('../server/services/jinky-task-job-store.ts');
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-task-clear-'));
  const previous = process.env.JINKY_TASK_HISTORY_DIR;
  process.env.JINKY_TASK_HISTORY_DIR = directory;
  try {
    const runningJob = await createJinkyTaskJob({
      summary: 'Active job',
      capabilityIds: ['image-studio'],
      nodeIds: ['n1'],
    });
    const doneA = await createJinkyTaskJob({
      summary: 'Completed job A',
      capabilityIds: ['image-studio'],
      nodeIds: ['n1'],
    });
    const doneB = await createJinkyTaskJob({
      summary: 'Completed job B',
      capabilityIds: ['image-studio'],
      nodeIds: ['n1'],
    });
    await finishJinkyTaskJob(doneA.id, 'completed', { completedNodeIds: ['n1'], message: 'Done A' });
    await finishJinkyTaskJob(doneB.id, 'failed', { completedNodeIds: [], message: 'Failed B', errorCode: 'err' });

    assert.equal(await deleteJinkyTaskJob(runningJob.id), 'running');
    assert.equal(await deleteJinkyTaskJob(doneA.id), 'deleted');
    assert.equal(await deleteJinkyTaskJob(doneA.id), 'not-found');
    assert.equal(await getJinkyTaskJob(doneA.id), null);

    const summary = await clearJinkyTaskJobs();
    assert.equal(summary.clearedCount, 1);
    assert.equal(summary.keptRunningCount, 1);

    const remaining = await listJinkyTaskJobs(10);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, runningJob.id);
  } finally {
    if (previous === undefined) delete process.env.JINKY_TASK_HISTORY_DIR;
    else process.env.JINKY_TASK_HISTORY_DIR = previous;
    await fs.rm(directory, { recursive: true, force: true });
  }
});



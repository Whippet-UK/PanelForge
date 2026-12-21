import assert from 'node:assert/strict';
import test from 'node:test';
import { planJinkyTaskResume, type JinkyResumeSourceRecord } from '../server/services/jinky-task-resume.ts';

function record(overrides: Partial<JinkyResumeSourceRecord>): JinkyResumeSourceRecord {
  return {
    id: 'job-1',
    status: 'failed',
    errorCode: null,
    nodeIds: ['prepare', 'generate', 'publish'],
    completedNodeIds: [],
    events: [],
    ...overrides,
  };
}

const states = (plan: ReturnType<typeof planJinkyTaskResume>) => Object.fromEntries(plan.nodes.map((n) => [n.nodeId, n.state]));

test('server restart mid-step: the in-flight step is unconfirmed, later steps not started, nothing auto-runs', () => {
  const plan = planJinkyTaskResume(record({
    errorCode: 'server-restarted',
    completedNodeIds: ['prepare'],
    events: [
      { stage: 'preflight', nodeId: null },
      { stage: 'running', nodeId: 'prepare' },
      { stage: 'running', nodeId: 'generate' },
      { stage: 'failed', nodeId: null },
    ],
  }));
  assert.deepEqual(states(plan), { prepare: 'completed', generate: 'unconfirmed', publish: 'not-started' });
  assert.equal(plan.resumable, true);
  assert.deepEqual(plan.completedNodeIds, ['prepare']);
  assert.deepEqual(plan.remainingNodeIds, ['generate', 'publish']);
  assert.deepEqual(plan.verifyFirstNodeIds, ['generate']);
  assert.equal(plan.requiresFreshApproval, true);
  assert.equal(plan.autoExecutes, false);
  assert.equal(plan.outputsRetained, false);
  assert.ok(plan.notes.some((n) => n.includes('generate')));
});

test('node-failed marks only the in-flight step as failed', () => {
  const plan = planJinkyTaskResume(record({
    errorCode: 'node-failed',
    completedNodeIds: ['prepare'],
    events: [{ stage: 'running', nodeId: 'prepare' }, { stage: 'running', nodeId: 'generate' }, { stage: 'failed', nodeId: null }],
  }));
  assert.deepEqual(states(plan), { prepare: 'completed', generate: 'failed', publish: 'not-started' });
  assert.deepEqual(plan.verifyFirstNodeIds, ['generate']);
});

test('cancellation mid-step is treated conservatively as unconfirmed', () => {
  const plan = planJinkyTaskResume(record({
    status: 'cancelled',
    events: [{ stage: 'running', nodeId: 'prepare' }, { stage: 'cancelled', nodeId: null }],
  }));
  assert.equal(states(plan).prepare, 'unconfirmed');
  assert.equal(plan.resumable, true);
  assert.match(plan.reason, /cancelled/);
});

test('failure before any step ran leaves every step not-started and nothing to verify', () => {
  const plan = planJinkyTaskResume(record({
    errorCode: 'resource-unavailable',
    events: [{ stage: 'preflight', nodeId: null }, { stage: 'failed', nodeId: null }],
  }));
  assert.deepEqual(states(plan), { prepare: 'not-started', generate: 'not-started', publish: 'not-started' });
  assert.deepEqual(plan.verifyFirstNodeIds, []);
  assert.equal(plan.resumable, true);
});

test('invalid plans, running jobs, completed jobs and fully-complete records are not resumable', () => {
  const invalid = planJinkyTaskResume(record({ errorCode: 'invalid-plan' }));
  assert.equal(invalid.resumable, false);
  assert.match(invalid.reason, /rejected before any step ran/);

  const running = planJinkyTaskResume(record({ status: 'running', events: [{ stage: 'running', nodeId: 'prepare' }] }));
  assert.equal(running.resumable, false);
  assert.deepEqual(running.verifyFirstNodeIds, [], 'a live run is not called unconfirmed');

  const done = planJinkyTaskResume(record({ status: 'completed', completedNodeIds: ['prepare', 'generate', 'publish'] }));
  assert.equal(done.resumable, false);
  assert.match(done.reason, /already completed/);

  const allMarked = planJinkyTaskResume(record({ completedNodeIds: ['prepare', 'generate', 'publish'] }));
  assert.equal(allMarked.resumable, false);
  assert.deepEqual(allMarked.remainingNodeIds, []);
});

test('malformed records are handled: duplicate/unknown ids ignored, input not mutated', () => {
  const input = record({
    nodeIds: ['a', 'a', '', 'b'],
    completedNodeIds: ['a', 'ghost'],
    events: [{ stage: 'running', nodeId: 'ghost' }, { stage: 'running', nodeId: 'b' }],
    errorCode: 'server-restarted',
  });
  const snapshot = JSON.stringify(input);
  const plan = planJinkyTaskResume(input);
  assert.deepEqual(plan.nodes.map((n) => n.nodeId), ['a', 'b']);
  assert.deepEqual(plan.completedNodeIds, ['a']);
  assert.deepEqual(states(plan), { a: 'completed', b: 'unconfirmed' });
  assert.equal(JSON.stringify(input), snapshot);
});

test('a completed step is never reported as in flight even if its running event is last', () => {
  const plan = planJinkyTaskResume(record({
    completedNodeIds: ['prepare', 'generate'],
    errorCode: 'server-restarted',
    events: [{ stage: 'running', nodeId: 'generate' }, { stage: 'failed', nodeId: null }],
  }));
  assert.deepEqual(states(plan), { prepare: 'completed', generate: 'completed', publish: 'not-started' });
  assert.deepEqual(plan.verifyFirstNodeIds, []);
});

test('retained nodeOutputs set outputsRetained=true and list skippableVerifiedNodeIds', () => {
  const sha = 'b'.repeat(64);
  const plan = planJinkyTaskResume(record({
    completedNodeIds: ['prepare'],
    errorCode: 'node-failed',
    events: [{ stage: 'running', nodeId: 'prepare' }, { stage: 'running', nodeId: 'generate' }, { stage: 'failed', nodeId: null }],
    nodeOutputs: {
      prepare: {
        capabilityId: 'blender',
        operation: 'create-styled-asset',
        recordedAt: '2026-12-20T00:00:00.000Z',
        assets: [{ assetId: 'asset-1', version: 1, name: 'cube.png', mediaFamily: 'image', sha256: sha, sizeBytes: 1024 }],
      },
    },
  }));
  assert.equal(plan.outputsRetained, true);
  assert.deepEqual(plan.skippableVerifiedNodeIds, ['prepare']);
  assert.equal(plan.requiresFreshApproval, true);
  assert.equal(plan.autoExecutes, false);
  assert.equal(plan.nodes[0].output?.assets[0].sha256, sha);
  assert.match(plan.nodes[0].guidance, /Verify integrity/);
});

test('compareJinkyTaskRuns reports step progression, asset deltas and SHA-256 changes', async () => {
  const { compareJinkyTaskRuns } = await import('../server/services/jinky-task-resume.ts');
  const sha1 = '1'.repeat(64);
  const sha2 = '2'.repeat(64);
  const base = record({
    id: 'run-a',
    status: 'failed',
    errorCode: 'node-failed',
    capabilityIds: ['blender'],
    completedNodeIds: ['prepare'],
    events: [{ stage: 'running', nodeId: 'generate' }],
    nodeOutputs: {
      prepare: {
        capabilityId: 'blender',
        operation: 'create-styled-asset',
        recordedAt: '2026-12-20T00:00:00.000Z',
        assets: [{ assetId: 'a1', version: 1, name: 'cube.png', mediaFamily: 'image', sha256: sha1, sizeBytes: 100 }],
      },
    },
  });
  const candidate = record({
    id: 'run-b',
    status: 'completed',
    capabilityIds: ['blender'],
    completedNodeIds: ['prepare', 'generate', 'publish'],
    events: [],
    nodeOutputs: {
      prepare: {
        capabilityId: 'blender',
        operation: 'create-styled-asset',
        recordedAt: '2026-12-20T00:01:00.000Z',
        assets: [{ assetId: 'a1', version: 1, name: 'cube.png', mediaFamily: 'image', sha256: sha2, sizeBytes: 100 }],
      },
    },
  });
  const diff = compareJinkyTaskRuns(base, candidate);
  assert.equal(diff.statusChange, 'failed -> completed');
  assert.equal(diff.sameNodeOrder, true);
  assert.equal(diff.sameCapabilities, true);
  assert.equal(diff.nodes[0].outputFingerprintChanged, true);
  assert.equal(diff.nodes[1].baseState, 'failed');
  assert.equal(diff.nodes[1].candidateState, 'completed');
  assert.equal(diff.nodes[2].baseState, 'not-started');
  assert.equal(diff.nodes[2].candidateState, 'completed');
  assert.match(diff.summary, /2 completed newly/);
  assert.match(diff.summary, /1 output changed/);
});

test('buildJinkyContinuationPlan skips verified completed nodes, wires assets downstream, and blocks corrupted outputs from skipping', async () => {
  const { buildJinkyContinuationPlan } = await import('../server/services/jinky-task-resume.ts');
  const sha = 'c'.repeat(64);
  const snapshot = {
    schemaVersion: 1 as const,
    summary: 'Two-step image then publish pipeline',
    nodes: [
      { id: 'gen', capabilityId: 'image-studio', operation: 'generate', purpose: 'Generate base image.', dependsOn: [], inputAssets: [], outputFormats: ['png'], inputs: { prompt: 'Lighthouse' } },
      { id: 'edit', capabilityId: 'image-studio', operation: 'inpaint', purpose: 'Inpaint detail.', dependsOn: ['gen'], inputAssets: [], outputFormats: ['png'], inputs: { prompt: 'Warm sky' } },
    ],
  };

  // Missing snapshot rejected cleanly
  const noSnap = buildJinkyContinuationPlan(record({
    nodeIds: ['gen', 'edit'],
    completedNodeIds: ['gen'],
    errorCode: 'node-failed',
    events: [{ stage: 'running', nodeId: 'edit' }],
  }));
  assert.equal(noSnap.ok, false);

  // Verified asset: skips `gen` and wires its exact-version ref into `edit.inputAssets`
  const verifiedMap = new Map([
    ['asset-gen@2', { assetId: 'asset-gen', version: 2, expectedSha256: sha, verified: true }],
  ]);
  const built = buildJinkyContinuationPlan({
    ...record({
      id: 'parent-12345678',
      nodeIds: ['gen', 'edit'],
      completedNodeIds: ['gen'],
      errorCode: 'node-failed',
      events: [{ stage: 'running', nodeId: 'gen' }, { stage: 'running', nodeId: 'edit' }, { stage: 'failed', nodeId: null }],
      nodeOutputs: {
        gen: {
          capabilityId: 'image-studio',
          operation: 'generate',
          recordedAt: '2026-12-21T00:00:00.000Z',
          assets: [{ assetId: 'asset-gen', version: 2, name: 'base.png', mediaFamily: 'image', sha256: sha, sizeBytes: 512 }],
        },
      },
    }),
    planSnapshot: snapshot,
  }, { assetChecks: verifiedMap });
  assert.equal(built.ok, true);
  if (!built.ok) return;
  assert.deepEqual(built.skippedNodeIds, ['gen']);
  assert.deepEqual(built.rerunNodeIds, ['edit']);
  assert.deepEqual(built.verifyFirstNodeIds, ['edit']);
  assert.deepEqual(built.plan.nodes[0].dependsOn, []);
  assert.deepEqual(built.plan.nodes[0].inputAssets, [{ assetId: 'asset-gen', version: 2 }]);
  assert.equal(built.requiresFreshApproval, true);
  assert.equal(built.autoExecutes, false);

  // Failed integrity check: does NOT skip `gen`
  const failedMap = new Map([
    ['asset-gen@2', { assetId: 'asset-gen', version: 2, expectedSha256: sha, verified: false, reason: 'SHA-256 mismatch' }],
  ]);
  const rerunAll = buildJinkyContinuationPlan({
    ...record({
      nodeIds: ['gen', 'edit'],
      completedNodeIds: ['gen'],
      errorCode: 'node-failed',
      events: [{ stage: 'running', nodeId: 'edit' }],
      nodeOutputs: {
        gen: {
          capabilityId: 'image-studio',
          operation: 'generate',
          recordedAt: '2026-12-21T00:00:00.000Z',
          assets: [{ assetId: 'asset-gen', version: 2, name: 'base.png', mediaFamily: 'image', sha256: sha, sizeBytes: 512 }],
        },
      },
    }),
    planSnapshot: snapshot,
  }, { assetChecks: failedMap });
  assert.equal(rerunAll.ok, true);
  if (!rerunAll.ok) return;
  assert.deepEqual(rerunAll.skippedNodeIds, []);
  assert.deepEqual(rerunAll.rerunNodeIds, ['gen', 'edit']);
  assert.ok(rerunAll.warnings.some(w => w.includes('failed integrity verification')));

  // Explicit retry override re-runs `gen` even when verified
  const forced = buildJinkyContinuationPlan({
    ...record({
      nodeIds: ['gen', 'edit'],
      completedNodeIds: ['gen'],
      errorCode: 'node-failed',
      events: [{ stage: 'running', nodeId: 'edit' }],
      nodeOutputs: {
        gen: {
          capabilityId: 'image-studio',
          operation: 'generate',
          recordedAt: '2026-12-21T00:00:00.000Z',
          assets: [{ assetId: 'asset-gen', version: 2, name: 'base.png', mediaFamily: 'image', sha256: sha, sizeBytes: 512 }],
        },
      },
    }),
    planSnapshot: snapshot,
  }, { assetChecks: verifiedMap, retryNodeIds: ['gen'] });
  assert.equal(forced.ok, true);
  if (!forced.ok) return;
  assert.deepEqual(forced.skippedNodeIds, []);
  assert.deepEqual(forced.rerunNodeIds, ['gen', 'edit']);
});


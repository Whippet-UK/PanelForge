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

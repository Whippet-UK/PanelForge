import test from 'node:test';
import assert from 'node:assert/strict';
import { registerCreativeCapability } from '../server/services/jinky-capability-registry.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError, registerJinkyTaskExecutor } from '../server/services/jinky-task-execution.ts';
import { getJinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';

function capability(id = 'execution-test', healthCheck?: () => Promise<'available' | 'unavailable'>, resourceDemand: Record<string, unknown> = { canRunSequentially: true }) {
  return registerCreativeCapability({
    id, purpose: 'Execution test capability', operations: ['run'], outputs: ['result'], accepts: ['text'],
    dependencies: [], execution: 'in-process', resource: 'low',
    resourceDemand: resourceDemand as any, availability: 'implemented',
    permission: 'project-write', notes: 'Test-only capability.', healthCheck,
  });
}

function preview(nodes: Array<Record<string, unknown>>) {
  const result = validateJinkyTaskPlan({ schemaVersion: 1, summary: 'Run an approved test graph.', nodes });
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result;
}

const node = (id: string, dependsOn: string[] = []) => ({
  id, capabilityId: 'execution-test', operation: 'run', purpose: `Execute ${id}.`, dependsOn,
});

test('requires explicit approval for every write node before invoking an executor', async () => {
  const unregisterCapability = capability();
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; return 'ok'; });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: [] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'approval-required',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('executes dependency order sequentially and passes exact dependency results', async () => {
  const unregisterCapability = capability();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async (task, context) => {
    seen.push(task.id);
    if (task.id === 'second') assert.equal(context.dependencyResults.get('first'), 'output:first');
    context.onProgress(`Working on ${task.id}`);
    return `output:${task.id}`;
  });
  try {
    const result = await executeJinkyTaskPlan(preview([node('second', ['first']), node('first')]), {
      approvedNodeIds: ['first', 'second'],
    });
    assert.deepEqual(seen, ['first', 'second']);
    assert.deepEqual(result.completedNodeIds, ['first', 'second']);
    assert.equal(result.outputs.second, 'output:second');
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('stops after a node failure and never starts its dependants', async () => {
  const unregisterCapability = capability();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async task => {
    seen.push(task.id);
    if (task.id === 'first') throw new Error('simulated adapter failure');
    return 'unexpected';
  });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first'), node('second', ['first'])]), {
        approvedNodeIds: ['first', 'second'],
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'node-failed' && error.nodeId === 'first',
    );
    assert.deepEqual(seen, ['first']);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('performs live capability health preflight before any dispatch', async () => {
  const unregisterCapability = capability('execution-test', async () => 'unavailable');
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'capability-unavailable',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('rejects an altered preview order rather than trusting caller-supplied metadata', async () => {
  const unregisterCapability = capability();
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => 'ok');
  try {
    const valid = preview([node('first')]);
    await assert.rejects(
      executeJinkyTaskPlan({ ...valid, executionOrder: ['forged'] }, { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'invalid-plan',
    );
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('cancellation prevents later nodes from starting', async () => {
  const unregisterCapability = capability();
  const controller = new AbortController();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async task => {
    seen.push(task.id);
    controller.abort();
    return 'finished';
  });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first'), node('second')]), {
        approvedNodeIds: ['first', 'second'], signal: controller.signal,
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'cancelled',
    );
    assert.deepEqual(seen, ['first']);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('refuses to start a plan when a direct capability executor is missing', async () => {
  const unregisterCapability = capability();
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'executor-unavailable',
    );
  } finally { unregisterCapability(); }
});


test('measured resource preflight blocks an operation before any handler dispatch', async () => {
  const unregisterCapability = capability('execution-test', undefined, {
    estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true,
  });
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; return 'ok'; });
  const measured = getJinkyHardwareProfile();
  measured.memory.freeBytes = 4000 * 1024 * 1024;
  measured.gpu = { name: 'NVIDIA GPU', vramTotalMb: 8192, vramFreeMb: 8000, source: 'comfyui' };
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), {
        approvedNodeIds: ['first'],
        hardwareProfileProvider: async () => measured,
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'capability-unavailable',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('unknown VRAM fails closed for exclusive GPU work before handler dispatch', async () => {
  const unregisterCapability = capability('execution-test', undefined, {
    estimatedRamMb: 1, estimatedVramMb: 100, exclusiveGpu: true, canRunSequentially: true,
  });
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; return 'ok'; });
  const measured = getJinkyHardwareProfile();
  measured.memory.freeBytes = 12 * 1024 * 1024 * 1024;
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), {
        approvedNodeIds: ['first'],
        hardwareProfileProvider: async () => measured,
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError &&
        error.code === 'capability-unavailable' && /cannot verify safe VRAM headroom/.test(error.message),
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

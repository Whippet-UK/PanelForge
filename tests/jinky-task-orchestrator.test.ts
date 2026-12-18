import test from 'node:test';
import assert from 'node:assert/strict';
import { parseJinkyTaskPlan, validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';
import { registerCreativeCapability } from '../server/services/jinky-capability-registry.ts';

const validPlan = {
  schemaVersion: 1,
  summary: 'Create an image, then prepare an animation.',
  nodes: [
    { id: 'animate', capabilityId: 'gif-story', operation: 'animation', purpose: 'Animate the approved still.', dependsOn: ['still'], outputFormats: ['mp4'] },
    { id: 'still', capabilityId: 'image-studio', operation: 'image', purpose: 'Create a storyboard still.', dependsOn: [], outputFormats: ['png'] },
  ],
};

test('parses bounded JSON and JSON-fenced task plans', () => {
  assert.deepEqual(parseJinkyTaskPlan(JSON.stringify(validPlan)), validPlan);
  assert.deepEqual(parseJinkyTaskPlan('```json\n' + JSON.stringify(validPlan) + '\n```'), validPlan);
  assert.throws(() => parseJinkyTaskPlan('x'.repeat(16_001)), /size limit/);
  assert.throws(() => parseJinkyTaskPlan('not json'), /valid JSON/);
});

test('validates capabilities, exact output formats and stable dependency order', () => {
  const result = validateJinkyTaskPlan(validPlan);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.executionOrder, ['still', 'animate']);
  assert.deepEqual(result.approvalsRequired.map(item => item.nodeId), ['animate', 'still']);
  assert.equal(result.declaredPeakDemand.sequentialOnly, true);
  assert.equal(result.declaredPeakDemand.estimatedVramMb, 7000);
  assert.ok(result.warnings.some(item => item.includes('no live health probe')));
});

test('rejects unregistered, deferred, unsupported and malformed capabilities', () => {
  const cases = [
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'missing', operation: 'x', purpose: 'x' }] },
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'computer-use', operation: 'computer-use', purpose: 'x' }] },
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'image-studio', operation: 'not-image', purpose: 'x' }] },
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'image-studio', operation: 'image', purpose: 'x', outputFormats: ['exe'] }] },
    { ...validPlan, nodes: [{ id: 'bad', capabilityId: 'image-studio', operation: 'image', purpose: 'x', surprise: true }] },
  ];
  for (const value of cases) assert.equal(validateJinkyTaskPlan(value).ok, false);
});

test('rejects missing dependencies, duplicate dependencies and dependency cycles', () => {
  assert.equal(validateJinkyTaskPlan({ ...validPlan, nodes: [{ ...validPlan.nodes[0], dependsOn: ['absent'] }] }).ok, false);
  assert.equal(validateJinkyTaskPlan({ ...validPlan, nodes: [{ ...validPlan.nodes[0], dependsOn: ['still', 'still'] }, validPlan.nodes[1]] }).ok, false);
  const cycle = { ...validPlan, nodes: [
    { ...validPlan.nodes[0], dependsOn: ['still'] },
    { ...validPlan.nodes[1], dependsOn: ['animate'] },
  ] };
  assert.equal(validateJinkyTaskPlan(cycle).ok, false);
});

test('keeps asset references version-pinned and rejects invalid versions', () => {
  const plan = { ...validPlan, nodes: [{ id: 'still', capabilityId: 'image-studio', operation: 'image', purpose: 'Use a source.', inputAssets: [{ assetId: 'asset-123', version: 2 }] }] };
  const result = validateJinkyTaskPlan(plan);
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.plan.nodes[0].inputAssets, [{ assetId: 'asset-123', version: 2 }]);
  assert.equal(validateJinkyTaskPlan({ ...plan, nodes: [{ ...plan.nodes[0], inputAssets: [{ assetId: 'asset-123', version: 0 }] }] }).ok, false);
  assert.equal(validateJinkyTaskPlan({ ...plan, nodes: [{ ...plan.nodes[0], inputAssets: [null] }] }).ok, false);
});

test('preserves the task-plan review boundary and reports partial capabilities', () => {
  const result = validateJinkyTaskPlan({ ...validPlan, nodes: [{ id: 'draft', capabilityId: 'website-builder', operation: 'web-app', purpose: 'Draft a site.' }] });
  assert.equal(result.ok, true);
  if (result.ok) {
    assert.ok(result.approvalsRequired.some(item => item.permission === 'project-write'));
    assert.ok(result.warnings.some(item => item.includes('partially implemented')));
  }
});

test('rejects plans that violate the sequential resource contract', () => {
  const unregister = registerCreativeCapability({
    id: 'parallel-only', purpose: 'Parallel-only test capability', outputs: ['result'], accepts: ['text'] as const,
    operations: ['parallel-test'], dependencies: [], execution: 'in-process', resource: 'low',
    resourceDemand: { canRunSequentially: false }, availability: 'implemented', permission: 'read', notes: 'Test only.',
  });
  try {
    const result = validateJinkyTaskPlan({ schemaVersion: 1, summary: 'Parallel test.', nodes: [
      { id: 'parallel', capabilityId: 'parallel-only', operation: 'parallel-test', purpose: 'Test the scheduling guard.' },
    ] });
    assert.equal(result.ok, false);
  } finally { unregister(); }
});

test('rejects task plans with more than the supported node limit', () => {
  const nodes = Array.from({ length: 13 }, (_, index) => ({
    id: 'node-' + index, capabilityId: 'image-studio', operation: 'image', purpose: 'Create a still.',
  }));
  assert.equal(validateJinkyTaskPlan({ schemaVersion: 1, summary: 'Too many nodes.', nodes }).ok, false);
});

test('accepts bounded JSON operation inputs and rejects unsafe or oversized input values', () => {
  const accepted = validateJinkyTaskPlan({ ...validPlan, nodes: [
    { id: 'still', capabilityId: 'image-studio', operation: 'image', purpose: 'Create a still.', inputs: { prompt: 'A lighthouse at dusk', width: 1024, enabled: true } },
  ] });
  assert.equal(accepted.ok, true);
  if (accepted.ok) assert.deepEqual(accepted.plan.nodes[0].inputs, { prompt: 'A lighthouse at dusk', width: 1024, enabled: true });
  const unsafe = JSON.parse('{"schemaVersion":1,"summary":"Unsafe","nodes":[{"id":"still","capabilityId":"image-studio","operation":"image","purpose":"Unsafe input.","inputs":{"__proto__":{"polluted":true}}}]}');
  assert.equal(validateJinkyTaskPlan(unsafe).ok, false);
  assert.equal(validateJinkyTaskPlan({ ...validPlan, nodes: [{ id: 'still', capabilityId: 'image-studio', operation: 'image', purpose: 'Too large.', inputs: { prompt: 'x'.repeat(6001) } }] }).ok, false);
  assert.equal(validateJinkyTaskPlan({ ...validPlan, nodes: [{ id: 'still', capabilityId: 'image-studio', operation: 'image', purpose: 'Non-finite.', inputs: { width: Number.NaN } }] }).ok, false);
});


test('validates the approved two-node Image Studio generation and exact asset verification pipeline', () => {
  const result = validateJinkyTaskPlan({
    schemaVersion: 1,
    summary: 'Generate and integrity-check one image.',
    nodes: [
      {
        id: 'image-generation', capabilityId: 'image-studio', operation: 'generate',
        purpose: 'Generate the approved PNG.', dependsOn: [], inputAssets: [],
        outputFormats: ['png', 'asset-reference'],
        inputs: { prompt: 'A lighthouse at dusk', width: 1024, height: 1024, steps: 25, cfg: 6.5 },
      },
      {
        id: 'asset-verification', capabilityId: 'creative-asset-verification', operation: 'verify',
        purpose: 'Verify the registered exact asset version.', dependsOn: ['image-generation'],
        inputAssets: [], outputFormats: ['asset-reference'], inputs: {},
      },
    ],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.executionOrder, ['image-generation', 'asset-verification']);
  assert.deepEqual(result.approvalsRequired.map(item => item.nodeId), ['image-generation']);
  assert.equal(result.plan.nodes[1].dependsOn[0], 'image-generation');
});

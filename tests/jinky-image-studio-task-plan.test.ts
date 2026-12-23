import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyImageStudioTaskPlan,
  MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS,
} from '../server/services/jinky-image-studio-task-plan.ts';

test('builds a single Image Studio node with the established safe defaults', () => {
  const plan = createJinkyImageStudioTaskPlan(['  a lighthouse at dusk  ']);
  assert.equal(plan.nodes.length, 1);
  assert.equal(plan.summary, 'Generate 1 image step sequentially using the existing Image Studio pipeline.');
  assert.equal(plan.nodes[0].id, 'image-generation');
  assert.deepEqual(plan.nodes[0].dependsOn, []);
  assert.equal(plan.nodes[0].inputs.prompt, 'a lighthouse at dusk');
  assert.deepEqual(plan.nodes[0].inputs, {
    prompt: 'a lighthouse at dusk', width: 1024, height: 1024, steps: 25, cfg: 6.5,
  });
});

test('builds a dependency-ordered graph for multiple separately authored prompts', () => {
  const plan = createJinkyImageStudioTaskPlan(['first scene', 'second scene', 'third scene']);
  assert.deepEqual(plan.nodes.map(node => node.id), [
    'image-generation', 'image-generation-2', 'image-generation-3',
  ]);
  assert.deepEqual(plan.nodes.map(node => node.dependsOn), [
    [], ['image-generation'], ['image-generation-2'],
  ]);
  assert.deepEqual(plan.nodes.map(node => node.inputs.prompt), [
    'first scene', 'second scene', 'third scene',
  ]);
  assert.match(plan.summary, /3 image steps sequentially/);
});

test('rejects empty, oversized, blank and overlong prompt lists', () => {
  assert.throws(() => createJinkyImageStudioTaskPlan([]), /between 1 and 4/);
  assert.throws(() => createJinkyImageStudioTaskPlan(Array(MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS + 1).fill('prompt')), /between 1 and 4/);
  assert.throws(() => createJinkyImageStudioTaskPlan(['   ']), /Image step 1/);
  assert.throws(() => createJinkyImageStudioTaskPlan(['x'.repeat(6001)]), /Image step 1/);
});

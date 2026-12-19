import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyImageStudioStatusExecutor,
  validateJinkyImageStudioStatusInputs,
} from '../server/services/jinky-image-studio-status-adapter.ts';
import { StudioAdapterError } from '../server/services/jinky-studio-adapters.ts';

const node = (inputs: unknown) => ({
  id: 'image-status',
  capabilityId: 'image-studio-read',
  operation: 'inspect-status',
  purpose: 'Inspect local ComfyUI Image Studio status.',
  dependsOn: [],
  inputAssets: [],
  outputFormats: ['status', 'model-inventory'],
  inputs,
}) as JinkyTaskPlanNode;

test('accepts only an empty read-only Image Studio status input', () => {
  assert.deepEqual(validateJinkyImageStudioStatusInputs({}), {});
  assert.throws(() => validateJinkyImageStudioStatusInputs({ prompt: 'make a cat' }), /does not accept inputs/);
});

test('strips provider URLs and returns safe GPU VRAM and checkpoint summaries', async () => {
  const progress: string[] = [];
  const executor = createJinkyImageStudioStatusExecutor({
    inspectImpl: async () => ({
      available: true,
      baseUrl: 'http://127.0.0.1:8188',
      checkedAt: '2026-12-19T00:00:00.000Z',
      checkpoints: ['sd_xl_base_1.0.safetensors', 'sd_xl_base_1.0.safetensors', 'dreamshaper.safetensors'],
      gpu: { name: 'NVIDIA RTX 3070 Ti', vramTotalMb: 8192, vramFreeMb: 6400 },
    }),
  });
  const result = await executor(node({}), {
    dependencyResults: new Map(),
    onProgress: (message) => progress.push(message),
  }) as any;

  assert.equal(result.status.available, true);
  assert.deepEqual(result.status.checkpoints, ['sd_xl_base_1.0.safetensors', 'dreamshaper.safetensors']);
  assert.deepEqual(result.status.gpu, { name: 'NVIDIA RTX 3070 Ti', vramTotalMb: 8192, vramFreeMb: 6400 });
  assert.equal(JSON.stringify(result).includes('baseUrl'), false);
  assert.equal(JSON.stringify(result).includes('8188'), false);
  assert.match(result.message, /licence/i);
  assert.equal(progress.length, 2);
});

test('reports offline/timeout ComfyUI gracefully and propagates cancellation', async () => {
  const offline = createJinkyImageStudioStatusExecutor({
    inspectImpl: async () => {
      throw new StudioAdapterError('unavailable', 'Connection refused');
    },
  });
  const offlineResult = await offline(node({}), {
    dependencyResults: new Map(),
    onProgress: () => undefined,
  }) as any;
  assert.equal(offlineResult.status.available, false);
  assert.match(offlineResult.status.error, /unavailable/i);

  const cancelled = createJinkyImageStudioStatusExecutor({
    inspectImpl: async () => {
      throw new StudioAdapterError('cancelled', 'Cancelled');
    },
  });
  await assert.rejects(
    cancelled(node({}), { dependencyResults: new Map(), onProgress: () => undefined }),
    /cancelled/i,
  );

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    offline(node({}), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }),
    /cancelled before dispatch/i,
  );
});

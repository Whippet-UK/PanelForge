import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acquireJinkyExclusiveGpuLease,
  assessJinkyTaskResources,
  getJinkyResourceSchedulerSnapshot,
} from '../server/services/jinky-resource-scheduler.ts';
import type { JinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';

const profile = (overrides: Partial<JinkyHardwareProfile> = {}): JinkyHardwareProfile => ({
  measuredAt: new Date(1_000_000).toISOString(),
  platform: 'win32',
  architecture: 'x64',
  cpu: { model: 'Test CPU', logicalCores: 8, availableParallelism: 8 },
  memory: { totalBytes: 16 * 1024 ** 3, freeBytes: 8 * 1024 ** 3, usedBytes: 8 * 1024 ** 3 },
  gpu: { name: null, vramTotalMb: null, vramFreeMb: null, source: 'unavailable' },
  display: null,
  ...overrides,
});

const demand = {
  estimatedRamMb: 2048,
  estimatedVramMb: 4096,
  exclusiveGpu: true,
  sequentialOnly: true,
};

test('allows sequential work when fresh measured RAM has sufficient headroom and VRAM remains unknown', () => {
  const result = assessJinkyTaskResources(demand, { profile: profile(), now: 1_000_000 });
  assert.equal(result.status, 'warning');
  assert.equal(result.availableRamMb, 8192);
  assert.equal(result.requiredRamMb, 2048);
  assert.equal(result.availableVramMb, null);
  assert.match(result.warnings.join(' '), /VRAM capacity is unknown/);
  assert.deepEqual(result.blockers, []);
});

test('blocks dispatch when declared RAM demand exceeds measured headroom', () => {
  const result = assessJinkyTaskResources({ ...demand, estimatedRamMb: 9000 }, {
    profile: profile(), now: 1_000_000,
  });
  assert.equal(result.status, 'blocked');
  assert.equal(result.canOverride, true);
  assert.match(result.blockers.join(' '), /requires 9000 MB RAM/);
});

test('blocks dispatch when measured free VRAM is below declared demand', () => {
  const measured = profile({
    gpu: { name: 'Test GPU', vramTotalMb: 8192, vramFreeMb: 2048, source: 'comfyui' },
  });
  const result = assessJinkyTaskResources(demand, { profile: measured, now: 1_000_000 });
  assert.equal(result.status, 'blocked');
  assert.equal(result.canOverride, true);
  assert.match(result.blockers.join(' '), /requires 4096 MB VRAM/);
});

test('stale measurements are advisory and never presented as current capacity', () => {
  const result = assessJinkyTaskResources(demand, {
    profile: profile(), now: 1_000_000 + 120_000,
  });
  assert.equal(result.status, 'warning');
  assert.equal(result.availableRamMb, null);
  assert.equal(result.usableRamMb, null);
  assert.equal(result.availableVramMb, null);
  assert.match(result.warnings.join(' '), /stale/);
});

test('rejects plans that are not explicitly sequential-only', () => {
  const result = assessJinkyTaskResources({ ...demand, sequentialOnly: false }, {
    profile: profile(), now: 1_000_000,
  });
  assert.equal(result.status, 'blocked');
  assert.equal(result.canOverride, false);
  assert.match(result.blockers.join(' '), /not marked sequential-only/);
});


test('exclusive GPU leases serialize concurrent approved task plans in FIFO order', async () => {
  const releaseFirst = await acquireJinkyExclusiveGpuLease(demand);
  const order: string[] = [];
  const second = acquireJinkyExclusiveGpuLease(demand).then(release => {
    order.push('second');
    return release;
  });
  const third = acquireJinkyExclusiveGpuLease(demand).then(release => {
    order.push('third');
    return release;
  });
  await Promise.resolve();
  assert.deepEqual(order, []);
  releaseFirst();
  const releaseSecond = await second;
  assert.deepEqual(order, ['second']);
  releaseSecond();
  const releaseThird = await third;
  assert.deepEqual(order, ['second', 'third']);
  releaseThird();
});

test('exclusive GPU queue supports cancellation without releasing the active task lease', async () => {
  const releaseFirst = await acquireJinkyExclusiveGpuLease(demand);
  const controller = new AbortController();
  const pending = acquireJinkyExclusiveGpuLease(demand, controller.signal);
  controller.abort();
  await assert.rejects(pending, error => error instanceof Error && error.name === 'AbortError');
  const next = acquireJinkyExclusiveGpuLease(demand);
  releaseFirst();
  const releaseNext = await next;
  releaseNext();
});

test('non-GPU tasks do not wait for or occupy the exclusive GPU lease', async () => {
  const before = getJinkyResourceSchedulerSnapshot();
  assert.equal(before.exclusiveGpuActive, false);
  assert.equal(before.exclusiveGpuQueueDepth, 0);
  const releaseGpu = await acquireJinkyExclusiveGpuLease(demand);
  assert.equal(getJinkyResourceSchedulerSnapshot().exclusiveGpuActive, true);
  const releaseCpu = await acquireJinkyExclusiveGpuLease({ exclusiveGpu: false });
  assert.equal(getJinkyResourceSchedulerSnapshot().exclusiveGpuQueueDepth, 0);
  releaseCpu();
  releaseGpu();
  const after = getJinkyResourceSchedulerSnapshot();
  assert.equal(after.exclusiveGpuActive, false);
  assert.equal(after.exclusiveGpuQueueDepth, 0);
});

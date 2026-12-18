import test from 'node:test';
import assert from 'node:assert/strict';
import { getJinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';
import { acquireJinkyResourceLease, assessJinkyResourceDemand } from '../server/services/jinky-resource-scheduler.ts';
import type { CreativeCapability } from '../server/services/jinky-capability-registry.ts';

const MB = 1024 * 1024;
const demand: NonNullable<CreativeCapability['resourceDemand']> = {
  estimatedRamMb: 4096, estimatedVramMb: 7000, exclusiveGpu: true, canRunSequentially: true,
};

function profile(freeRamMb: number, freeVramMb: number | null) {
  const value = getJinkyHardwareProfile();
  value.memory.freeBytes = freeRamMb * MB;
  value.gpu = {
    name: freeVramMb === null ? null : 'NVIDIA GeForce RTX 3070 Ti',
    vramTotalMb: freeVramMb === null ? null : 8192,
    vramFreeMb: freeVramMb,
    source: freeVramMb === null ? 'unavailable' : 'comfyui',
  };
  return value;
}

test('resource assessment uses measured RAM and VRAM plus explicit safety reserves', () => {
  const ready = assessJinkyResourceDemand(demand, profile(12_000, 7600));
  assert.equal(ready.status, 'ready');
  assert.equal(ready.requiredRamMb, 4608);
  assert.equal(ready.requiredVramMb, 7256);
  const lowVram = assessJinkyResourceDemand(demand, profile(12_000, 7200));
  assert.equal(lowVram.status, 'insufficient');
  assert.match(lowVram.reasons.join(' '), /free GPU VRAM/);
  const lowRam = assessJinkyResourceDemand(demand, profile(4000, 7600));
  assert.equal(lowRam.status, 'insufficient');
  assert.match(lowRam.reasons.join(' '), /free system RAM/);
});

test('unknown GPU telemetry stays unknown and is surfaced rather than fabricated', () => {
  const result = assessJinkyResourceDemand(demand, profile(12_000, null));
  assert.equal(result.status, 'unknown');
  assert.equal(result.availableVramMb, null);
  assert.ok(result.warnings.some(item => item.includes('telemetry is unavailable')));
});

test('exclusive GPU leases serialize concurrent plans in FIFO order', async () => {
  const releaseFirst = await acquireJinkyResourceLease(demand);
  let secondAcquired = false;
  const secondPromise = acquireJinkyResourceLease(demand).then(release => {
    secondAcquired = true;
    return release;
  });
  await Promise.resolve();
  assert.equal(secondAcquired, false);
  releaseFirst();
  const releaseSecond = await secondPromise;
  assert.equal(secondAcquired, true);
  releaseSecond();
});

test('a cancelled GPU waiter is removed without releasing the active lease', async () => {
  const releaseFirst = await acquireJinkyResourceLease(demand);
  const controller = new AbortController();
  const pending = acquireJinkyResourceLease(demand, controller.signal);
  controller.abort();
  await assert.rejects(pending, /cancelled/i);
  const controller2 = new AbortController();
  const next = acquireJinkyResourceLease(demand, controller2.signal);
  releaseFirst();
  const releaseNext = await next;
  releaseNext();
});

test('non-exclusive tasks do not occupy the GPU lease', async () => {
  const release = await acquireJinkyResourceLease({ canRunSequentially: true });
  const releaseGpu = await acquireJinkyResourceLease(demand);
  release();
  releaseGpu();
});

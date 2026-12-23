import test from 'node:test';
import assert from 'node:assert/strict';
import { getJinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';

test('hardware profile reports measured host CPU and memory without inventing GPU values', () => {
  const profile = getJinkyHardwareProfile();
  assert.ok(profile.cpu.logicalCores > 0);
  assert.ok(profile.memory.totalBytes > 0);
  assert.ok(profile.memory.freeBytes >= 0);
  assert.equal(profile.gpu.name, null);
  assert.equal(profile.gpu.vramTotalMb, null);
  assert.equal(profile.gpu.source, 'unavailable');
  assert.equal(profile.display, null);
});

test('client display dimensions are accepted only within safe bounds', () => {
  assert.deepEqual(getJinkyHardwareProfile({ width: 1920, height: 1080, devicePixelRatio: 1.5 }).display,
    { width: 1920, height: 1080, devicePixelRatio: 1.5 });
  assert.equal(getJinkyHardwareProfile({ width: 99999, height: 1080, devicePixelRatio: 1 }).display, null);
  assert.equal(getJinkyHardwareProfile({ width: 1920, height: 1080, devicePixelRatio: 0 }).display, null);
});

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


test('LHM GPU parsing uses only GPU-scoped VRAM sensors and derives free capacity', async () => {
  const { parseLhmGpuTelemetry } = await import('../server/services/jinky-hardware-profile.ts');
  const profile = parseLhmGpuTelemetry({
    Text: 'Computer',
    Children: [
      { Text: 'Memory', Value: '32 GB' },
      { Text: 'NVIDIA GeForce RTX 3070 Ti', Children: [
        { Text: 'GPU Memory', Children: [
          { Text: 'Memory Total', Value: '8 GB' },
          { Text: 'Memory Used', Value: '2.5 GB' },
        ] },
      ] },
    ],
  });
  assert.equal(profile.name, 'NVIDIA GeForce RTX 3070 Ti');
  assert.equal(profile.vramTotalMb, 8192);
  assert.equal(profile.vramFreeMb, 5632);
  assert.equal(profile.source, 'librehardwaremonitor');
});

test('LHM parsing leaves GPU capacity unknown when no GPU memory sensors exist', async () => {
  const { parseLhmGpuTelemetry } = await import('../server/services/jinky-hardware-profile.ts');
  const profile = parseLhmGpuTelemetry({ Text: 'Computer', Children: [{ Text: 'Memory Total', Value: '32 GB' }] });
  assert.equal(profile.source, 'unavailable');
  assert.equal(profile.vramTotalMb, null);
  assert.equal(profile.vramFreeMb, null);
});

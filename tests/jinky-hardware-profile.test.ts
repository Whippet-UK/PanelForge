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


test('async hardware profile reports GPU and VRAM only from live ComfyUI system statistics', async () => {
  const fetchImpl: typeof fetch = async input => {
    if (String(input).endsWith('/system_stats')) {
      return new Response(JSON.stringify({ devices: [{
        name: 'NVIDIA GeForce RTX 3070 Ti',
        vram_total: 8192 * 1024 * 1024,
        vram_free: 7600 * 1024 * 1024,
      }] }), { status: 200 });
    }
    return new Response(JSON.stringify({ CheckpointLoaderSimple: { input: { required: { ckpt_name: [['model.safetensors']] } } } }), { status: 200 });
  };
  const { getJinkyHardwareProfileWithGpu } = await import('../server/services/jinky-hardware-profile.ts');
  const profile = await getJinkyHardwareProfileWithGpu(
    { width: 1920, height: 1080, devicePixelRatio: 1 },
    { fetchImpl },
  );
  assert.equal(profile.gpu.name, 'NVIDIA GeForce RTX 3070 Ti');
  assert.equal(profile.gpu.vramTotalMb, 8192);
  assert.equal(profile.gpu.vramFreeMb, 7600);
  assert.equal(profile.gpu.source, 'comfyui');
  assert.deepEqual(profile.display, { width: 1920, height: 1080, devicePixelRatio: 1 });
});

test('async hardware profile leaves GPU values unknown when ComfyUI telemetry is unavailable', async () => {
  const fetchImpl: typeof fetch = async () => new Response('offline', { status: 503 });
  const { getJinkyHardwareProfileWithGpu } = await import('../server/services/jinky-hardware-profile.ts');
  const profile = await getJinkyHardwareProfileWithGpu(undefined, { fetchImpl });
  assert.equal(profile.gpu.name, null);
  assert.equal(profile.gpu.vramFreeMb, null);
  assert.equal(profile.gpu.source, 'unavailable');
});

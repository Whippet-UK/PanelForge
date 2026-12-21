import test from 'node:test';
import assert from 'node:assert/strict';
import { getRegisteredCreativeCapability, listRegisteredCreativeCapabilities, registerCreativeCapability, resolveCreativeCapabilities } from '../server/services/jinky-capability-registry.ts';
import { CREATIVE_CAPABILITIES } from '../server/services/jinky-creative-capabilities.ts';

test('existing PanelForge features register discoverable capability metadata', () => {
  const ids = listRegisteredCreativeCapabilities().map(item => item.id);
  assert.ok(ids.includes('gif-story'));
  assert.ok(ids.includes('image-studio'));
  assert.ok(ids.includes('creative-asset-registry'));
  assert.ok(ids.includes('computer-use'));
  assert.equal(getRegisteredCreativeCapability('computer-use')?.availability, 'partial');
  assert.equal(getRegisteredCreativeCapability('video-studio')?.availability, 'deferred');
  assert.equal(CREATIVE_CAPABILITIES.length, ids.length);
});

test('operation resolution deduplicates operations and excludes deferred tools by default', () => {
  const active = resolveCreativeCapabilities(['animation', 'gif', 'animation']);
  assert.ok(active.some(item => item.id === 'gif-story'));
  assert.ok(!active.some(item => item.id === 'video-studio'));
  assert.ok(resolveCreativeCapabilities(['video-production'], true).some(item => item.id === 'video-studio'));
});

test('new feature modules can register and unregister their capability', () => {
  const item = {
    id: 'test.capability', purpose: 'Test adapter', outputs: ['test'], accepts: ['text'] as const,
    operations: ['test-operation'], dependencies: [], execution: 'in-process' as const,
    resource: 'low' as const, resourceDemand: { canRunSequentially: true },
    availability: 'implemented' as const, permission: 'read' as const, notes: 'Test only.',
  };
  const unregister = registerCreativeCapability(item);
  assert.equal(getRegisteredCreativeCapability(item.id), item);
  assert.throws(() => registerCreativeCapability(item), /already registered/);
  unregister();
  assert.equal(getRegisteredCreativeCapability(item.id), null);
});

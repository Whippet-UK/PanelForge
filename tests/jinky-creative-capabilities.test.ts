import test from 'node:test';
import assert from 'node:assert/strict';
import { findCreativeCapabilities, planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';

test('routes mixed deliverables without executing tools', () => {
  const routes = planCreativeRequest('Build a website with music and narration');
  assert.deepEqual(routes.map(r => r.id), ['website-draft', 'music-studio', 'audio-deck']);
});
test('reports deferred capabilities and deduplicates', () => {
  assert.equal(findCreativeCapabilities('  VIDEO ')[0].availability, 'deferred');
  assert.equal(planCreativeRequest('video movie').length, 1);
  assert.deepEqual(planCreativeRequest('hello'), []);
});


test('Image Studio exposes an engine-backed resource probe without claiming static GPU availability', () => {
  const imageStudio = findCreativeCapabilities('generate').find(item => item.id === 'image-studio');
  assert.ok(imageStudio);
  assert.equal(typeof imageStudio.resourceProbe, 'function');
});


test('exposes read-only exact-version creative asset verification as a task capability', () => {
  const verification = findCreativeCapabilities('verify').find(item => item.id === 'creative-asset-verification');
  assert.ok(verification);
  assert.equal(verification.permission, 'read');
  assert.deepEqual(verification.outputs, ['asset-reference']);
});

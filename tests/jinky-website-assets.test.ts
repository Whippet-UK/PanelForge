import assert from 'node:assert/strict';
import test from 'node:test';
import { acceptsWebsiteAsset, readWebsiteAssetPlan } from '../server/services/jinky-website-assets.ts';

const id = '123e4567-e89b-42d3-a456-426614174000';

test('website roles accept compatible media only', () => {
  assert.equal(acceptsWebsiteAsset('hero', 'image'), true);
  assert.equal(acceptsWebsiteAsset('hero', 'audio'), false);
  assert.equal(acceptsWebsiteAsset('audio', 'music'), true);
  assert.equal(acceptsWebsiteAsset('background-video', 'video'), true);
  assert.equal(acceptsWebsiteAsset('animation', 'animation'), true);
});

test('restores only valid version-pinned role references', () => {
  assert.deepEqual(readWebsiteAssetPlan({ hero: { assetId: id, version: 2 }, audio: { assetId: id, version: 0 }, unknown: { assetId: id, version: 1 } }), { hero: { assetId: id, version: 2 } });
  assert.deepEqual(readWebsiteAssetPlan(null), {});
  assert.deepEqual(readWebsiteAssetPlan({ hero: { assetId: '../file', version: 1 } }), {});
  assert.deepEqual(readWebsiteAssetPlan({ hero: { assetId: id, version: 1.5 } }), {});
});

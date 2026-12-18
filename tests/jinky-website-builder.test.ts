import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWebsite } from '../server/services/jinky-website-builder.ts';

test('builds responsive static files from structured copy', () => {
  const result = buildWebsite({ title: 'Studio', tagline: 'Welcome', sections: [{ heading: 'About', body: 'Details' }] }, {});
  assert.match(result.files['index.html'], /section-1/);
  assert.match(result.files['index.html'], /viewport/);
  assert.match(result.files['styles.css'], /auto-fit/);
  assert.deepEqual(result.requiredAssets, []);
});

test('preserves pinned references and lists required media without copying bytes', () => {
  const hero = { assetId: '123e4567-e89b-42d3-a456-426614174000', version: 2 };
  const result = buildWebsite({ title: '<Studio>', tagline: 'A & B', sections: [] }, { hero }, { hero: 'png' });
  assert.deepEqual(result.assetPlan.hero, hero);
  assert.equal(result.requiredAssets[0].fileName, 'assets/hero.png');
  assert.match(result.files['index.html'], /&lt;Studio&gt;/);
  assert.match(result.files['index.html'], /A &amp; B/);
});

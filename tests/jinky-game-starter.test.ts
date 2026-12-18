import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { buildPlatformer } from '../server/services/jinky-game-starter.ts';

test('platformer is self-contained and JavaScript parses', () => {
  const files = buildPlatformer('Test game');
  assert.deepEqual(Object.keys(files).sort(), ['README.md', 'game.js', 'index.html']);
  assert.doesNotThrow(() => new Script(files['game.js']));
  assert.match(files['index.html'], /src="game.js"/);
  assert.doesNotMatch(files['index.html'], /https?:/);
});
test('title is escaped and bounded', () => {
  const html = buildPlatformer('<script>alert(1)</script>')['index.html'];
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
});

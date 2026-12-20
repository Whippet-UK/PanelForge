import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import {
  buildGameStarter,
  buildPlatformer,
  GAME_STARTER_DIFFICULTIES,
  GAME_STARTER_PALETTES,
  GAME_STARTER_TEMPLATES,
  sanitizeGameStarterConfig,
} from '../server/services/jinky-game-starter.ts';

test('platformer wrapper is self-contained and JavaScript parses', () => {
  const files = buildPlatformer('Test game');
  assert.deepEqual(Object.keys(files).sort(), ['README.md', 'game.js', 'index.html']);
  assert.doesNotThrow(() => new Script(files['game.js']));
  assert.match(files['index.html'], /src="game.js"/);
  assert.doesNotMatch(files['index.html'], /https?:/);
});

test('all game starter templates parse cleanly with zero external URLs', () => {
  for (const template of GAME_STARTER_TEMPLATES) {
    for (const palette of GAME_STARTER_PALETTES) {
      for (const difficulty of GAME_STARTER_DIFFICULTIES) {
        const files = buildGameStarter({
          template,
          title: `${template} ${palette}`,
          palette,
          difficulty,
          speedScale: 1.2,
          objectiveCount: 8,
        });
        assert.deepEqual(Object.keys(files).sort(), ['README.md', 'game.js', 'index.html']);
        assert.doesNotThrow(() => new Script(files['game.js']), `JS syntax failed for ${template}/${palette}/${difficulty}`);
        assert.match(files['index.html'], /src="game.js"/);
        assert.doesNotMatch(files['index.html'], /https?:/);
        assert.doesNotMatch(files['game.js'], /https?:/);
      }
    }
  }
});

test('sanitizeGameStarterConfig clamps bounds and rejects unknown values safely', () => {
  const config = sanitizeGameStarterConfig({
    template: 'invalid-template',
    palette: 'not-a-color;background:url(evil)',
    difficulty: 'impossible',
    title: '  ' + 'A'.repeat(150),
    speedScale: 99,
    objectiveCount: -5,
  });
  assert.equal(config.template, 'platformer');
  assert.equal(config.palette, 'sky');
  assert.equal(config.difficulty, 'normal');
  assert.equal(config.title.length, 100);
  assert.equal(config.speedScale, 1.6);
  assert.equal(config.objectiveCount, 1);
});

test('title is escaped and bounded across templates', () => {
  for (const template of GAME_STARTER_TEMPLATES) {
    const html = buildGameStarter({ template, title: '<script>alert(1)</script>' })['index.html'];
    assert.match(html, /&lt;script&gt;/);
    assert.doesNotMatch(html, /<script>alert/);
  }
});

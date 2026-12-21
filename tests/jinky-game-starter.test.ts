import test from 'node:test';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import {
  buildGameStarter,
  buildPlatformer,
  GAME_STARTER_DIFFICULTIES,
  GAME_STARTER_PALETTES,
  GAME_STARTER_TEMPLATES,
  sanitizeGameAssetPlan,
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

test('sanitizeGameAssetPlan keeps valid UUID pinned references and rejects invalid entries', () => {
  const playerId = '11111111-2222-3333-4444-555555555555';
  const audioId = 'AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE';
  const plan = sanitizeGameAssetPlan({
    player: { assetId: playerId, version: 2 },
    collectible: { assetId: 'not-a-uuid', version: 1 },
    background: { assetId: playerId, version: 0 },
    audio: { assetId: audioId, version: 1 },
    unknownRole: { assetId: playerId, version: 1 },
  });
  assert.deepEqual(plan, {
    player: { assetId: playerId, version: 2 },
    audio: { assetId: audioId.toLowerCase(), version: 1 },
  });
  assert.deepEqual(sanitizeGameAssetPlan(null), {});
  assert.deepEqual(sanitizeGameAssetPlan([]), {});
});

test('buildGameStarter binds safe asset paths and data URLs across templates and omits audio markup when unbound', () => {
  const sampleImg = 'data:image/png;base64,iVBORw0KGgo=';
  const sampleAudio = 'assets/audio.mp3';
  for (const template of GAME_STARTER_TEMPLATES) {
    const unbound = buildGameStarter({ template, title: 'Unbound' });
    assert.doesNotMatch(unbound['index.html'], /id="musicToggle"/);
    assert.doesNotMatch(unbound['index.html'], /id="bgm"/);
    assert.match(unbound['game.js'], /const ASSETS=\{\};/);

    const bound = buildGameStarter(
      { template, title: 'Bound' },
      {
        assetFiles: {
          player: 'assets/player.png',
          collectible: sampleImg,
          background: 'assets/background.webp',
          audio: sampleAudio,
        },
      },
    );
    assert.doesNotThrow(() => new Script(bound['game.js']), `Bound JS failed for ${template}`);
    assert.match(bound['index.html'], /id="musicToggle"/);
    assert.match(bound['index.html'], /id="bgm"[^>]*src="assets\/audio\.mp3"/);
    assert.match(bound['game.js'], /assets\/player\.png/);
    assert.match(bound['game.js'], /assets\/background\.webp/);
    assert.match(bound['game.js'], /data:image\/png;base64,iVBORw0KGgo=/);
  }
});

test('buildGameStarter rejects unsafe external and script asset URIs', () => {
  const files = buildGameStarter(
    { template: 'platformer', title: 'Safety check' },
    {
      assetFiles: {
        player: 'https://evil.example/sprite.png',
        collectible: 'javascript:alert(1)',
        background: 'data:text/html;base64,PHNjcmlwdD4=',
        audio: 'https://evil.example/track.mp3',
      },
    },
  );
  assert.doesNotThrow(() => new Script(files['game.js']));
  assert.match(files['game.js'], /const ASSETS=\{\};/);
  assert.doesNotMatch(files['index.html'], /id="musicToggle"/);
  assert.doesNotMatch(files['game.js'], /evil\.example|javascript:/);
});


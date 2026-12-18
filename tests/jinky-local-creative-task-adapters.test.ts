import assert from 'node:assert/strict';
import test from 'node:test';
import { validateAudioMixInputs, validateBlenderPresetInputs, validateForgeImageInputs, validateBuiltinGaugeInputs, validateGameStarterInputs, validateHardwareSnapshotInputs, validateVectorBezelInputs, validateWebsiteDraftInputs } from '../server/services/jinky-local-creative-task-adapters.ts';
import { buildPlatformer } from '../server/services/jinky-game-starter.ts';
import { buildWebsite } from '../server/services/jinky-website-builder.ts';

test('Vector Bezel accepts bounded original SVG settings', () => {
  const config = validateVectorBezelInputs({ name: 'Custom telemetry bezel', outerRadius: 210, sweepDeg: 270, accentColor: '#22D3EE' });
  assert.equal(config.name, 'Custom telemetry bezel');
  assert.equal(config.outerRadius, 210);
  assert.equal(config.sweepDeg, 270);
  assert.equal(config.accentColor, '#22D3EE');
});

test('Vector Bezel rejects unknown fields, non-integer settings and unsafe colours', () => {
  assert.throws(() => validateVectorBezelInputs({ command: 'powershell' }), /unsupported fields/);
  assert.throws(() => validateVectorBezelInputs({ tickCount: 10.5 }), /integer/);
  assert.throws(() => validateVectorBezelInputs({ accentColor: 'url(https://example.invalid)' }), /hexadecimal/);
});

test('Gauge Studio selects only a registered built-in 101-state pack', () => {
  assert.deepEqual(validateBuiltinGaugeInputs({ packId: 'builtin-crimson-101' }), { packId: 'builtin-crimson-101' });
  assert.throws(() => validateBuiltinGaugeInputs({ packId: 'builtin-not-a-pack' }), /Unknown built-in/);
});

test('Game Builder keeps the fixed offline starter and escapes user titles', () => {
  assert.equal(validateGameStarterInputs({ title: 'Orbital Adventure' }).title, 'Orbital Adventure');
  assert.throws(() => validateGameStarterInputs({ title: 'x'.repeat(101) }), /1–100/);
  const files = buildPlatformer('<script>alert(1)</script>');
  assert.match(files['index.html'], /&lt;script&gt;/);
  assert.doesNotMatch(files['index.html'], /<script>alert\(1\)<\/script>/);
});

test('Website draft validates original copy and escapes generated HTML content', () => {
  const draft = validateWebsiteDraftInputs({
    title: 'A & B Studio',
    tagline: 'Original design',
    sections: [{ heading: '<Services>', body: 'Create & build.' }],
  });
  const build = buildWebsite(draft, {});
  assert.match(build.files['index.html'], /A &amp; B Studio/);
  assert.match(build.files['index.html'], /&lt;Services&gt;/);
  assert.doesNotMatch(build.files['index.html'], /<Services>/);
  assert.throws(() => validateWebsiteDraftInputs({ title: 'Bad', tagline: '', sections: [] }), /1–8/);
});

test('Blender preset accepts only a valid server-bound project and fixed modes', () => {
  const projectId = '123e4567-e89b-42d3-a456-426614174000';
  assert.deepEqual(validateBlenderPresetInputs({ projectId, mode: 'both' }), { projectId, mode: 'both' });
  assert.throws(() => validateBlenderPresetInputs({ mode: 'both' }), /server-bound/);
  assert.throws(() => validateBlenderPresetInputs({ projectId, mode: 'arbitrary-script' }), /mode/);
});

test('Render Studio validates bounded Forge image generation settings', () => {
  const settings = validateForgeImageInputs({ prompt: 'A cinematic landscape', width: 1024, height: 768, steps: 30, cfg: 7.5, seed: 42 });
  assert.equal(settings.width, 1024);
  assert.equal(settings.height, 768);
  assert.equal(settings.steps, 30);
  assert.equal(settings.cfg, 7.5);
  assert.equal(settings.seed, 42);
  assert.throws(() => validateForgeImageInputs({ prompt: 'x', width: 1001 }), /multiples of 8/);
  assert.throws(() => validateForgeImageInputs({ prompt: 'x', steps: 51 }), /integer/);
});

test('AudioDeck mixdown validates exact track count and per-track gain bounds', () => {
  assert.deepEqual(validateAudioMixInputs({ name: 'Final mix', gainsDb: [-3, 2.5] }, 2), { name: 'Final mix', gainsDb: [-3, 2.5], sourceNodeIds: [] });
  assert.deepEqual(validateAudioMixInputs({ sourceNodeIds: ['music-one','voice-one'], gainsDb: [0, -2] }, 0), { name: 'AudioDeck mixdown', gainsDb: [0, -2], sourceNodeIds: ['music-one','voice-one'] });
  assert.throws(() => validateAudioMixInputs({ sourceNodeIds: ['same','same'] }, 0), /unique/);
  assert.throws(() => validateAudioMixInputs({}, 1), /2–8/);
  assert.throws(() => validateAudioMixInputs({ gainsDb: [0] }, 2), /one gain/);
  assert.throws(() => validateAudioMixInputs({ gainsDb: [0, 13] }, 2), /one gain/);
});

test('Hardware snapshot accepts bounded client display telemetry and rejects invalid dimensions', () => {
  assert.deepEqual(validateHardwareSnapshotInputs({ display: { width: 1920, height: 1080, devicePixelRatio: 1.5 } }), {
    display: { width: 1920, height: 1080, devicePixelRatio: 1.5 },
  });
  assert.deepEqual(validateHardwareSnapshotInputs({}), {});
  assert.throws(() => validateHardwareSnapshotInputs({ display: { width: 0, height: 1080, devicePixelRatio: 1 } }), /bounded/);
});

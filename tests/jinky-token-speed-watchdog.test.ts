import test from 'node:test';
import assert from 'node:assert/strict';
import { createTokenSpeedWatchdog, JINKY_SLOW_TOKEN_SPEED_THRESHOLD } from '../src/utils/jinkyTokenSpeedWatchdog.ts';

test('threshold constant matches the Phase 23 requirement', () => {
  assert.equal(JINKY_SLOW_TOKEN_SPEED_THRESHOLD, 10);
});
test('starts in waiting with no speed value', () => {
  const dog = createTokenSpeedWatchdog();
  assert.deepEqual({ ...dog.assess(0), detail: '' }, { state: 'waiting', measuredTokensPerSecond: null, detail: '' });
});
test('content without provider timings stays unmeasured and never invents a speed', () => {
  const dog = createTokenSpeedWatchdog();
  dog.noteActivity(1000);
  dog.noteActivity(1100);
  const result = dog.assess(1200);
  assert.equal(result.state, 'unmeasured');
  assert.equal(result.measuredTokensPerSecond, null);
});
test('reports ok for a fast provider-measured speed', () => {
  const dog = createTokenSpeedWatchdog();
  dog.observeTimings(2000, { predicted_n: 40, predicted_per_second: 24.5 });
  const result = dog.assess(2100);
  assert.equal(result.state, 'ok');
  assert.equal(result.measuredTokensPerSecond, 24.5);
});
test('needs three consecutive sub-threshold readings before reporting slow', () => {
  const dog = createTokenSpeedWatchdog();
  dog.observeTimings(1000, { predicted_n: 20, predicted_per_second: 8 });
  dog.observeTimings(2000, { predicted_n: 28, predicted_per_second: 8.2 });
  assert.equal(dog.assess(2100).state, 'ok');
  dog.observeTimings(3000, { predicted_n: 36, predicted_per_second: 8.1 });
  const result = dog.assess(3100);
  assert.equal(result.state, 'slow');
  assert.equal(result.measuredTokensPerSecond, 8.1);
});
test('exactly 10 tokens/s is not slow and one fast reading clears the slow state', () => {
  const dog = createTokenSpeedWatchdog({ consecutiveSlowSamples: 1 });
  dog.observeTimings(1000, { predicted_n: 20, predicted_per_second: 10 });
  assert.equal(dog.assess(1100).state, 'ok');
  dog.observeTimings(2000, { predicted_n: 30, predicted_per_second: 9.9 });
  assert.equal(dog.assess(2100).state, 'slow');
  dog.observeTimings(3000, { predicted_n: 60, predicted_per_second: 14 });
  assert.equal(dog.assess(3100).state, 'ok');
});
test('ignores readings below the minimum token count and invalid values', () => {
  const dog = createTokenSpeedWatchdog({ consecutiveSlowSamples: 1 });
  dog.observeTimings(1000, { predicted_n: 3, predicted_per_second: 2 });
  dog.observeTimings(1100, { predicted_n: 'x', predicted_per_second: 'y' });
  dog.observeTimings(1200, { predicted_n: 50, predicted_per_second: Number.NaN });
  dog.observeTimings(1300, { predicted_n: 50, predicted_per_second: -4 });
  dog.observeTimings(1400, null);
  const result = dog.assess(1500);
  assert.equal(result.state, 'unmeasured');
  assert.equal(result.measuredTokensPerSecond, null);
});
test('reports a stall after silence without attaching a speed', () => {
  const dog = createTokenSpeedWatchdog({ stallAfterMs: 20_000 });
  dog.observeTimings(1000, { predicted_n: 40, predicted_per_second: 25 });
  assert.equal(dog.assess(20_999).state, 'ok');
  const stalled = dog.assess(21_000);
  assert.equal(stalled.state, 'stalled');
  assert.equal(stalled.measuredTokensPerSecond, null);
});
test('new activity recovers from a stall and reset clears all state', () => {
  const dog = createTokenSpeedWatchdog({ stallAfterMs: 5000 });
  dog.noteActivity(0);
  assert.equal(dog.assess(6000).state, 'stalled');
  dog.noteActivity(6100);
  assert.equal(dog.assess(6200).state, 'unmeasured');
  dog.reset();
  assert.equal(dog.assess(6300).state, 'waiting');
});

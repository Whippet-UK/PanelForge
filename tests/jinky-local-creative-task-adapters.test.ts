import assert from 'node:assert/strict';
import test from 'node:test';
import { validateBuiltinGaugeInputs, validateVectorBezelInputs } from '../server/services/jinky-local-creative-task-adapters.ts';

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

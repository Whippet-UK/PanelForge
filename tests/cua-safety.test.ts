import assert from 'node:assert/strict';
import test from 'node:test';
import { validateCuaAction } from '../server/services/cua/cua-action-schema.ts';
import { assessCuaAction } from '../server/services/cua/cua-safety-gate.ts';
import { normalizeCuaPoint } from '../server/services/cua/cua-coordinate-normalizer.ts';
import { redactCuaText, validateCuaRedactionRects } from '../server/services/cua/cua-redaction.ts';

test('CUA accepts only bounded normalized click actions', () => {
  assert.deepEqual(validateCuaAction({ type: 'click', x: 0.5, y: 0.25, monitorId: 'display-1' }), {
    type: 'click', x: 0.5, y: 0.25, monitorId: 'display-1',
  });
  assert.throws(() => validateCuaAction({ type: 'click', x: 2, y: 0.5 }), /normalized/);
  assert.throws(() => validateCuaAction({ type: 'click', x: 0.5, y: 0.5, command: 'rm -rf' }), /unsupported fields/);
  assert.throws(() => validateCuaAction({ type: 'press_key', key: 'CTRL+ALT+DELETE' }), /not allowed/);
});

test('CUA safety gate blocks sensitive fields and secret-like typed values', () => {
  const typeAction = validateCuaAction({ type: 'type', text: 'hello' });
  assert.equal(assessCuaAction(typeAction, { targetLabel: 'Password', targetVerified: true }).allowed, false);
  assert.equal(assessCuaAction(validateCuaAction({ type: 'type', text: 'ghp_123456789012345678901234' }), { targetVerified: true }).allowed, false);
  assert.equal(assessCuaAction(typeAction, { targetVerified: false }).allowed, false);
  assert.equal(assessCuaAction(typeAction, { targetVerified: true }).allowed, true);
});

test('CUA requires confirmation for unknown or high-impact click targets', () => {
  const click = validateCuaAction({ type: 'click', x: 0.5, y: 0.5 });
  assert.equal(assessCuaAction(click, { targetVerified: false }).confirmationRequired, true);
  assert.equal(assessCuaAction(click, { targetVerified: true, targetLabel: 'Delete account' }).confirmationRequired, true);
  assert.equal(assessCuaAction(click, { targetVerified: true, targetLabel: 'Open menu' }).confirmationRequired, false);
});

test('CUA maps normalized points across negative-origin DPI-scaled monitors', () => {
  assert.deepEqual(normalizeCuaPoint({ x: 0.5, y: 0.5, monitorId: 'left' }, [
    { id: 'left', x: -1920, y: 0, width: 1920, height: 1080, scaleFactor: 1.5 },
    { id: 'main', x: 0, y: 0, width: 2560, height: 1440, scaleFactor: 1 },
  ]), { x: -960, y: 540, monitorId: 'left' });
});

test('CUA redacts credential values and bounds redaction rectangles', () => {
  const result = redactCuaText('token=ghp_123456789012345678901234');
  assert.match(result.text, /REDACTED/);
  assert.ok(result.redactions >= 1);
  assert.deepEqual(validateCuaRedactionRects([
    { x: 0, y: 0, width: 10, height: 10 },
    { x: -1, y: 0, width: 10, height: 10 },
  ], 100, 100), [{ x: 0, y: 0, width: 10, height: 10 }]);
});

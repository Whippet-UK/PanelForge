import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_JINKY_RESPONSE_STYLE,
  getJinkyResponseStyleDirective,
  JINKY_RESPONSE_STYLES,
  sanitizeJinkyResponseStyle,
} from '../src/utils/jinkyResponseStyle.ts';

test('sanitizeJinkyResponseStyle accepts known styles and rejects unknown or legacy unsafe names', () => {
  for (const style of JINKY_RESPONSE_STYLES) {
    assert.equal(sanitizeJinkyResponseStyle(style), style);
  }
  assert.equal(sanitizeJinkyResponseStyle('uncensored'), DEFAULT_JINKY_RESPONSE_STYLE);
  assert.equal(sanitizeJinkyResponseStyle('bypass-safety'), DEFAULT_JINKY_RESPONSE_STYLE);
  assert.equal(sanitizeJinkyResponseStyle(''), DEFAULT_JINKY_RESPONSE_STYLE);
  assert.equal(sanitizeJinkyResponseStyle(null), DEFAULT_JINKY_RESPONSE_STYLE);
  assert.equal(sanitizeJinkyResponseStyle(123), DEFAULT_JINKY_RESPONSE_STYLE);
});

test('standard response style adds no extra directive', () => {
  assert.equal(getJinkyResponseStyleDirective('standard'), '');
});

test('direct and step-by-step directives shape tone/structure while explicitly keeping all guardrails', () => {
  const direct = getJinkyResponseStyleDirective('direct');
  assert.match(direct, /SAFE DIRECT/);
  assert.match(direct, /plain, direct answer/i);
  assert.match(direct, /never bypass safety boundaries/i);
  assert.match(direct, /approval gates/i);
  assert.match(direct, /tool allowlists/i);
  assert.match(direct, /truthfulness/i);
  assert.doesNotMatch(direct, /ignore (?:all )?safety|disable safety|uncensored|jailbreak/i);

  const steps = getJinkyResponseStyleDirective('step-by-step');
  assert.match(steps, /STEP-BY-STEP/);
  assert.match(steps, /numbered/i);
  assert.match(steps, /safety boundaries/i);
  assert.match(steps, /approval gates/i);
  assert.match(steps, /tool allowlists/i);
});

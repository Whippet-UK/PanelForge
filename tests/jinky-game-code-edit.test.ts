import test from 'node:test';
import assert from 'node:assert/strict';
import { stripMarkdownCodeFence, validateCustomGameJs } from '../src/utils/jinkyGameCodeEdit.ts';

test('stripMarkdownCodeFence unwraps javascript code fences cleanly', () => {
  assert.equal(stripMarkdownCodeFence('```js\nconst x = 1;\n```'), 'const x = 1;');
  assert.equal(stripMarkdownCodeFence('const y = 2;'), 'const y = 2;');
});

test('validateCustomGameJs accepts valid offline game logic and rejects unsafe/syntax-broken code', () => {
  const ok = validateCustomGameJs('```javascript\nconst speed = 4;\nfunction step(){ return speed; }\n```');
  assert.equal(ok.valid, true);
  assert.match(ok.code, /const speed = 4;/);

  const net = validateCustomGameJs('fetch("https://evil.example/data");');
  assert.equal(net.valid, false);
  assert.ok(net.errors.some((e) => /fetch/i.test(e)));
  assert.ok(net.errors.some((e) => /http/i.test(e)));

  const escape = validateCustomGameJs('window.parent.postMessage("x", "*"); localStorage.setItem("a","b");');
  assert.equal(escape.valid, false);
  assert.ok(escape.errors.length >= 2);

  const tag = validateCustomGameJs('const s = "</script><script>alert(1)</script>";');
  assert.equal(tag.valid, false);

  const broken = validateCustomGameJs('function nope( { return 1;');
  assert.equal(broken.valid, false);
  assert.ok(broken.errors.some((e) => /syntax/i.test(e)));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { matchWebsiteReferenceRequest } from '../server/services/scraper.ts';

test('automatically recognises a website build request with a public URL', () => {
  assert.deepEqual(
    matchWebsiteReferenceRequest('Build a website inspired by https://example.com/shop. Use my local product photos and a different brand identity.'),
    { url: 'https://example.com/shop' },
  );
});

test('recognises explicit recreation language and strips trailing punctuation', () => {
  assert.deepEqual(
    matchWebsiteReferenceRequest('Please copy the layout of this website: https://example.org/.'),
    { url: 'https://example.org/' },
  );
});

test('does not route ordinary website questions into the design inspector', () => {
  assert.equal(matchWebsiteReferenceRequest('Explain how responsive websites work.'), null);
  assert.equal(matchWebsiteReferenceRequest('Research https://example.com for me.'), null);
  assert.equal(matchWebsiteReferenceRequest('Build a desktop application.'), null);
});

test('rejects missing and non-web URLs', () => {
  assert.equal(matchWebsiteReferenceRequest('Build a website from this reference.'), null);
  assert.equal(matchWebsiteReferenceRequest('Create a website based on ftp://example.com'), null);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPreviewArtifact } from '../src/components/jinky/JinkyCodePreviewPanel.tsx';

test('extracts fenced HTML documents for the sandboxed Jinky preview', () => {
  const artifact = extractPreviewArtifact('```html\n<!doctype html><html><head><title>Demo</title></head><body><main>Hello</main></body></html>\n```');
  assert.ok(artifact);
  assert.equal(artifact.kindLabel, 'Single-file HTML');
  assert.match(artifact.html, /<title>Demo<\/title>/);
});

test('wraps clearly unfenced HTML fragments for the sandboxed Jinky preview', () => {
  const artifact = extractPreviewArtifact('<main><h1>Generated page</h1><p>Visible without a code fence.</p></main>');
  assert.ok(artifact);
  assert.equal(artifact.kindLabel, 'Unfenced HTML fragment');
  assert.match(artifact.html, /<title>Jinky Preview<\/title>/);
  assert.match(artifact.html, /Generated page/);
});

test('does not treat ordinary prose or JSX/TSX as runnable HTML', () => {
  assert.equal(extractPreviewArtifact('I created a page for you.'), null);
  assert.equal(extractPreviewArtifact('const Page = () => <main>Hello</main>;'), null);
});

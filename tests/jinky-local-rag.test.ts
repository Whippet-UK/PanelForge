import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkRagDocument,
  computeLocalEmbeddingVector,
  cosineSimilarity,
  isAllowedRagFileName,
  retrieveLocalRagContext,
  sanitizeRagDocument,
  tokenizeRagText,
  type RagDocument,
} from '../src/utils/jinkyLocalRag.ts';

function makeDoc(overrides: Partial<RagDocument> & { name: string; content: string }): RagDocument {
  const clean = sanitizeRagDocument({
    id: overrides.id ?? `doc-${overrides.name}`,
    scope: overrides.scope ?? 'global',
    projectId: overrides.projectId ?? null,
    enabled: overrides.enabled ?? true,
    ...overrides,
  });
  assert.ok(clean);
  return clean;
}

test('tokenizeRagText strips stop words and short tokens', () => {
  assert.deepEqual(tokenizeRagText('How do we configure FFmpeg_bin for WAV?'), ['do', 'configure', 'ffmpeg_bin', 'wav']);
});

test('chunkRagDocument preserves 1-based line ranges with overlap', () => {
  const lines = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}: ` + 'sample text '.repeat(6));
  const doc = makeDoc({ name: 'guide.md', content: lines.join('\n') });
  const chunks = chunkRagDocument(doc, 350);
  assert.ok(chunks.length >= 4);
  assert.equal(chunks[0].lineStart, 1);
  assert.equal(chunks[chunks.length - 1].lineEnd, 40);
  assert.ok(chunks[1].lineStart <= chunks[0].lineEnd, 'chunks should overlap');
});

test('retrieveLocalRagContext ranks relevant document first with line citations', () => {
  const docs = [
    makeDoc({
      name: 'audio-notes.md',
      content: 'Unrelated header\n\nKokoro sidecar runs on CPU only using loopback port 8765.\nKeep WAV PCM validation active.',
    }),
    makeDoc({
      name: 'blender-notes.md',
      content: 'Blender styled asset preset uses bevel and Principled BSDF materials.\nExports GLB and PNG sprites.',
    }),
  ];
  const result = retrieveLocalRagContext('Kokoro loopback port', docs, null, { topK: 2 });
  assert.equal(result.hits.length, 1);
  assert.equal(result.hits[0].docName, 'audio-notes.md');
  assert.equal(result.hits[0].lineStart, 1);
  assert.match(result.contextBlock, /\[Source: audio-notes\.md lines 1-4\]/);
  assert.match(result.contextBlock, /reference data only/);
});

test('retrieveLocalRagContext respects scope, enabled flag, unrelated queries, and char budget', () => {
  const docs = [
    makeDoc({
      name: 'proj-a.txt',
      scope: 'project',
      projectId: 'a',
      content: 'Secret turbine calibration offset is 42.5 degrees. ' + 'extra context '.repeat(60),
    }),
    makeDoc({
      name: 'disabled.txt',
      enabled: false,
      content: 'Turbine calibration offset is 99.9 degrees.',
    }),
  ];
  assert.equal(retrieveLocalRagContext('turbine calibration', docs, 'b').hits.length, 0);
  assert.equal(retrieveLocalRagContext('unrelated banana', docs, 'a').hits.length, 0);

  const bounded = retrieveLocalRagContext('turbine calibration', docs, 'a', { topK: 3, charBudget: 500 });
  assert.equal(bounded.hits.length, 1);
  assert.equal(bounded.truncated, true);
  assert.ok(bounded.totalChars <= 502);
});

test('isAllowedRagFileName permits text/code files and rejects binaries', () => {
  assert.equal(isAllowedRagFileName('README.md'), true);
  assert.equal(isAllowedRagFileName('server.ts'), true);
  assert.equal(isAllowedRagFileName('model.gguf'), false);
  assert.equal(isAllowedRagFileName('archive.zip'), false);
});

test('local hashed n-gram vectors match morphological variants offline and separate unrelated text', () => {
  const v1 = computeLocalEmbeddingVector('turbine calibration procedure');
  const v2 = computeLocalEmbeddingVector('calibrating turbines offset');
  const v3 = computeLocalEmbeddingVector('chocolate banana milkshake');
  assert.equal(v1.length, 128);
  assert.ok(cosineSimilarity(v1, v2) > cosineSimilarity(v1, v3));
  assert.ok(cosineSimilarity(v1, v2) > 0.25);

  const docs = [
    makeDoc({ name: 'engine.md', content: 'Turbine calibration procedure uses offset sensors.' }),
    makeDoc({ name: 'recipes.md', content: 'Chocolate banana milkshake with cold vanilla cream.' }),
  ];
  const vecOnly = retrieveLocalRagContext('calibrating turbines', docs, null, { mode: 'vector' });
  assert.equal(vecOnly.mode, 'vector');
  assert.equal(vecOnly.hits[0]?.docName, 'engine.md');
  assert.ok((vecOnly.hits[0]?.vectorScore ?? 0) > 0.2);

  const lexOnly = retrieveLocalRagContext('calibrating turbines', docs, null, { mode: 'lexical' });
  assert.equal(lexOnly.mode, 'lexical');
  assert.equal(lexOnly.hits.length, 0);
});


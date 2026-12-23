import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutJinkyAgentFlow } from '../src/components/jinky/jinkyAgentFlowLayout.ts';

test('lays out dependencies left-to-right and siblings in stable rows', () => {
  const layout = layoutJinkyAgentFlow([
    { id: 'prepare', capabilityId: 'project', operation: 'read', purpose: 'Read references.' },
    { id: 'image', capabilityId: 'image-studio', operation: 'generate', purpose: 'Generate image.', dependsOn: ['prepare'] },
    { id: 'caption', capabilityId: 'text', operation: 'write', purpose: 'Write caption.', dependsOn: ['prepare'] },
    { id: 'publish', capabilityId: 'project', operation: 'link', purpose: 'Link outputs.', dependsOn: ['image', 'caption'] },
  ], ['prepare', 'image', 'caption', 'publish']);

  const position = (id: string) => layout.nodes.find(node => node.id === id)!;
  assert.ok(position('image').x > position('prepare').x);
  assert.ok(position('caption').x > position('prepare').x);
  assert.notEqual(position('image').y, position('caption').y);
  assert.ok(position('publish').x > position('image').x);
  assert.deepEqual(layout.edges, [
    { from: 'prepare', to: 'image' },
    { from: 'prepare', to: 'caption' },
    { from: 'image', to: 'publish' },
    { from: 'caption', to: 'publish' },
  ]);
});

test('handles an empty graph and ignores unknown dependency edges', () => {
  const empty = layoutJinkyAgentFlow([], []);
  assert.equal(empty.nodes.length, 0);
  assert.equal(empty.edges.length, 0);
  const partial = layoutJinkyAgentFlow([
    { id: 'node', capabilityId: 'text', operation: 'write', purpose: 'Write.', dependsOn: ['missing'] },
  ], ['node']);
  assert.equal(partial.edges.length, 0);
  assert.equal(partial.nodes[0].layer, 0);
});

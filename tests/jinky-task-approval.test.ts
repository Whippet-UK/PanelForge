import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeJinkyTaskApproval, prepareJinkyTaskApproval } from '../server/services/jinky-task-approval-services.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

function validPreview() {
  const result = validateJinkyTaskPlan({
    schemaVersion: 1, summary: 'Review image capability',
    nodes: [{ id: 'inspect', capabilityId: 'image-studio', operation: 'image', purpose: 'Review image capability', dependsOn: [], inputAssets: [], outputFormats: ['png'], inputs: { prompt: 'A lighthouse' } }],
  });
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result;
}

test('task approval ticket stores the validated plan and is consumed once', () => {
  const ticket = prepareJinkyTaskApproval(validPreview(), 1000);
  const consumed = consumeJinkyTaskApproval(ticket.approvalId, true, 1001);
  assert.equal(consumed.status, 'approved');
  if (consumed.status === 'approved') {
    assert.deepEqual(consumed.preview.executionOrder, ['inspect']);
    assert.equal(consumed.preview.plan.nodes[0].id, 'inspect');
    assert.deepEqual(consumed.preview.plan.nodes[0].inputs, { prompt: 'A lighthouse' });
  }
  assert.equal(consumeJinkyTaskApproval(ticket.approvalId, true, 1002).status, 'invalid');
});

test('declined task approval consumes the ticket without execution', () => {
  const ticket = prepareJinkyTaskApproval(validPreview(), 2000);
  assert.equal(consumeJinkyTaskApproval(ticket.approvalId, false, 2001).status, 'rejected');
  assert.equal(consumeJinkyTaskApproval(ticket.approvalId, true, 2002).status, 'invalid');
});

test('expired and unknown task approval tickets are rejected', () => {
  const ticket = prepareJinkyTaskApproval(validPreview(), 3000);
  assert.equal(consumeJinkyTaskApproval(ticket.approvalId, true, 123_001).status, 'invalid');
  assert.equal(consumeJinkyTaskApproval('unknown', true, 3000).status, 'invalid');
});

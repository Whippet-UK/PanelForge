import test from 'node:test';
import assert from 'node:assert/strict';
import { consumeJinkyPatchApproval, prepareJinkyPatchApproval } from '../server/services/jinky-patch-approval-services.ts';

const payload = {
  projectId: 'project-123',
  files: [{ path: 'src/app.ts', baseHash: 'a'.repeat(64) }],
  patch: 'diff --git a/src/app.ts b/src/app.ts\n',
};

test('patch approval stores the exact patch and consumes it once', () => {
  const prepared = prepareJinkyPatchApproval(payload, 1000);
  assert.deepEqual(prepared.files, ['src/app.ts']);
  assert.equal(prepared.expiresInMs, 120000);
  const consumed = consumeJinkyPatchApproval(prepared.approvalId, 'project-123', true, 1001);
  assert.equal(consumed.status, 'approved');
  if (consumed.status === 'approved') assert.deepEqual(consumed.payload, payload);
  assert.equal(consumeJinkyPatchApproval(prepared.approvalId, 'project-123', true, 1002).status, 'invalid');
});

test('patch approval is project-bound and rejection consumes the ticket', () => {
  const prepared = prepareJinkyPatchApproval(payload, 2000);
  assert.equal(consumeJinkyPatchApproval(prepared.approvalId, 'another-project', true, 2001).status, 'invalid');
  assert.equal(consumeJinkyPatchApproval(prepared.approvalId, 'project-123', false, 2002).status, 'rejected');
  assert.equal(consumeJinkyPatchApproval(prepared.approvalId, 'project-123', true, 2003).status, 'invalid');
});

test('patch approval expires and validates payload bounds', () => {
  const prepared = prepareJinkyPatchApproval(payload, 3000);
  assert.equal(consumeJinkyPatchApproval(prepared.approvalId, 'project-123', true, 123001).status, 'invalid');
  assert.throws(() => prepareJinkyPatchApproval({ ...payload, files: [] }, 4000), /bounds/);
  assert.throws(() => prepareJinkyPatchApproval({ ...payload, patch: 'x'.repeat(256 * 1024 + 1) }, 4000), /bounds/);
});

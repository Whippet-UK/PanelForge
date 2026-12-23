import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyAudioDeckRecoveryStatusExecutor,
  validateAudioDeckRecoveryStatusInputs,
} from '../server/services/jinky-audio-deck-recovery-status-adapter.ts';
import { planCreativeRequest } from '../server/services/jinky-creative-capabilities.ts';
import { validateJinkyTaskPlan, type JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';

const projectId = '7d9b1e5c-63d1-4cc9-aeb5-2d1d4a5e1b90';
const node = (inputs: Record<string, unknown>) => ({
  id: 'recovery-status', capabilityId: 'audio-deck-read', operation: 'recovery-status',
  purpose: 'Inspect AudioDeck backup availability.', dependsOn: [], inputAssets: [],
  outputFormats: ['recovery-status'], inputs,
}) as JinkyTaskPlanNode;
const available = {
  backupAvailable: true,
  backupUpdatedAt: '2026-12-19T00:00:00.000Z',
  backupProject: { name: 'Launch Narration', updatedAt: '2026-12-18T23:55:00.000Z', scenes: 2, scriptRows: 8 },
  restoreAllowed: true,
  restoreBlockedReason: null,
};

test('accepts only one exact AudioDeck project ID', () => {
  assert.deepEqual(validateAudioDeckRecoveryStatusInputs({ projectId }), { projectId });
  assert.throws(() => validateAudioDeckRecoveryStatusInputs({ projectId: '../project.json' }), /valid AudioDeck project ID/);
  assert.throws(() => validateAudioDeckRecoveryStatusInputs({ projectId, path: 'anything' }), /only projectId/);
});

test('requires a local loopback HTTP origin', () => {
  assert.throws(() => createJinkyAudioDeckRecoveryStatusExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckRecoveryStatusExecutor('http://example.com'), /loopback/);
});

test('reads only bounded backup status metadata and sends a no-store GET', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const progress: string[] = [];
  const executor = createJinkyAudioDeckRecoveryStatusExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify(available), { status: 200 });
  });
  const result = await executor(node({ projectId }), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/recovery`);
  assert.equal(calls[0].init?.method, 'GET');
  assert.equal(calls[0].init?.cache, 'no-store');
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.recovery.backupProject, available.backupProject);
  assert.equal(result.recovery.restoreAllowed, true);
  assert.equal(JSON.stringify(result).includes('script text'), false);
  assert.equal(progress.length, 2);
});

test('accepts a missing backup but refuses inconsistent restore metadata', async () => {
  const missing = createJinkyAudioDeckRecoveryStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ backupAvailable: false, restoreAllowed: false }), { status: 200 }));
  const result = await missing(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }) as any;
  assert.equal(result.recovery.backupAvailable, false);
  assert.equal(result.recovery.restoreAllowed, false);
  const inconsistent = createJinkyAudioDeckRecoveryStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ ...available, backupAvailable: false }), { status: 200 }));
  await assert.rejects(inconsistent(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /inconsistent/);
});

test('rejects unsafe backup fields, oversized payloads and invalid timestamps', async () => {
  const extra = createJinkyAudioDeckRecoveryStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ ...available, backupContents: 'private' }), { status: 200 }));
  await assert.rejects(extra(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid recovery status/);
  const badTime = createJinkyAudioDeckRecoveryStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ ...available, backupUpdatedAt: 'yesterday' }), { status: 200 }));
  await assert.rejects(badTime(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /invalid recovery status/);
  const oversized = createJinkyAudioDeckRecoveryStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(' '.repeat(64 * 1024 + 1), { status: 200 }));
  await assert.rejects(oversized(node({ projectId }), { dependencyResults: new Map(), onProgress: () => undefined }), /read limit/);
});

test('does not dispatch after cancellation and does not require a write approval', async () => {
  const controller = new AbortController();
  controller.abort();
  let calls = 0;
  const executor = createJinkyAudioDeckRecoveryStatusExecutor('http://127.0.0.1:3000', async () => {
    calls += 1;
    return new Response(JSON.stringify(available), { status: 200 });
  });
  await assert.rejects(executor(node({ projectId }), { signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined }), /cancelled before dispatch/);
  assert.equal(calls, 0);
  assert.ok(planCreativeRequest('Check my AudioDeck backup recovery status').some(item => item.id === 'audio-deck-read'));
  const preview = validateJinkyTaskPlan({
    schemaVersion: 1, summary: 'Inspect AudioDeck backup status.',
    nodes: [{ ...node({ projectId }), id: 'recovery-status' }],
  });
  assert.equal(preview.ok, true);
  if (preview.ok) assert.deepEqual(preview.approvalsRequired, []);
});

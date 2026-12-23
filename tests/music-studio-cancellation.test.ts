import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canCancelMusicWorkerJob } from '../server/services/music-studio-services.ts';
test('only a running spawned local worker can be cancelled', () => {
  const live = { exitCode: null, signalCode: null };
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'running', child: live }), true);
  assert.equal(canCancelMusicWorkerJob({ action: 'ace-step', state: 'running', child: live }), false);
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'cancelled', child: live }), false);
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'failed', child: live }), false);
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'running' }), false);
  assert.equal(canCancelMusicWorkerJob({ action: 'generate', state: 'running', child: { exitCode: 0, signalCode: null } }), false);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import {
  createJinkyAudioDeckAddSpeakerExecutor,
  validateAudioDeckAddSpeakerInputs,
} from '../server/services/jinky-audio-deck-add-speaker-adapter.ts';

const projectId = '11111111-1111-4111-8111-111111111111';
const speakerId = '22222222-2222-4222-8222-222222222222';
const inputs = { projectId, name: 'Narrator', language: 'en-GB', accent: 'Warm, measured delivery' };
const node = (value: unknown) => ({
  id: 'add-speaker', capabilityId: 'audio-deck', operation: 'add-speaker',
  purpose: 'Create one metadata-only AudioDeck speaker profile.', dependsOn: [], inputAssets: [],
  outputFormats: ['speaker'], inputs: value,
}) as JinkyTaskPlanNode;

test('validates exact project ID and bounded speaker metadata only', () => {
  assert.deepEqual(validateAudioDeckAddSpeakerInputs(inputs), inputs);
  assert.deepEqual(validateAudioDeckAddSpeakerInputs({ projectId, name: '  Narrator  ' }), { projectId, name: 'Narrator' });
  assert.throws(() => validateAudioDeckAddSpeakerInputs({ ...inputs, extra: true }), /unsupported fields/);
  assert.throws(() => validateAudioDeckAddSpeakerInputs({ ...inputs, projectId: '../project' }), /project ID/);
  assert.throws(() => validateAudioDeckAddSpeakerInputs({ ...inputs, name: ' ' }), /Speaker name/);
  assert.throws(() => validateAudioDeckAddSpeakerInputs({ ...inputs, name: 'N'.repeat(121) }), /120 characters/);
  assert.throws(() => validateAudioDeckAddSpeakerInputs({ ...inputs, language: ' ' }), /language/);
  assert.throws(() => validateAudioDeckAddSpeakerInputs({ ...inputs, language: 'l'.repeat(81) }), /80 characters/);
  assert.throws(() => validateAudioDeckAddSpeakerInputs({ ...inputs, accent: 'a'.repeat(161) }), /160 characters/);
  assert.throws(() => validateAudioDeckAddSpeakerInputs({ ...inputs, accent: '  ' }), /160 characters/);
});

test('requires a loopback HTTP origin', () => {
  assert.throws(() => createJinkyAudioDeckAddSpeakerExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyAudioDeckAddSpeakerExecutor('http://example.com'), /loopback/);
});

test('posts one approved metadata-only speaker and validates the exact response', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const progress: string[] = [];
  const executor = createJinkyAudioDeckAddSpeakerExecutor('http://127.0.0.1:3000', async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({
      speaker: { id: speakerId, name: inputs.name, language: inputs.language, accent: inputs.accent },
      projectUpdatedAt: '2026-12-19T00:00:00.000Z',
    }), { status: 201 });
  });
  const result = await executor(node(inputs), { dependencyResults: new Map(), onProgress: message => progress.push(message) }) as any;
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `http://127.0.0.1:3000/api/unified-audio-deck/projects/${projectId}/speakers`);
  assert.equal(calls[0].init?.method, 'POST');
  assert.deepEqual(JSON.parse(String(calls[0].init?.body)), { name: inputs.name, language: inputs.language, accent: inputs.accent });
  assert.ok(calls[0].init?.signal instanceof AbortSignal);
  assert.deepEqual(result.speaker, { id: speakerId, name: inputs.name, language: inputs.language, accent: inputs.accent });
  assert.equal(progress.length, 2);
});

test('rejects unsafe response fields, mismatched metadata and pre-dispatch cancellation', async () => {
  const extra = createJinkyAudioDeckAddSpeakerExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ speaker: { id: speakerId, name: inputs.name, language: inputs.language, accent: inputs.accent, voiceProfileId: 'voice' }, projectUpdatedAt: '2026-12-19T00:00:00.000Z' }), { status: 201 }));
  await assert.rejects(extra(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /unsupported speaker metadata/);
  const mismatch = createJinkyAudioDeckAddSpeakerExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ speaker: { id: speakerId, name: 'Other' }, projectUpdatedAt: '2026-12-19T00:00:00.000Z' }), { status: 201 }));
  await assert.rejects(mismatch(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined }), /did not match/);
  const cancelled = createJinkyAudioDeckAddSpeakerExecutor('http://127.0.0.1:3000', async () => { throw new Error('must not dispatch'); });
  const controller = new AbortController(); controller.abort();
  await assert.rejects(cancelled(node(inputs), { dependencyResults: new Map(), onProgress: () => undefined, signal: controller.signal }), /cancelled before dispatch/);
});

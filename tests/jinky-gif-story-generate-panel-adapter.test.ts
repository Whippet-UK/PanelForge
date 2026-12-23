import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyGifStoryGeneratePanelExecutor, validateGifStoryGeneratePanelInputs } from '../server/services/jinky-gif-story-generate-panel-adapter.ts';

const node = (inputs: unknown) => ({
  id: 'gif-story-generate', capabilityId: 'gif-story', operation: 'generate-panel',
  purpose: 'Generate one still panel.', dependsOn: [], inputAssets: [],
  outputFormats: ['png', 'asset-reference'], inputs,
}) as JinkyTaskPlanNode;
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

test('validates bounded still-panel inputs and rejects unknown fields', () => {
  assert.deepEqual(validateGifStoryGeneratePanelInputs({ prompt: 'A red fox', width: 512, height: 512, seed: 7 }), { prompt: 'A red fox', width: 512, height: 512, seed: 7 });
  assert.deepEqual(validateGifStoryGeneratePanelInputs({ prompt: '  A red fox  ' }), { prompt: 'A red fox', width: 512, height: 512, seed: 424242 });
  assert.throws(() => validateGifStoryGeneratePanelInputs({ prompt: 'x', video_engine: 'wan_t2v' }), /only prompt/);
  assert.throws(() => validateGifStoryGeneratePanelInputs({ prompt: '' }), /1–3,000/);
  assert.throws(() => validateGifStoryGeneratePanelInputs({ prompt: 'x', width: 1024 }), /multiple of 64/);
  assert.throws(() => validateGifStoryGeneratePanelInputs({ prompt: 'x', height: 300 }), /multiple of 64/);
  assert.throws(() => validateGifStoryGeneratePanelInputs({ prompt: 'x', seed: -1 }), /seed/);
});

test('requires a loopback origin', () => {
  assert.throws(() => createJinkyGifStoryGeneratePanelExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyGifStoryGeneratePanelExecutor('http://example.com:3000'), /loopback/);
});

test('generates a still panel and publishes the PNG to the shared asset registry', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const registered: Buffer[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input); calls.push({ url, init });
    if (url.endsWith('/api/gif-story/ai/continue-panel')) return new Response(JSON.stringify({
      id: 'pnl-a1b2c3d4', source_url: '/storage/panels/pnl-a1b2c3d4.png',
      media_type: 'image', ai_provider: 'comfyui:test', source_path: 'C:/private/path.png',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    return new Response(png, { status: 200, headers: { 'Content-Type': 'image/png', 'Content-Length': String(png.length) } });
  };
  const registerAsset = async (bytes: Buffer, details: any) => {
    registered.push(bytes); assert.equal(details.mediaFamily, 'image'); assert.equal(details.source.studio, 'gif-story');
    return { assetId: 'asset-gif-1', version: 1 };
  };
  const executor = createJinkyGifStoryGeneratePanelExecutor('http://127.0.0.1:3000', fetchImpl, registerAsset as any);
  const result = await executor(node({ prompt: 'A red fox' }), { dependencyResults: new Map(), onProgress: () => undefined }) as Record<string, any>;
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/gif-story/ai/continue-panel');
  const request = JSON.parse(String(calls[0].init?.body));
  assert.equal(request.comfy_settings.video_engine, 'none');
  assert.equal(request.width, 512);
  assert.equal(registered[0]?.equals(png), true);
  assert.deepEqual(result.assetReferences, [{ assetId: 'asset-gif-1', version: 1 }]);
  assert.equal('source_path' in result, false);
});

test('rejects storage path traversal before fetching panel bytes', async () => {
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ id: 'pnl-a1b2c3d4', source_url: '/storage/../private.png', media_type: 'image' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const registerAsset = async (_bytes: Buffer, _details: any): Promise<any> => { throw new Error('asset registration must not be reached'); };
  const executor = createJinkyGifStoryGeneratePanelExecutor('http://127.0.0.1:3000', fetchImpl, registerAsset);
  await assert.rejects(executor(node({ prompt: 'A red fox' }), { dependencyResults: new Map(), onProgress: () => undefined }), /PanelForge-owned PNG URL/);
  assert.equal(calls, 1);
});

test('rejects dispatch when the task was already cancelled', async () => {
  let calls = 0; const controller = new AbortController(); controller.abort();
  const executor = createJinkyGifStoryGeneratePanelExecutor('http://127.0.0.1:3000', async () => { calls += 1; throw new Error('unexpected dispatch'); });
  await assert.rejects(executor(node({ prompt: 'A red fox' }), { signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined }), /cancelled before dispatch/);
  assert.equal(calls, 0);
});


test('mid-run cancellation waits for the bridge response and prevents shared-asset publication', async () => {
  const controller = new AbortController();
  let calls = 0;
  let registrations = 0;
  const fetchImpl: typeof fetch = async () => {
    calls += 1;
    controller.abort();
    return new Response(JSON.stringify({
      id: 'pnl-a1b2c3d4', source_url: '/storage/panels/pnl-a1b2c3d4.png', media_type: 'image',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const registerAsset = async (_bytes: Buffer, _details: any): Promise<any> => { registrations += 1; return {}; };
  const executor = createJinkyGifStoryGeneratePanelExecutor('http://127.0.0.1:3000', fetchImpl, registerAsset);
  await assert.rejects(executor(node({ prompt: 'A red fox' }), {
    signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined,
  }), (error: unknown) => error instanceof Error && error.name === 'AbortError');
  assert.equal(calls, 1);
  assert.equal(registrations, 0);
});

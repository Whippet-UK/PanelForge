import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';
import { createJinkyRenderStudioGenerateExecutor, validateRenderStudioGenerateInputs } from '../server/services/jinky-render-studio-generate-adapter.ts';
const node = (inputs: unknown) => ({ id: 'render-image', capabilityId: 'render-studio', operation: 'render-image', purpose: 'Generate one image using SD WebUI Forge.', dependsOn: [], inputAssets: [], outputFormats: ['png', 'asset-reference'], inputs }) as JinkyTaskPlanNode;
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
test('validates bounded prompt-only Render Studio inputs', () => {
  assert.deepEqual(validateRenderStudioGenerateInputs({ prompt: 'A lighthouse' }), { prompt: 'A lighthouse', width: 768, height: 768, steps: 6, cfg: 2 });
  assert.deepEqual(validateRenderStudioGenerateInputs({ prompt: ' A lighthouse ', width: 512, height: 640, seed: 7 }), { prompt: 'A lighthouse', width: 512, height: 640, steps: 6, cfg: 2, seed: 7 });
  assert.throws(() => validateRenderStudioGenerateInputs({ prompt: 'x', baseUrl: 'http://evil' }), /only prompt/);
  assert.throws(() => validateRenderStudioGenerateInputs({ prompt: '' }), /1–6,000/);
  assert.throws(() => validateRenderStudioGenerateInputs({ prompt: 'x', width: 2048 }), /multiple of 8/);
  assert.throws(() => validateRenderStudioGenerateInputs({ prompt: 'x', steps: 80 }), /between 1 and 40/);
  assert.throws(() => validateRenderStudioGenerateInputs({ prompt: 'x', cfg: 25 }), /between 1 and 20/);
});
test('requires a local loopback PanelForge origin', () => {
  assert.throws(() => createJinkyRenderStudioGenerateExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyRenderStudioGenerateExecutor('http://example.com:3000'), /loopback/);
});
test('generates exactly one prompt-only PNG and registers a shared Creative Asset', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = []; const registered: Buffer[] = [];
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({ images: [dataUrl], imageDataUrl: dataUrl, seed: 123 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const registerAsset = async (bytes: Buffer, details: any) => {
    registered.push(bytes); assert.equal(details.mediaFamily, 'image'); assert.equal(details.source.studio, 'render-studio');
    return { assetId: 'render-asset-1', version: 1 };
  };
  const executor = createJinkyRenderStudioGenerateExecutor('http://127.0.0.1:3000', fetchImpl, registerAsset as any);
  const result = await executor(node({ prompt: 'A lighthouse' }), { dependencyResults: new Map(), onProgress: () => undefined }) as Record<string, any>;
  assert.equal(calls.length, 1); assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/local-sd/generate');
  const request = JSON.parse(String(calls[0].init?.body));
  assert.equal(request.baseUrl, 'http://127.0.0.1:7860'); assert.equal(request.batchSize, 1); assert.equal(request.enableHr, false);
  assert.equal(request.width, 768); assert.equal(registered[0]?.equals(png), true);
  assert.deepEqual(result.assetReferences, [{ assetId: 'render-asset-1', version: 1 }]);
});
test('rejects malformed PNG data before shared asset registration', async () => {
  let registrations = 0;
  const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({ images: ['data:image/jpeg;base64,AAAA'], imageDataUrl: 'data:image/jpeg;base64,AAAA', seed: 1 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  const registerAsset = async (_bytes: Buffer, _details: any): Promise<any> => { registrations += 1; return {}; };
  const executor = createJinkyRenderStudioGenerateExecutor('http://127.0.0.1:3000', fetchImpl, registerAsset);
  await assert.rejects(executor(node({ prompt: 'A lighthouse' }), { dependencyResults: new Map(), onProgress: () => undefined }), /valid PNG data URL/);
  assert.equal(registrations, 0);
});
test('mid-run cancellation waits for Forge response and prevents asset registration', async () => {
  const controller = new AbortController(); let calls = 0; let registrations = 0;
  const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
  const fetchImpl: typeof fetch = async () => {
    calls += 1; controller.abort();
    return new Response(JSON.stringify({ images: [dataUrl], imageDataUrl: dataUrl, seed: 1 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const registerAsset = async (_bytes: Buffer, _details: any): Promise<any> => { registrations += 1; return {}; };
  const executor = createJinkyRenderStudioGenerateExecutor('http://127.0.0.1:3000', fetchImpl, registerAsset);
  await assert.rejects(executor(node({ prompt: 'A lighthouse' }), { signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined }),
    (error: unknown) => error instanceof Error && error.name === 'AbortError');
  assert.equal(calls, 1); assert.equal(registrations, 0);
});
test('rejects dispatch when already cancelled', async () => {
  const controller = new AbortController(); controller.abort(); let calls = 0;
  const executor = createJinkyRenderStudioGenerateExecutor('http://127.0.0.1:3000', async () => { calls += 1; throw new Error('unexpected dispatch'); });
  await assert.rejects(executor(node({ prompt: 'A lighthouse' }), { signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined }), /cancelled before dispatch/);
  assert.equal(calls, 0);
});

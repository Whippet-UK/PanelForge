import test from 'node:test';
import assert from 'node:assert/strict';
import { createJinkyImageStudioGenerateExecutor, validateImageStudioTaskInputs } from '../server/services/jinky-image-studio-task-adapter.ts';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';

const node = (inputs: Record<string, unknown>) => ({
  id: 'generate', capabilityId: 'image-studio', operation: 'generate', purpose: 'Generate an approved still.',
  dependsOn: [], inputAssets: [], outputFormats: ['png'], inputs,
}) as JinkyTaskPlanNode;

test('validates bounded generation inputs and applies safe defaults', () => {
  assert.deepEqual(validateImageStudioTaskInputs({ prompt: '  A lighthouse  ' }), {
    prompt: 'A lighthouse', width: 1024, height: 1024, steps: 25, cfg: 6.5,
  });
  assert.throws(() => validateImageStudioTaskInputs({ prompt: 'x', imageNumber: 4 }), /unsupported fields/);
  assert.throws(() => validateImageStudioTaskInputs({ prompt: 'x', width: 1025 }), /multiple of 8/);
  assert.throws(() => validateImageStudioTaskInputs({ prompt: 'x'.repeat(6001) }), /prompt/);
  assert.throws(() => validateImageStudioTaskInputs({ prompt: 'x', steps: 80 }), /steps/);
});

test('only loopback HTTP origins are accepted', () => {
  assert.throws(() => createJinkyImageStudioGenerateExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyImageStudioGenerateExecutor('http://example.com'), /loopback/);
});

test('adapter reuses existing generation route without VRAM purge and returns exact image output', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, init });
    return new Response(JSON.stringify({
      ok: true,
      images: [{ dataUrl: 'data:image/png;base64,iVBORw0KGgo=', filename: 'generated.png' }],
      meta: { seed: 123 }, vram: { vramUsedMb: 4000 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const progress: string[] = [];
  let registeredBytes: Buffer | null = null;
  const fakeRegisterAsset = async (bytes: Buffer, _details: any) => {
    registeredBytes = bytes;
    return { assetId: 'asset-id', version: 1, name: 'generated.png', sha256: 'a'.repeat(64) } as any;
  };
  const executor = createJinkyImageStudioGenerateExecutor('http://127.0.0.1:3000', fakeFetch, fakeRegisterAsset);
  const result = await executor(node({ prompt: 'A lighthouse' }), {
    dependencyResults: new Map(), onProgress: message => progress.push(message),
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/image-studio/generate');
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.prePurgeVram, false);
  assert.equal(body.imageNumber, 1);
  assert.equal((result as any).images[0].filename, 'generated.png');
  assert.deepEqual(registeredBytes, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  assert.deepEqual((result as any).assetReferences, [{ assetId: 'asset-id', version: 1 }]);
  assert.equal(progress.length, 2);
});

test('adapter invokes the existing cancel route when the task is cancelled', async () => {
  const calls: string[] = [];
  const controller = new AbortController();
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/generate')) {
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const executor = createJinkyImageStudioGenerateExecutor('http://127.0.0.1:3000', fakeFetch);
  const running = executor(node({ prompt: 'A lighthouse' }), { signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined });
  controller.abort();
  await assert.rejects(running);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(calls.some(url => url.endsWith('/api/image-studio/cancel')));
});

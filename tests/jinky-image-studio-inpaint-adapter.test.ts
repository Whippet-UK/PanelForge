import test from 'node:test';
import assert from 'node:assert/strict';
import { createJinkyImageStudioInpaintExecutor, validateImageStudioInpaintInputs } from '../server/services/jinky-image-studio-inpaint-adapter.ts';
import type { JinkyTaskPlanNode } from '../server/services/jinky-task-orchestrator.ts';

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const sourceRef = { assetId: 'source-image', version: 2 };
const maskRef = { assetId: 'mask-image', version: 1 };
const node = (inputs: Record<string, unknown> = {}) => ({
  id: 'inpaint',
  capabilityId: 'image-studio',
  operation: 'inpaint',
  purpose: 'Edit the masked source image.',
  dependsOn: [],
  inputAssets: [sourceRef, maskRef],
  outputFormats: ['png'],
  inputs: { prompt: 'Replace the marked area with a lighthouse', ...inputs },
}) as JinkyTaskPlanNode;

const fakeResolve = async (assetId: string, version: number) => {
  const isMask = assetId === maskRef.assetId;
  return {
    filePath: isMask ? 'mask.png' : 'source.png',
    record: {
      assetId, version, mediaFamily: 'image',
      mimeType: 'image/png',
      sizeBytes: png.length,
    },
  } as any;
};

test('validates bounded inpaint prompts and options', () => {
  assert.deepEqual(validateImageStudioInpaintInputs({ prompt: '  restore the doorway  ' }), {
    prompt: 'restore the doorway', width: 1024, height: 1024, steps: 25, cfg: 6.5, inpaintMethod: 'default',
  });
  assert.throws(() => validateImageStudioInpaintInputs({ prompt: 'x', arbitraryScript: 'x' }), /unsupported fields/);
  assert.throws(() => validateImageStudioInpaintInputs({ prompt: 'x', inpaintMethod: 'execute' }), /inpaint method/);
  assert.throws(() => validateImageStudioInpaintInputs({ prompt: 'x', width: 257 }), /multiple of 8/);
});

test('accepts only local loopback HTTP origins', () => {
  assert.throws(() => createJinkyImageStudioInpaintExecutor('https://127.0.0.1:3000'), /loopback/);
  assert.throws(() => createJinkyImageStudioInpaintExecutor('http://example.com'), /loopback/);
});

test('uses exact verified source and mask versions and registers a lineage-linked PNG result', async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const fakeFetch: typeof fetch = async (input, init) => {
    calls.push({ url: String(input), init });
    return new Response(JSON.stringify({
      ok: true,
      images: [{ dataUrl: `data:image/png;base64,${png.toString('base64')}`, filename: 'inpainted.png' }],
      meta: { seed: 123 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const readPaths: string[] = [];
  const fakeRead = async (path: any) => {
    readPaths.push(String(path));
    return png;
  };
  const registrations: Array<{ bytes: Buffer; details: any }> = [];
  const fakeRegister = async (bytes: Buffer, details: any) => {
    registrations.push({ bytes, details });
    return { assetId: 'derived-image', version: 1, name: 'inpainted.png', sha256: 'b'.repeat(64) } as any;
  };
  const progress: string[] = [];
  const executor = createJinkyImageStudioInpaintExecutor(
    'http://127.0.0.1:3000', fakeFetch, fakeResolve as any, fakeRead as any, fakeRegister as any,
  );
  const result = await executor(node(), {
    dependencyResults: new Map(),
    onProgress: message => progress.push(message),
  });
  assert.deepEqual(readPaths.sort(), ['mask.png', 'source.png']);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'http://127.0.0.1:3000/api/image-studio/generate');
  const body = JSON.parse(String(calls[0].init?.body));
  assert.equal(body.prePurgeVram, false);
  assert.equal(body.imageNumber, 1);
  assert.equal(body.inpaintImageDataUrl, `data:image/png;base64,${png.toString('base64')}`);
  assert.equal(body.inpaintMaskDataUrl, `data:image/png;base64,${png.toString('base64')}`);
  assert.equal(body.inpaintMethod, 'default');
  assert.deepEqual(registrations[0]?.bytes, png);
  assert.deepEqual(registrations[0]?.details.parent, sourceRef);
  assert.equal(registrations[0]?.details.source.operation, 'inpaint');
  assert.deepEqual((result as any).assetReferences, [{ assetId: 'derived-image', version: 1 }]);
  assert.deepEqual((result as any).maskAssetReference, maskRef);
  assert.equal(progress.length, 3);
});

test('rejects an invalid mask asset before contacting Image Studio', async () => {
  const fakeFetch: typeof fetch = async () => {
    throw new Error('Image Studio must not be contacted for invalid input assets.');
  };
  const invalidMaskResolve = async (assetId: string, version: number) => ({
    filePath: assetId === maskRef.assetId ? 'mask.jpg' : 'source.png',
    record: {
      assetId, version, mediaFamily: 'image',
      mimeType: assetId === maskRef.assetId ? 'image/jpeg' : 'image/png',
      sizeBytes: png.length,
    },
  } as any);
  const executor = createJinkyImageStudioInpaintExecutor(
    'http://127.0.0.1:3000', fakeFetch, invalidMaskResolve as any, (async () => png) as any,
  );
  await assert.rejects(executor(node(), { dependencyResults: new Map(), onProgress: () => undefined }), /mask asset must be a PNG/);
});

test('cancellation requests the existing Image Studio cancel endpoint', async () => {
  const calls: string[] = [];
  const controller = new AbortController();
  let markStarted!: () => void;
  const started = new Promise<void>(resolve => { markStarted = resolve; });
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url.endsWith('/generate')) {
      markStarted();
      return await new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const executor = createJinkyImageStudioInpaintExecutor(
    'http://127.0.0.1:3000', fakeFetch, fakeResolve as any, (async () => png) as any,
  );
  const running = executor(node(), {
    signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined,
  });
  await started;
  controller.abort();
  await assert.rejects(running);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.ok(calls.some(url => url.endsWith('/api/image-studio/cancel')));
});

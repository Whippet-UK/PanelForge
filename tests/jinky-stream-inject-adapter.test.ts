import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createJinkyStreamInjectProjectsExecutor,
  createJinkyStreamInjectStatusExecutor,
  validateJinkyStreamInjectReadInputs,
} from '../server/services/jinky-stream-inject-adapter.ts';

function makeNode(operation: 'stream-inject-status' | 'stream-inject-projects', inputs: Record<string, unknown> = {}) {
  return {
    id: `node-${operation}`,
    capabilityId: 'stream-inject-read',
    operation,
    purpose: 'Test read-only StreamInject inspection',
    dependsOn: [],
    inputAssets: [],
    inputs,
    outputFormats: [operation === 'stream-inject-status' ? 'status' : 'project-index'],
  };
}

test('validateJinkyStreamInjectReadInputs rejects unexpected inputs and non-loopback origins', () => {
  assert.deepEqual(validateJinkyStreamInjectReadInputs({}), {});
  assert.throws(() => validateJinkyStreamInjectReadInputs({ projectId: 'x' }), /does not accept inputs/i);
  assert.throws(() => createJinkyStreamInjectStatusExecutor('https://example.com'), /loopback HTTP/i);
  assert.throws(() => createJinkyStreamInjectProjectsExecutor('http://user:pass@127.0.0.1:3000'), /loopback HTTP/i);
});

test('StreamInject status executor returns sanitized capability flags and strips binary paths/notes', async () => {
  const exec = createJinkyStreamInjectStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({
      checkedAt: '2026-12-19T12:00:00.000Z',
      ffmpegAvailable: true,
      ffmpegVersion: 'ffmpeg version 4.4.2-0ubuntu0.22.04.1 Copyright (c) FFmpeg developers',
      ffprobeAvailable: true,
      encoders: { libx264: true, mpeg4: true, aac: true },
      filters: { colorkey: true, drawtext: true, subtitles: false, sidechaincompress: true, overlay: true },
      notes: ['Binary at C:\\secret\\ffmpeg.exe failed drawtext'],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );

  const progress: string[] = [];
  const result = (await exec(makeNode('stream-inject-status'), {
    dependencyResults: new Map(),
    onProgress: (m) => progress.push(m),
  })) as { canRenderMp4: boolean; status: Record<string, unknown>; message: string };

  assert.equal(result.canRenderMp4, true);
  assert.equal(result.status.ffmpegAvailable, true);
  assert.equal(result.status.ffmpegVersion, 'ffmpeg version 4.4.2-0ubuntu0.22.04.1');
  assert.equal('notes' in result.status, false);
  assert.doesNotMatch(JSON.stringify(result), /secret|ffmpeg\.exe/i);
  assert.ok(progress.length >= 2);
});

test('StreamInject projects executor bounds list to 50 items and strips raw layer/caption payloads', async () => {
  const rawProjects = Array.from({ length: 55 }, (_, i) => ({
    id: `proj-${i}`,
    name: `Scene ${i}`,
    aspect: i % 2 === 0 ? '16:9' : '9:16',
    width: i % 2 === 0 ? 1920 : 1080,
    height: i % 2 === 0 ? 1080 : 1920,
    fps: 30,
    durationSec: 5,
    layers: [{ id: 'l1', text: 'SECRET WATERMARK', assetRef: { assetId: 'a1', version: 1, name: 'Private Asset' } }],
    captions: [{ id: 'c1', startSec: 0, endSec: 2, text: 'PRIVATE CAPTION TEXT' }],
    audio: { primaryTrack: { assetId: 'aud1', version: 1 }, bgmTrack: null },
    branding: { watermarkText: 'DO NOT LEAK' },
    updatedAt: '2026-12-19T12:00:00.000Z',
  }));

  const exec = createJinkyStreamInjectProjectsExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ projects: rawProjects, seeded: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );

  const result = (await exec(makeNode('stream-inject-projects'), {
    dependencyResults: new Map(),
    onProgress: () => undefined,
  })) as {
    projects: Array<Record<string, unknown>>;
    totalCount: number;
    seeded: boolean;
    truncated: boolean;
  };

  assert.equal(result.totalCount, 55);
  assert.equal(result.projects.length, 50);
  assert.equal(result.truncated, true);
  assert.equal(result.seeded, false);
  assert.equal(result.projects[0].layerCount, 1);
  assert.equal(result.projects[0].captionCount, 1);
  assert.equal(result.projects[0].hasPrimaryAudio, true);
  assert.equal(result.projects[0].hasBgmAudio, false);
  assert.doesNotMatch(JSON.stringify(result), /SECRET WATERMARK|PRIVATE CAPTION TEXT|DO NOT LEAK|Private Asset/);
});

test('StreamInject executors reject non-OK/invalid responses and respect cancellation', async () => {
  const badStatus = createJinkyStreamInjectStatusExecutor('http://127.0.0.1:3000', async () =>
    new Response('not json', { status: 503 }),
  );
  await assert.rejects(
    () => badStatus(makeNode('stream-inject-status'), { dependencyResults: new Map(), onProgress: () => undefined }),
    /invalid capabilities response/i,
  );

  const controller = new AbortController();
  controller.abort();
  const cancelled = createJinkyStreamInjectProjectsExecutor('http://127.0.0.1:3000', async () => {
    throw new Error('fetch should not be called');
  });
  await assert.rejects(
    () => cancelled(makeNode('stream-inject-projects'), {
      dependencyResults: new Map(),
      onProgress: () => undefined,
      signal: controller.signal,
    }),
    /cancelled before dispatch/i,
  );
});

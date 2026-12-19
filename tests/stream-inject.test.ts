import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import {
  buildSrtContent,
  buildStreamInjectFiltergraph,
  computeMotionOffset,
  createDefaultStreamInjectProject,
  sanitizeStreamInjectProject,
} from '../server/services/stream-inject-engine.ts';
import {
  probeStreamInjectCapabilities,
  registerStreamInjectServices,
} from '../server/services/stream-inject-services.ts';
import { registerCreativeAssetServices } from '../server/services/creative-asset-services.ts';

test('sanitizeStreamInjectProject enforces dimensions, bounds, and safe IDs', () => {
  const vertical = sanitizeStreamInjectProject(
    {
      id: '../../evil!id',
      name: '  Vertical Reel  ',
      aspect: '9:16',
      fps: 999,
      durationSec: -4,
      layers: [
        {
          id: 'bad/id',
          track: 'media',
          kind: 'image',
          x: 5,
          y: -2,
          width: 0.001,
          height: 3,
          opacity: 9,
          motion: { preset: 'orbit', amplitude: 12, frequencyHz: 1.5 },
          assetRef: { assetId: 'asset-1', version: 2, name: 'Overlay' },
        },
      ],
      captions: [
        { id: 'c1', startSec: 0, endSec: 1.2, text: 'Hello world' },
        { id: 'c2', startSec: 1, endSec: 1.5, text: '   ' },
      ],
    },
    'reel_01',
  );

  assert.equal(vertical.id, 'reel_01');
  assert.equal(vertical.name, 'Vertical Reel');
  assert.equal(vertical.aspect, '9:16');
  assert.equal(vertical.width, 1080);
  assert.equal(vertical.height, 1920);
  assert.equal(vertical.fps, 60);
  assert.equal(vertical.durationSec, 1);
  assert.equal(vertical.layers[0].id, 'badid');
  assert.equal(vertical.layers[0].x, 0.98);
  assert.equal(vertical.layers[0].y, 0.02);
  assert.equal(vertical.layers[0].width, 0.05);
  assert.equal(vertical.layers[0].height, 1);
  assert.equal(vertical.layers[0].opacity, 1);
  assert.deepEqual(vertical.layers[0].assetRef, { assetId: 'asset-1', version: 2, name: 'Overlay' });
  assert.equal(vertical.captions.length, 1);
});

test('computeMotionOffset returns deterministic offsets for all 6 presets', () => {
  assert.deepEqual(computeMotionOffset('none', 1.25, 10, 1), { dx: 0, dy: 0, scale: 1 });
  const presets = ['none', 'spring', 'drift', 'pulse', 'float', 'orbit'] as const;
  for (const preset of presets) {
    const a = computeMotionOffset(preset, 0.5, 10, 1);
    const b = computeMotionOffset(preset, 0.5, 10, 1);
    assert.deepEqual(a, b);
    assert.ok(Number.isFinite(a.dx) && Number.isFinite(a.dy) && Number.isFinite(a.scale));
  }
  assert.ok(computeMotionOffset('pulse', 0.25, 14, 1).scale > 1);
  assert.ok(Math.abs(computeMotionOffset('orbit', 0, 10, 1).dx - 10) < 0.001);
});

test('buildSrtContent and buildStreamInjectFiltergraph include colorkey, drawtext, subtitles, and sidechaincompress', () => {
  const project = createDefaultStreamInjectProject('unit-graph', 'Graph Test');
  project.layers[0].kind = 'image';
  project.layers[0].chromaKey = { enabled: true, colorHex: '#00FF00', similarity: 0.3, blend: 0.1 };
  const srt = buildSrtContent(project.captions);
  assert.match(srt, /00:00:00,000 --> 00:00:03,000/);
  assert.match(srt, /Welcome to StreamInject Studio\./);

  const graph = buildStreamInjectFiltergraph(project, {
    layerFiles: { [project.layers[0].id]: '/tmp/fake.png' },
    primaryAudioFile: '/tmp/voice.wav',
    bgmAudioFile: '/tmp/bgm.wav',
    srtFilePath: '/tmp/captions.srt',
    supportsDrawtext: true,
    supportsSubtitles: true,
    supportsSidechain: true,
  });

  assert.match(graph.filterComplex, /colorkey=0x00FF00:0\.30:0\.10/);
  assert.match(graph.filterComplex, /drawtext=text='Jinkymark Live Broadcast'/);
  assert.match(graph.filterComplex, /drawtext=text='Jinkymark Studio'/);
  assert.match(graph.filterComplex, /subtitles='\/tmp\/captions\.srt'/);
  assert.match(graph.filterComplex, /sidechaincompress=threshold=0\.030:ratio=8\.0/);
  assert.match(graph.filterComplex, /drawbox=/);
  assert.equal(graph.videoMap, '[vout]');
  assert.equal(graph.audioMap, '[aout]');
});

test('StreamInject HTTP routes enforce CRUD, localhost guard, and perform a real FFmpeg render when available', async () => {
  const tmpStream = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-si-test-'));
  const tmpAssets = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-ca-test-'));
  const prevStream = process.env.PANELFORGE_STREAM_INJECT_DIR;
  const prevAssets = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_STREAM_INJECT_DIR = tmpStream;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = tmpAssets;

  const app = express();
  app.use(express.json());
  let allowLocal = true;
  registerCreativeAssetServices(app, { isLocalRequest: () => allowLocal });
  registerStreamInjectServices(app, { isLocalRequest: () => allowLocal });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    allowLocal = false;
    const denied = await fetch(`${base}/api/stream-inject/capabilities`);
    assert.equal(denied.status, 403);
    allowLocal = true;

    const caps = await probeStreamInjectCapabilities(true);
    const capsRes = await fetch(`${base}/api/stream-inject/capabilities`);
    assert.equal(capsRes.status, 200);
    const capsJson = await capsRes.json();
    assert.equal(typeof capsJson.ffmpegAvailable, 'boolean');

    const seededRes = await fetch(`${base}/api/stream-inject/projects`);
    assert.equal(seededRes.status, 200);
    const seededJson = await seededRes.json();
    assert.equal(seededJson.seeded, true);
    assert.equal(seededJson.projects.length, 1);

    const project = createDefaultStreamInjectProject('test-scene', 'Smoke Scene');
    project.durationSec = 1;
    project.fps = 15;
    project.captions = [{ id: 'c1', startSec: 0, endSec: 1, text: 'StreamInject real render test' }];

    const putRes = await fetch(`${base}/api/stream-inject/projects/test-scene`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    assert.equal(putRes.status, 200);

    const getRes = await fetch(`${base}/api/stream-inject/projects/test-scene`);
    assert.equal(getRes.status, 200);
    assert.equal((await getRes.json()).project.name, 'Smoke Scene');

    const previewRes = await fetch(`${base}/api/stream-inject/preview-filtergraph`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    assert.equal(previewRes.status, 200);
    const previewJson = await previewRes.json();
    assert.match(previewJson.filterComplex, /format=yuv420p\[vout\]/);

    if (caps.ffmpegAvailable && (caps.encoders.libx264 || caps.encoders.mpeg4)) {
      const renderRes = await fetch(`${base}/api/stream-inject/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      const renderJson = await renderRes.json();
      assert.equal(renderRes.status, 200, `Expected 200 from render, got ${renderRes.status}: ${JSON.stringify(renderJson)}`);
      assert.equal(renderJson.job.status, 'completed');
      assert.ok(renderJson.job.outputSizeBytes > 0);
      assert.ok(renderJson.job.registeredAsset?.assetId);
      assert.equal(renderJson.job.registeredAsset?.version, 1);

      const dlRes = await fetch(`${base}/api/stream-inject/renders/${renderJson.job.id}/download`);
      assert.equal(dlRes.status, 200);
      assert.equal(dlRes.headers.get('content-type'), 'video/mp4');
      const mp4Bytes = new Uint8Array(await dlRes.arrayBuffer());
      assert.ok(mp4Bytes.byteLength > 1000);
    }

    const delRes = await fetch(`${base}/api/stream-inject/projects/test-scene`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);

    const eventsRes = await fetch(`${base}/api/stream-inject/events`);
    assert.equal(eventsRes.status, 200);
    assert.ok((await eventsRes.json()).events.length >= 1);

    const clearRes = await fetch(`${base}/api/stream-inject/events/clear`, { method: 'POST' });
    assert.equal(clearRes.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevStream === undefined) delete process.env.PANELFORGE_STREAM_INJECT_DIR;
    else process.env.PANELFORGE_STREAM_INJECT_DIR = prevStream;
    if (prevAssets === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = prevAssets;
    await fs.promises.rm(tmpStream, { recursive: true, force: true });
    await fs.promises.rm(tmpAssets, { recursive: true, force: true });
  }
});

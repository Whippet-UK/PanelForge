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
  getLayerTimeWindow,
  sanitizeStreamInjectProject,
} from '../server/services/stream-inject-engine.ts';
import {
  parseStreamInjectMultipart,
  probeMediaMetadata,
  probeStreamInjectCapabilities,
  registerStreamInjectServices,
  validateUploadedMediaFile,
} from '../server/services/stream-inject-services.ts';
import {
  registerCreativeAssetFile,
  registerCreativeAssetServices,
} from '../server/services/creative-asset-services.ts';
import {
  StreamInjectSimulationSession,
  applyPixelSortingInPlace,
  normalizeSimSettings,
} from '../src/utils/streamInjectSimEngine.ts';
import { computeAudioReactiveFrames } from '../src/utils/streamInjectAudioReactive.ts';
import { StreamInjectPixelFxSession, PIXEL_BUFFER_FX_TAGS } from '../src/utils/streamInjectPixelFx.ts';
import { INTRO_EFFECT_PRESETS, computeIntroPreviewStyle } from '../src/utils/streamInjectIntroEffects.ts';
import {
  extractShowPackageTemplate,
  instantiateShowPackageTemplate,
  sanitizeMasterProject,
} from '../server/services/stream-inject-master.ts';
import { execFileSync } from 'node:child_process';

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

test('drawtext uses an explicit Windows font file when one is available', () => {
  const project = createDefaultStreamInjectProject();
  project.layers = [{
    ...project.layers[0],
    id: 'font-test',
    kind: 'text',
    text: 'Font check',
    startSec: 0,
    endSec: 2,
  }];
  const graph = buildStreamInjectFiltergraph(project, {
    layerFiles: {},
    fontFile: 'C:/Windows/Fonts/arial.ttf',
    supportsDrawtext: true,
    supportsSubtitles: false,
    supportsSidechain: false,
  });
  assert.ok(graph.filterComplex.includes(":fontfile='C\\:/Windows/Fonts/arial.ttf'"));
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

test('StreamInject renders preserve parent lineage, dependency edges, and conservative licence status', async (t) => {
  const caps = await probeStreamInjectCapabilities(true);
  if (!caps.ffmpegAvailable || (!caps.encoders.libx264 && !caps.encoders.mpeg4)) {
    t.skip('FFmpeg with libx264 or mpeg4 encoder is not available in this environment.');
    return;
  }

  const tmpStream = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-si-lin-'));
  const tmpAssets = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-ca-lin-'));
  const prevStream = process.env.PANELFORGE_STREAM_INJECT_DIR;
  const prevAssets = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_STREAM_INJECT_DIR = tmpStream;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = tmpAssets;

  const app = express();
  app.use(express.json());
  registerCreativeAssetServices(app, { isLocalRequest: () => true });
  registerStreamInjectServices(app, { isLocalRequest: () => true });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  // Valid 1x1 solid blue PNG fixture (67 bytes).
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==',
    'base64',
  );

  try {
    const ncFile = path.join(tmpAssets, 'nc-overlay.png');
    await fs.promises.writeFile(ncFile, tinyPng);
    const ncAsset = await registerCreativeAssetFile(ncFile, tmpAssets, {
      name: 'NC Source Overlay',
      mediaFamily: 'image',
      origin: 'imported',
      source: { studio: 'jinky' },
      licensing: { status: 'non-commercial-only', warning: 'CC BY-NC test fixture' },
      originalFileName: 'nc-overlay.png',
    });

    const ncProject = createDefaultStreamInjectProject('lineage-nc', 'NC Lineage Scene');
    ncProject.durationSec = 1;
    ncProject.fps = 15;
    ncProject.captions = [];
    ncProject.layers = [
      {
        ...ncProject.layers[0],
        id: 'nc-layer',
        kind: 'image',
        track: 'media',
        visible: true,
        assetRef: { assetId: ncAsset.assetId, version: ncAsset.version, name: ncAsset.name },
      },
    ];

    const ncRenderRes = await fetch(`${base}/api/stream-inject/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(ncProject),
    });
    const ncRenderJson = await ncRenderRes.json();
    assert.equal(
      ncRenderRes.status,
      200,
      `Expected 200 from NC render, got ${ncRenderRes.status}: ${JSON.stringify(ncRenderJson)}`,
    );
    const outAssetRef = ncRenderJson.job.registeredAsset;
    assert.ok(outAssetRef?.assetId);

    const outAssetRes = await fetch(`${base}/api/creative-assets/${outAssetRef.assetId}/${outAssetRef.version}`);
    assert.equal(outAssetRes.status, 200);
    const outAsset = await outAssetRes.json();
    assert.equal(outAsset.origin, 'derived');
    assert.deepEqual(outAsset.parent, { assetId: ncAsset.assetId, version: ncAsset.version });
    assert.equal(outAsset.licensing?.status, 'non-commercial-only');
    assert.match(String(outAsset.licensing?.warning ?? ''), /NC Source Overlay/);
    assert.equal(outAsset.technical?.sourceAssetCount, 1);

    const depsRes = await fetch(`${base}/api/creative-assets/${ncAsset.assetId}/${ncAsset.version}/dependencies`);
    assert.equal(depsRes.status, 200);
    const depsJson = await depsRes.json();
    assert.ok(depsJson.totalReferences >= 1);
    assert.ok(
      depsJson.derivedAssets.some(
        (d: { assetId: string; version: number; studio: string }) =>
          d.assetId === outAssetRef.assetId && d.version === outAssetRef.version && d.studio === 'stream-inject',
      ),
      `Expected derived StreamInject asset in dependencies, got: ${JSON.stringify(depsJson)}`,
    );

    // Reviewed source asset must NOT auto-upgrade the derived render to 'reviewed'.
    const revFile = path.join(tmpAssets, 'reviewed-overlay.png');
    await fs.promises.writeFile(revFile, tinyPng);
    const revAsset = await registerCreativeAssetFile(revFile, tmpAssets, {
      name: 'Reviewed Overlay',
      mediaFamily: 'image',
      origin: 'imported',
      source: { studio: 'jinky' },
      licensing: { status: 'reviewed', warning: 'Reviewed fixture' },
      originalFileName: 'reviewed-overlay.png',
    });

    const revProject = createDefaultStreamInjectProject('lineage-rev', 'Reviewed Lineage Scene');
    revProject.durationSec = 1;
    revProject.fps = 15;
    revProject.captions = [];
    revProject.layers = [
      {
        ...revProject.layers[0],
        id: 'rev-layer',
        kind: 'image',
        track: 'media',
        visible: true,
        assetRef: { assetId: revAsset.assetId, version: revAsset.version, name: revAsset.name },
      },
    ];

    const revRenderRes = await fetch(`${base}/api/stream-inject/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(revProject),
    });
    const revRenderJson = await revRenderRes.json();
    assert.equal(revRenderRes.status, 200);
    const revOutRef = revRenderJson.job.registeredAsset;
    const revOutRes = await fetch(`${base}/api/creative-assets/${revOutRef.assetId}/${revOutRef.version}`);
    assert.equal(revOutRes.status, 200);
    const revOut = await revOutRes.json();
    assert.equal(revOut.origin, 'derived');
    assert.deepEqual(revOut.parent, { assetId: revAsset.assetId, version: revAsset.version });
    assert.equal(revOut.licensing?.status, 'unverified');
    assert.match(String(revOut.licensing?.warning ?? ''), /Reviewed Overlay/);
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

test('getLayerTimeWindow and sanitizeStreamInjectProject clamp timed media and audio gain bounds', () => {
  const sanitized = sanitizeStreamInjectProject({
    id: 'timed-proj',
    name: 'Timed Project',
    durationSec: 10,
    layers: [
      {
        id: 'vid-1',
        track: 'media',
        kind: 'video',
        startSec: 12,
        endSec: 2,
        inPointSec: 25,
        sourceDurationSec: 8,
        audioGain: 5,
        hasAudio: true,
        originalFileName: '../../evil/clip.mp4',
      },
      {
        id: 'aud-1',
        track: 'audio',
        kind: 'audio',
        startSec: -3,
        endSec: 99,
        inPointSec: -2,
        audioGain: -1,
      },
    ],
  });

  assert.equal(sanitized.layers[0].startSec, 9.95);
  assert.equal(sanitized.layers[0].endSec, 10);
  assert.equal(sanitized.layers[0].inPointSec, 7.95);
  assert.equal(sanitized.layers[0].sourceDurationSec, 8);
  assert.equal(sanitized.layers[0].audioGain, 2);
  assert.equal(sanitized.layers[0].hasAudio, true);
  assert.equal(sanitized.layers[0].originalFileName, 'clip.mp4');

  assert.equal(sanitized.layers[1].track, 'audio');
  assert.equal(sanitized.layers[1].kind, 'audio');
  assert.equal(sanitized.layers[1].startSec, 0);
  assert.equal(sanitized.layers[1].endSec, 10);
  assert.equal(sanitized.layers[1].inPointSec, 0);
  assert.equal(sanitized.layers[1].audioGain, 0);

  const win = getLayerTimeWindow({ startSec: 2, endSec: 5.5, inPointSec: 1, sourceDurationSec: 10, audioGain: 0.75 }, 10);
  assert.equal(win.activeDurationSec, 3.5);
  assert.equal(win.isTimed, true);
  assert.equal(win.audioGain, 0.75);
});

test('buildStreamInjectFiltergraph emits timed overlays without shortest=1, safe silent video handling, and delayed layer audio preserving auto-ducking', () => {
  const project = createDefaultStreamInjectProject('timed-graph', 'Timed Graph');
  project.durationSec = 10;
  project.layers = [
    {
      ...project.layers[0],
      id: 'vid-audio',
      track: 'media',
      kind: 'video',
      visible: true,
      startSec: 2,
      endSec: 6,
      inPointSec: 1.5,
      sourceDurationSec: 8,
      audioGain: 0.8,
      hasAudio: true,
    },
    {
      ...project.layers[0],
      id: 'vid-silent',
      track: 'media',
      kind: 'video',
      visible: true,
      startSec: 1,
      endSec: 4,
      inPointSec: 0,
      sourceDurationSec: 5,
      audioGain: 1,
      hasAudio: false,
    },
    {
      ...project.layers[0],
      id: 'sfx-layer',
      track: 'audio',
      kind: 'audio',
      visible: true,
      startSec: 3.5,
      endSec: 5,
      inPointSec: 0.5,
      sourceDurationSec: 4,
      audioGain: 1.25,
      hasAudio: true,
    },
    {
      ...project.layers[3],
      id: 'timed-text',
      startSec: 4,
      endSec: 7,
    },
  ];

  const graph = buildStreamInjectFiltergraph(project, {
    layerFiles: {
      'vid-audio': '/tmp/with-audio.mp4',
      'vid-silent': '/tmp/silent.mp4',
      'sfx-layer': '/tmp/sfx.wav',
    },
    layerHasAudio: {
      'vid-audio': true,
      'vid-silent': false,
      'sfx-layer': true,
    },
    primaryAudioFile: '/tmp/voice.wav',
    bgmAudioFile: '/tmp/bgm.wav',
    supportsDrawtext: true,
    supportsSubtitles: true,
    supportsSidechain: true,
  });

  // Never use shortest=1 (which would truncate the full 10s canvas to a shorter timed layer).
  assert.doesNotMatch(graph.filterComplex, /shortest=1/);
  assert.match(graph.filterComplex, /eof_action=pass:enable='between\(t,2\.000,6\.000\)'/);
  assert.match(graph.filterComplex, /setpts=PTS-STARTPTS\+2\.000\/TB/);
  assert.match(graph.filterComplex, /drawtext=text='Jinkymark Live Broadcast'.*:enable='between\(t,4\.000,7\.000\)'/);

  // Video in-point passed with -ss before -i
  assert.ok(graph.inputs.includes('-ss'));
  assert.ok(graph.inputs.includes('1.500'));

  // Silent video stream [2:a] must NOT be referenced anywhere.
  assert.doesNotMatch(graph.filterComplex, /\[2:a\]/);

  // Audio layer [3:a] and audio-bearing video [1:a] delayed & gain-adjusted alongside sidechaincompress BGM ducking.
  assert.match(graph.filterComplex, /\[1:a\]atrim=0:4\.000,asetpts=PTS-STARTPTS,volume=0\.80,adelay=2000\|2000/);
  assert.match(graph.filterComplex, /\[3:a\]atrim=0:1\.500,asetpts=PTS-STARTPTS,volume=1\.25,adelay=3500\|3500/);
  assert.match(graph.filterComplex, /sidechaincompress=threshold=0\.030:ratio=8\.0/);
  assert.match(graph.filterComplex, /\[abase\]\[alayer1\]\[alayer2\]amix=inputs=3:duration=longest:normalize=0\[aout\]/);
  assert.equal(graph.audioMap, '[aout]');
});

test('validateUploadedMediaFile and parseStreamInjectMultipart enforce strict extension, MIME, size, and magic-byte rules', () => {
  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==',
    'base64',
  );
  const ok = validateUploadedMediaFile('../../path/banner.png', 'image/png', tinyPng);
  assert.equal(ok.safeBaseName, 'banner.png');
  assert.equal(ok.rule.family, 'image');

  assert.throws(() => validateUploadedMediaFile('evil.html', 'text/html', Buffer.from('<html></html>')), /Unsupported file type/);
  assert.throws(() => validateUploadedMediaFile('icon.svg', 'image/svg+xml', Buffer.from('<svg></svg>')), /Unsupported file type/);
  assert.throws(() => validateUploadedMediaFile('spoof.png', 'image/png', Buffer.from('<html>not a png</html>')), /do not match/);
  assert.throws(() => validateUploadedMediaFile('badmime.png', 'text/html', tinyPng), /MIME type/);
  assert.throws(() => validateUploadedMediaFile('empty.png', 'image/png', Buffer.alloc(0)), /empty/);

  const boundary = '----pfTestBoundary123';
  const raw = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="projectDurationSec"\r\n\r\n12\r\n`),
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="test.png"\r\nContent-Type: image/png\r\n\r\n`),
    tinyPng,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  const parsed = parseStreamInjectMultipart(raw, `multipart/form-data; boundary=${boundary}`);
  assert.equal(parsed.fields.projectDurationSec, '12');
  assert.equal(parsed.file?.filename, 'test.png');
  assert.deepEqual(parsed.file?.data, tinyPng);
});

test('POST /api/stream-inject/upload validates files, registers assets, probes metadata, and persists timed layers across reload', async () => {
  const tmpStream = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-si-up-'));
  const tmpAssets = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-ca-up-'));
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

  const tinyPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==',
    'base64',
  );

  // Minimal valid 0.1s mono PCM WAV header + silent samples (8000 Hz, 16-bit = 1600 bytes PCM)
  const pcmBytes = 1600;
  const wav = Buffer.alloc(44 + pcmBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + pcmBytes, 4);
  wav.write('WAVE', 8);
  wav.write('fmt ', 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(16000, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(pcmBytes, 40);

  try {
    // Reject non-local requests
    allowLocal = false;
    const deniedForm = new FormData();
    deniedForm.append('file', new Blob([tinyPng], { type: 'image/png' }), 'ok.png');
    const deniedRes = await fetch(`${base}/api/stream-inject/upload`, { method: 'POST', body: deniedForm });
    assert.equal(deniedRes.status, 403);
    allowLocal = true;

    // Reject spoofed file
    const badForm = new FormData();
    badForm.append('file', new Blob([Buffer.from('<script>alert(1)</script>')], { type: 'image/png' }), 'spoof.png');
    const badRes = await fetch(`${base}/api/stream-inject/upload`, { method: 'POST', body: badForm });
    assert.equal(badRes.status, 400);

    // Upload valid image
    const imgForm = new FormData();
    imgForm.append('file', new Blob([tinyPng], { type: 'image/png' }), 'overlay.png');
    imgForm.append('projectDurationSec', '8');
    const imgRes = await fetch(`${base}/api/stream-inject/upload`, { method: 'POST', body: imgForm });
    const imgJson = await imgRes.json();
    assert.equal(imgRes.status, 201, `Upload failed: ${JSON.stringify(imgJson)}`);
    assert.equal(imgJson.metadata.mediaFamily, 'image');
    assert.equal(imgJson.layerDefaults.kind, 'image');
    assert.equal(imgJson.asset.origin, 'imported');
    assert.equal(imgJson.asset.storagePath, undefined, 'Never leak server disk path');

    // Upload valid WAV audio & verify FFprobe duration when available
    const wavForm = new FormData();
    wavForm.append('file', new Blob([wav], { type: 'audio/wav' }), 'tone.wav');
    wavForm.append('projectDurationSec', '8');
    const wavRes = await fetch(`${base}/api/stream-inject/upload`, { method: 'POST', body: wavForm });
    const wavJson = await wavRes.json();
    assert.equal(wavRes.status, 201, `WAV upload failed: ${JSON.stringify(wavJson)}`);
    assert.equal(wavJson.metadata.mediaFamily, 'audio');
    assert.equal(wavJson.layerDefaults.track, 'audio');
    assert.equal(wavJson.layerDefaults.hasAudio, true);

    const caps = await probeStreamInjectCapabilities(true);
    if (caps.ffprobeAvailable) {
      assert.ok(
        wavJson.metadata.durationSec !== null && wavJson.metadata.durationSec > 0.05 && wavJson.metadata.durationSec < 0.25,
        `Expected ~0.1s WAV duration from FFprobe, got ${JSON.stringify(wavJson.metadata)}`,
      );
      const tmpWavPath = path.join(tmpStream, 'probe-check.wav');
      await fs.promises.writeFile(tmpWavPath, wav);
      const probed = await probeMediaMetadata(tmpWavPath);
      assert.equal(probed.hasAudio, true);
      assert.equal(probed.hasVideo, false);
    }

    // Save project with timed uploaded layers and verify reload preserves timing & audio fields
    const proj = createDefaultStreamInjectProject('reload-timed', 'Reload Timed Scene');
    proj.durationSec = 8;
    proj.layers = [
      {
        ...proj.layers[0],
        id: 'up-img',
        kind: 'image',
        track: 'media',
        startSec: 1.5,
        endSec: 5.5,
        assetRef: { assetId: imgJson.asset.assetId, version: imgJson.asset.version, name: imgJson.asset.name },
      },
      {
        ...proj.layers[0],
        id: 'up-aud',
        kind: 'audio',
        track: 'audio',
        startSec: 2,
        endSec: 2.1,
        inPointSec: 0,
        sourceDurationSec: wavJson.metadata.durationSec ?? 0.1,
        audioGain: 1.4,
        hasAudio: true,
        assetRef: { assetId: wavJson.asset.assetId, version: wavJson.asset.version, name: wavJson.asset.name },
      },
    ];
    const putRes = await fetch(`${base}/api/stream-inject/projects/reload-timed`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(proj),
    });
    assert.equal(putRes.status, 200);

    const getRes = await fetch(`${base}/api/stream-inject/projects/reload-timed`);
    assert.equal(getRes.status, 200);
    const reloaded = (await getRes.json()).project;
    assert.equal(reloaded.layers[0].startSec, 1.5);
    assert.equal(reloaded.layers[0].endSec, 5.5);
    assert.equal(reloaded.layers[1].kind, 'audio');
    assert.equal(reloaded.layers[1].startSec, 2);
    assert.equal(reloaded.layers[1].audioGain, 1.4);
    assert.equal(reloaded.layers[1].hasAudio, true);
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

test('POST /api/stream-inject/jobs/:id/cancel rejects missing jobs and cleanly cancels a live FFmpeg render with HTTP 409', async () => {
  const tmpStream = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-si-cancel-'));
  const tmpAssets = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-ca-cancel-'));
  const prevStream = process.env.PANELFORGE_STREAM_INJECT_DIR;
  const prevAssets = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_STREAM_INJECT_DIR = tmpStream;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = tmpAssets;

  const app = express();
  app.use(express.json());
  registerCreativeAssetServices(app, { isLocalRequest: () => true });
  registerStreamInjectServices(app, { isLocalRequest: () => true });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const missingRes = await fetch(`${base}/api/stream-inject/jobs/nonexistent-job/cancel`, { method: 'POST' });
    assert.equal(missingRes.status, 200);
    assert.equal((await missingRes.json()).cancelled, false);

    const caps = await probeStreamInjectCapabilities(true);
    if (!caps.ffmpegAvailable || (!caps.encoders.libx264 && !caps.encoders.mpeg4)) return;

    const project = createDefaultStreamInjectProject('cancel-test', 'Cancel Test');
    project.durationSec = 25;
    project.fps = 30;
    project.width = 1280;
    project.height = 720;

    const renderPromise = fetch(`${base}/api/stream-inject/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });

    let runningJobId: string | null = null;
    for (let i = 0; i < 40; i += 1) {
      const jobsRes = await fetch(`${base}/api/stream-inject/jobs`);
      const jobsBody = (await jobsRes.json()) as { jobs?: Array<{ id: string; status: string; projectId: string }> };
      const active = (jobsBody.jobs || []).find((j) => j.projectId === 'cancel-test' && j.status === 'running');
      if (active) {
        runningJobId = active.id;
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 40));
    }

    if (runningJobId) {
      const cancelRes = await fetch(`${base}/api/stream-inject/jobs/${encodeURIComponent(runningJobId)}/cancel`, {
        method: 'POST',
      });
      assert.equal(cancelRes.status, 200);
      assert.equal((await cancelRes.json()).cancelled, true);

      const renderRes = await renderPromise;
      const renderBody = (await renderRes.json()) as { job?: { status: string; outputFileName?: string } };
      assert.equal(renderRes.status, 409);
      assert.equal(renderBody.job?.status, 'cancelled');

      const rendersPath = path.join(tmpStream, 'renders');
      const leftover = await fs.promises.readdir(rendersPath).catch(() => []);
      assert.equal(leftover.filter((f) => f.includes('cancel-test')).length, 0);
    } else {
      await renderPromise;
    }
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

test('sanitizeStreamInjectProject and buildStreamInjectFiltergraph support fitMode cover, mute flags, and global audio sync offsets', () => {
  const project = sanitizeStreamInjectProject(
    {
      id: 'sync-fit-test',
      name: 'Sync & Fit',
      aspect: '16:9',
      durationSec: 10,
      layers: [
        {
          id: 'vid-cover',
          track: 'media',
          kind: 'video',
          label: 'Cover Video',
          visible: true,
          x: 0.5,
          y: 0.5,
          width: 0.5,
          height: 0.5,
          opacity: 1,
          zIndex: 10,
          color: '#FFFFFF',
          fitMode: 'cover',
          muted: true,
          hasAudio: true,
          audioGain: 1.2,
          motion: { preset: 'none', amplitude: 0, frequencyHz: 1 },
        },
        {
          id: 'aud-muted',
          track: 'audio',
          kind: 'audio',
          label: 'Muted Bed',
          visible: true,
          x: 0.5,
          y: 0.5,
          width: 0.5,
          height: 0.1,
          opacity: 1,
          zIndex: 20,
          color: '#34D399',
          muted: true,
          hasAudio: true,
          audioGain: 1,
          motion: { preset: 'none', amplitude: 0, frequencyHz: 1 },
        },
      ],
      audio: {
        primaryTrack: { assetId: 'voice-1', version: 1 },
        primaryVolume: 1.25,
        primaryMuted: false,
        primaryOffsetSec: 1.5,
        bgmTrack: { assetId: 'bgm-1', version: 1 },
        bgmVolume: 0.4,
        bgmMuted: true,
        bgmOffsetSec: 99,
        autoDucking: { enabled: true, threshold: 0.05, ratio: 6, releaseMs: 250 },
      },
    },
    'sync-fit-test',
  );

  assert.equal(project.layers[0].fitMode, 'cover');
  assert.equal(project.layers[0].muted, true);
  assert.equal(project.audio.primaryOffsetSec, 1.5);
  assert.equal(project.audio.bgmMuted, true);
  assert.equal(project.audio.bgmOffsetSec, 10);

  const graph = buildStreamInjectFiltergraph(project, {
    layerFiles: {
      'vid-cover': '/tmp/cover.mp4',
      'aud-muted': '/tmp/muted.wav',
    },
    layerHasAudio: {
      'vid-cover': true,
      'aud-muted': true,
    },
    primaryAudioFile: '/tmp/voice.wav',
    bgmAudioFile: '/tmp/bgm.wav',
    supportsDrawtext: true,
    supportsSubtitles: true,
    supportsSidechain: true,
  });

  // Cover scaling + crop should be emitted
  assert.match(graph.filterComplex, /scale=960:540:force_original_aspect_ratio=increase,crop=960:540,format=rgba/);
  // Muted audio layer must not be added as an input
  assert.ok(!graph.inputs.includes('/tmp/muted.wav'));
  // Muted video audio must not produce [alayer...] branches
  assert.ok(!graph.filterComplex.includes('[alayer'));
  // Muted BGM track must be excluded
  assert.ok(!graph.inputs.includes('/tmp/bgm.wav'));
  assert.ok(!graph.filterComplex.includes('sidechaincompress'));
  // Primary voice track should include adelay=1500|1500 and volume=1.25
  assert.match(graph.filterComplex, /volume=1\.25,adelay=1500\|1500,atrim=0:10\.000/);
  assert.equal(graph.audioMap, '[aout]');
});

test('sanitizeStreamInjectProject and buildStreamInjectFiltergraph support bounce motion, canvas themes, VFX, and kinetic text styling', () => {
  const bounceOffset = computeMotionOffset('bounce', 0.25, 10, 2);
  assert.ok(bounceOffset.dy < 0);
  assert.ok(Number.isFinite(bounceOffset.scale));

  const project = sanitizeStreamInjectProject(
    {
      id: 'studio-parity',
      name: 'Studio Parity',
      aspect: '16:9',
      durationSec: 10,
      presetId: 'cyberpunk-crimson-outro',
      canvas: {
        theme: 'kinetic-dark-radial',
        centerGlowColor: '#370812',
        outerEdgeColor: '#030005',
        overlayCyberGrid: true,
      },
      vfx: {
        glitchFlicker: true,
        screenShake: true,
        volumetricBloom: true,
        chromaticAberration: true,
        physicsFx: ['crt_scanlines', 'crt_scanlines', 'invalid_tag'],
      },
      layers: [
        {
          id: 'txt-1',
          track: 'text',
          kind: 'text',
          label: 'T1',
          visible: true,
          x: 0.5,
          y: 0.2,
          width: 0.7,
          height: 0.14,
          opacity: 1,
          zIndex: 30,
          color: '#FFFFFF',
          text: 'THANKS FOR WATCHING',
          fontSize: 68,
          strokeColor: '#22D3EE',
          strokeWidthPx: 20,
          glowColor: '#EC4899',
          glowBlurPx: 14,
          trackingPx: 4,
          motion: { preset: 'bounce', amplitude: 10, frequencyHz: 1 },
        },
      ],
    },
    'studio-parity',
  );

  assert.equal(project.presetId, 'cyberpunk-crimson-outro');
  assert.equal(project.canvas?.overlayCyberGrid, true);
  assert.equal(project.canvas?.theme, 'kinetic-dark-radial');
  assert.deepEqual(project.vfx?.physicsFx, [
    'crt_scanlines',
    'glitch_flicker',
    'screen_shake',
    'volumetric_glow',
    'chromatic_aberration',
  ]);
  assert.equal(project.layers[0].strokeWidthPx, 12);
  assert.equal(project.layers[0].glowColor, '#EC4899');
  assert.equal(project.layers[0].trackingPx, 4);
  assert.equal(project.layers[0].motion.preset, 'bounce');

  const graph = buildStreamInjectFiltergraph(project, {
    layerFiles: {},
    supportsDrawtext: true,
    supportsSubtitles: false,
    supportsSidechain: false,
  });

  assert.match(graph.filterComplex, /drawgrid=w=96:h=96/);
  assert.match(graph.filterComplex, /vignette=PI\/4/);
  assert.match(graph.filterComplex, /bordercolor=0x22D3EE:borderw=12/);
  assert.match(graph.filterComplex, /abs\(sin\(/);
  assert.match(graph.filterComplex, /drawgrid=w=iw:h=4/);
  assert.match(graph.filterComplex, /rgbashift=rh=-3:bh=3/);
  assert.match(graph.filterComplex, /noise=alls=6:allf=t/);
});

test('all 43 native StreamInject FFmpeg VFX tags execute cleanly in FFmpeg when available', async (t) => {
  const caps = await probeStreamInjectCapabilities(true);
  if (!caps.ffmpegAvailable) {
    t.skip('FFmpeg is not available in this environment.');
    return;
  }
  const { execFileSync } = await import('node:child_process');
  const allNativeTags = [
    // Optical & Light
    'volumetric_glow', 'chromatic_aberration', 'anamorphic_flare', 'anamorphic_streak',
    'god_rays', 'caustics', 'phosphor_persistence', 'tilt_shift_bokeh', 'prism_dispersion',
    // Distortion & Warp
    'screen_shake', 'shockwave', 'wave_line', 'heat_haze', 'liquid_flow',
    'pinch_bulge', 'fisheye_wide', 'radial_lens', 'vortex_swirl', 'kaleidoscope', 'tape_roll',
    // Retro & Glitch
    'glitch_flicker', 'crt_scanlines', 'vhs_tracking', 'chroma_subsampling',
    'pixelate', 'bayer_dither', 'halftone_dots', 'datamosh', 'temporal_echo_stutter',
    // Stylize & Motion
    'edge_glow', 'sobel_kirsch', 'duotone_cyber', 'dissolve_burn', 'motion_trails',
    'motion_amplify', 'temporal_median', 'film_grain', 'vignette_pulse', 'posterize',
    'solarize', 'emboss_relief', 'color_invert', 'page_curl',
  ] as const;

  for (const tag of allNativeTags) {
    const p = sanitizeStreamInjectProject({
      id: `fx-${tag}`,
      name: `FX ${tag}`,
      aspect: '16:9',
      durationSec: 1,
      fps: 15,
      layers: [],
      captions: [],
      watermark: { enabled: false, text: '', corner: 'top-right', opacity: 0.7, fontSize: 22 },
      vfx: {
        physicsFx: [tag],
      },
    }, `fx-${tag}`);
    // Downscale test canvas dimensions so 43 real renders finish fast in CI
    p.width = 320;
    p.height = 180;
    p.durationSec = 0.2;
    const graph = buildStreamInjectFiltergraph(p, {
      layerFiles: {},
      supportsDrawtext: false,
      supportsSubtitles: false,
      supportsSidechain: false,
    });
    execFileSync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      ...graph.inputs,
      '-filter_complex', graph.filterComplex,
      '-map', graph.videoMap,
      '-f', 'null', '-',
    ]);
  }
});

test('sanitizeStreamInjectProject clamps physics simulation settings and filters invalid tags', () => {
  const sanitized = sanitizeStreamInjectProject({
    id: 'sim-clamp',
    name: 'Sim Clamp',
    vfx: {
      glitchFlicker: false,
      screenShake: false,
      volumetricBloom: false,
      chromaticAberration: false,
      simulations: {
        enabled: ['water_buoyancy', 'verlet_cloth', 'invalid_sim', 'water_buoyancy'],
        intensity: 99,
        speed: 0.01,
        colorHex: 'not-a-hex',
        waterLevel: 5,
        clothPinMode: 'floating',
        metaballCount: 50,
        pixelSortDirection: 'diagonal',
        pixelSortThreshold: -1,
      },
    },
  });

  const sims = sanitized.vfx?.simulations;
  assert.ok(sims);
  assert.deepEqual(sims.enabled, ['water_buoyancy', 'verlet_cloth']);
  assert.equal(sims.intensity, 2.0);
  assert.equal(sims.speed, 0.25);
  assert.equal(sims.colorHex, '#22D3EE');
  assert.equal(sims.waterLevel, 0.65);
  assert.equal(sims.clothPinMode, 'both');
  assert.equal(sims.metaballCount, 10);
  assert.equal(sims.pixelSortDirection, 'vertical');
  assert.equal(sims.pixelSortThreshold, 0.15);
});

test('StreamInjectSimulationSession produces deterministic non-empty RGBA frames for all 9 overlay sims', () => {
  const W = 160;
  const H = 90;
  const bufA = new Uint8Array(W * H * 4);
  const bufB = new Uint8Array(W * H * 4);
  const overlayTags = [
    'water_buoyancy',
    'verlet_cloth',
    'metaballs',
    'ripple_tank',
    'gray_scott',
    'falling_sand',
    'particle_boids',
    'eulerian_fluid',
    'pressurized_jelly',
  ] as const;
  for (const tag of overlayTags) {
    const settings = normalizeSimSettings({ enabled: [tag], intensity: 1.1, speed: 1.2 });
    const s1 = new StreamInjectSimulationSession(W, H);
    const s2 = new StreamInjectSimulationSession(W, H);
    s1.renderOverlayFrame(bufA, 0.8, settings);
    s2.renderOverlayFrame(bufB, 0.8, settings);
    assert.deepEqual(bufA, bufB, `${tag} must be deterministic`);
    let opaqueCount = 0;
    for (let i = 3; i < bufA.length; i += 4) {
      if (bufA[i] > 10) opaqueCount++;
    }
    assert.ok(opaqueCount > 80, `Expected visible pixels for ${tag}, got ${opaqueCount}`);
  }
});

test('computeAudioReactiveFrames separates bass and treble FFT bands accurately', () => {
  const sr = 44100;
  const fps = 30;
  const frames = 8;
  const totalSamples = Math.ceil((frames / fps) * sr);
  const bassWave = new Float32Array(totalSamples);
  const trebleWave = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i++) {
    const t = i / sr;
    bassWave[i] = Math.sin(2 * Math.PI * 100 * t) * 0.8;
    trebleWave[i] = Math.sin(2 * Math.PI * 4500 * t) * 0.8;
  }
  const bassBands = computeAudioReactiveFrames(bassWave, sr, fps, frames);
  const trebBands = computeAudioReactiveFrames(trebleWave, sr, fps, frames);
  assert.equal(bassBands.length, frames);
  assert.ok(bassBands[4].bass > 0.7 && bassBands[4].treble < 0.25, `Expected bass-heavy frame, got ${JSON.stringify(bassBands[4])}`);
  assert.ok(trebBands[4].treble > 0.7 && trebBands[4].bass < 0.25, `Expected treble-heavy frame, got ${JSON.stringify(trebBands[4])}`);
});

test('StreamInjectPixelFxSession applies all 10 pixel-buffer FX tags cleanly without underflow', () => {
  const W = 96;
  const H = 60;
  const base = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      base[i] = (x * 5) & 255;
      base[i + 1] = (y * 7) & 255;
      base[i + 2] = ((x + y) * 3) & 255;
      base[i + 3] = 255;
    }
  }
  for (const tag of PIXEL_BUFFER_FX_TAGS) {
    const session = new StreamInjectPixelFxSession(W, H);
    let lastInput = new Uint8Array(base);
    let frame = new Uint8Array(base);
    for (let f = 0; f < 6; f++) {
      const shiftX = f * 6;
      const curr = new Uint8Array(W * H * 4);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const sx = (x + shiftX) % W;
          curr[i] = (sx * 5) & 255;
          curr[i + 1] = (y * 7 + f * 24) & 255;
          curr[i + 2] = ((sx + y) * 3) & 255;
          curr[i + 3] = 255;
        }
      }
      lastInput = new Uint8Array(curr);
      frame = curr;
      session.applyStack(frame, [tag], f / 15, { subBass: 0.4, bass: 0.6, mid: 0.5, treble: 0.3, rms: 0.5 });
    }
    let changed = 0;
    for (let i = 0; i < lastInput.length; i += 4) {
      if (frame[i] !== lastInput[i] || frame[i + 1] !== lastInput[i + 1] || frame[i + 2] !== lastInput[i + 2]) changed++;
    }
    assert.ok(changed > 20, `Expected pixel-buffer FX ${tag} to modify pixels, changed=${changed}`);
  }
});

test('applyPixelSortingInPlace sorts contiguous bright spans monotonically by luminance', () => {
  const W = 8;
  const H = 4;
  const buf = new Uint8ClampedArray(W * H * 4);
  const rowVals = [10, 220, 140, 240, 120, 190, 160, 10];
  for (let x = 0; x < W; x++) {
    const v = rowVals[x];
    const i = x * 4;
    buf[i] = v;
    buf[i + 1] = v;
    buf[i + 2] = v;
    buf[i + 3] = 255;
  }
  applyPixelSortingInPlace(buf, W, H, {
    direction: 'horizontal',
    threshold: 0.3,
    intensity: 1,
    timeSec: 0,
    speed: 1,
  });
  const after = [];
  for (let x = 0; x < W; x++) after.push(buf[x * 4]);
  assert.deepEqual(after, [10, 120, 140, 160, 190, 220, 240, 10]);
});

test('StreamInject renders real MP4 with piped physics simulations and 2-pass pixel sorting', async (t) => {
  const caps = await probeStreamInjectCapabilities(true);
  if (!caps.ffmpegAvailable || (!caps.encoders.libx264 && !caps.encoders.mpeg4)) {
    t.skip('FFmpeg with libx264 or mpeg4 encoder is not available in this environment.');
    return;
  }

  const tmpStream = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-si-sim-'));
  const tmpAssets = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-ca-sim-'));
  const prevStream = process.env.PANELFORGE_STREAM_INJECT_DIR;
  const prevAssets = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_STREAM_INJECT_DIR = tmpStream;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = tmpAssets;

  const app = express();
  app.use(express.json());
  registerCreativeAssetServices(app, { isLocalRequest: () => true });
  registerStreamInjectServices(app, { isLocalRequest: () => true });

  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const base = `http://127.0.0.1:${addr.port}`;

  try {
    const project = createDefaultStreamInjectProject('sim-render', 'Physics Sim Render');
    project.durationSec = 1;
    project.fps = 15;
    project.captions = [];
    project.vfx = {
      physicsFx: ['volumetric_glow', 'temporal_rgb_echo', 'voronoi_shatter', 'motion_vectors', 'bitstream_datamosh'],
      simulations: normalizeSimSettings({
        enabled: ['water_buoyancy', 'ripple_tank', 'particle_boids', 'pressurized_jelly', 'pixel_sorting'],
        intensity: 1,
        speed: 1,
        colorHex: '#22D3EE',
        waterLevel: 0.3,
        clothPinMode: 'both',
        metaballCount: 5,
        pixelSortDirection: 'vertical',
        pixelSortThreshold: 0.4,
        audioReactive: true,
        audioReactiveGain: 1.1,
      }),
    };

    const previewRes = await fetch(`${base}/api/stream-inject/preview-filtergraph`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    assert.equal(previewRes.status, 200);
    const previewJson = await previewRes.json();
    assert.match(previewJson.filterComplex, /\[sim\d+\]/);

    const renderRes = await fetch(`${base}/api/stream-inject/render`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project),
    });
    const renderJson = await renderRes.json();
    assert.equal(renderRes.status, 200, `Expected 200 from sim render, got ${renderRes.status}: ${JSON.stringify(renderJson)}`);
    assert.equal(renderJson.job.status, 'completed');
    assert.ok(renderJson.job.outputSizeBytes > 1000);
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

test('Part 1 new pixel-buffer FX iridescence and reaction_diffusion_edge transform RGBA frames deterministically', () => {
  assert.ok(PIXEL_BUFFER_FX_TAGS.has('iridescence'));
  assert.ok(PIXEL_BUFFER_FX_TAGS.has('reaction_diffusion_edge'));

  const W = 48;
  const H = 36;
  const base = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const inBox = x > 12 && x < 36 && y > 8 && y < 28;
      base[i] = inBox ? 220 : 20;
      base[i + 1] = inBox ? 200 : 30;
      base[i + 2] = inBox ? 240 : 45;
      base[i + 3] = 255;
    }
  }

  for (const fxTag of ['iridescence', 'reaction_diffusion_edge'] as const) {
    const a = new Uint8Array(base);
    const b = new Uint8Array(base);
    const s1 = new StreamInjectPixelFxSession(W, H);
    const s2 = new StreamInjectPixelFxSession(W, H);
    s1.applyStack(a, [fxTag], 0.5);
    s2.applyStack(b, [fxTag], 0.5);
    assert.deepEqual(a, b, `${fxTag} should be deterministic`);
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] !== base[i] || a[i + 1] !== base[i + 1] || a[i + 2] !== base[i + 2]) changed++;
    }
    assert.ok(changed > 20, `${fxTag} should modify pixels (changed=${changed})`);
  }
});

test('Part 2 Cinematic Intro Effects sanitize cleanly and animate across all 10 presets', () => {
  const sanitized = sanitizeStreamInjectProject({
    id: 'intro-check',
    layers: [
      {
        id: 't1',
        track: 'text',
        kind: 'text',
        text: 'TITLE',
        introEffect: 'slam_shake',
        introDurationMs: 99999,
        introIntensity: 5.5,
        introEasing: 'easeOutCubic',
      },
    ],
  });
  assert.equal(sanitized.layers[0].introEffect, 'slam_shake');
  assert.equal(sanitized.layers[0].introDurationMs, 5000);
  assert.equal(sanitized.layers[0].introIntensity, 2.0);
  assert.equal(sanitized.layers[0].introEasing, 'easeOutCubic');

  assert.equal(INTRO_EFFECT_PRESETS.filter((p) => p.id !== 'none').length, 10);
  for (const preset of INTRO_EFFECT_PRESETS) {
    const mid = computeIntroPreviewStyle(
      { introEffect: preset.id, introDurationMs: 800, introIntensity: 1.2, introEasing: 'easeOutExpo' },
      preset.id === 'slam_shake' ? 0.6 : 0.25,
    );
    if (preset.id === 'none') {
      assert.equal(mid.active, false);
    } else {
      assert.equal(mid.active, true, `${preset.id} should be active mid-intro`);
      const done = computeIntroPreviewStyle(
        { introEffect: preset.id, introDurationMs: 800, introIntensity: 1.2, introEasing: 'easeOutExpo' },
        1.0,
      );
      assert.equal(done.active, false, `${preset.id} should settle cleanly after introDurationMs`);
    }
  }
});

test('Part 3 Phase 1 MasterProject clamps even dims, transitions <= 40%, and round-trips Show Package templates', () => {
  const master = sanitizeMasterProject({
    id: 'ep-01',
    name: 'Episode 1',
    projectSettings: { width: 1921, height: 1079, fps: 120, loudnessTargetLufs: -14 },
    segments: [
      {
        id: 'intro',
        label: 'Intro',
        type: 'procedural',
        transitionOut: { type: 'crossfade', durationSec: 5 },
        proceduralConfig: { durationSec: 4 },
      },
      {
        id: 'main',
        label: 'Main Gameplay',
        type: 'video_file',
        transitionOut: { type: 'cut', durationSec: 2 },
        videoConfig: { path: '/tmp/game.mp4', trimStartSec: 1, trimEndSec: 11, sourceDurationSec: 12, volume: 0.9 },
      },
    ],
    overlays: [
      {
        id: 'ov1',
        label: 'Stinger',
        targetSegmentId: 'main',
        anchorTo: 'segment_end',
        offsetSec: 2,
        path: '/tmp/stinger.webm',
        playbackMode: 'freeze_last',
        despill: { enabled: true, keyColorHex: '#00FF00', similarity: 0.28, blend: 0.08, despillStrength: 0.6 },
      },
    ],
    subtitles: [{ id: 's1', targetSegmentId: 'main', path: '/tmp/ep1.srt', enabled: true }],
    audioTracks: [{ id: 'a1', targetSegmentId: 'global', path: '/tmp/bgm.mp3', startSec: 0, volume: 0.4, fadeInSec: 1, fadeOutSec: 2, autoDuck: true }],
  });

  assert.equal(master.projectSettings.width, 1920);
  assert.equal(master.projectSettings.height, 1078);
  assert.equal(master.projectSettings.fps, 60);
  // Shorter segment is Intro (4s), so crossfade clamped to 40% = 1.6s
  assert.equal(master.segments[0].transitionOut.durationSec, 1.6);
  // Cut transition duration must always clamp to 0
  assert.equal(master.segments[1].transitionOut.durationSec, 0);

  const tpl = extractShowPackageTemplate(master);
  assert.equal(tpl.videoSlots.length, 1);
  assert.equal(tpl.videoSlots[0].segmentId, 'main');
  assert.equal(tpl.subtitles[0].path, '');

  const nextEp = instantiateShowPackageTemplate(tpl, { main: '/tmp/ep2.mp4' });
  assert.equal(nextEp.segments[1].videoConfig?.path, '/tmp/ep2.mp4');
  assert.equal(nextEp.overlays[0].anchorTo, 'segment_end');
});

test('Part 3 Phase 1 serves HTTP 206 byte ranges, enforces media allowlist, probes MP4 metadata, and loads MasterProject', async () => {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'si-master-'));
  const mp4Path = path.join(tmpDir, 'sample.mp4');
  const txtPath = path.join(tmpDir, 'secret.txt');
  await fs.promises.writeFile(txtPath, 'nope', 'utf8');
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=blue:s=320x180:d=1:r=24',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    mp4Path,
  ]);
  const fullBytes = await fs.promises.readFile(mp4Path);

  const app = express();
  app.use(express.json());
  registerStreamInjectServices(app, { isLocalRequest: () => true });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Valid HTTP 206 Partial Content byte-range stream
    const rangeRes = await fetch(`${base}/api/media/stream?path=${encodeURIComponent(mp4Path)}`, {
      headers: { Range: 'bytes=0-127' },
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get('accept-ranges'), 'bytes');
    assert.equal(rangeRes.headers.get('content-range'), `bytes 0-127/${fullBytes.length}`);
    const slice = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(slice.length, 128);
    assert.deepEqual(slice, fullBytes.subarray(0, 128));

    // 2. Invalid extension rejected with 403
    const badRes = await fetch(`${base}/api/media/stream?path=${encodeURIComponent(txtPath)}`);
    assert.equal(badRes.status, 403);

    // 3. Invalid byte range returns 416
    const oobRes = await fetch(`${base}/api/media/stream?path=${encodeURIComponent(mp4Path)}`, {
      headers: { Range: `bytes=${fullBytes.length + 10}-${fullBytes.length + 50}` },
    });
    assert.equal(oobRes.status, 416);

    // 4. ffprobe metadata endpoint
    const probeRes = await fetch(`${base}/api/media/probe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: mp4Path }),
    });
    assert.equal(probeRes.status, 200);
    const probeJson = await probeRes.json();
    assert.equal(probeJson.media.width, 320);
    assert.equal(probeJson.media.height, 180);
    assert.equal(probeJson.media.browserCompatible, true);
    assert.ok(probeJson.media.durationSec >= 0.9);

    // 5. External automation load hook
    const loadRes = await fetch(`${base}/api/project/load`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'ext-load',
        name: 'External Assembly',
        projectSettings: { width: 1280, height: 720, fps: 30, loudnessTargetLufs: -16 },
        segments: [{ id: 'clip1', label: 'Clip 1', type: 'video_file', transitionOut: { type: 'cut', durationSec: 0 }, videoConfig: { path: mp4Path, trimStartSec: 0, volume: 1 } }],
      }),
    });
    assert.equal(loadRes.status, 200);
    const loadJson = await loadRes.json();
    assert.equal(loadJson.loaded, true);
    assert.equal(loadJson.project.segments[0].videoConfig.path, mp4Path);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});

test('Part 3 Phase 3 assembles procedural + video segments with crossfade, anchored despill overlay, audio ducking, and downloads MP4', async () => {
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'si-asm-'));
  const prevStream = process.env.PANELFORGE_STREAM_INJECT_DIR;
  process.env.PANELFORGE_STREAM_INJECT_DIR = tmpDir;

  const clipPath = path.join(tmpDir, 'clip.mp4');
  const overlayPath = path.join(tmpDir, 'overlay.mp4');
  const bgmPath = path.join(tmpDir, 'bgm.wav');

  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=navy:s=320x180:d=2:r=24',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-shortest',
    clipPath,
  ]);
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'color=c=lime:s=96x96:d=1:r=24',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
    overlayPath,
  ]);
  execFileSync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'sine=frequency=220:duration=4',
    bgmPath,
  ]);

  const app = express();
  app.use(express.json());
  registerStreamInjectServices(app, { isLocalRequest: () => true });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;

  try {
    const res = await fetch(`${base}/api/master-project/assemble`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'asm-e2e',
        name: 'Assembly E2E',
        projectSettings: { width: 320, height: 180, fps: 24, loudnessTargetLufs: -14 },
        segments: [
          {
            id: 'intro',
            label: 'Intro Card',
            type: 'procedural',
            transitionOut: { type: 'crossfade', durationSec: 0.4 },
            proceduralConfig: { durationSec: 1.5, backgroundColor: '#111827' },
          },
          {
            id: 'clip',
            label: 'Main Clip',
            type: 'video_file',
            transitionOut: { type: 'cut', durationSec: 0 },
            videoConfig: { path: clipPath, trimStartSec: 0, trimEndSec: 2, sourceDurationSec: 2, volume: 1 },
          },
        ],
        overlays: [
          {
            id: 'ov1',
            label: 'Green Badge',
            targetSegmentId: 'clip',
            anchorTo: 'segment_end',
            offsetSec: 0.1,
            durationSec: 0.8,
            path: overlayPath,
            x: 0.8,
            y: 0.25,
            width: 0.25,
            height: 0.25,
            opacity: 0.9,
            fadeInSec: 0.1,
            fadeOutSec: 0.1,
            playbackMode: 'once',
            despill: { enabled: true, keyColorHex: '#00FF00', similarity: 0.3, blend: 0.08, despillStrength: 0.5 },
          },
        ],
        subtitles: [],
        audioTracks: [
          {
            id: 'bgm1',
            label: 'Music Bed',
            targetSegmentId: 'global',
            path: bgmPath,
            startSec: 0,
            volume: 0.3,
            fadeInSec: 0.2,
            fadeOutSec: 0.3,
            autoDuck: true,
          },
        ],
      }),
    });
    const json = await res.json();
    assert.equal(res.status, 200, `Assembly failed: ${JSON.stringify(json)}`);
    assert.equal(json.job.status, 'completed');
    assert.equal(json.job.progress, 1);
    assert.ok(json.job.outputSizeBytes > 1000);
    assert.ok(json.job.events.some((e: { stage: string }) => e.stage === 'Complete'));

    const dlRes = await fetch(`${base}/api/master-project/assemblies/${encodeURIComponent(json.job.id)}/download`);
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get('content-type'), 'video/mp4');
    const mp4Bytes = await dlRes.arrayBuffer();
    assert.ok(mp4Bytes.byteLength > 1000);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevStream === undefined) delete process.env.PANELFORGE_STREAM_INJECT_DIR;
    else process.env.PANELFORGE_STREAM_INJECT_DIR = prevStream;
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
});





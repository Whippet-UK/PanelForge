import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import http from 'node:http';
import {
  STUDIO_CAPABILITY_MATRIX,
  buildCreativeAssetLineage,
  registerCreativeAssetBuffer,
  registerCreativeAssetFile,
  registerCreativeAssetServices,
  resolveCreativeAssetFile,
  verifyAllCreativeAssets,
} from '../server/services/creative-asset-services.ts';

const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

test('registers generated PNG bytes as a versioned shared asset with SHA-256 integrity', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  try {
    const bytes = Buffer.concat([pngHeader, Buffer.from('test-png-payload')]);
    const asset = await registerCreativeAssetBuffer(bytes, {
      name: 'Jinky generated still',
      mediaFamily: 'image',
      source: { studio: 'image-studio', operation: 'generate' },
      origin: 'generated',
      originalFileName: 'comfy-output.png',
      technical: { width: 1024, height: 1024 },
    });
    assert.equal(asset.version, 1);
    assert.equal(asset.mimeType, 'image/png');
    assert.equal(asset.source.studio, 'image-studio');
    assert.equal(asset.origin, 'generated');
    assert.equal(asset.sha256.length, 64);
    const resolved = await resolveCreativeAssetFile(asset.assetId, asset.version);
    assert.deepEqual(await fs.readFile(resolved.filePath), bytes);
    assert.equal(resolved.record.sha256, asset.sha256);
  } finally {
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('rejects non-PNG, empty and unsupported generated asset buffers', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-invalid-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  const details = { mediaFamily: 'image' as const, source: { studio: 'image-studio' }, origin: 'generated' as const };
  try {
    await assert.rejects(registerCreativeAssetBuffer(Buffer.from('not a png'), details), /PNG signature/);
    await assert.rejects(registerCreativeAssetBuffer(Buffer.alloc(0), details), /non-empty/);
    await assert.rejects(registerCreativeAssetBuffer(Buffer.concat([pngHeader, Buffer.from('x')]), { ...details, origin: 'imported' as any }), /generated image assets only/);
  } finally {
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

async function startTempAssetServer(isLocal = true): Promise<{ baseUrl: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json({ limit: '20mb' }));
  registerCreativeAssetServices(app, {
    isLocalRequest: () => isLocal,
  });
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

test('exposes 10-studio capability matrix and blocks non-local access', async () => {
  assert.equal(STUDIO_CAPABILITY_MATRIX.length, 10);
  const localSrv = await startTempAssetServer(true);
  const remoteSrv = await startTempAssetServer(false);
  try {
    const okRes = await fetch(`${localSrv.baseUrl}/api/creative-assets/capabilities`);
    assert.equal(okRes.status, 200);
    const body = (await okRes.json()) as { schemaVersion: number; studios: Array<{ studioId: string }> };
    assert.equal(body.schemaVersion, 1);
    assert.equal(body.studios.length, 10);
    assert.ok(body.studios.some((s) => s.studioId === 'video-studio'));
    assert.ok(body.studios.some((s) => s.studioId === 'stream-inject'));

    const deniedRes = await fetch(`${remoteSrv.baseUrl}/api/creative-assets/capabilities`);
    assert.equal(deniedRes.status, 403);
  } finally {
    await localSrv.close();
    await remoteSrv.close();
  }
});

test('batch verifies available, missing, and tampered assets accurately', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-verify-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  try {
    const good = await registerCreativeAssetBuffer(Buffer.concat([pngHeader, Buffer.from('good')]), {
      name: 'Good PNG',
      mediaFamily: 'image',
      source: { studio: 'image-studio' },
      origin: 'generated',
    });
    const missing = await registerCreativeAssetBuffer(Buffer.concat([pngHeader, Buffer.from('missing')]), {
      name: 'Missing PNG',
      mediaFamily: 'image',
      source: { studio: 'image-studio' },
      origin: 'generated',
    });
    const tampered = await registerCreativeAssetBuffer(Buffer.concat([pngHeader, Buffer.from('tampered')]), {
      name: 'Tampered PNG',
      mediaFamily: 'image',
      source: { studio: 'image-studio' },
      origin: 'generated',
    });

    const missingResolved = await resolveCreativeAssetFile(missing.assetId, missing.version);
    await fs.rm(missingResolved.filePath);

    const tamperedResolved = await resolveCreativeAssetFile(tampered.assetId, tampered.version);
    await fs.writeFile(tamperedResolved.filePath, Buffer.concat([pngHeader, Buffer.from('corrupted-bytes')]));

    const summary = await verifyAllCreativeAssets();
    assert.equal(summary.total, 3);
    assert.equal(summary.available, 1);
    assert.equal(summary.missing, 1);
    assert.equal(summary.integrityError, 1);
    assert.equal(summary.results.find((r) => r.assetId === good.assetId)?.availability, 'available');
    assert.equal(summary.results.find((r) => r.assetId === missing.assetId)?.availability, 'missing');
    assert.equal(summary.results.find((r) => r.assetId === tampered.assetId)?.availability, 'integrity-error');
  } finally {
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('builds full ancestor and descendant lineage graph across studios', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-lineage-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  try {
    const parent = await registerCreativeAssetBuffer(Buffer.concat([pngHeader, Buffer.from('parent-img')]), {
      name: 'Parent Concept',
      mediaFamily: 'image',
      source: { studio: 'image-studio' },
      origin: 'generated',
    });
    const childPath = path.join(root, 'child-upscaled.png');
    await fs.writeFile(childPath, Buffer.concat([pngHeader, Buffer.from('child-img')]));
    const child = await registerCreativeAssetFile(childPath, root, {
      name: 'Upscaled Frame',
      mediaFamily: 'image',
      source: { studio: 'render-studio' },
      origin: 'derived',
      parent: { assetId: parent.assetId, version: parent.version },
    });
    const grandchildPath = path.join(root, 'grandchild-keyframe.png');
    await fs.writeFile(grandchildPath, Buffer.concat([pngHeader, Buffer.from('grandchild-img')]));
    const grandchild = await registerCreativeAssetFile(grandchildPath, root, {
      name: 'GIF Keyframe',
      mediaFamily: 'image',
      source: { studio: 'gif-story' },
      origin: 'derived',
      parent: { assetId: child.assetId, version: child.version },
    });

    const graph = await buildCreativeAssetLineage(child.assetId, child.version);
    assert.ok(graph);
    assert.equal(graph.totalNodes, 3);
    assert.equal(graph.ancestors.length, 1);
    assert.equal(graph.ancestors[0].assetId, parent.assetId);
    assert.equal(graph.root.assetId, child.assetId);
    assert.equal(graph.descendants.length, 1);
    assert.equal(graph.descendants[0].assetId, grandchild.assetId);
  } finally {
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('recovers missing asset by exact SHA-256 or preserves v1 and creates derived v2 when bytes differ', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-recover-'));
  const previous = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = root;
  const srv = await startTempAssetServer(true);
  try {
    const exactBytes = Buffer.concat([pngHeader, Buffer.from('original-immutable-payload')]);
    const asset = await registerCreativeAssetBuffer(exactBytes, {
      name: 'Recoverable PNG',
      mediaFamily: 'image',
      source: { studio: 'image-studio' },
      origin: 'generated',
    });

    const resolved = await resolveCreativeAssetFile(asset.assetId, asset.version);
    await fs.rm(resolved.filePath);

    // 1. Exact SHA-256 match restores v1 in place
    const restoreRes = await fetch(`${srv.baseUrl}/api/creative-assets/${asset.assetId}/${asset.version}/recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dataUrl: `data:image/png;base64,${exactBytes.toString('base64')}`,
        originalFileName: 'recovered.png',
      }),
    });
    assert.equal(restoreRes.status, 200);
    const restoreBody = (await restoreRes.json()) as { mode: string; asset: { version: number; availability: string; sha256: string } };
    assert.equal(restoreBody.mode, 'restored-exact');
    assert.equal(restoreBody.asset.version, 1);
    assert.equal(restoreBody.asset.availability, 'available');
    assert.equal(restoreBody.asset.sha256, asset.sha256);

    // 2. Different bytes preserve v1 untouched and register v2 with parent link
    const updatedBytes = Buffer.concat([pngHeader, Buffer.from('different-replacement-payload')]);
    const newVerRes = await fetch(`${srv.baseUrl}/api/creative-assets/${asset.assetId}/${asset.version}/recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dataUrl: `data:image/png;base64,${updatedBytes.toString('base64')}`,
        originalFileName: 'replacement.png',
      }),
    });
    assert.equal(newVerRes.status, 200);
    const newVerBody = (await newVerRes.json()) as {
      mode: string;
      asset: { assetId: string; version: number; parent?: { assetId: string; version: number }; origin: string };
    };
    assert.equal(newVerBody.mode, 'new-version');
    assert.equal(newVerBody.asset.assetId, asset.assetId);
    assert.equal(newVerBody.asset.version, 2);
    assert.equal(newVerBody.asset.origin, 'user-file');
    assert.deepEqual(newVerBody.asset.parent, { assetId: asset.assetId, version: 1 });
  } finally {
    await srv.close();
    if (previous === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('dependency-checked removal blocks referenced assets and preserves source files', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-creative-assets-delete-'));
  const previous = {
    registry: process.env.PANELFORGE_CREATIVE_ASSETS_DIR,
    deck: process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR,
    stream: process.env.PANELFORGE_STREAM_INJECT_DIR,
    jinky: process.env.JINKY_PROJECTS_DIR,
    jobs: process.env.JINKY_TASK_HISTORY_DIR,
  };
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = path.join(root, 'registry');
  process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR = path.join(root, 'audio-deck');
  process.env.PANELFORGE_STREAM_INJECT_DIR = path.join(root, 'stream-inject');
  process.env.JINKY_PROJECTS_DIR = path.join(root, 'jinky-projects');
  process.env.JINKY_TASK_HISTORY_DIR = path.join(root, 'jinky-jobs');
  const srv = await startTempAssetServer(true);
  try {
    const parent = await registerCreativeAssetBuffer(Buffer.concat([pngHeader, Buffer.from('delete-parent')]), {
      name: 'Referenced parent',
      mediaFamily: 'image',
      source: { studio: 'image-studio' },
      origin: 'generated',
    });
    const childPath = path.join(root, 'child.png');
    await fs.writeFile(childPath, Buffer.concat([pngHeader, Buffer.from('delete-child')]));
    const child = await registerCreativeAssetFile(childPath, root, {
      name: 'Derived child',
      mediaFamily: 'image',
      source: { studio: 'gif-story' },
      origin: 'derived',
      parent: { assetId: parent.assetId, version: parent.version },
    });

    const blocked = await fetch(`${srv.baseUrl}/api/creative-assets/delete-batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [{ assetId: parent.assetId, version: parent.version }] }),
    });
    assert.equal(blocked.status, 409);
    assert.equal((await blocked.json() as { blocked: unknown[] }).blocked.length, 1);

    const removed = await fetch(`${srv.baseUrl}/api/creative-assets/delete-batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: [
        { assetId: parent.assetId, version: parent.version },
        { assetId: child.assetId, version: child.version },
      ] }),
    });
    assert.equal(removed.status, 200);
    assert.equal((await removed.json() as { removed: number; sourceFilesPreserved: boolean }).removed, 2);
    assert.equal((await fs.readFile(childPath)).length > 0, true);
    const listing = await fetch(`${srv.baseUrl}/api/creative-assets`);
    assert.deepEqual((await listing.json() as { assets: unknown[] }).assets, []);
  } finally {
    await srv.close();
    if (previous.registry === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR; else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = previous.registry;
    if (previous.deck === undefined) delete process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR; else process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR = previous.deck;
    if (previous.stream === undefined) delete process.env.PANELFORGE_STREAM_INJECT_DIR; else process.env.PANELFORGE_STREAM_INJECT_DIR = previous.stream;
    if (previous.jinky === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previous.jinky;
    if (previous.jobs === undefined) delete process.env.JINKY_TASK_HISTORY_DIR; else process.env.JINKY_TASK_HISTORY_DIR = previous.jobs;
    await fs.rm(root, { recursive: true, force: true });
  }
});

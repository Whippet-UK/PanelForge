import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import {
  registerCreativeAssetBuffer,
  registerCreativeAssetServices,
} from '../server/services/creative-asset-services.ts';
import {
  buildOpenApiSpec,
  buildPrometheusMetrics,
  clearSystemHubEvents,
  getSystemHubEvents,
  getVramGuardSnapshot,
  registerPhase24SystemHubServices,
  triggerVramGuardBreath,
} from '../server/services/phase24-system-hub-services.ts';
import {
  DEFAULT_WORKSPACE_TABS,
  formatBytes,
  formatJobProgressBadge,
  formatUptime,
  normalizeNavTabOrder,
} from '../src/utils/globalShell.ts';

test('global shell helpers normalize tab order and format badges/bytes/uptime safely', () => {
  const normalized = normalizeNavTabOrder(['system-hub', 'assets', 'assets', 'nonexistent', 'jinky']);
  assert.equal(normalized[0], 'system-hub');
  assert.equal(normalized[1], 'assets');
  assert.equal(normalized[2], 'jinky');
  assert.equal(normalized.length, DEFAULT_WORKSPACE_TABS.length);
  assert.equal(new Set(normalized).size, DEFAULT_WORKSPACE_TABS.length);

  assert.equal(formatJobProgressBadge(null), null);
  assert.equal(formatJobProgressBadge({ workspace: 'image-studio', active: false, percent: 50 }), null);
  assert.equal(formatJobProgressBadge({ workspace: 'image-studio', active: true, percent: 42.4, step: 8, totalSteps: 20 }), '42% (8/20)');
  assert.equal(formatJobProgressBadge({ workspace: 'gifstory', active: true }), 'Running');

  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(formatBytes(-1), 'Unavailable');

  assert.equal(formatUptime(45), '45s');
  assert.equal(formatUptime(125), '2m 5s');
  assert.equal(formatUptime(3665), '1h 1m');
});

test('VRAMGuard Breath cooldown, Prometheus metrics, OpenAPI spec, and System Hub events work truthfully', async () => {
  clearSystemHubEvents();
  const baseTime = 1_700_000_000_000;
  const triggered = triggerVramGuardBreath('Unit test swap', baseTime);
  assert.equal(triggered.active, true);
  assert.equal(triggered.remainingMs, 5000);
  assert.ok(triggered.triggerCount >= 1);

  const afterHalf = getVramGuardSnapshot(baseTime + 2500);
  assert.equal(afterHalf.active, true);
  assert.equal(afterHalf.remainingMs, 2500);

  const afterDone = getVramGuardSnapshot(baseTime + 6000);
  assert.equal(afterDone.active, false);
  assert.equal(afterDone.remainingMs, 0);

  const events = getSystemHubEvents(10);
  assert.ok(events.some((e) => e.stage === 'VRAMGuard' && e.detail === 'Unit test swap'));

  const metrics = await buildPrometheusMetrics({ info: 3, warn: 1, error: 0, total: 4 });
  assert.match(metrics, /panelforge_host_memory_total_bytes \d+/);
  assert.match(metrics, /panelforge_process_resident_memory_bytes \d+/);
  assert.match(metrics, /panelforge_debug_log_entries\{severity="warn"\} 1/);
  assert.match(metrics, /panelforge_vram_guard_triggers_total \d+/);
  assert.match(metrics, /panelforge_exclusive_gpu_lease_active [01]/);
  assert.match(metrics, /panelforge_exclusive_gpu_queue_depth \d+/);

  const spec = buildOpenApiSpec();
  assert.equal(spec.openapi, '3.1.0');
  assert.equal(spec.info.version, '1.6.325');
  assert.ok(spec.paths['/api/creative-assets/stats']);
  assert.ok(spec.paths['/api/system-hub/status']);
  assert.ok(spec.paths['/api/license-register']);
  assert.ok(spec.paths['/api/license-register/entries']);
  assert.ok(spec.paths['/api/license-register/entries/{id}']);
  assert.ok(spec.paths['/api/license-register/export']);
  assert.ok(spec.paths['/api/metrics']);
  assert.ok(spec.paths['/api/openapi.json']);
  assert.ok(spec.paths['/api/stream-inject/capabilities']);
  assert.ok(spec.paths['/api/stream-inject/upload']);
  assert.ok(spec.paths['/api/jinky/stream-inject/summary']);
  assert.ok(spec.paths['/api/jinky/music-studio/inventory']);
  assert.ok(spec.paths['/api/jinky/tasks/catalogue']);
  assert.ok(spec.paths['/api/jinky/tasks/jobs/{baseJobId}/compare/{candidateJobId}']);
  assert.ok(spec.paths['/api/gif-story/live/run-status']);
  assert.ok(spec.paths['/api/unified-audio-deck/projects/index']);
  assert.ok(spec.paths['/api/jinky/cua/audit']);
  clearSystemHubEvents();
});

test('Phase 24 Asset Library stats, sidecar annotations, and dependency scan preserve immutable records', async () => {
  const prevDir = process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
  const prevStreamDir = process.env.PANELFORGE_STREAM_INJECT_DIR;
  const prevDeckDir = process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR;
  const prevJinkyProjectsDir = process.env.JINKY_PROJECTS_DIR;
  const prevJinkyTaskDir = process.env.JINKY_TASK_HISTORY_DIR;
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-p24-assets-'));
  const tmpStreamDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-p24-stream-'));
  const tmpDeckDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-p24-deck-'));
  const tmpJinkyProjectsDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-p24-jinky-proj-'));
  const tmpJinkyTaskDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pf-p24-jinky-jobs-'));
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = tmpDir;
  process.env.PANELFORGE_STREAM_INJECT_DIR = tmpStreamDir;
  process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR = tmpDeckDir;
  process.env.JINKY_PROJECTS_DIR = tmpJinkyProjectsDir;
  process.env.JINKY_TASK_HISTORY_DIR = tmpJinkyTaskDir;

  // Minimal valid 1x1 PNG buffer
  const pngBytes = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf0000000501010200319758d90000000049454e44ae426082',
    'hex',
  );

  const app = express();
  app.use(express.json());
  const isLocalRequest = () => true;
  registerCreativeAssetServices(app, { isLocalRequest });
  registerPhase24SystemHubServices(app, { isLocalRequest });

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;

  try {
    const parent = await registerCreativeAssetBuffer(pngBytes, {
      name: 'Parent Frame',
      mediaFamily: 'image',
      origin: 'generated',
      source: { studio: 'image-studio', operation: 'generate' },
      licensing: { status: 'unverified' },
    });
    const child = await registerCreativeAssetBuffer(pngBytes, {
      name: 'Derived Cutout',
      mediaFamily: 'image',
      origin: 'generated',
      source: { studio: 'image-studio', operation: 'inpaint' },
      parent: { assetId: parent.assetId, version: parent.version },
      licensing: { status: 'unverified' },
    });

    const streamProjectsDir = path.join(tmpStreamDir, 'projects');
    await fs.promises.mkdir(streamProjectsDir, { recursive: true });
    await fs.promises.writeFile(
      path.join(streamProjectsDir, 'proj-match.json'),
      JSON.stringify({
        id: 'proj-match',
        name: 'Stream Overlay',
        layers: [{ assetRef: { assetId: parent.assetId, version: parent.version } }],
        audio: { bgmTrack: { assetId: parent.assetId, version: parent.version } },
      }),
      'utf8',
    );
    await fs.promises.writeFile(
      path.join(streamProjectsDir, 'proj-other-ver.json'),
      JSON.stringify({
        id: 'proj-other-ver',
        name: 'Different Version',
        layers: [{ assetRef: { assetId: parent.assetId, version: parent.version + 1 } }],
      }),
      'utf8',
    );

    await fs.promises.writeFile(
      path.join(tmpDeckDir, 'deck-match.json'),
      JSON.stringify({
        id: 'deck-match',
        name: 'Episode 1',
        timeline: { tracks: [{ clips: [{ asset: { assetId: parent.assetId, version: parent.version } }] }] },
        speakers: [{ referenceAssets: [{ assetId: parent.assetId, version: parent.version }] }],
      }),
      'utf8',
    );
    await fs.promises.writeFile(
      path.join(tmpDeckDir, 'deck-other-ver.json'),
      JSON.stringify({
        id: 'deck-other-ver',
        name: 'Episode 2',
        assets: [{ assetId: parent.assetId, version: parent.version + 1 }],
      }),
      'utf8',
    );
    await fs.promises.writeFile(
      path.join(tmpDeckDir, 'deck-script-mention.json'),
      JSON.stringify({
        id: 'deck-script-mention',
        name: 'Notes Only',
        scriptRows: [{ text: `Mentioning ${parent.assetId} inside dialogue must not trigger a dependency.` }],
      }),
      'utf8',
    );

    const jinkyMatchDir = path.join(tmpJinkyProjectsDir, 'jinky-match');
    const jinkyOtherVerDir = path.join(tmpJinkyProjectsDir, 'jinky-other-ver');
    const jinkyMentionDir = path.join(tmpJinkyProjectsDir, 'jinky-mention');
    await fs.promises.mkdir(jinkyMatchDir, { recursive: true });
    await fs.promises.mkdir(jinkyOtherVerDir, { recursive: true });
    await fs.promises.mkdir(jinkyMentionDir, { recursive: true });
    await fs.promises.writeFile(
      path.join(jinkyMatchDir, 'project.json'),
      JSON.stringify({
        schemaVersion: 1,
        id: 'jinky-match',
        name: 'Jinky Showcase',
        assets: [{ assetId: parent.assetId, version: parent.version }],
      }),
      'utf8',
    );
    await fs.promises.writeFile(
      path.join(jinkyOtherVerDir, 'project.json'),
      JSON.stringify({
        schemaVersion: 1,
        id: 'jinky-other-ver',
        name: 'Jinky Different Version',
        assets: [{ assetId: parent.assetId, version: parent.version + 1 }],
      }),
      'utf8',
    );
    await fs.promises.writeFile(
      path.join(jinkyMentionDir, 'project.json'),
      JSON.stringify({
        schemaVersion: 1,
        id: 'jinky-mention',
        name: 'Jinky Brief Mention Only',
        originalBrief: `Plain mention of ${parent.assetId} without asset pin.`,
        assets: [],
      }),
      'utf8',
    );

    await fs.promises.writeFile(
      path.join(tmpJinkyTaskDir, 'job-match.json'),
      JSON.stringify({
        id: 'job-match',
        summary: 'Render styled frame',
        status: 'completed',
        nodeOutputs: {
          'node-b': { assets: [{ assetId: parent.assetId, version: parent.version }] },
          'node-a': { assets: [{ assetId: parent.assetId, version: parent.version }] },
          'node-other': { assets: [{ assetId: parent.assetId, version: parent.version + 1 }] },
        },
      }),
      'utf8',
    );
    await fs.promises.writeFile(
      path.join(tmpJinkyTaskDir, 'job-other-ver.json'),
      JSON.stringify({
        id: 'job-other-ver',
        summary: 'Different version job',
        status: 'completed',
        nodeOutputs: {
          'node-a': { assets: [{ assetId: parent.assetId, version: parent.version + 1 }] },
        },
      }),
      'utf8',
    );

    const statsRes = await fetch(`${baseUrl}/api/creative-assets/stats`);
    assert.equal(statsRes.status, 200);
    const stats = (await statsRes.json()) as { totalAssets: number; byMediaFamily: Record<string, number> };
    assert.equal(stats.totalAssets, 2);
    assert.equal(stats.byMediaFamily.image, 2);

    const annRes = await fetch(`${baseUrl}/api/creative-assets/${parent.assetId}/${parent.version}/annotation`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ favorite: true, tags: ['Hero', 'hero', '  Cyberpunk  '], notes: 'Keep untouched' }),
    });
    assert.equal(annRes.status, 200);
    const annBody = (await annRes.json()) as { annotation: { favorite: boolean; tags: string[]; notes: string } };
    assert.equal(annBody.annotation.favorite, true);
    assert.deepEqual(annBody.annotation.tags, ['hero', 'cyberpunk']);
    assert.equal(annBody.annotation.notes, 'Keep untouched');

    const depsRes = await fetch(`${baseUrl}/api/creative-assets/${parent.assetId}/${parent.version}/dependencies`);
    assert.equal(depsRes.status, 200);
    const depsText = await depsRes.text();
    assert.ok(!depsText.includes(tmpJinkyProjectsDir), 'must not leak JINKY_PROJECTS_DIR path');
    assert.ok(!depsText.includes(tmpJinkyTaskDir), 'must not leak JINKY_TASK_HISTORY_DIR path');
    assert.ok(!depsText.includes('storagePath'), 'must not leak storagePath');
    const deps = JSON.parse(depsText) as {
      totalReferences: number;
      derivedAssets: Array<{ assetId: string }>;
      audioDeckProjects: Array<{ projectId: string; title: string; roles: string[] }>;
      streamInjectProjects: Array<{ projectId: string; name: string; roles: string[] }>;
      jinkyProjects: Array<{ projectId: string; name: string; roles: string[] }>;
      jinkyTaskJobs: Array<{ jobId: string; summary: string; status: string; nodeIds: string[] }>;
    };
    assert.equal(deps.totalReferences, 5);
    assert.equal(deps.derivedAssets[0].assetId, child.assetId);
    assert.equal(deps.audioDeckProjects.length, 1);
    assert.equal(deps.audioDeckProjects[0].projectId, 'deck-match');
    assert.deepEqual(deps.audioDeckProjects[0].roles, ['timeline', 'speaker-reference']);
    assert.equal(deps.streamInjectProjects.length, 1);
    assert.equal(deps.streamInjectProjects[0].projectId, 'proj-match');
    assert.deepEqual(deps.streamInjectProjects[0].roles, ['layer', 'bgm-audio']);
    assert.equal(deps.jinkyProjects.length, 1);
    assert.equal(deps.jinkyProjects[0].projectId, 'jinky-match');
    assert.deepEqual(deps.jinkyProjects[0].roles, ['project-asset']);
    assert.equal(deps.jinkyTaskJobs.length, 1);
    assert.equal(deps.jinkyTaskJobs[0].jobId, 'job-match');
    assert.equal(deps.jinkyTaskJobs[0].status, 'completed');
    assert.deepEqual(deps.jinkyTaskJobs[0].nodeIds, ['node-a', 'node-b']);

    const metricsRes = await fetch(`${baseUrl}/api/metrics`);
    assert.equal(metricsRes.status, 200);
    assert.match(await metricsRes.text(), /panelforge_creative_assets_total 2/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (prevDir === undefined) delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
    else process.env.PANELFORGE_CREATIVE_ASSETS_DIR = prevDir;
    if (prevStreamDir === undefined) delete process.env.PANELFORGE_STREAM_INJECT_DIR;
    else process.env.PANELFORGE_STREAM_INJECT_DIR = prevStreamDir;
    if (prevDeckDir === undefined) delete process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR;
    else process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR = prevDeckDir;
    if (prevJinkyProjectsDir === undefined) delete process.env.JINKY_PROJECTS_DIR;
    else process.env.JINKY_PROJECTS_DIR = prevJinkyProjectsDir;
    if (prevJinkyTaskDir === undefined) delete process.env.JINKY_TASK_HISTORY_DIR;
    else process.env.JINKY_TASK_HISTORY_DIR = prevJinkyTaskDir;
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
    await fs.promises.rm(tmpStreamDir, { recursive: true, force: true });
    await fs.promises.rm(tmpDeckDir, { recursive: true, force: true });
    await fs.promises.rm(tmpJinkyProjectsDir, { recursive: true, force: true });
    await fs.promises.rm(tmpJinkyTaskDir, { recursive: true, force: true });
  }
});

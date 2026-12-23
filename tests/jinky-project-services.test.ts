import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getJinkyProjectAssetsRoot, getJinkyProjectDirectory, getJinkyProjectWorkspaceRoot, importJinkyProjectAsset, registerJinkyProjectServices } from '../server/services/jinky-project-services.ts';
import { replaceWorkspaceText, quarantineWorkspaceText, listWorkspaceQuarantine, restoreWorkspaceQuarantinedText } from '../server/services/jinky-workspace-tools.ts';
import crypto from 'node:crypto';
import { registerJinkyProjectArchiveServices } from '../server/services/jinky-project-archive-services.ts';
import { registerCreativeAssetFile, registerCreativeAssetServices, resolveCreativeAssetFile } from '../server/services/creative-asset-services.ts';

let root = '';
let server: ReturnType<ReturnType<typeof express>['listen']> | undefined;
let baseUrl = '';
let projectId = '';
let sessionId = '';
let sharedAssetRef: { assetId: string; version: number } | null = null;

async function json<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Unexpected API response: ' + response.status);
  return payload;
}

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-projects-test-'));
  process.env.JINKY_PROJECTS_DIR = path.join(root, 'projects');
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = path.join(root, 'creative-assets');
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  registerJinkyProjectServices(app, { isLocalRequest: () => true });
  registerJinkyProjectArchiveServices(app, { isLocalRequest: () => true });
  registerCreativeAssetServices(app, { isLocalRequest: () => true });
  server = await new Promise<ReturnType<typeof app.listen>>(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  baseUrl = 'http://127.0.0.1:' + address.port;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
  await fs.rm(root, { recursive: true, force: true });
  delete process.env.JINKY_PROJECTS_DIR;
  delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
});

test('Jinky projects are isolated, saveable and resumable through history checkpoints', async t => {
  const created = await json<{ project: { id: string; name: string; schemaVersion: number; [key: string]: unknown } }>(
    await fetch(baseUrl + '/api/jinky/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Website redesign', originalBrief: 'Build an original responsive site.' }),
    }),
  );
  projectId = created.project.id;
  assert.equal(created.project.schemaVersion, 1);
  assert.equal(created.project.name, 'Website redesign');
  const projectWorkspace = await getJinkyProjectWorkspaceRoot(projectId);
  assert.equal(projectWorkspace, await fs.realpath(path.join(root, 'projects', projectId, 'workspace')));
  await assert.rejects(() => getJinkyProjectWorkspaceRoot('../outside'), /Invalid project identifier/i);

  await t.test('imports project assets into the shared exact-version registry with unverified rights', async () => {
    const assetRoot = await getJinkyProjectAssetsRoot(projectId);
    assert.equal(assetRoot, await fs.realpath(path.join(root, 'projects', projectId, 'assets')));
    const uploaded = await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/assets/import?filename=brand-notes.md', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: Buffer.from('# Brand notes\nUse the supplied local palette.'),
    });
    const imported = await json<{ asset: { assetId: string; version: number; mediaFamily: string; source: { studio: string; projectId?: string }; licensing?: { status: string } } }>(uploaded);
    assert.equal(imported.asset.mediaFamily, 'text');
    assert.equal(imported.asset.source.studio, 'jinky');
    assert.equal(imported.asset.source.projectId, projectId);
    assert.equal(imported.asset.licensing?.status, 'unverified');
    const resolved = await resolveCreativeAssetFile(imported.asset.assetId, imported.asset.version);
    assert.equal(await fs.readFile(resolved.filePath, 'utf8'), '# Brand notes\nUse the supplied local palette.');
    const project = await json<{ project: { assets: Array<{ assetId: string; version: number }> } }>(await fetch(baseUrl + '/api/jinky/projects/' + projectId));
    assert.ok(project.project.assets.some(ref => ref.assetId === imported.asset.assetId && ref.version === imported.asset.version));
    const registry = await json<{ assets: Array<{ assetId: string; source: { projectId?: string } }> }>(
      await fetch(baseUrl + '/api/creative-assets?projectId=' + encodeURIComponent(projectId)),
    );
    assert.ok(registry.assets.some(asset => asset.assetId === imported.asset.assetId && asset.source.projectId === projectId));

    const sharedRoot = path.join(root, 'shared-audio');
    await fs.mkdir(sharedRoot, { recursive: true });
    const sharedPath = path.join(sharedRoot, 'generated-music.wav');
    await fs.writeFile(sharedPath, Buffer.from('RIFF0000WAVEfmt '));
    const sharedAsset = await registerCreativeAssetFile(sharedPath, sharedRoot, {
      name: 'Generated music bed',
      originalFileName: 'generated-music.wav',
      mediaFamily: 'music',
      origin: 'generated',
      source: { studio: 'music-studio', operation: 'music-generation' },
      licensing: { status: 'reviewed', warning: 'Test-only reviewed asset.' },
    });
    const linked = await json<{ asset: { assetId: string; version: number }; project: { assets: Array<{ assetId: string; version: number }> } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/assets/reference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: sharedAsset.assetId, version: sharedAsset.version }),
      }),
    );
    assert.ok(linked.project.assets.some(ref => ref.assetId === sharedAsset.assetId && ref.version === sharedAsset.version));
    const projectAssets = await json<{ assets: Array<{ assetId: string; source: { studio: string } }> }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/assets'),
    );
    assert.ok(projectAssets.assets.some(asset => asset.assetId === sharedAsset.assetId && asset.source.studio === 'music-studio'));
    sharedAssetRef = { assetId: sharedAsset.assetId, version: sharedAsset.version };
    assert.equal(await fs.readFile(sharedPath, 'utf8'), 'RIFF0000WAVEfmt ');
    await assert.rejects(() => importJinkyProjectAsset(projectId, 'not-an-image.png', Buffer.from('not a png')), /do not match/i);
    await assert.rejects(() => importJinkyProjectAsset(projectId, 'program.exe', Buffer.from('MZ')), /Unsupported asset format/i);
  });

  const createdSession = await json<{ session: { id: string; projectId: string } }>(
    await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Initial planning' }),
    }),
  );
  sessionId = createdSession.session.id;
  assert.equal(createdSession.session.projectId, projectId);
  const sessions = await json<{ sessions: Array<{ id: string }> }>(await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/sessions'));
  assert.ok(sessions.sessions.some(session => session.id === sessionId));

  await t.test('stores exact prompts and decisions in the selected project session', async () => {
    const event = await json<{ event: { type: string; data: { prompt: string; decision: string } } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/history/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          type: 'user.prompt',
          data: { prompt: 'Use the local images in /brand-assets and do not copy the source logo.', decision: 'Original logo only.' },
        }),
      }),
    );
    assert.equal(event.event.data.prompt, 'Use the local images in /brand-assets and do not copy the source logo.');
    const history = await json<{ events: Array<{ type: string; data: { prompt: string } }> }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/history?sessionId=' + sessionId),
    );
    assert.equal(history.events.length, 1);
    assert.equal(history.events[0].type, 'user.prompt');
    assert.equal(history.events[0].data.prompt, event.event.data.prompt);
  });

  await t.test('saves project metadata and creates a resumable checkpoint', async () => {
    const saved = await json<{ project: { summary: string; nextAction: string; dirty: boolean } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: { summary: 'Reference site reviewed; original layout planned.', nextAction: 'Build the responsive shell.', dirty: true } }),
      }),
    );
    assert.equal(saved.project.dirty, true);
    const checkpoint = await json<{ checkpoint: { id: string; summary: string; nextAction: string; state: { referenceUrl: string } } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/checkpoints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          summary: 'Reference site reviewed; original layout planned.',
          nextAction: 'Build the responsive shell.',
          completed: ['Recorded design reference and user constraints.'],
          pending: ['Implement responsive layout.', 'Validate keyboard navigation.'],
          state: { referenceUrl: 'https://example.com', sourceRights: 'reference-only' },
        }),
      }),
    );
    assert.equal(checkpoint.checkpoint.state.referenceUrl, 'https://example.com');
    const latest = await json<{ checkpoint: { id: string; nextAction: string } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/checkpoints/latest'),
    );
    assert.equal(latest.checkpoint.id, checkpoint.checkpoint.id);
    assert.equal(latest.checkpoint.nextAction, 'Build the responsive shell.');
    const reopened = await json<{ project: { summary: string; dirty: boolean; lastCheckpointId: string } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId),
    );
    assert.equal(reopened.project.dirty, false);
    assert.equal(reopened.project.summary, checkpoint.checkpoint.summary);
    assert.equal(reopened.project.lastCheckpointId, checkpoint.checkpoint.id);
  });

  await t.test('exports and restores a complete project backup without overwriting the original', async () => {
    const workspace = path.join(root, 'projects', projectId, 'workspace');
    await fs.mkdir(path.join(workspace, 'empty-folder-to-preserve'));
    await fs.writeFile(path.join(workspace, 'index.html'), '<h1>Backup project</h1>');
    await fs.writeFile(path.join(workspace, '.env'), 'PRIVATE_TOKEN=do-not-export');
    await fs.writeFile(path.join(workspace, 'recoverable.txt'), 'quarantine survives portable backup');
    const quarantined = await quarantineWorkspaceText(
      projectId, 'recoverable.txt',
      crypto.createHash('sha256').update('quarantine survives portable backup').digest('hex'),
    );
    const versionedEdit = await replaceWorkspaceText(
      projectId, 'index.html', '<h1>Edited after backup</h1>',
      crypto.createHash('sha256').update('<h1>Backup project</h1>').digest('hex'),
    );
    const exported = await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/export');
    assert.equal(exported.status, 200);
    assert.match(exported.headers.get('content-type') || '', /application\/zip/i);
    const archive = Buffer.from(await exported.arrayBuffer());
    assert.ok(archive.length > 100);
    const restored = await json<{
      project: { id: string; name: string; status: string; lastCheckpointId: string | null; assets: Array<{ assetId: string; version: number }> };
      importedAssetCount: number;
      restoredSessionCount: number;
      restoredCheckpointCount: number;
    }>(await fetch(baseUrl + '/api/jinky/projects/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/zip' },
      body: archive,
    }));
    assert.notEqual(restored.project.id, projectId);
    assert.match(restored.project.name, /Website redesign \(Restored\)/);
    assert.equal(restored.project.status, 'paused');
    assert.equal(restored.importedAssetCount, 2);
    assert.equal(restored.restoredSessionCount, 1);
    assert.equal(restored.restoredCheckpointCount, 1);
    assert.equal(restored.project.assets.length, 2);
    const restoredWorkspace = await getJinkyProjectWorkspaceRoot(restored.project.id);
    assert.equal((await fs.stat(path.join(restoredWorkspace, 'empty-folder-to-preserve'))).isDirectory(), true);
    assert.equal(await fs.readFile(path.join(restoredWorkspace, 'index.html'), 'utf8'), '<h1>Edited after backup</h1>');
    const restoredProjectDirectory = await getJinkyProjectDirectory(restored.project.id);
    const restoredQuarantine = await listWorkspaceQuarantine(restored.project.id);
    assert.equal(restoredQuarantine.records.length, 1);
    assert.equal(restoredQuarantine.records[0].id, quarantined.id);
    const quarantineRecord = JSON.parse(await fs.readFile(path.join(restoredProjectDirectory, 'history', 'workspace-quarantine', quarantined.id + '.json'), 'utf8'));
    assert.equal(quarantineRecord.projectId, restored.project.id);
    await restoreWorkspaceQuarantinedText(restored.project.id, quarantined.id);
    assert.equal(await fs.readFile(path.join(restoredWorkspace, 'recoverable.txt'), 'utf8'), 'quarantine survives portable backup');
    const restoredVersion = JSON.parse(await fs.readFile(path.join(restoredProjectDirectory, versionedEdit.backupPath), 'utf8'));
    assert.equal(restoredVersion.projectId, restored.project.id);
    assert.equal(restoredVersion.originalPath, 'index.html');
    assert.equal(restoredVersion.content, '<h1>Backup project</h1>');
    await assert.rejects(() => fs.access(path.join(restoredWorkspace, '.env')));
    const restoredHistory = await json<{ events: Array<{ type: string; data: { prompt: string } }> }>(
      await fetch(baseUrl + '/api/jinky/projects/' + restored.project.id + '/history?sessionId=' + sessionId),
    );
    assert.equal(restoredHistory.events[0].data.prompt, 'Use the local images in /brand-assets and do not copy the source logo.');
    const restoredCheckpoint = await json<{ checkpoint: { projectId: string; nextAction: string } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + restored.project.id + '/checkpoints/latest'),
    );
    assert.equal(restoredCheckpoint.checkpoint.projectId, restored.project.id);
    assert.equal(restoredCheckpoint.checkpoint.nextAction, 'Build the responsive shell.');
    const restoredAssets = await json<{ assets: Array<{ source: { studio: string; projectId?: string }; licensing?: { status: string } }> }>(
      await fetch(baseUrl + '/api/jinky/projects/' + restored.project.id + '/assets'),
    );
    assert.ok(restoredAssets.assets.some(asset => asset.source.studio === 'music-studio' && asset.source.projectId === restored.project.id));
    assert.ok(restoredAssets.assets.some(asset => asset.source.studio === 'jinky' && asset.source.projectId === restored.project.id));
    assert.ok(restored.project.lastCheckpointId);
    assert.ok(sharedAssetRef);
    const unlinked = await json<{ sharedAssetPreserved: boolean; sourceFilePreserved: boolean }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/assets/' + sharedAssetRef.assetId + '/' + sharedAssetRef.version, { method: 'DELETE' }),
    );
    assert.equal(unlinked.sharedAssetPreserved, true);
    assert.equal(unlinked.sourceFilePreserved, true);
    assert.equal(await fs.readFile(path.join(root, 'shared-audio', 'generated-music.wav'), 'utf8'), 'RIFF0000WAVEfmt ');
    const invalid = await fetch(baseUrl + '/api/jinky/projects/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/zip' },
      body: Buffer.from('not a project archive'),
    });
    assert.equal(invalid.status, 400);
  });

  await t.test('deleting a history session preserves project files and assets', async () => {
    const workspace = path.join(root, 'projects', projectId, 'workspace');
    const assets = path.join(root, 'projects', projectId, 'assets');
    await fs.writeFile(path.join(workspace, 'index.html'), '<h1>Project file</h1>');
    await fs.writeFile(path.join(assets, 'hero.png'), Buffer.from([1, 2, 3]));
    const deleted = await json<{ ok: boolean; projectFilesPreserved: boolean; projectAssetsPreserved: boolean }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/sessions/' + sessionId, { method: 'DELETE' }),
    );
    assert.equal(deleted.ok, true);
    assert.equal(deleted.projectFilesPreserved, true);
    assert.equal(deleted.projectAssetsPreserved, true);
    assert.equal(await fs.readFile(path.join(workspace, 'index.html'), 'utf8'), '<h1>Project file</h1>');
    assert.deepEqual(await fs.readFile(path.join(assets, 'hero.png')), Buffer.from([1, 2, 3]));
    const historyResponse = await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/history?sessionId=' + sessionId);
    assert.equal(historyResponse.status, 404);
  });

  await t.test('lists saved projects and rejects invalid identifiers', async () => {
    const list = await json<{ projects: Array<{ id: string }> }>(await fetch(baseUrl + '/api/jinky/projects'));
    assert.ok(list.projects.some(project => project.id === projectId));
    const invalid = await fetch(baseUrl + '/api/jinky/projects/not-a-project-id');
    assert.equal(invalid.status, 400);
    const existingCheckpoint = await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/checkpoints/latest');
    assert.equal(existingCheckpoint.status, 200);
  });
});

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { registerUnifiedAudioDeckServices } from '../unified-audio-deck-services.ts';
import { registerAudioDeckExportServices } from '../audiodeck-export-services.ts';

let root = '';
let server: ReturnType<ReturnType<typeof express>['listen']> | undefined;
let baseUrl = '';
let projectId = '';

async function json<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Unexpected API response: ' + response.status);
  return payload;
}

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-audiodeck-test-'));
  process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR = path.join(root, 'projects');
  process.env.UNIFIED_AUDIO_DECK_OUTPUT_DIR = path.join(root, 'outputs');
  process.env.UNIFIED_AUDIO_DECK_WORK_DIR = path.join(root, 'work');
  process.env.UNIFIED_AUDIO_DECK_EXPORT_DIR = path.join(root, 'exports');
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = path.join(root, 'assets');
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  const local = () => true;
  registerUnifiedAudioDeckServices(app, { isLocalRequest: local });
  registerAudioDeckExportServices(app, { isLocalRequest: local });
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
  for (const key of ['UNIFIED_AUDIO_DECK_PROJECTS_DIR','UNIFIED_AUDIO_DECK_OUTPUT_DIR','UNIFIED_AUDIO_DECK_WORK_DIR','UNIFIED_AUDIO_DECK_EXPORT_DIR','PANELFORGE_CREATIVE_ASSETS_DIR']) delete process.env[key];
});

test('AudioDeck project validation and portable project bundle round-trip', async t => {
  const created = await json<{ project: { id: string; schemaVersion: number; [key: string]: any } }>(
    await fetch(baseUrl + '/api/unified-audio-deck/projects', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'API test project', productionType: 'audiobook' }),
    }),
  );
  projectId = created.project.id;
  assert.equal(created.project.schemaVersion, 1);

  const sceneId = crypto.randomUUID();
  const rowId = crypto.randomUUID();
  const speakerId = crypto.randomUUID();
  const validProject = {
    ...created.project,
    scenes: [{ id: sceneId, title: 'Chapter One', order: 0 }],
    scriptRows: [{ id: rowId, sceneId, order: 0, text: 'Hello PanelForge.', speakerId, status: 'ready', pronunciationOverrides: { PanelForge: 'Panel Forge' } }],
    speakers: [{ id: speakerId, name: 'Narrator', referenceAssets: [] }],
    timeline: { tracks: [] },
  };

  await t.test('rejects a script row whose scene reference is missing', async () => {
    const invalid = { ...validProject, scriptRows: [{ ...validProject.scriptRows[0], sceneId: crypto.randomUUID() }] };
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: invalid }),
    });
    assert.equal(response.status, 400);
    const payload = await response.json() as { error?: string };
    assert.match(payload.error || '', /scene that no longer exists/i);
  });

  await t.test('saves and reopens a valid script and speaker structure', async () => {
    const saved = await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: validProject }),
    }));
    assert.equal(saved.project.scriptRows.length, 1);
    assert.equal(saved.project.speakers[0].name, 'Narrator');
    const reopened = await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId));
    assert.equal(reopened.project.scriptRows[0].text, 'Hello PanelForge.');
    assert.equal(reopened.project.scriptRows[0].pronunciationOverrides.PanelForge, 'Panel Forge');
  });

  await t.test('exports and imports an editable portable project bundle', async () => {
    const queued = await json<{ job: { id: string; state: string } }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/export', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'project-bundle' }),
    }));
    let job: { id: string; state: string; error?: string } = queued.job;
    for (let attempt = 0; attempt < 100 && (job.state === 'queued' || job.state === 'running'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const status = await json<{ job: typeof job }>(await fetch(baseUrl + '/api/unified-audio-deck/exports/' + job.id));
      job = status.job;
    }
    assert.equal(job.state, 'completed', job.error || 'Project bundle export did not complete.');
    const download = await fetch(baseUrl + '/api/unified-audio-deck/exports/' + job.id + '/download');
    assert.equal(download.status, 200);
    const bundle = Buffer.from(await download.arrayBuffer());
    assert.ok(bundle.length > 100);
    const imported = await json<{ project: { id: string; name: string; scriptRows: Array<{ text: string }> }; importedAssetCount: number }>(
      await fetch(baseUrl + '/api/unified-audio-deck/import-bundle', {
        method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: bundle,
      }),
    );
    assert.notEqual(imported.project.id, projectId);
    assert.equal(imported.project.name, 'API test project (Imported)');
    assert.equal(imported.project.scriptRows[0].text, 'Hello PanelForge.');
    assert.equal(imported.importedAssetCount, 0);
  });
});

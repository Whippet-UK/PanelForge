import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer, type Server } from 'node:http';
import { registerUnifiedAudioDeckServices } from '../server/services/unified-audio-deck-services.ts';
import { registerCreativeAssetServices } from '../server/services/creative-asset-services.ts';
import { registerAudioDeckExportServices } from '../server/services/audiodeck-export-services.ts';
import { registerAudioDeckEngineServices } from '../server/services/audiodeck-engine-services.ts';

let root = '';
let server: ReturnType<ReturnType<typeof express>['listen']> | undefined;
let sidecarServer: Server | undefined;
let baseUrl = '';
let projectId = '';
const synthesizedTexts: string[] = [];

function makeTestWav(): Buffer {
  const channels = 1; const rate = 24000; const bits = 16; const data = Buffer.alloc(rate * channels * bits / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22); header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * channels * bits / 8, 28); header.writeUInt16LE(channels * bits / 8, 32);
  header.writeUInt16LE(bits, 34); header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

async function json<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Unexpected API response: ' + response.status);
  return payload;
}

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-audiodeck-test-'));
  sidecarServer = createServer((request, response) => {
    if (request.url === '/health') { response.writeHead(200, { 'Content-Type': 'application/json' }); response.end(JSON.stringify({ ttsReady: true, availableVoices: ['bf_emma'], lang: 'en-gb' })); return; }
    if (request.url === '/tts' && request.method === 'POST') { let body = ''; request.on('data', chunk => { body += String(chunk); }); request.on('end', () => { try { const payload = JSON.parse(body) as { text?: string }; synthesizedTexts.push(payload.text || ''); response.writeHead(200, { 'Content-Type': 'audio/wav' }); response.end(makeTestWav()); } catch { response.writeHead(400).end(); } }); return; }
    response.writeHead(404).end();
  });
  await new Promise<void>(resolve => sidecarServer!.listen(0, '127.0.0.1', resolve));
  const sidecarAddress = sidecarServer.address();
  if (!sidecarAddress || typeof sidecarAddress === 'string') throw new Error('Mock voice sidecar did not bind to a TCP port.');
  process.env.AUDIODECK_KOKORO_SIDECAR_URL = 'http://127.0.0.1:' + sidecarAddress.port;
  process.env.UNIFIED_AUDIO_DECK_PROJECTS_DIR = path.join(root, 'projects');
  process.env.UNIFIED_AUDIO_DECK_OUTPUT_DIR = path.join(root, 'outputs');
  process.env.UNIFIED_AUDIO_DECK_WORK_DIR = path.join(root, 'work');
  process.env.UNIFIED_AUDIO_DECK_EXPORT_DIR = path.join(root, 'exports');
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = path.join(root, 'assets');
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  const local = () => true;
  registerCreativeAssetServices(app, { isLocalRequest: local });
  registerUnifiedAudioDeckServices(app, { isLocalRequest: local });
  registerAudioDeckExportServices(app, { isLocalRequest: local });
  registerAudioDeckEngineServices(app, { isLocalRequest: local });
  server = await new Promise<ReturnType<typeof app.listen>>(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  baseUrl = 'http://127.0.0.1:' + address.port;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
  if (sidecarServer) await new Promise<void>((resolve, reject) => sidecarServer!.close(error => error ? reject(error) : resolve()));
  await fs.rm(root, { recursive: true, force: true });
  for (const key of ['UNIFIED_AUDIO_DECK_PROJECTS_DIR','UNIFIED_AUDIO_DECK_OUTPUT_DIR','UNIFIED_AUDIO_DECK_WORK_DIR','UNIFIED_AUDIO_DECK_EXPORT_DIR','PANELFORGE_CREATIVE_ASSETS_DIR','AUDIODECK_KOKORO_SIDECAR_URL']) delete process.env[key];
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

  await t.test('adds one bounded scene through the locked local scene endpoint', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/scenes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Opening scene', notes: 'Establish the setting.' }),
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json() as { scene: { id: string; title: string; order: number; notes?: string }; projectUpdatedAt: string };
    assert.match(payload.scene.id, /^[0-9a-f-]{36}$/i);
    assert.equal(payload.scene.title, 'Opening scene');
    assert.equal(payload.scene.order, 0);
    assert.equal(payload.scene.notes, 'Establish the setting.');
    assert.ok(Number.isFinite(Date.parse(payload.projectUpdatedAt)));
    const reopened = await json<{ project: { scenes: Array<{ id: string; title: string; order: number }> } }>(
      await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId),
    );
    assert.deepEqual(reopened.project.scenes, [{ ...payload.scene }]);
  });

  await t.test('adds a bounded draft script row to an exact existing scene without returning script text', async () => {
    const scene = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/scenes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Script row scene' }),
    });
    const scenePayload = await scene.json() as { scene: { id: string } };
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows';
    const text = 'First line.\nSecond line.';
    const response = await fetch(route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sceneId: scenePayload.scene.id, text }),
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json() as { scriptRow: { id: string; sceneId: string; order: number; status: string }; projectUpdatedAt: string };
    assert.equal(payload.scriptRow.sceneId, scenePayload.scene.id);
    assert.equal(payload.scriptRow.order, 0);
    assert.equal(payload.scriptRow.status, 'draft');
    assert.ok(Number.isFinite(Date.parse(payload.projectUpdatedAt)));
    assert.equal(JSON.stringify(payload).includes(text), false);
    const reopened = await json<{ project: { scriptRows: Array<{ id: string; sceneId: string; order: number; text: string; status: string }> } }>(
      await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId),
    );
    assert.deepEqual(reopened.project.scriptRows.map(row => ({ id: row.id, sceneId: row.sceneId, order: row.order, text: row.text, status: row.status })),
      [{ id: payload.scriptRow.id, sceneId: scenePayload.scene.id, order: 0, text, status: 'draft' }]);
  });

  await t.test('rejects unknown scenes, speakers and extra script-row fields', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows';
    const missingScene = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: '55555555-5555-4555-8555-555555555555', text: 'Line' }) });
    assert.equal(missingScene.status, 404);
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: '22222222-2222-4222-8222-222222222222', text: 'Line', arbitrary: true }) });
    assert.equal(extra.status, 400);
    const blank = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sceneId: '22222222-2222-4222-8222-222222222222', text: '  ' }) });
    assert.equal(blank.status, 400);
  });

  await t.test('creates a metadata-only speaker profile without voice samples or synthesis', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/speakers';
    const response = await fetch(route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '  Narrator  ', language: ' en-GB ', accent: ' Warm, measured delivery ' }),
    });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const payload = await response.json() as { speaker: { id: string; name: string; language?: string; accent?: string }; projectUpdatedAt: string };
    assert.match(payload.speaker.id, /^[0-9a-f-]{36}$/i);
    assert.equal(payload.speaker.name, 'Narrator');
    assert.equal(payload.speaker.language, 'en-GB');
    assert.equal(payload.speaker.accent, 'Warm, measured delivery');
    assert.equal('voiceProfileId' in payload.speaker, false);
    assert.equal('referenceAssets' in payload.speaker, false);
    assert.equal('referenceConsent' in payload.speaker, false);
    assert.ok(Number.isFinite(Date.parse(payload.projectUpdatedAt)));
    const reopened = await json<{ project: { speakers: Array<{ id: string; name: string; language?: string; accent?: string; voiceProfileId?: string; referenceAssets?: unknown[] }> } }>(
      await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId),
    );
    assert.deepEqual(reopened.project.speakers, [payload.speaker]);
  });

  await t.test('rejects unknown speaker fields and invalid metadata', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/speakers';
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Narrator', voiceProfileId: 'voice-a' }) });
    assert.equal(extra.status, 400);
    const blank = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: ' ' }) });
    assert.equal(blank.status, 400);
    const longName = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'N'.repeat(121) }) });
    assert.equal(longName.status, 400);
    const blankAccent = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Narrator', accent: '  ' }) });
    assert.equal(blankAccent.status, 400);
  });

  await t.test('rejects unsupported scene fields, invalid titles and oversized notes', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/scenes';
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Next', project: {} }) });
    assert.equal(extra.status, 400);
    const blank = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: '  ' }) });
    assert.equal(blank.status, 400);
    const longNotes = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Next', notes: 'x'.repeat(1001) }) });
    assert.equal(longNotes.status, 400);
    const missing = await fetch(baseUrl + '/api/unified-audio-deck/projects/11111111-1111-4111-8111-111111111111/scenes', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Next' }),
    });
    assert.equal(missing.status, 404);
  });

  const sceneId = crypto.randomUUID();
  const rowId = crypto.randomUUID();
  const speakerId = crypto.randomUUID();
  const validProject = {
    ...created.project,
    scenes: [{ id: sceneId, title: 'Chapter One', order: 0 }],
    scriptRows: [{ id: rowId, sceneId, order: 0, text: 'Hello PanelForge.', speakerId, status: 'draft', pronunciationOverrides: { PanelForge: 'Panel Forge' } }],
    speakers: [{ id: speakerId, name: 'Narrator', voiceProfileId: 'bf_emma', language: 'en-GB', accent: 'Warm', referenceAssets: [] }],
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

  await t.test('rejects invalid timeline ranges and missing exact asset versions', async () => {
    const badRange = { ...validProject, timeline: { tracks: [{ id: crypto.randomUUID(), name: 'Narration', role: 'narration', clips: [{ id: crypto.randomUUID(), asset: { assetId: crypto.randomUUID(), version: 1 }, startMs: -1 }] }] } };
    const rangeResponse = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: badRange }),
    });
    assert.equal(rangeResponse.status, 400);
    assert.match(((await rangeResponse.json()) as { error?: string }).error || '', /positions must be non-negative/i);

    const missingAsset = { ...validProject, timeline: { tracks: [{ id: crypto.randomUUID(), name: 'Narration', role: 'narration', clips: [{ id: crypto.randomUUID(), asset: { assetId: crypto.randomUUID(), version: 1 }, startMs: 0 }] }] } };
    const assetResponse = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: missingAsset }),
    });
    assert.equal(assetResponse.status, 409);
    assert.match(((await assetResponse.json()) as { error?: string }).error || '', /was not found/i);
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

  await t.test('marks one reviewed non-empty script row Ready without returning its text', async () => {
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/ready';
    const response = await fetch(route, { method: 'POST' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as { scriptRow: { id: string; sceneId: string; order: number; status: string }; projectUpdatedAt: string };
    assert.deepEqual(payload.scriptRow, { id: rowId, sceneId, order: 0, status: 'ready' });
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(Number.isFinite(Date.parse(payload.projectUpdatedAt)), true);
    const repeated = await fetch(route, { method: 'POST' });
    assert.equal(repeated.status, 200);
    const repeatedPayload = await repeated.json() as { projectUpdatedAt: string };
    assert.equal(repeatedPayload.projectUpdatedAt, payload.projectUpdatedAt);
    validProject.scriptRows[0].status = 'ready';
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'not accepted' }) });
    assert.equal(extra.status, 400);
  });

  await t.test('serves a paginated project outline without spoken text, voice IDs or private assets', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/outline?rowOffset=0&rowLimit=100');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as { outline: { id: string; counts: Record<string, number>; scriptRows: Array<Record<string, unknown>>; speakers: Array<Record<string, unknown>> } };
    assert.equal(payload.outline.id, projectId);
    assert.equal(payload.outline.counts.scenes, 1);
    assert.equal(payload.outline.counts.scriptRows, 1);
    assert.equal(payload.outline.counts.speakers, 1);
    assert.deepEqual(Object.keys(payload.outline.scriptRows[0]).sort(), ['id', 'order', 'sceneId', 'speakerId', 'status']);
    assert.deepEqual(Object.keys(payload.outline.speakers[0]).sort(), ['accent', 'id', 'language', 'name']);
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(raw.includes('bf_emma'), false);
    assert.equal(raw.includes('referenceAssets'), false);
    assert.equal(raw.includes('storage/'), false);
    const badLimit = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/outline?rowLimit=501');
    assert.equal(badLimit.status, 400);
  });

  await t.test('serves a privacy-bounded summary without script, speaker or asset details', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/summary');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as { summary: { id: string; name: string; counts: Record<string, number>; generationJobStates: Record<string, number> } };
    assert.equal(payload.summary.id, projectId);
    assert.equal(payload.summary.name, 'API test project');
    assert.equal(payload.summary.counts.scenes, 1);
    assert.equal(payload.summary.counts.scriptRows, 1);
    assert.equal(payload.summary.counts.speakers, 1);
    assert.equal(payload.summary.counts.generationJobs, 0);
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(raw.includes('Narrator'), false);
    assert.equal(raw.includes('pronunciationOverrides'), false);
  });

  await t.test('reports only bounded backup recovery metadata and blocks oversized backups', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/recovery');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as {
      backupAvailable: boolean; backupUpdatedAt?: string;
      backupProject?: { name: string; updatedAt: string; scenes: number; scriptRows: number };
      restoreAllowed: boolean; restoreBlockedReason?: string | null;
    };
    assert.equal(payload.backupAvailable, true);
    assert.ok(payload.backupUpdatedAt);
    assert.ok(payload.backupProject);
    assert.equal(payload.backupProject?.name, 'API test project');
    assert.equal(payload.restoreAllowed, true);
    for (const privateField of ['Hello PanelForge.', 'Narrator', 'pronunciationOverrides', 'generationJobs', 'outputAsset', 'timeline']) {
      assert.equal(raw.includes(privateField), false, 'recovery status must not include ' + privateField);
    }

    const backupPath = path.join(root, 'projects', projectId + '.json.bak');
    await fs.writeFile(backupPath, Buffer.alloc(8 * 1024 * 1024 + 1));
    const oversized = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/recovery');
    assert.equal(oversized.status, 200);
    const blocked = await oversized.json() as { backupAvailable: boolean; restoreAllowed: boolean; restoreBlockedReason?: string };
    assert.equal(blocked.backupAvailable, true);
    assert.equal(blocked.restoreAllowed, false);
    assert.match(blocked.restoreBlockedReason || '', /8 MiB/);
  });

  await t.test('serves a privacy-bounded AudioDeck project index', async () => {
    const response = await fetch(baseUrl + '/api/unified-audio-deck/projects/index');
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as {
      projects: Array<{ id: string; name: string; productionType: string; counts: Record<string, number> }>;
      unreadableProjectFiles: number; truncated: boolean;
    };
    const item = payload.projects.find(project => project.id === projectId);
    assert.ok(item);
    assert.equal(item.name, 'API test project');
    assert.equal(item.productionType, 'audiobook');
    assert.equal(item.counts.scenes, 1);
    assert.equal(item.counts.scriptRows, 1);
    assert.equal(item.counts.speakers, 1);
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(raw.includes('Narrator'), false);
    assert.equal(raw.includes('pronunciationOverrides'), false);
    assert.equal(raw.includes('generationInput'), false);
    assert.equal(raw.includes('outputAsset'), false);
  });


  await t.test('rejects invalid or missing job identifiers on the safe status route', async () => {
    const invalid = await fetch(baseUrl + '/api/unified-audio-deck/projects/not-a-uuid/jobs/' + crypto.randomUUID() + '/summary');
    assert.equal(invalid.status, 400);
    const missing = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + crypto.randomUUID() + '/summary');
    assert.equal(missing.status, 404);
  });

  await t.test('validates installed voices and generates a WAV take through the local adapter contract', async () => {
    const unavailableVoice = { ...validProject, speakers: [{ ...validProject.speakers[0], voiceProfileId: 'not-installed' }] };
    await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: unavailableVoice }),
    }));
    const rejected = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/generate', { method: 'POST' });
    assert.equal(rejected.status, 400);
    assert.match(((await rejected.json()) as { error?: string }).error || '', /not installed or available/i);

    await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: validProject }),
    }));
    const queued = await json<{ job: { id: string; state: string } }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/generate', { method: 'POST' }));
    let job: { id: string; state: string; outputAsset?: { assetId: string; version: number }; error?: string } = queued.job;
    for (let attempt = 0; attempt < 100 && (job.state === 'queued' || job.state === 'running' || job.state === 'preparing'); attempt++) {
      await new Promise(resolve => setTimeout(resolve, 50));
      const status = await json<{ job: typeof job }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + job.id));
      job = status.job;
    }
    assert.equal(job.state, 'completed', job.error || 'Speech generation did not complete.');
    const safeStatusResponse = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + job.id + '/summary');
    assert.equal(safeStatusResponse.status, 200);
    assert.equal(safeStatusResponse.headers.get('cache-control'), 'no-store');
    const safeStatusRaw = await safeStatusResponse.text();
    const safeStatus = JSON.parse(safeStatusRaw) as { jobStatus: { id: string; state: string; totalChunks: number; completedChunks: number } };
    assert.equal(safeStatus.jobStatus.id, job.id);
    assert.equal(safeStatus.jobStatus.state, 'completed');
    assert.equal(safeStatus.jobStatus.completedChunks, safeStatus.jobStatus.totalChunks);
    for (const privateField of ['Hello PanelForge.', 'Narrator', 'generationInput', 'speakerName', 'outputAsset', 'events', 'takeId', 'speakerId']) {
      assert.equal(safeStatusRaw.includes(privateField), false, 'safe job status must not include ' + privateField);
    }
    assert.ok(job.outputAsset);
    assert.equal(synthesizedTexts[0], 'Hello Panel Forge.');
    const audio = await fetch(baseUrl + '/api/creative-assets/' + job.outputAsset!.assetId + '/' + job.outputAsset!.version + '/content');
    assert.equal(audio.status, 200);
    assert.ok((await audio.arrayBuffer()).byteLength > 44);

    const timelineProject = {
      ...validProject,
      assets: [job.outputAsset!],
      timeline: { tracks: [{
        id: crypto.randomUUID(), name: 'Narration', role: 'narration',
        gainDb: 0, muted: false, solo: false, locked: false,
        clips: [{ id: crypto.randomUUID(), asset: job.outputAsset!, startMs: 0, sourceInMs: 0, sourceOutMs: 1000, gainDb: 0, fadeInMs: 100, fadeOutMs: 100 }],
      }] },
    };
    await json<{ project: typeof validProject }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: timelineProject }),
    }));
    const capabilities = await json<{ ffmpegAvailable: boolean; wav: boolean; mp3: boolean; flac: boolean; error?: string }>(await fetch(baseUrl + '/api/unified-audio-deck/export-capabilities'));
    assert.equal(capabilities.ffmpegAvailable, true, capabilities.error || 'FFmpeg should be installed in the CI runner.');
    assert.equal(capabilities.wav, true);

    const exportAndDownload = async (kind: 'master-wav' | 'master-mp3' | 'master-flac') => {
      const queuedExport = await json<{ job: { id: string; state: string } }>(await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/export', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind }),
      }));
      let exportJob: { id: string; state: string; error?: string } = queuedExport.job;
      for (let attempt = 0; attempt < 100 && (exportJob.state === 'queued' || exportJob.state === 'running'); attempt++) {
        await new Promise(resolve => setTimeout(resolve, 50));
        exportJob = (await json<{ job: typeof exportJob }>(await fetch(baseUrl + '/api/unified-audio-deck/exports/' + exportJob.id))).job;
      }
      assert.equal(exportJob.state, 'completed', exportJob.error || kind + ' export did not complete.');
      const response = await fetch(baseUrl + '/api/unified-audio-deck/exports/' + exportJob.id + '/download');
      assert.equal(response.status, 200);
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.ok(bytes.length > 44);
      return bytes;
    };
    const wavMaster = await exportAndDownload('master-wav');
    assert.equal(wavMaster.toString('ascii', 0, 4), 'RIFF');
    if (capabilities.mp3) assert.ok((await exportAndDownload('master-mp3')).length > 100);
    if (capabilities.flac) assert.equal((await exportAndDownload('master-flac')).toString('ascii', 0, 4), 'fLaC');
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
    const imported = await json<{ project: { id: string; name: string; scriptRows: Array<{ text: string }>; generationJobs: Array<{ outputAsset?: { assetId: string; version: number } }> }; importedAssetCount: number }>(
      await fetch(baseUrl + '/api/unified-audio-deck/import-bundle', {
        method: 'POST', headers: { 'Content-Type': 'application/zip' }, body: bundle,
      }),
    );
    assert.notEqual(imported.project.id, projectId);
    assert.equal(imported.project.name, 'API test project (Imported)');
    assert.equal(imported.project.scriptRows[0].text, 'Hello PanelForge.');
    assert.equal(imported.importedAssetCount, 1);
    assert.ok(imported.project.generationJobs[0].outputAsset);
  });

  await t.test('cancels a queued or running generation job without returning text or changing terminal jobs', async () => {
    const longProject = {
      ...validProject,
      scriptRows: validProject.scriptRows.map(row => ({ ...row, text: Array.from({ length: 500 }, () => 'Hello PanelForge.').join(' ') })),
    };
    const saved = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: longProject }),
    });
    assert.equal(saved.status, 200);
    const generationRoute = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/script-rows/' + rowId + '/generate';
    const queued = await fetch(generationRoute, { method: 'POST' });
    assert.equal(queued.status, 202);
    const queuedPayload = await queued.json() as { job: { id: string; state: string; createdAt: string } };
    assert.equal(queuedPayload.job.state, 'queued');
    const jobId = queuedPayload.job.id;
    const route = baseUrl + '/api/unified-audio-deck/projects/' + projectId + '/jobs/' + jobId + '/cancel';
    const response = await fetch(route, { method: 'POST' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    const raw = await response.text();
    const payload = JSON.parse(raw) as { jobStatus: { id: string; state: string; createdAt: string; finishedAt?: string; totalChunks: number; completedChunks: number }; projectUpdatedAt: string; cancelled: boolean };
    assert.equal(payload.jobStatus.id, jobId);
    assert.equal(payload.jobStatus.state, 'cancelled');
    assert.equal(payload.cancelled, true);
    assert.equal(raw.includes('Hello PanelForge.'), false);
    assert.equal(raw.includes('generationInput'), false);
    assert.equal(raw.includes('bf_emma'), false);
    const repeated = await fetch(route, { method: 'POST' });
    assert.equal(repeated.status, 200);
    const repeatedPayload = await repeated.json() as { projectUpdatedAt: string; cancelled: boolean; jobStatus: { state: string } };
    assert.equal(repeatedPayload.jobStatus.state, 'cancelled');
    assert.equal(repeatedPayload.projectUpdatedAt, payload.projectUpdatedAt);
    assert.equal(repeatedPayload.cancelled, true);
    const extra = await fetch(route, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'not accepted' }) });
    assert.equal(extra.status, 400);
    const restored = await fetch(baseUrl + '/api/unified-audio-deck/projects/' + projectId, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ project: validProject }),
    });
    assert.equal(restored.status, 200);
  });

  await t.test('auditions an installed Kokoro voice via the local-only preview route and validates bounds', async () => {
    const unknownEngine = await fetch(baseUrl + '/api/unified-audio-deck/engines/other-engine/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ voice: 'bf_emma' }),
    });
    assert.equal(unknownEngine.status, 404);

    const tooLong = await fetch(baseUrl + '/api/unified-audio-deck/engines/kokoro-onnx-cpu/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ voice: 'bf_emma', text: 'a'.repeat(161) }),
    });
    assert.equal(tooLong.status, 400);

    const missingVoice = await fetch(baseUrl + '/api/unified-audio-deck/engines/kokoro-onnx-cpu/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ voice: 'not_installed_voice' }),
    });
    assert.equal(missingVoice.status, 400);

    const ok = await fetch(baseUrl + '/api/unified-audio-deck/engines/kokoro-onnx-cpu/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ voice: 'bf_emma', text: 'Preview check.' }),
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get('cache-control'), 'no-store');
    assert.match(ok.headers.get('content-type') || '', /audio\/wav/i);
    const wav = Buffer.from(await ok.arrayBuffer());
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  });

});

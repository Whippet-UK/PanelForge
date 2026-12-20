import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const previous = {
  dataRoot: process.env.VOICE_GENERATOR_DATA_ROOT,
  python: process.env.VOICE_GENERATOR_PYTHON,
  diagnostics: process.env.VOICE_GENERATOR_DIAGNOSTICS,
  backend: process.env.VOICE_GENERATOR_BACKEND,
};
const testRoot = mkdtempSync(path.join(tmpdir(), 'panelforge-voice-api-'));
const diagnosticsPath = path.join(testRoot, 'diagnostics.js');
process.env.VOICE_GENERATOR_DATA_ROOT = path.join(testRoot, 'data');
process.env.VOICE_GENERATOR_PYTHON = process.execPath;
process.env.VOICE_GENERATOR_DIAGNOSTICS = diagnosticsPath;
process.env.VOICE_GENERATOR_BACKEND = path.join(testRoot, 'backend-do-not-run.js');

const unavailableDiagnostics = {
  ok: false,
  python_version: 'test',
  modules: { bark: false, TTS: false, pydub: false, torch: false, transformers: false, numpy: false, scipy: false },
  models: { bark: { cache_detected: false }, xtts_v2: { cache_detected: false } },
  ffmpeg: false,
  ffprobe: false,
  coqui_terms_accepted: false,
};
writeFileSync(diagnosticsPath, `process.stdout.write(${JSON.stringify(JSON.stringify(unavailableDiagnostics))});`);

const database = await import('../server/services/voice-generator-database.ts');
const { registerVoiceGeneratorServices } = await import('../server/services/voice-generator-services.ts');

const routes = new Map<string, Function>();
const app = {
  use: () => undefined,
  get: (route: string, handler: Function) => routes.set('GET ' + route, handler),
  post: (route: string, handler: Function) => routes.set('POST ' + route, handler),
  delete: (route: string, handler: Function) => routes.set('DELETE ' + route, handler),
} as any;
registerVoiceGeneratorServices(app, { isLocalRequest: (req: any) => req.local === true });

function response() {
  let statusCode = 200;
  let body: any;
  const headers: Record<string, string> = {};
  const res = {
    status(code: number) { statusCode = code; return this; },
    json(value: any) { body = value; complete(); return this; },
    setHeader(name: string, value: string) { headers[name] = value; return this; },
    write() { return true; },
    end() { complete(); return this; },
    flushHeaders() { complete(); return this; },
  };
  let complete!: () => void;
  const completed = new Promise<void>(resolve => { complete = resolve; });
  return { res, wait: () => completed, get statusCode() { return statusCode; }, get body() { return body; }, headers };
}

async function invoke(key: string, req: any = {}) {
  const handler = routes.get(key);
  assert.ok(handler, `Missing route: ${key}`);
  const result = response();
  await handler({ local: true, query: {}, params: {}, headers: {}, body: {}, ...req }, result.res);
  await result.wait();
  return result;
}

test('Voice Generator API rejects non-local requests before exposing voice data', async () => {
  const handler = routes.get('GET /api/voice-generator/voices');
  assert.ok(handler);
  const result = response();
  await handler({ local: false, query: {} }, result.res);
  assert.equal(result.statusCode, 403);
  assert.equal(result.body?.ok, false);
});

test('Voice Generator diagnostics report unavailable engines without attempting setup', async () => {
  const result = await invoke('GET /api/voice-generator/diagnostics');
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.databaseReady, true);
  assert.equal(result.body.engines.bark.ready, false);
  assert.equal(result.body.engines.xtts_v2.ready, false);
  assert.equal(result.body.ok, false);
  assert.equal(result.body.error, null);
});

test('Voice list filters are applied by engine on the server', async () => {
  const result = await invoke('GET /api/voice-generator/voices', { query: { engine: 'bark' } });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.ok, true);
  assert.ok(result.body.voices.length > 0);
  assert.ok(result.body.voices.every((voice: any) => voice.engine_compatibility.includes('bark')));
});

test('Voice creation rejects XTTS records without a real speaker ID or owned reference', async () => {
  const result = await invoke('POST /api/voice-generator/voices', {
    body: { speaker_name: 'Invalid XTTS Voice', engine_compatibility: ['xtts'] },
  });
  assert.equal(result.statusCode, 400);
  assert.match(result.body.error, /speaker ID or an uploaded reference/i);
});

test('Voice creation rejects traversal outside PanelForge clone storage', async () => {
  const result = await invoke('POST /api/voice-generator/voices', {
    body: {
      speaker_name: 'Traversal Attempt',
      engine_compatibility: ['xtts'],
      xtts_embedding_path: 'voices/clones/../../outside.wav',
    },
  });
  assert.equal(result.statusCode, 400);
  assert.match(result.body.error, /PanelForge-owned clone sample/i);
});

test('Voice CRUD routes create, favourite, categorize and delete custom voices', async () => {
  const created = await invoke('POST /api/voice-generator/voices', {
    body: { voice_id: 'test_api_bark_voice', speaker_name: 'PanelForge API Test', engine_compatibility: ['bark'], bark_prompt_path: 'v2/en_speaker_6' },
  });
  assert.equal(created.statusCode, 201);
  const voiceId = created.body.voice.voice_id;

  const favorite = await invoke(`POST /api/voice-generator/voices/:voiceId/favorite`, {
    params: { voiceId }, body: { favorite: true },
  });
  assert.equal(favorite.statusCode, 200);

  const categorized = await invoke(`POST /api/voice-generator/voices/:voiceId/category`, {
    params: { voiceId }, body: { category: 'community' },
  });
  assert.equal(categorized.statusCode, 200);
  assert.equal(categorized.body.voice.category, 'community');

  const forbiddenDelete = await invoke('DELETE /api/voice-generator/voices/:voiceId', {
    params: { voiceId },
  });
  assert.equal(forbiddenDelete.statusCode, 403);

  const custom = await invoke('POST /api/voice-generator/voices', {
    body: { voice_id: 'test_api_clone_voice', speaker_name: 'PanelForge Clone Test', engine_compatibility: ['bark'] },
  });
  const customId = custom.body.voice.voice_id;
  const deleted = await invoke('DELETE /api/voice-generator/voices/:voiceId', { params: { voiceId: customId } });
  assert.equal(deleted.statusCode, 200);
});

test('Generation fails closed when cached engines are unavailable', async () => {
  const result = await invoke('POST /api/voice-generator/generate', {
    body: { mode: 'standard', engine: 'bark', text: 'This must not start a model.' },
  });
  assert.equal(result.statusCode, 503);
  assert.match(result.body.error, /not ready|will not download/i);
});

test.after(() => {
  database.closeVoiceDatabase();
  rmSync(testRoot, { recursive: true, force: true });
  if (previous.dataRoot === undefined) delete process.env.VOICE_GENERATOR_DATA_ROOT;
  else process.env.VOICE_GENERATOR_DATA_ROOT = previous.dataRoot;
  if (previous.python === undefined) delete process.env.VOICE_GENERATOR_PYTHON;
  else process.env.VOICE_GENERATOR_PYTHON = previous.python;
  if (previous.diagnostics === undefined) delete process.env.VOICE_GENERATOR_DIAGNOSTICS;
  else process.env.VOICE_GENERATOR_DIAGNOSTICS = previous.diagnostics;
  if (previous.backend === undefined) delete process.env.VOICE_GENERATOR_BACKEND;
  else process.env.VOICE_GENERATOR_BACKEND = previous.backend;
});

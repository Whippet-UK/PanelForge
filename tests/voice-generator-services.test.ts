import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { EventEmitter } from 'node:events';
import { readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const previous = {
  dataRoot: process.env.VOICE_GENERATOR_DATA_ROOT,
  python: process.env.VOICE_GENERATOR_PYTHON,
  diagnostics: process.env.VOICE_GENERATOR_DIAGNOSTICS,
  backend: process.env.VOICE_GENERATOR_BACKEND,
};
const testRoot = mkdtempSync(path.join(tmpdir(), 'panelforge-voice-api-'));
const diagnosticsPath = path.join(testRoot, 'diagnostics.js');
const backendPath = path.join(testRoot, 'backend-do-not-run.js');
let probeResult = { duration: 2, hasAudio: true };
process.env.VOICE_GENERATOR_DATA_ROOT = path.join(testRoot, 'data');
process.env.VOICE_GENERATOR_PYTHON = process.execPath;
process.env.VOICE_GENERATOR_DIAGNOSTICS = diagnosticsPath;
process.env.VOICE_GENERATOR_BACKEND = backendPath;

const unavailableDiagnostics = {
  ok: false,
  python_version: 'test',
  modules: { bark: true, TTS: false, pydub: false, torch: false, transformers: false, numpy: false, scipy: false, encodec: true },
  models: { bark: { cache_detected: true, cache: 'C:/test/bark-cache', files_found: ['text', 'coarse', 'fine'], files_missing: [] }, xtts_v2: { cache_detected: false, cache: null } },
  cache_search: { bark: ['C:/test/bark-cache'], xtts_v2: ['C:/test/tts-cache'] },
  engine_blockers: {
    bark: ["Python module 'pydub' is missing from the configured interpreter.", "Python module 'torch' is missing from the configured interpreter.", "Python module 'transformers' is missing from the configured interpreter.", "Python module 'numpy' is missing from the configured interpreter.", "Python module 'scipy' is missing from the configured interpreter."],
    xtts_v2: ["Python module 'TTS' (Coqui TTS) is missing from the configured interpreter.", 'XTTS v2 model.pth/config.json were not found in the configured/default TTS cache locations.', 'Coqui XTTS terms have not been explicitly acknowledged; PanelForge will not accept them automatically.'],
  },
  ffmpeg: false,
  ffprobe: false,
  coqui_terms_accepted: false,
};
writeFileSync(diagnosticsPath, `process.stdout.write(${JSON.stringify(JSON.stringify(unavailableDiagnostics))});`);

const database = await import('../server/services/voice-generator-database.ts');
const { registerVoiceGeneratorServices, normalizeCustomBarkPreset } = await import('../server/services/voice-generator-services.ts');

const routes = new Map<string, Function>();
const voiceWarmupCalls: string[] = [];
const app = {
  use: () => undefined,
  get: (route: string, handler: Function) => routes.set('GET ' + route, handler),
  post: (route: string, handler: Function) => routes.set('POST ' + route, handler),
  delete: (route: string, handler: Function) => routes.set('DELETE ' + route, handler),
} as any;
registerVoiceGeneratorServices(app, {
  isLocalRequest: (req: any) => req.local === true,
  probeAudio: async () => probeResult,
  registerAssetFile: async () => { throw new Error('Simulated Creative Asset Registry outage.'); },
  warmupEngine: async engine => { voiceWarmupCalls.push(engine); },
});


function makeWav(seconds: number): Buffer {
  const sampleRate = 8000;
  const channels = 1;
  const bitsPerSample = 16;
  const dataBytes = seconds * sampleRate * channels * (bitsPerSample / 8);
  const wav = Buffer.alloc(44 + dataBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(channels, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * channels * (bitsPerSample / 8), 28);
  wav.writeUInt16LE(channels * (bitsPerSample / 8), 32);
  wav.writeUInt16LE(bitsPerSample, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(dataBytes, 40);
  return wav;
}

const ffprobeAvailable = spawnSync(process.env.FFPROBE_PATH || 'ffprobe', ['-version'], { encoding: 'utf8' }).status === 0;
const nativeRoutes = new Map<string, Function>();
const nativeApp = {
  use: () => undefined,
  get: (route: string, handler: Function) => nativeRoutes.set('GET ' + route, handler),
  post: (route: string, handler: Function) => nativeRoutes.set('POST ' + route, handler),
  delete: (route: string, handler: Function) => nativeRoutes.set('DELETE ' + route, handler),
} as any;
registerVoiceGeneratorServices(nativeApp, { isLocalRequest: (req: any) => req.local === true });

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
  assert.ok(result.body.engines.bark.blockers.some((item: string) => /module 'pydub' is missing/i.test(item)));
  assert.ok(result.body.engines.xtts_v2.blockers.some((item: string) => /Coqui XTTS terms have not been explicitly acknowledged/i.test(item)));
  assert.deepEqual(result.body.engines.bark.cacheSearch, ['C:/test/bark-cache']);
  assert.deepEqual(result.body.engines.bark.modelFilesFound, ['text', 'coarse', 'fine']);
  assert.deepEqual(result.body.engines.bark.modelFilesMissing, []);
  assert.ok(!result.body.engines.bark.blockers.some((item: string) => /codec checkpoint/i.test(item)));
});

test('Voice Generator startup warms selected engines without saving audio or downloading models', async () => {
  configureReadyDiagnostics();
  voiceWarmupCalls.length = 0;
  const result = await invoke('POST /api/voice-generator/start', { body: { engine: 'both' } });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.ok, true);
  assert.deepEqual(result.body.warmedEngines, ['bark', 'xtts_v2']);
  assert.deepEqual(voiceWarmupCalls, ['bark', 'xtts_v2']);
  assert.equal(result.body.outputSaved, false);
  assert.equal(result.body.modelsRemainLoaded, false);
  assert.match(result.body.message, /test audio was discarded/i);
  writeFileSync(diagnosticsPath, `process.stdout.write(${JSON.stringify(JSON.stringify(unavailableDiagnostics))});`);
});

test('Voice Generator startup is local-only and rejects unknown engine selections', async () => {
  const handler = routes.get('POST /api/voice-generator/start');
  assert.ok(handler);
  const forbidden = response();
  await handler({ local: false, body: { engine: 'both' } }, forbidden.res);
  await forbidden.wait();
  assert.equal(forbidden.statusCode, 403);
  const invalid = await invoke('POST /api/voice-generator/start', { body: { engine: 'unknown' } });
  assert.equal(invalid.statusCode, 400);
  assert.equal(invalid.body.ok, false);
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

test('Clone upload rejects invalid duration and removes the rejected sample', async () => {
  const request = new EventEmitter() as any;
  const content = Buffer.from('fake audio reference');
  Object.assign(request, {
    local: true, query: {}, params: {}, body: {},
    headers: { 'content-length': String(content.length), 'x-voice-filename': 'too-short.wav' },
  });
  const result = response();
  const handler = routes.get('POST /api/voice-generator/voice-clone');
  assert.ok(handler);
  await handler(request, result.res, () => undefined);
  request.emit('data', content);
  request.emit('end');
  await result.wait();
  assert.equal(result.statusCode, 400);
  assert.match(result.body.error, /3–10 seconds/i);
  const cloneDirectory = path.join(testRoot, 'data', 'media', 'unified_audio', 'voices', 'clones');
  assert.deepEqual(existsSync(cloneDirectory) ? readdirSync(cloneDirectory) : [], []);
});

test('Clone upload rejects oversized chunked bodies without retaining excess data', async () => {
  const request = new EventEmitter() as any;
  Object.assign(request, {
    local: true, query: {}, params: {}, body: {},
    headers: { 'x-voice-filename': 'oversized.wav' },
  });
  const result = response();
  const handler = routes.get('POST /api/voice-generator/voice-clone');
  assert.ok(handler);
  await handler(request, result.res, () => undefined);
  request.emit('data', Buffer.alloc(30 * 1024 * 1024));
  request.emit('data', Buffer.from('beyond-limit'));
  request.emit('end');
  await result.wait();
  assert.equal(result.statusCode, 413);
  assert.match(result.body.error, /exceeds 30 MB/i);
  const cloneDirectory = path.join(testRoot, 'data', 'media', 'unified_audio', 'voices', 'clones');
  assert.deepEqual(existsSync(cloneDirectory) ? readdirSync(cloneDirectory) : [], []);
});

test('Clone upload stores a valid 3–10 second reference inside PanelForge storage', async () => {
  probeResult = { duration: 4.5, hasAudio: true };
  const request = new EventEmitter() as any;
  const content = Buffer.from('fake valid audio reference');
  Object.assign(request, {
    local: true, query: {}, params: {}, body: {},
    headers: { 'content-length': String(content.length), 'x-voice-filename': 'valid-reference.wav' },
  });
  const result = response();
  const handler = routes.get('POST /api/voice-generator/voice-clone');
  assert.ok(handler);
  await handler(request, result.res, () => undefined);
  request.emit('data', content);
  request.emit('end');
  await result.wait();
  assert.equal(result.statusCode, 201);
  assert.match(result.body.path, /^voices[\\/]clones[\\/]/);
  const storedPath = path.join(testRoot, 'data', 'media', 'unified_audio', result.body.path);
  assert.ok(existsSync(storedPath));
  rmSync(storedPath, { force: true });
});


function configureReadyDiagnostics() {
  const availableDiagnostics = {
    ...unavailableDiagnostics,
    ok: true,
    modules: { bark: true, TTS: true, pydub: true, torch: true, transformers: true, numpy: true, scipy: true, encodec: true },
    models: { bark: { cache_detected: true }, xtts_v2: { cache_detected: true } },
    ffmpeg: true, ffprobe: true, coqui_terms_accepted: true,
  };
  writeFileSync(diagnosticsPath, `process.stdout.write(${JSON.stringify(JSON.stringify(availableDiagnostics))});`);
}

function writeFakeWorker(targetPath: string) {
  const worker = `
const fs = require('node:fs');
const path = require('node:path');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', () => {
  JSON.parse(input);
  const target = ${JSON.stringify(targetPath)};
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, 'fake-audio-output');
  process.stdout.write(JSON.stringify({ ok: true, path: target, engine: 'bark', mode: 'standard', format: 'wav', bytes: 17, seed: -1 }) + '\\n');
});
`;
  writeFileSync(backendPath, worker);
}

test('Generation fails closed when cached engines are unavailable', async () => {
  const result = await invoke('POST /api/voice-generator/generate', {
    body: { mode: 'standard', engine: 'bark', text: 'This must not start a model.' },
  });
  assert.equal(result.statusCode, 503);
  assert.match(result.body.error, /not ready|will not download/i);
});


test('Generation rejects a worker output path outside PanelForge audio storage', async () => {
  configureReadyDiagnostics();
  const outsidePath = path.join(testRoot, 'outside-voice-output.wav');
  writeFileSync(outsidePath, 'not a real audio file');
  writeFakeWorker(outsidePath);
  const result = await invoke('POST /api/voice-generator/generate', {
    body: { mode: 'standard', engine: 'bark', text: 'Output confinement test' },
  });
  assert.equal(result.statusCode, 503);
  assert.match(result.body.error, /outside PanelForge storage/i);
  rmSync(outsidePath, { force: true });
});


test('Preview returns a playable PanelForge URL without registering a deliverable asset', async () => {
  configureReadyDiagnostics();
  const voices = await invoke('GET /api/voice-generator/voices', { query: { engine: 'bark' } });
  const voice = voices.body.voices[0];
  assert.ok(voice?.voice_id);
  const target = path.join(testRoot, 'data', 'media', 'unified_audio', 'preview-test.wav');
  writeFakeWorker(target);
  const result = await invoke('POST /api/voice-generator/preview', {
    body: { engine: 'bark', voice_id: voice.voice_id },
  });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.voice_id, voice.voice_id);
  assert.match(result.body.url, /^\/api\/voice-generator\/storage\//);
  assert.equal(result.body.assetId, null);
  assert.ok(existsSync(target));
  rmSync(target, { force: true });
});

test('Generation remains successful and reports registry failure separately', async () => {
  configureReadyDiagnostics();
  const target = path.join(testRoot, 'data', 'media', 'unified_audio', 'registry-failure-test.wav');
  writeFakeWorker(target);
  const result = await invoke('POST /api/voice-generator/generate', {
    body: { mode: 'standard', engine: 'bark', text: 'Registry failure must not lose audio.' },
  });
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.assetId, null);
  assert.match(result.body.assetRegistrationError, /Simulated Creative Asset Registry outage/);
  assert.ok(existsSync(target));
  rmSync(target, { force: true });
});


test('Production clone-upload path validates a real WAV with FFprobe', { skip: !ffprobeAvailable }, async () => {
  const request = new EventEmitter() as any;
  const content = makeWav(4);
  Object.assign(request, {
    local: true, query: {}, params: {}, body: {},
    headers: { 'content-length': String(content.length), 'x-voice-filename': 'ffprobe-verified.wav' },
  });
  const result = response();
  const handler = nativeRoutes.get('POST /api/voice-generator/voice-clone');
  assert.ok(handler);
  await handler(request, result.res, () => undefined);
  request.emit('data', content);
  request.emit('end');
  await result.wait();
  assert.equal(result.statusCode, 201);
  const storedPath = path.join(testRoot, 'data', 'media', 'unified_audio', result.body.path);
  assert.ok(existsSync(storedPath));
  database.deleteVoice(result.body.voice.voice_id);
  rmSync(storedPath, { force: true });
});

test('Generation rejects unknown modes instead of silently falling back to Standard', async () => {
  const result = await invoke('POST /api/voice-generator/generate', {
    body: { mode: 'creative', engine: 'bark', text: 'Do not silently change generation modes.' },
  });
  assert.equal(result.statusCode, 400);
  assert.match(result.body.error, /mode must be Standard or Hybrid \/ Stitched/i);
});

test('Generation rejects unknown engine values instead of silently falling back to Bark', async () => {
  const result = await invoke('POST /api/voice-generator/generate', {
    body: { mode: 'standard', engine: 'xtts', text: 'Do not silently change engines.' },
  });
  assert.equal(result.statusCode, 400);
  assert.match(result.body.error, /Bark or XTTS v2/i);
});

test('Voice preview rejects unknown engine values instead of silently previewing Bark', async () => {
  const result = await invoke('POST /api/voice-generator/preview', {
    body: { engine: 'unknown_engine' },
  });
  assert.equal(result.statusCode, 400);
  assert.match(result.body.error, /Preview engine must be Bark or XTTS v2/i);
});

test('Voice creation persists speaker_name_xtts for XTTS speaker-ID voices', async () => {
  const created = await invoke('POST /api/voice-generator/voices', {
    body: {
      voice_id: 'test_xtts_speaker_id_persist',
      speaker_name: 'Studio Narrator',
      speaker_name_xtts: 'Damien Black',
      engine_compatibility: ['xtts'],
    },
  });
  assert.equal(created.statusCode, 201);
  assert.equal(created.body.voice.speaker_name_xtts, 'Damien Black');
  const listed = await invoke('GET /api/voice-generator/voices', { query: { engine: 'xtts_v2' } });
  const saved = listed.body.voices.find((v: any) => v.voice_id === 'test_xtts_speaker_id_persist');
  assert.ok(saved);
  assert.equal(saved.speaker_name_xtts, 'Damien Black');
  database.deleteVoice('test_xtts_speaker_id_persist');
});

test('Custom Bark preset normalization accepts safe v2 codes and rejects paths or traversal', () => {
  assert.equal(normalizeCustomBarkPreset(''), null);
  assert.equal(normalizeCustomBarkPreset('v2/en_speaker_9'), 'v2/en_speaker_9');
  assert.equal(normalizeCustomBarkPreset('es_speaker_0'), 'v2/es_speaker_0');
  assert.throws(() => normalizeCustomBarkPreset('../foo.npz'), /v2\/<lang>_speaker_<0-9>/i);
  assert.throws(() => normalizeCustomBarkPreset('C:\\evil.npz'), /v2\/<lang>_speaker_<0-9>/i);
  assert.throws(() => normalizeCustomBarkPreset('v2/en_speaker_99'), /v2\/<lang>_speaker_<0-9>/i);
});

test('Generation forwards validated custom_bark_preset and rejects invalid codes with HTTP 400', async () => {
  const invalid = await invoke('POST /api/voice-generator/generate', {
    body: { mode: 'standard', engine: 'bark', text: 'Reject unsafe preset', custom_bark_preset: '../outside.npz' },
  });
  assert.equal(invalid.statusCode, 400);
  assert.match(invalid.body.error, /File paths are not accepted/i);

  configureReadyDiagnostics();
  const target = path.join(testRoot, 'data', 'media', 'unified_audio', 'custom-preset-test.wav');
  const capturePath = path.join(testRoot, 'captured-payload.json');
  const worker = `
const fs = require('node:fs');
const path = require('node:path');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => input += chunk);
process.stdin.on('end', () => {
  const payload = JSON.parse(input);
  fs.writeFileSync(${JSON.stringify(capturePath)}, JSON.stringify(payload));
  const target = ${JSON.stringify(target)};
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, 'fake-audio-output');
  process.stdout.write(JSON.stringify({ ok: true, path: target, engine: 'bark', mode: 'standard', format: 'wav', bytes: 17, seed: -1 }) + '\\n');
});
`;
  writeFileSync(backendPath, worker);
  const voices = await invoke('GET /api/voice-generator/voices', { query: { engine: 'bark' } });
  const result = await invoke('POST /api/voice-generator/generate', {
    body: { mode: 'standard', engine: 'bark', voice_id: voices.body.voices[0].voice_id, custom_bark_preset: 'en_speaker_9', text: 'Test preset override' },
  });
  assert.equal(result.statusCode, 200);
  const captured = JSON.parse((await import('node:fs')).readFileSync(capturePath, 'utf8'));
  assert.equal(captured.voice_preset, 'v2/en_speaker_9');
  assert.equal(captured.custom_bark_preset, undefined);
  rmSync(target, { force: true });
  rmSync(capturePath, { force: true });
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

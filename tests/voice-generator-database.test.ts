import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const previousRoot = process.env.VOICE_GENERATOR_DATA_ROOT;
const testRoot = mkdtempSync(path.join(tmpdir(), 'panelforge-voice-generator-'));
process.env.VOICE_GENERATOR_DATA_ROOT = testRoot;
const database = await import('../server/services/voice-generator-database.ts');

test('Voice Generator database stays inside its configured PanelForge data root', () => {
  const status = database.testDatabase();
  assert.equal(status.ok, true);
  assert.equal(status.writable, true);
  assert.ok(path.resolve(status.path).startsWith(path.resolve(testRoot)));
});

test('Voice Generator seeds engine-tagged presets and supports local voice CRUD', async () => {
  const seeded = await database.listVoices();
  assert.ok(seeded.some(voice => voice.engine_compatibility.includes('bark')));
  assert.ok(seeded.some(voice => voice.favorite));
  assert.ok(seeded.some(voice => voice.engine_compatibility.includes('xtts')));
  assert.ok(seeded.filter(voice => voice.engine_compatibility.includes('xtts')).every(voice => Boolean(voice.speaker_name_xtts) || Boolean(voice.xtts_embedding_path)));

  const voice = await database.upsertVoice({
    voice_id: 'test_voice_generator_entry',
    speaker_name: 'PanelForge Test Voice',
    gender: 'Female',
    age_group: 'Young Adult',
    primary_language: 'en',
    accent_dialect: 'British',
    tone_tags: ['Warm', 'Clear'],
    engine_compatibility: ['xtts'],
    xtts_embedding_path: null,
    bark_prompt_path: null,
    preview_audio_url: null,
    category: 'cloned',
    favorite: false,
  });
  assert.equal(voice.voice_id, 'test_voice_generator_entry');
  assert.equal((await database.listVoices({ q: 'PanelForge Test Voice' })).length, 1);

  database.setFavorite(voice.voice_id, true);
  const categorized = database.updateVoiceCategory(voice.voice_id, 'community');
  assert.equal(categorized?.favorite, true);
  assert.equal(categorized?.category, 'community');
  assert.equal(database.deleteVoice(voice.voice_id), true);
  assert.equal((await database.listVoices({ q: 'PanelForge Test Voice' })).length, 0);
});

test.after(() => {
  database.closeVoiceDatabase();
  rmSync(testRoot, { recursive: true, force: true });
  if (previousRoot === undefined) delete process.env.VOICE_GENERATOR_DATA_ROOT;
  else process.env.VOICE_GENERATOR_DATA_ROOT = previousRoot;
});

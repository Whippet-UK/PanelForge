import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyMusicStudioEnginesExecutor,
  createJinkyMusicStudioTracksExecutor,
  validateJinkyMusicStudioEnginesInputs,
  validateJinkyMusicStudioTracksInputs,
} from '../server/services/jinky-music-studio-inventory-adapter.ts';

test('Music Studio inventory validators enforce strict input allowlists and loopback origins', () => {
  assert.throws(() => validateJinkyMusicStudioEnginesInputs({ download: true }));
  assert.deepEqual(validateJinkyMusicStudioEnginesInputs({}), {});
  assert.throws(() => validateJinkyMusicStudioTracksInputs({ path: 'C:\\music' }));
  assert.throws(() => validateJinkyMusicStudioTracksInputs({ source: 'remote' }));
  assert.throws(() => validateJinkyMusicStudioTracksInputs({ limit: 500 }));
  assert.deepEqual(validateJinkyMusicStudioTracksInputs({ source: 'generated', limit: 10 }), { source: 'generated', limit: 10 });
  assert.throws(() => createJinkyMusicStudioEnginesExecutor('https://example.com'));
  assert.throws(() => createJinkyMusicStudioTracksExecutor('http://user:pass@127.0.0.1:3000'));
});

test('Music Studio engines adapter strips localPath, checkpointPath, workerPath and activeJobId', async () => {
  const executor = createJinkyMusicStudioEnginesExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({
      models: [
        { id: 'facebook/musicgen-small', localPath: 'C:\\cache\\musicgen-small', available: true },
        { id: 'facebook/musicgen-medium', localPath: '', available: false },
      ],
      demucs: { checkpointPresent: true, checkpointPath: 'C:\\cache\\demucs.th' },
      workerPath: 'C:\\PanelForge\\server\\services\\music-studio-engine.py',
      activeJobId: 'secret-job-uuid',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );
  const result = await executor(
    { id: 'engines', capabilityId: 'music-studio-read', operation: 'inspect-engines', purpose: 'Check engines', dependsOn: [], inputAssets: [], inputs: {}, outputFormats: ['model-inventory'] },
    { dependencyResults: new Map(), onProgress: () => undefined },
  ) as any;

  assert.equal(result.engines.models.length, 2);
  assert.equal(result.engines.models[0].available, true);
  assert.equal('localPath' in result.engines.models[0], false);
  assert.equal(result.engines.demucs.checkpointPresent, true);
  assert.equal('checkpointPath' in result.engines.demucs, false);
  assert.equal('workerPath' in result.engines, false);
  assert.equal('activeJobId' in result.engines, false);
  assert.equal(result.engines.activeJobActive, true);
});

test('Music Studio tracks adapter filters by source, caps limit, and strips filesystem paths and URLs', async () => {
  const executor = createJinkyMusicStudioTracksExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({
      tracks: [
        {
          name: 'theme.wav',
          path: 'C:\\Music\\generated\\theme.wav',
          url: '/api/music-studio/tracks/file?path=C%3A%5CMusic%5Cgenerated%5Ctheme.wav',
          source: 'generated',
          size: 4096,
          modifiedAt: '2026-12-19T00:00:00.000Z',
        },
        {
          name: 'intro.mp3',
          path: 'C:\\Music\\imports\\intro.mp3',
          url: '/api/music-studio/tracks/file?path=C%3A%5CMusic%5Cimports%5Cintro.mp3',
          source: 'import',
          size: 2048,
          modifiedAt: '2026-12-18T00:00:00.000Z',
        },
        {
          name: 'loop.wav',
          path: 'C:\\Music\\generated\\loop.wav',
          url: '/api/music-studio/tracks/file?path=loop',
          source: 'generated',
          size: 1024,
          modifiedAt: '2026-12-17T00:00:00.000Z',
        },
      ],
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
  );
  const result = await executor(
    { id: 'tracks', capabilityId: 'music-studio-read', operation: 'inspect-tracks', purpose: 'List tracks', dependsOn: [], inputAssets: [], inputs: { source: 'generated', limit: 1 }, outputFormats: ['track-inventory'] },
    { dependencyResults: new Map(), onProgress: () => undefined },
  ) as any;

  assert.equal(result.totalCount, 2);
  assert.equal(result.truncated, true);
  assert.equal(result.tracks.length, 1);
  assert.equal(result.tracks[0].name, 'theme.wav');
  assert.equal(result.tracks[0].source, 'generated');
  assert.equal('path' in result.tracks[0], false);
  assert.equal('url' in result.tracks[0], false);
});

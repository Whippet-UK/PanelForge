import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyGifStoryProjectsExecutor,
  validateJinkyGifStoryProjectsInputs,
} from '../server/services/jinky-gif-story-projects-adapter.ts';

test('GIF Story project index rejects non-empty inputs and non-loopback origins', () => {
  assert.throws(() => validateJinkyGifStoryProjectsInputs({ createDefault: true }));
  assert.throws(() => createJinkyGifStoryProjectsExecutor('https://example.com'));
  assert.throws(() => createJinkyGifStoryProjectsExecutor('http://user:pass@127.0.0.1:3000'));
  assert.deepEqual(validateJinkyGifStoryProjectsInputs({}), {});
});

test('GIF Story project index returns bounded safe summaries and strips extra fields', async () => {
  let calledUrl = '';
  const executor = createJinkyGifStoryProjectsExecutor('http://127.0.0.1:3000', async (input) => {
    calledUrl = String(input);
    return new Response(JSON.stringify({
      projects: [{
        id: 'proj-1',
        title: 'Demo Story',
        aspectRatio: '16:9',
        width: 1280,
        height: 720,
        fps: 15,
        panelCount: 4,
        totalDurationSec: 12.345,
        createdAt: 1700000000,
        updatedAt: 1700000100,
        ref_image_url: 'http://internal/ref.png',
        settings_json: '{"secret":"value"}',
        storagePath: 'C:\\secret\\gif.db',
      }],
      totalCount: 1,
      truncated: false,
      checkedAt: '2026-12-19T00:00:00.000Z',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });

  const progress: string[] = [];
  const result = await executor(
    {
      id: 'gif-projects',
      capabilityId: 'gif-story-read',
      operation: 'gif-story-project-index',
      purpose: 'List GIF Story projects',
      dependsOn: [],
      inputAssets: [],
      inputs: {},
      outputFormats: ['project-index'],
    },
    { dependencyResults: new Map(), onProgress: (msg) => progress.push(msg) },
  ) as any;

  assert.equal(calledUrl, 'http://127.0.0.1:3000/api/gif-story/projects/index');
  assert.equal(result.totalCount, 1);
  assert.equal(result.truncated, false);
  assert.equal(result.projects.length, 1);
  assert.equal(result.projects[0].id, 'proj-1');
  assert.equal(result.projects[0].title, 'Demo Story');
  assert.equal(result.projects[0].totalDurationSec, 12.35);
  assert.equal('ref_image_url' in result.projects[0], false);
  assert.equal('settings_json' in result.projects[0], false);
  assert.equal('storagePath' in result.projects[0], false);
  assert.ok(progress.length >= 2);
});

test('GIF Story project index handles empty state honestly and honours cancellation', async () => {
  const emptyExecutor = createJinkyGifStoryProjectsExecutor('http://127.0.0.1:3000', async () =>
    new Response(JSON.stringify({ projects: [], totalCount: 0, truncated: false, checkedAt: '2026-12-19T00:00:00.000Z' }), { status: 200 }),
  );
  const emptyResult = await emptyExecutor(
    { id: 'gif-empty', capabilityId: 'gif-story-read', operation: 'gif-story-project-index', purpose: 'List', dependsOn: [], inputAssets: [], inputs: {}, outputFormats: ['project-index'] },
    { dependencyResults: new Map(), onProgress: () => undefined },
  ) as any;
  assert.equal(emptyResult.projects.length, 0);
  assert.match(emptyResult.message, /did not create a default project/i);

  const controller = new AbortController();
  controller.abort();
  await assert.rejects(() => emptyExecutor(
    { id: 'gif-cancel', capabilityId: 'gif-story-read', operation: 'gif-story-project-index', purpose: 'List', dependsOn: [], inputAssets: [], inputs: {}, outputFormats: ['project-index'] },
    { signal: controller.signal, dependencyResults: new Map(), onProgress: () => undefined },
  ), /cancelled/i);
});

import path from 'path';
import test from 'node:test';
import assert from 'node:assert/strict';
import type { registerCreativeAssetFile } from '../server/services/creative-asset-services.ts';
import { registerCompletedGifMakerExport } from '../server/services/gif-maker-asset-registration.ts';

test('registers completed GIF Maker image and video exports with exact studio provenance', async () => {
  const calls: Array<{ filePath: string; root: string; details: Record<string, unknown> }> = [];
  const register = (async (filePath: string, root: string, details: Record<string, unknown>) => {
    calls.push({ filePath, root, details });
    return { assetId: 'asset-123', version: 1 } as Awaited<ReturnType<typeof registerCreativeAssetFile>>;
  }) as typeof registerCreativeAssetFile;

  const gif = await registerCompletedGifMakerExport({
    id: 'job-gif-01', project_id: 'project-01', status: 'completed', output_url: '/storage/exports/story.gif',
  }, 'C:/PanelForge/gif-story-maker/storage', register);
  assert.equal(gif?.assetId, 'asset-123');
  assert.equal(calls[0].filePath, path.join('C:/PanelForge/gif-story-maker/storage', 'exports', 'story.gif'));
  assert.equal(calls[0].root, 'C:/PanelForge/gif-story-maker/storage');
  assert.equal(calls[0].details.mediaFamily, 'image');
  assert.equal((calls[0].details.source as Record<string, unknown>).studio, 'gif-maker');
  assert.equal((calls[0].details.source as Record<string, unknown>).projectId, 'project-01');
  assert.equal(calls[0].details.origin, 'generated');

  await registerCompletedGifMakerExport({
    id: 'job-video-01', status: 'done', output_url: '/storage/exports/story.mp4',
  }, 'C:/PanelForge/gif-story-maker/storage', register);
  assert.equal(calls[1].details.mediaFamily, 'video');
});

test('does not register unfinished, unsupported, or unsafe GIF Maker export paths', async () => {
  let calls = 0;
  const register = (async () => {
    calls += 1;
    return { assetId: 'asset-123', version: 1 } as Awaited<ReturnType<typeof registerCreativeAssetFile>>;
  }) as typeof registerCreativeAssetFile;
  const root = 'C:/PanelForge/gif-story-maker/storage';

  assert.equal(await registerCompletedGifMakerExport({ status: 'rendering', output_url: '/storage/exports/a.gif' }, root, register), null);
  assert.equal(await registerCompletedGifMakerExport({ status: 'completed', output_url: '/storage/uploads/a.gif' }, root, register), null);
  assert.equal(await registerCompletedGifMakerExport({ status: 'completed', output_url: '/storage/exports/../a.gif' }, root, register), null);
  assert.equal(await registerCompletedGifMakerExport({ status: 'completed', output_url: '/storage/exports/a.exe' }, root, register), null);
  assert.equal(calls, 0);
});

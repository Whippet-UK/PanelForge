import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyBlenderPresetTaskPlan,
  createJinkyGifStoryPanelTaskPlan,
  createJinkyImageStudioInpaintTaskPlan,
  createJinkyMusicStudioTaskPlan,
  createJinkyRenderStudioTaskPlan,
} from '../server/services/jinky-studio-task-plans.ts';
import { validateJinkyTaskPlan } from '../server/services/jinky-task-orchestrator.ts';

test('Image Studio inpaint plan builder produces a server-valid exact-version plan', () => {
  const plan = createJinkyImageStudioInpaintTaskPlan({
    sourceAsset: { assetId: 'source-img-1', version: 2 },
    maskAsset: { assetId: 'mask-png-1', version: 1 },
    prompt: 'Replace the background with twilight sky',
    inpaintMethod: 'improve_detail',
  });
  const preview = validateJinkyTaskPlan(plan);
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.equal(preview.approvalsRequired.length, 1);
  assert.equal(preview.approvalsRequired[0].permission, 'user-review');
  assert.deepEqual(plan.nodes[0].inputAssets, [
    { assetId: 'source-img-1', version: 2 },
    { assetId: 'mask-png-1', version: 1 },
  ]);
  assert.throws(() => createJinkyImageStudioInpaintTaskPlan({
    sourceAsset: { assetId: 'same', version: 1 },
    maskAsset: { assetId: 'same', version: 1 },
    prompt: 'Invalid self mask',
  }));
});

test('Blender primitive preset plan builder enforces UUID projectId and fixed presets', () => {
  const projectId = '11111111-1111-4111-8111-111111111111';
  const plan = createJinkyBlenderPresetTaskPlan({
    projectId,
    primitive: 'torus',
    mode: 'both',
  });
  const preview = validateJinkyTaskPlan(plan);
  assert.equal(preview.ok, true);
  assert.deepEqual(plan.nodes[0].outputFormats, ['png', 'glb']);
  assert.throws(() => createJinkyBlenderPresetTaskPlan({
    projectId: 'not-a-uuid',
    primitive: 'cube',
    mode: '3d_glb',
  }));
});

test('MusicGen Small plan builder bounds duration and validates cleanly', () => {
  const plan = createJinkyMusicStudioTaskPlan({
    prompt: 'Warm ambient synth pad',
    style: 'ambient',
    mood: 'calm',
    tempo: '80 BPM',
    durationSeconds: 15,
  });
  const preview = validateJinkyTaskPlan(plan);
  assert.equal(preview.ok, true);
  assert.equal(plan.nodes[0].capabilityId, 'music-studio');
  assert.equal(plan.nodes[0].operation, 'generate-local');
  assert.throws(() => createJinkyMusicStudioTaskPlan({
    prompt: 'Too long',
    durationSeconds: 45,
  }));
});

test('Render Studio txt2img plan builder validates cleanly and enforces adapter bounds', () => {
  const plan = createJinkyRenderStudioTaskPlan({
    prompt: 'Red vintage coupe at dusk',
    width: 768,
    height: 768,
    steps: 6,
    cfg: 2,
  });
  const preview = validateJinkyTaskPlan(plan);
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.equal(plan.nodes[0].capabilityId, 'render-studio');
  assert.equal(plan.nodes[0].operation, 'render-image');
  assert.equal(preview.approvalsRequired[0].permission, 'user-review');
  assert.throws(() => createJinkyRenderStudioTaskPlan({ prompt: 'Bad width', width: 770 }));
  assert.throws(() => createJinkyRenderStudioTaskPlan({ prompt: 'Bad steps', steps: 50 }));
});

test('GIF Story still-panel plan builder validates cleanly and enforces adapter bounds', () => {
  const plan = createJinkyGifStoryPanelTaskPlan({
    prompt: 'Whippet winking in a studio portrait',
    width: 512,
    height: 512,
    seed: 424242,
  });
  const preview = validateJinkyTaskPlan(plan);
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.equal(plan.nodes[0].capabilityId, 'gif-story');
  assert.equal(plan.nodes[0].operation, 'generate-panel');
  assert.equal(preview.approvalsRequired[0].permission, 'user-review');
  assert.throws(() => createJinkyGifStoryPanelTaskPlan({ prompt: 'Too wide', width: 1024 }));
  assert.throws(() => createJinkyGifStoryPanelTaskPlan({ prompt: 'Not multiple of 64', height: 500 }));
});

test('AudioDeck create-project plan builder validates cleanly and enforces adapter bounds', async () => {
  const { createJinkyAudioDeckCreateProjectTaskPlan } = await import('../server/services/jinky-studio-task-plans.ts');
  const plan = createJinkyAudioDeckCreateProjectTaskPlan({
    name: 'Chapter 1 Narration',
    productionType: 'narration',
  });
  const preview = validateJinkyTaskPlan(plan);
  assert.equal(preview.ok, true);
  if (!preview.ok) return;
  assert.equal(plan.nodes[0].capabilityId, 'audio-deck');
  assert.equal(plan.nodes[0].operation, 'create-project');
  assert.deepEqual(plan.nodes[0].outputFormats, ['project']);
  assert.equal(preview.approvalsRequired[0].permission, 'user-review');
  assert.throws(() => createJinkyAudioDeckCreateProjectTaskPlan({ name: '   ', productionType: 'narration' }));
  assert.throws(() => createJinkyAudioDeckCreateProjectTaskPlan({ name: 'x'.repeat(121), productionType: 'narration' }));
  assert.throws(() => createJinkyAudioDeckCreateProjectTaskPlan({ name: 'Invalid type', productionType: 'podcast' as 'narration' }));
});



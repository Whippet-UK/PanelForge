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

test('Blender styled asset plan builder matches task orchestrator and server adapter validator', async () => {
  const { createJinkyBlenderStyledAssetTaskPlan } = await import('../server/services/jinky-studio-task-plans.ts');
  const { validateJinkyBlenderStyledAssetInputs } = await import('../server/services/jinky-blender-render-preset-adapter.ts');
  const projectId = '11111111-1111-4111-8111-111111111111';
  const plan = createJinkyBlenderStyledAssetTaskPlan({
    projectId,
    primitive: 'icosphere',
    mode: 'both',
    modifier: 'wireframe',
    material: 'emerald_glass',
    cameraAngle: 'top',
    resolution: 1024,
  });
  const preview = validateJinkyTaskPlan(plan);
  assert.equal(preview.ok, true);
  assert.equal(plan.nodes[0].capabilityId, 'blender');
  assert.equal(plan.nodes[0].operation, 'create-styled-asset');
  assert.deepEqual(plan.nodes[0].outputFormats, ['png', 'glb']);
  assert.deepEqual(validateJinkyBlenderStyledAssetInputs(plan.nodes[0].inputs), plan.nodes[0].inputs);
  assert.throws(() => createJinkyBlenderStyledAssetTaskPlan({
    projectId: 'bad',
    primitive: 'cube',
    mode: '3d_glb',
    modifier: 'bevel',
    material: 'brushed_steel',
    cameraAngle: 'iso',
    resolution: 512,
  }));
  assert.throws(() => createJinkyBlenderStyledAssetTaskPlan({
    projectId,
    primitive: 'cube',
    mode: '3d_glb',
    modifier: 'bevel',
    material: 'brushed_steel',
    cameraAngle: 'iso',
    resolution: 2048 as 512,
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

test('AudioDeck scene, script-row, speaker and mark-ready plan builders match task orchestrator and server adapters', async () => {
  const {
    createJinkyAudioDeckAddSceneTaskPlan,
    createJinkyAudioDeckAddScriptRowTaskPlan,
    createJinkyAudioDeckAddSpeakerTaskPlan,
    createJinkyAudioDeckMarkScriptRowReadyTaskPlan,
  } = await import('../server/services/jinky-studio-task-plans.ts');
  const { validateAudioDeckAddSceneInputs } = await import('../server/services/jinky-audio-deck-add-scene-adapter.ts');
  const { validateAudioDeckAddScriptRowInputs } = await import('../server/services/jinky-audio-deck-add-script-row-adapter.ts');
  const { validateAudioDeckAddSpeakerInputs } = await import('../server/services/jinky-audio-deck-add-speaker-adapter.ts');
  const { validateAudioDeckMarkScriptRowReadyInputs } = await import('../server/services/jinky-audio-deck-mark-script-row-ready-adapter.ts');

  const projectId = '11111111-1111-4111-8111-111111111111';
  const sceneId = '22222222-2222-4222-8222-222222222222';
  const speakerId = '33333333-3333-4333-8333-333333333333';
  const rowId = '44444444-4444-4444-8444-444444444444';

  const scenePlan = createJinkyAudioDeckAddSceneTaskPlan({ projectId, title: 'Opening', notes: 'Rainy street ambience' });
  assert.equal(validateJinkyTaskPlan(scenePlan).ok, true);
  assert.deepEqual(validateAudioDeckAddSceneInputs(scenePlan.nodes[0].inputs), { projectId, title: 'Opening', notes: 'Rainy street ambience' });
  assert.throws(() => createJinkyAudioDeckAddSceneTaskPlan({ projectId: 'bad', title: 'Opening' }));
  assert.throws(() => createJinkyAudioDeckAddSceneTaskPlan({ projectId, title: '   ' }));

  const rowPlan = createJinkyAudioDeckAddScriptRowTaskPlan({ projectId, sceneId, text: 'Hello world.\nSecond line.', speakerId });
  assert.equal(validateJinkyTaskPlan(rowPlan).ok, true);
  assert.deepEqual(validateAudioDeckAddScriptRowInputs(rowPlan.nodes[0].inputs), { projectId, sceneId, text: 'Hello world.\nSecond line.', speakerId });
  assert.throws(() => createJinkyAudioDeckAddScriptRowTaskPlan({ projectId, sceneId, text: 'x'.repeat(6001) }));
  assert.throws(() => createJinkyAudioDeckAddScriptRowTaskPlan({ projectId, sceneId: 'bad', text: 'Hello' }));

  const speakerPlan = createJinkyAudioDeckAddSpeakerTaskPlan({ projectId, name: 'Narrator', language: 'en-GB', accent: 'Warm studio tone' });
  assert.equal(validateJinkyTaskPlan(speakerPlan).ok, true);
  assert.deepEqual(validateAudioDeckAddSpeakerInputs(speakerPlan.nodes[0].inputs), { projectId, name: 'Narrator', language: 'en-GB', accent: 'Warm studio tone' });
  assert.throws(() => createJinkyAudioDeckAddSpeakerTaskPlan({ projectId, name: 'Narrator', language: '   ' }));

  const readyPlan = createJinkyAudioDeckMarkScriptRowReadyTaskPlan({ projectId, rowId });
  assert.equal(validateJinkyTaskPlan(readyPlan).ok, true);
  assert.deepEqual(validateAudioDeckMarkScriptRowReadyInputs(readyPlan.nodes[0].inputs), { projectId, rowId });
  assert.throws(() => createJinkyAudioDeckMarkScriptRowReadyTaskPlan({ projectId, rowId: 'not-a-uuid' }));

  const minimalScene = createJinkyAudioDeckAddSceneTaskPlan({ projectId, title: 'S'.repeat(160) });
  assert.deepEqual(validateAudioDeckAddSceneInputs(minimalScene.nodes[0].inputs), { projectId, title: 'S'.repeat(160) });
  assert.throws(() => createJinkyAudioDeckAddSceneTaskPlan({ projectId, title: 'S'.repeat(161) }));
  assert.throws(() => createJinkyAudioDeckAddSceneTaskPlan({ projectId, title: 'Scene', notes: 'n'.repeat(1001) }));

  const minimalSpeaker = createJinkyAudioDeckAddSpeakerTaskPlan({ projectId, name: 'Voice A' });
  assert.deepEqual(validateAudioDeckAddSpeakerInputs(minimalSpeaker.nodes[0].inputs), { projectId, name: 'Voice A' });
  assert.throws(() => createJinkyAudioDeckAddSpeakerTaskPlan({ projectId, name: 'V'.repeat(121) }));
  assert.throws(() => createJinkyAudioDeckAddSpeakerTaskPlan({ projectId, name: 'Voice A', accent: 'a'.repeat(161) }));
});

test('AudioDeck generate/cancel and MusicGen cancel plan builders match task orchestrator and server adapters', async () => {
  const {
    createJinkyAudioDeckGenerateScriptRowTaskPlan,
    createJinkyAudioDeckCancelGenerationTaskPlan,
    createJinkyMusicStudioCancelTaskPlan,
  } = await import('../server/services/jinky-studio-task-plans.ts');
  const { validateAudioDeckGenerateScriptRowInputs } = await import('../server/services/jinky-audio-deck-generate-script-row-adapter.ts');
  const { validateAudioDeckCancelGenerationInputs } = await import('../server/services/jinky-audio-deck-cancel-generation-adapter.ts');
  const { validateMusicStudioCancelInputs } = await import('../server/services/jinky-music-studio-cancel-adapter.ts');

  const projectId = '11111111-1111-4111-8111-111111111111';
  const rowId = '44444444-4444-4444-8444-444444444444';
  const jobId = '55555555-5555-4555-8555-555555555555';

  const genPlan = createJinkyAudioDeckGenerateScriptRowTaskPlan({ projectId, rowId });
  const genPreview = validateJinkyTaskPlan(genPlan);
  assert.equal(genPreview.ok, true);
  assert.deepEqual(validateAudioDeckGenerateScriptRowInputs(genPlan.nodes[0].inputs), { projectId, rowId });
  assert.throws(() => createJinkyAudioDeckGenerateScriptRowTaskPlan({ projectId: 'bad', rowId }));
  assert.throws(() => createJinkyAudioDeckGenerateScriptRowTaskPlan({ projectId, rowId: 'bad' }));

  const cancelAudioPlan = createJinkyAudioDeckCancelGenerationTaskPlan({ projectId, jobId });
  const cancelAudioPreview = validateJinkyTaskPlan(cancelAudioPlan);
  assert.equal(cancelAudioPreview.ok, true);
  assert.deepEqual(validateAudioDeckCancelGenerationInputs(cancelAudioPlan.nodes[0].inputs), { projectId, jobId });
  assert.throws(() => createJinkyAudioDeckCancelGenerationTaskPlan({ projectId, jobId: 'bad' }));

  const cancelMusicPlan = createJinkyMusicStudioCancelTaskPlan({ jobId });
  const cancelMusicPreview = validateJinkyTaskPlan(cancelMusicPlan);
  assert.equal(cancelMusicPreview.ok, true);
  assert.deepEqual(validateMusicStudioCancelInputs(cancelMusicPlan.nodes[0].inputs), { jobId });
  assert.throws(() => createJinkyMusicStudioCancelTaskPlan({ jobId: 'not-a-uuid' }));
});





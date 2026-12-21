import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDirectJinkyCreativeJob } from '../src/utils/jinky-direct-job-routing.ts';
test('Auto Orchestrate intercepts clear single-image generation', () => {
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Create an image of a red fox in a snowy forest.'), 'image-generation');
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Draw a watercolor illustration of a lighthouse.'), 'image-generation');
});
test('Auto Orchestrate leaves editing, analysis and multi-stage prompts to the broader planner', () => {
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Enhance this image and remove the background.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Describe this picture.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Create an image and then turn it into an animated GIF.'), null);
});
test('Explicit Image Generation selection routes directly to Image Studio', () => {
  assert.equal(resolveDirectJinkyCreativeJob('image-generation', 'A cyberpunk city at night.'), 'image-generation');
  assert.equal(resolveDirectJinkyCreativeJob('image-generation', ''), null);
});
test('Unrelated explicit job selections are not hijacked', () => {
  assert.equal(resolveDirectJinkyCreativeJob('general-chat', 'Create an image of a cat.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('research', 'Research image generation models.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Create an image for an album cover.'), null);
});
test('Auto Orchestrate routes explicit Render Studio / Forge txt2img requests directly', () => {
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Generate an image of a whippet using Render Studio.'), 'render-studio-image');
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Create a picture with SD WebUI Forge of a red car.'), 'render-studio-image');
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Make a picture in Forge of a red car.'), 'render-studio-image');
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Render an illustration using Render Studio.'), 'render-studio-image');
  // Status/model/img2img/switch requests must NOT hit direct generation.
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Check Render Studio status and models.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Inpaint an image using Render Studio.'), null);
});
test('Auto Orchestrate routes explicit GIF Maker / GIF Story still-panel requests directly without animation capture', () => {
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Create an image for GIF Story of a whippet winking.'), 'gif-story-panel');
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Draw an illustration in GIF Maker.'), 'gif-story-panel');
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Generate a still panel for GIF Story.'), 'gif-story-panel');
  // Animation, video export, interpolation, status, and sequence prompts stay out of the still-only fast path.
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Create an animated GIF in GIF Maker.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Generate a panel and export MP4 in GIF Story.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'List GIF Story projects.'), null);
});
test('Auto Orchestrate does not hijack requests that name unsupported studios', () => {
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Create an image for my Music Studio album cover.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Create an image and send to StreamInject.'), null);
});
test('Auto Orchestrate still intercepts plain image requests and ones that merely mention the word forge', () => {
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Create an illustration of a blacksmith at a forge.'), 'image-generation');
  assert.equal(resolveDirectJinkyCreativeJob('auto-orchestrate', 'Generate an image of a whippet using Image Studio.'), 'image-generation');
});
test('Explicit Music Generation selection routes only bounded MusicGen Small instrumental prompts', () => {
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Warm ambient synth pad for 15 seconds.'), 'music-generation');
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Create a 30s calm piano instrumental.'), 'music-generation');
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', ''), null);
  // Excluded engines, features, durations, status/edit, images, and unrelated studios must fall through.
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Generate a pop song with ACE-Step.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Create vocals and lyrics for a chorus.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Use AudioCraft MusicGen Medium for this track.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Make a hybrid song combining vocals and music.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Generate thunder sound effects with AudioGen.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Separate stems using Demucs.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Create a cover song and repaint 10 to 20s.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Extend this song by 15 seconds.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Generate a 45-second ambient track.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Generate a 2 minute chill beat.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Check Music Studio status and models.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'Send audio to AudioDeck.'), null);
  assert.equal(resolveDirectJinkyCreativeJob('music-generation', 'x'.repeat(3001)), null);
});

test('resolveJinkyAutonomousRoute classifies every job mode without auto-executing chat or status queries', async () => {
  const { resolveJinkyAutonomousRoute } = await import('../src/utils/jinky-direct-job-routing.ts');

  const genChat = resolveJinkyAutonomousRoute('general-chat', 'Create an image of a dragon.');
  assert.equal(genChat.kind, 'chat');
  assert.equal(genChat.readOnly, true);

  const direct = resolveJinkyAutonomousRoute('auto-orchestrate', 'Create an image of a red fox.');
  assert.equal(direct.kind, 'direct-executor');
  assert.equal(direct.capabilityId, 'image-studio');
  assert.equal(direct.operation, 'generate');

  const dag = resolveJinkyAutonomousRoute('auto-orchestrate', 'Create an image and then turn it into a storyboard sequence.');
  assert.equal(dag.kind, 'multi-stage-dag');
  assert.equal(dag.requiresApproval, true);

  const inpaint = resolveJinkyAutonomousRoute('image-editing', 'Mask and remove object from the background.');
  assert.equal(inpaint.kind, 'task-plan');
  assert.equal(inpaint.operation, 'inpaint');

  const audioStatus = resolveJinkyAutonomousRoute('audio-generation', 'Show project outline.');
  assert.equal(audioStatus.capabilityId, 'audio-deck-read');
  assert.equal(audioStatus.operation, 'project-outline');
  assert.equal(audioStatus.readOnly, true);

  const audioWrite = resolveJinkyAutonomousRoute('audio-generation', 'Create a new speaker profile.');
  assert.equal(audioWrite.capabilityId, 'audio-deck');
  assert.equal(audioWrite.operation, 'add-speaker');
  assert.equal(audioWrite.requiresApproval, true);

  const musicCancel = resolveJinkyAutonomousRoute('music-generation', 'Cancel the running MusicGen job.');
  assert.equal(musicCancel.capabilityId, 'music-studio-control');
  assert.equal(musicCancel.operation, 'cancel-musicgen-generation');

  const musicStatus = resolveJinkyAutonomousRoute('music-generation', 'Check Music Studio status.');
  assert.equal(musicStatus.capabilityId, 'music-studio-read');
  assert.equal(musicStatus.operation, 'inspect-status');
  assert.equal(musicStatus.readOnly, true);

  const gifStatus = resolveJinkyAutonomousRoute('gif-animation', 'List GIF Story projects.');
  assert.equal(gifStatus.capabilityId, 'gif-story-read');
  assert.equal(gifStatus.operation, 'gif-story-project-index');

  const blenderStatus = resolveJinkyAutonomousRoute('3d-assets', 'Check Blender status.');
  assert.equal(blenderStatus.capabilityId, 'blender-read');
  assert.equal(blenderStatus.operation, 'inspect-status');
  assert.equal(blenderStatus.readOnly, true);

  const blenderStyled = resolveJinkyAutonomousRoute('3d-assets', 'Make a brushed steel bevel cube.');
  assert.equal(blenderStyled.capabilityId, 'blender');
  assert.equal(blenderStyled.operation, 'create-styled-asset');

  const research = resolveJinkyAutonomousRoute('research', 'Inspect recent PRs.');
  assert.equal(research.capabilityId, 'github-research');
  assert.equal(research.readOnly, true);

  const web = resolveJinkyAutonomousRoute('website-builder', 'Build a landing page.');
  assert.equal(web.capabilityId, 'website-builder');
  assert.equal(web.operation, 'web-app');

  const game = resolveJinkyAutonomousRoute('game-builder', 'Build a 2D platformer.');
  assert.equal(game.capabilityId, 'game-builder');
  assert.equal(game.operation, 'game');

  const project = resolveJinkyAutonomousRoute('project-builder', 'Update config file in project workspace.');
  assert.equal(project.capabilityId, 'project-workspace');
  assert.equal(project.operation, 'project-files');
});



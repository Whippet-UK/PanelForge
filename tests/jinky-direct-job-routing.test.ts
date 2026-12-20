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



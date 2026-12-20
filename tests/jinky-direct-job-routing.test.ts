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

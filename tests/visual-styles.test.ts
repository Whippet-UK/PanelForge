import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_VISUAL_STYLE_ID,
  SHARED_VISUAL_STYLES,
  VISUAL_STYLE_CATEGORY_META,
  buildVisualStylePrompt,
  composeVisualPrompt,
  getVisualStyleById,
} from '../src/data/visualStyles.ts';
import { IMAGE_STUDIO_STYLES, IMAGE_STYLE_CATEGORIES } from '../src/data/imageStudioStyles.ts';
import { GIF_VISUAL_STYLES } from '../gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx';

test('shared visual style catalog contains all 175 unique styles across 10 categories', () => {
  assert.equal(SHARED_VISUAL_STYLES.length, 175);
  const ids = new Set(SHARED_VISUAL_STYLES.map((s) => s.id));
  assert.equal(ids.size, 175, 'Expected every style id to be unique');

  const categories = new Set(SHARED_VISUAL_STYLES.map((s) => s.category));
  assert.equal(categories.size, 10, 'Expected all 10 style categories');
  for (const cat of categories) {
    assert.ok(VISUAL_STYLE_CATEGORY_META[cat], `Missing metadata for category "${cat}"`);
  }

  const def = getVisualStyleById(DEFAULT_VISUAL_STYLE_ID);
  assert.ok(def, 'Default visual style must exist in catalog');
  assert.equal(DEFAULT_VISUAL_STYLE_ID, 'gina-v2');
});

test('Image Studio and GIF Maker share exact 175-style parity', () => {
  assert.equal(IMAGE_STUDIO_STYLES.length, 175);
  assert.equal(GIF_VISUAL_STYLES.length, 175);
  assert.deepEqual(
    IMAGE_STUDIO_STYLES.map((s) => s.id),
    SHARED_VISUAL_STYLES.map((s) => s.id),
  );
  assert.deepEqual(
    GIF_VISUAL_STYLES.map((s) => s.id),
    SHARED_VISUAL_STYLES.map((s) => s.id),
  );
  assert.equal(IMAGE_STYLE_CATEGORIES.length, 11, 'Expected All + 10 category tabs');
  assert.equal(IMAGE_STYLE_CATEGORIES[0].label, 'All (175)');
});

test('buildVisualStylePrompt composes optional style instructions cleanly', () => {
  assert.equal(buildVisualStylePrompt([]), '');
  assert.equal(buildVisualStylePrompt(['nonexistent-style-id']), '');
  const single = buildVisualStylePrompt(['gina-v2']);
  assert.ok(single.length > 0);
  const multi = buildVisualStylePrompt(['gina-v2', SHARED_VISUAL_STYLES[1].id]);
  assert.ok(multi.includes(single));
  assert.ok(multi.includes(SHARED_VISUAL_STYLES[1].prompt));
});

test('GIF Maker workspace removes obsolete Wan 2.1 panel and shows storyboard open by default', () => {
  const quickSrc = fs.readFileSync(
    path.resolve('gif-story-maker/frontend/src/components/GifMakerQuickLayout.tsx'),
    'utf8',
  );
  assert.doesNotMatch(quickSrc, /Wan 2\.1 Video Engine/i);
  assert.doesNotMatch(quickSrc, /Wan 2\.1 Scene Generation/i);
  assert.doesNotMatch(quickSrc, /Wan 2\.1 Generate/i);
  assert.match(quickSrc, /onOpenModels/);
  assert.match(quickSrc, />\s*Generate\s*</);

  const studioSrc = fs.readFileSync(
    path.resolve('gif-story-maker/frontend/src/components/GifStoryStudio.tsx'),
    'utf8',
  );
  assert.match(studioSrc, /<details\s+open[\s\S]*Storyboard preview/);
  assert.doesNotMatch(studioSrc, />Generation Controls<\/h3>/);
  assert.doesNotMatch(studioSrc, />Storyboard Timeline<\/span>/);
  assert.match(studioSrc, /onAddChapter=\{handleAddChapter\}/);
  assert.match(quickSrc, /Add Chapter/);

  const styleSelectorSrc = fs.readFileSync(
    path.resolve('gif-story-maker/frontend/src/components/GifMakerStyleSelector.tsx'),
    'utf8',
  );
  assert.match(styleSelectorSrc, /aria-expanded=\{expanded\}/);
  assert.match(styleSelectorSrc, /useState\(false\)/);
});


test('composeVisualPrompt prioritizes selected style while preserving the complete user prompt and suffix', () => {
  const userPrompt = 'slender whippet in a detailed bedroom studio with microphone, camera, ring light and warm background';
  const style = 'stylized high-end 3D animated feature-film aesthetic';
  const suffix = 'clean composition';
  const composed = composeVisualPrompt(userPrompt, style, suffix);
  assert.ok(composed.startsWith(style));
  assert.ok(composed.indexOf(userPrompt) > composed.indexOf(style));
  assert.ok(composed.endsWith(suffix));
  assert.equal(composeVisualPrompt(userPrompt, '', ''), userPrompt);
});

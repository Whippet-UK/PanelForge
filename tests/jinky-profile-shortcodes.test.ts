import test from 'node:test';
import assert from 'node:assert/strict';
import {
  expandProfileShortcodes,
  exportProfileShortcodesBundle,
  findShortcodeConflicts,
  importProfileShortcodesBundle,
  MAX_EXPANDED_PROMPT_LENGTH,
  normalizeShortcodeSlug,
  sanitizeProfileShortcode,
  STARTER_PROFILE_SHORTCODES,
  type ProfileShortcode,
} from '../src/utils/jinkyProfileShortcodes.ts';

function makeSc(overrides: Partial<ProfileShortcode> & { slug: string; body: string }): ProfileShortcode {
  return {
    id: `id-${overrides.slug}-${overrides.scope ?? 'global'}`,
    label: overrides.label ?? overrides.slug,
    description: overrides.description ?? '',
    scope: overrides.scope ?? 'global',
    projectId: overrides.projectId ?? null,
    enabled: overrides.enabled ?? true,
    updatedAt: overrides.updatedAt ?? '2026-12-20T00:00:00.000Z',
    slug: overrides.slug,
    body: overrides.body,
  };
}

test('normalizeShortcodeSlug enforces safe lowercase trigger slugs', () => {
  assert.equal(normalizeShortcodeSlug('  ::UK English! '), 'uk-english');
  assert.equal(normalizeShortcodeSlug('Review_TS'), 'review_ts');
  assert.equal(normalizeShortcodeSlug(':::'), null);
  assert.equal(normalizeShortcodeSlug(''), null);
  assert.equal(normalizeShortcodeSlug('x'.repeat(50))?.length, 32);
});

test('expandProfileShortcodes expands single-pass whole tokens and skips code spans', () => {
  const shortcodes = [
    makeSc({ slug: 'concise', body: 'Keep it brief.' }),
    makeSc({ slug: 'nest', body: 'Should not expand ::concise again.' }),
  ];
  const result = expandProfileShortcodes(
    'Please explain this. ::concise Also test ::nest and `::concise` and ```\n::concise\n``` plus foo::concise and ::unknown.',
    shortcodes,
    null,
  );
  assert.equal(
    result.text,
    'Please explain this. Keep it brief. Also test Should not expand ::concise again. and `::concise` and ```\n::concise\n``` plus foo::concise and ::unknown.',
  );
  assert.equal(result.matches.length, 2);
  assert.deepEqual(result.unknownSlugs, ['unknown']);
  assert.equal(result.truncated, false);
});

test('project scope overrides global scope and reports conflicts explicitly', () => {
  const shortcodes = [
    makeSc({ slug: 'tone', body: 'Global tone', scope: 'global', projectId: null }),
    makeSc({ slug: 'tone', body: 'Project tone', scope: 'project', projectId: 'proj-a' }),
    makeSc({ slug: 'off', body: 'Disabled', scope: 'global', enabled: false }),
  ];
  assert.deepEqual(findShortcodeConflicts(shortcodes, 'proj-a'), ['tone']);
  assert.deepEqual(findShortcodeConflicts(shortcodes, 'proj-b'), []);

  const inA = expandProfileShortcodes('::tone ::off', shortcodes, 'proj-a');
  assert.equal(inA.text, 'Project tone ::off');
  assert.equal(inA.matches[0]?.shadowedGlobal, true);
  assert.equal(inA.matches[0]?.scope, 'project');

  const inB = expandProfileShortcodes('::tone', shortcodes, 'proj-b');
  assert.equal(inB.text, 'Global tone');
  assert.equal(inB.matches[0]?.shadowedGlobal, false);
  assert.equal(inB.matches[0]?.scope, 'global');
});

test('expandProfileShortcodes caps output at MAX_EXPANDED_PROMPT_LENGTH', () => {
  const huge = makeSc({ slug: 'big', body: 'A'.repeat(4000) });
  const input = Array.from({ length: 10 }, () => '::big').join(' ');
  const result = expandProfileShortcodes(input, [huge], null);
  assert.equal(result.truncated, true);
  assert.equal(result.text.length, MAX_EXPANDED_PROMPT_LENGTH);
});

test('import/export bundle supports skip, overwrite, rename, and rejects bad schema', () => {
  const initial = [makeSc({ slug: 'concise', body: 'Original body', label: 'Original' })];
  const bundle = exportProfileShortcodesBundle([
    makeSc({ slug: 'concise', body: 'Updated body', label: 'Updated' }),
    makeSc({ slug: 'fresh', body: 'Brand new snippet' }),
  ]);

  const skipped = importProfileShortcodesBundle(initial, bundle, 'skip');
  assert.equal(skipped.added, 1);
  assert.equal(skipped.skipped, 1);
  assert.equal(skipped.shortcodes.find((s) => s.slug === 'concise')?.body, 'Original body');

  const overwritten = importProfileShortcodesBundle(initial, bundle, 'overwrite');
  assert.equal(overwritten.added, 1);
  assert.equal(overwritten.overwritten, 1);
  assert.equal(overwritten.shortcodes.find((s) => s.slug === 'concise')?.body, 'Updated body');

  const renamed = importProfileShortcodesBundle(initial, bundle, 'rename');
  assert.equal(renamed.added, 1);
  assert.equal(renamed.renamed, 1);
  assert.ok(renamed.shortcodes.some((s) => s.slug === 'concise-2' && s.body === 'Updated body'));

  const bad = importProfileShortcodesBundle(initial, { schemaVersion: 99, shortcodes: [] }, 'skip');
  assert.equal(bad.errors.length, 1);
  assert.equal(bad.shortcodes.length, 1);
});

test('starter presets all pass sanitization cleanly', () => {
  for (const preset of STARTER_PROFILE_SHORTCODES) {
    const clean = sanitizeProfileShortcode({ ...preset, projectId: null });
    assert.ok(clean);
    assert.equal(clean.slug, preset.slug);
    assert.equal(clean.scope, 'global');
  }
});

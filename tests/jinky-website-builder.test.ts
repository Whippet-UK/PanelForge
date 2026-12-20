import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWebsite,
  sanitizeWebsiteDraft,
  sanitizeWebsiteHref,
  WEBSITE_LAYOUTS,
  WEBSITE_THEMES,
} from '../server/services/jinky-website-builder.ts';

test('builds responsive static files from structured copy', () => {
  const result = buildWebsite({ title: 'Studio', tagline: 'Welcome', sections: [{ heading: 'About', body: 'Details' }] }, {});
  assert.match(result.files['index.html'], /section-1/);
  assert.match(result.files['index.html'], /viewport/);
  assert.match(result.files['index.html'], /theme-slate layout-editorial/);
  assert.match(result.files['styles.css'], /auto-fit/);
  assert.deepEqual(result.requiredAssets, []);
});

test('preserves pinned references and lists required media without copying bytes', () => {
  const hero = { assetId: '123e4567-e89b-42d3-a456-426614174000', version: 2 };
  const result = buildWebsite(
    { title: '<Studio>', tagline: 'A & B', sections: [], heroAlt: 'Hero "banner" <1>' },
    { hero },
    { hero: 'png' },
  );
  assert.deepEqual(result.assetPlan.hero, hero);
  assert.equal(result.requiredAssets[0].fileName, 'assets/hero.png');
  assert.match(result.files['index.html'], /&lt;Studio&gt;/);
  assert.match(result.files['index.html'], /A &amp; B/);
  assert.match(result.files['index.html'], /alt="Hero &quot;banner&quot; &lt;1&gt;"/);
});

test('supports all 5 themes and 3 responsive layouts', () => {
  for (const theme of WEBSITE_THEMES) {
    for (const layout of WEBSITE_LAYOUTS) {
      const result = buildWebsite(
        {
          title: 'Theme Test',
          tagline: 'Copy',
          theme,
          layout,
          sections: [{ heading: 'One', body: 'Alpha' }, { heading: 'Two', body: 'Beta' }],
          footerNote: 'Local build <ok>',
        },
        {},
      );
      assert.match(result.files['index.html'], new RegExp(`theme-${theme} layout-${layout}`));
      assert.match(result.files['index.html'], /Local build &lt;ok&gt;/);
      assert.match(result.files['styles.css'], /--accent:/);
    }
  }
});

test('sanitizes CTA links and blocks unsafe schemes', () => {
  assert.equal(sanitizeWebsiteHref('#section-1'), '#section-1');
  assert.equal(sanitizeWebsiteHref('/about'), '/about');
  assert.equal(sanitizeWebsiteHref('https://example.com/demo'), 'https://example.com/demo');
  assert.equal(sanitizeWebsiteHref('mailto:hello@example.com'), 'mailto:hello@example.com');
  assert.equal(sanitizeWebsiteHref('javascript:alert(1)'), null);
  assert.equal(sanitizeWebsiteHref('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeWebsiteHref('//evil.example/x'), null);

  const safe = buildWebsite(
    { title: 'CTA', tagline: 'Go', sections: [], ctaLabel: 'Visit', ctaHref: 'https://example.com' },
    {},
  );
  assert.match(safe.files['index.html'], /class="cta" href="https:\/\/example\.com" rel="noopener noreferrer"/);

  const unsafe = buildWebsite(
    { title: 'CTA', tagline: 'Go', sections: [], ctaLabel: 'Bad', ctaHref: 'javascript:alert(1)' },
    {},
  );
  assert.doesNotMatch(unsafe.files['index.html'], /javascript:/);
  assert.doesNotMatch(unsafe.files['index.html'], /class="cta"/);
});

test('sanitizeWebsiteDraft defaults invalid theme/layout and preserves valid fields', () => {
  const draft = sanitizeWebsiteDraft({
    title: 'My Site',
    tagline: 'Tag',
    theme: 'invalid-theme;body{}',
    layout: 'grid-invalid',
    sections: [{ heading: 'Intro', body: 'Hello' }],
    ctaLabel: '  Start  ',
    ctaHref: ' #section-1 ',
    heroAlt: 'Preview',
    footerNote: 'Footer',
  });
  assert.ok(draft);
  assert.equal(draft.theme, 'slate');
  assert.equal(draft.layout, 'editorial');
  assert.equal(draft.ctaLabel, 'Start');
  assert.equal(draft.ctaHref, '#section-1');
  assert.equal(draft.heroAlt, 'Preview');
  assert.equal(draft.footerNote, 'Footer');
});

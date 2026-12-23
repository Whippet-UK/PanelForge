import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWebsite,
  MAX_WEBSITE_PAGES,
  normalizeWebsiteSlug,
  resolveWebsitePages,
  sanitizeWebsiteDraft,
  sanitizeWebsiteHref,
  WEBSITE_LAYOUTS,
  WEBSITE_THEMES,
} from '../server/services/jinky-website-builder.ts';

test('builds responsive static files from structured copy', () => {
  const result = buildWebsite({ title: 'Studio', tagline: 'Welcome', sections: [{ heading: 'About', body: 'Details' }] }, {});
  assert.deepEqual(Object.keys(result.files).sort(), ['index.html', 'styles.css']);
  assert.match(result.files['index.html'], /section-1/);
  assert.match(result.files['index.html'], /viewport/);
  assert.match(result.files['index.html'], /theme-slate layout-editorial/);
  assert.doesNotMatch(result.files['index.html'], /class="site-nav"/);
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
  assert.equal(draft.pages, undefined);
});

test('normalizeWebsiteSlug normalizes valid slugs and rejects reserved stems', () => {
  assert.equal(normalizeWebsiteSlug('  About Us! '), 'about-us');
  assert.equal(normalizeWebsiteSlug('Docs__v2'), 'docs-v2');
  assert.equal(normalizeWebsiteSlug('index'), null);
  assert.equal(normalizeWebsiteSlug('INDEX'), null);
  assert.equal(normalizeWebsiteSlug('styles'), null);
  assert.equal(normalizeWebsiteSlug('///'), null);
  assert.equal(normalizeWebsiteSlug('a'.repeat(80))?.length, 48);
});

test('builds multi-page site with shared navigation, escaping, and deduplication', () => {
  const result = buildWebsite(
    {
      title: 'PanelForge',
      tagline: 'Home intro',
      theme: 'midnight',
      layout: 'cards',
      footerNote: 'Shared footer',
      sections: [{ heading: 'Overview', body: 'Main body' }],
      pages: [
        { slug: 'About', title: 'About <Team>', tagline: 'Who we are', sections: [{ heading: 'Story', body: 'Built locally & safely.' }] },
        { slug: 'about', title: 'Duplicate Ignored', sections: [] },
        { slug: 'index', title: 'Reserved Ignored', sections: [] },
        { slug: 'contact', title: 'Contact', sections: [{ heading: 'Email', body: 'hello@example.com' }] },
      ],
    },
    {},
  );
  assert.deepEqual(Object.keys(result.files).sort(), ['about.html', 'contact.html', 'index.html', 'styles.css']);
  assert.match(result.files['index.html'], /href="index\.html" class="active" aria-current="page">Home<\/a>/);
  assert.match(result.files['index.html'], /href="about\.html">About &lt;Team&gt;<\/a>/);
  assert.match(result.files['index.html'], /href="contact\.html">Contact<\/a>/);
  assert.match(result.files['about.html'], /href="about\.html" class="active" aria-current="page">About &lt;Team&gt;<\/a>/);
  assert.match(result.files['about.html'], /class="theme-midnight layout-cards"/);
  assert.match(result.files['about.html'], /Built locally &amp; safely\./);
  assert.match(result.files['about.html'], /Shared footer/);
  assert.doesNotMatch(result.files['index.html'], /Duplicate Ignored/);
  assert.doesNotMatch(result.files['index.html'], /Reserved Ignored/);
  assert.match(result.files['styles.css'], /nav\.site-nav a\.active/);
});

test('resolveWebsitePages caps extra pages and sanitizeWebsiteDraft keeps valid pages', () => {
  const many = Array.from({ length: MAX_WEBSITE_PAGES + 4 }, (_, i) => ({
    slug: `page-${i + 1}`,
    title: `Page ${i + 1}`,
    sections: [{ heading: 'H', body: 'B' }],
  }));
  assert.equal(resolveWebsitePages(many).length, MAX_WEBSITE_PAGES);
  const draft = sanitizeWebsiteDraft({
    title: 'Multi',
    tagline: 'Tag',
    sections: [],
    pages: [{ slug: 'FAQ', title: 'FAQ', tagline: 'Answers', sections: [{ heading: 'Q1', body: 'A1' }] }],
  });
  assert.ok(draft?.pages);
  assert.equal(draft.pages.length, 1);
  assert.equal(draft.pages[0].slug, 'faq');
  assert.equal(draft.pages[0].tagline, 'Answers');
});

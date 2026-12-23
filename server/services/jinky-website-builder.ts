import { readWebsiteAssetPlan, type WebsiteAssetPlan, type WebsiteAssetRole, WEBSITE_ASSET_ROLES } from './jinky-website-assets.ts';

export const WEBSITE_THEMES = ['slate', 'crimson', 'forest', 'sunset', 'midnight'] as const;
export type WebsiteTheme = (typeof WEBSITE_THEMES)[number];

export const WEBSITE_LAYOUTS = ['editorial', 'cards', 'split'] as const;
export type WebsiteLayout = (typeof WEBSITE_LAYOUTS)[number];

export const MAX_WEBSITE_PAGES = 10;

export interface WebsiteSection {
  heading: string;
  body: string;
}

export interface WebsitePage {
  slug: string;
  title: string;
  tagline?: string;
  sections: WebsiteSection[];
}

export interface WebsiteDraft {
  title: string;
  tagline: string;
  sections: WebsiteSection[];
  pages?: WebsitePage[];
  theme?: WebsiteTheme;
  layout?: WebsiteLayout;
  ctaLabel?: string;
  ctaHref?: string;
  heroAlt?: string;
  footerNote?: string;
}

export interface WebsiteBuild {
  files: Record<string, string>;
  assetPlan: WebsiteAssetPlan;
  requiredAssets: Array<{ role: WebsiteAssetRole; assetId: string; version: number; fileName: string }>;
}

interface ThemeColors {
  bg: string;
  surface: string;
  text: string;
  muted: string;
  headerBg: string;
  headerText: string;
  accent: string;
  accentText: string;
  border: string;
}

const THEME_PALETTES: Record<WebsiteTheme, ThemeColors> = {
  slate: {
    bg: '#f5f7fb',
    surface: '#ffffff',
    text: '#172033',
    muted: '#475569',
    headerBg: '#172033',
    headerText: '#ffffff',
    accent: '#2563eb',
    accentText: '#ffffff',
    border: '#cbd5e1',
  },
  crimson: {
    bg: '#0b0f15',
    surface: '#141a24',
    text: '#f1f5f9',
    muted: '#94a3b8',
    headerBg: '#090c11',
    headerText: '#f8fafc',
    accent: '#ef4444',
    accentText: '#ffffff',
    border: '#2b3446',
  },
  forest: {
    bg: '#f2f7f3',
    surface: '#ffffff',
    text: '#12261a',
    muted: '#3f5a49',
    headerBg: '#14532d',
    headerText: '#ecfdf5',
    accent: '#15803d',
    accentText: '#ffffff',
    border: '#bbf7d0',
  },
  sunset: {
    bg: '#fff7ed',
    surface: '#ffffff',
    text: '#2d1608',
    muted: '#7c2d12',
    headerBg: '#431407',
    headerText: '#ffedd5',
    accent: '#c2410c',
    accentText: '#ffffff',
    border: '#fed7aa',
  },
  midnight: {
    bg: '#090d16',
    surface: '#111827',
    text: '#e2e8f0',
    muted: '#94a3b8',
    headerBg: '#05080f',
    headerText: '#f8fafc',
    accent: '#0284c7',
    accentText: '#ffffff',
    border: '#1e293b',
  },
};

const escapeText = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * Validate a call-to-action link destination.
 * Allows only #anchors, relative /paths, http(s):// URLs, and mailto: addresses.
 * Rejects javascript:, data:, vbscript:, control chars, and malformed URLs.
 */
export function sanitizeWebsiteHref(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (trimmed.startsWith('#')) {
    return /^#[a-zA-Z0-9._:-]+$/.test(trimmed) ? trimmed : null;
  }
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Normalize a sub-page URL slug into a safe lowercase filename stem.
 * Rejects empty values and reserved stems ('index', 'styles').
 */
export function normalizeWebsiteSlug(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const slug = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (!slug || slug === 'index' || slug === 'styles') return null;
  return slug;
}

function sanitizeSections(raw: unknown): WebsiteSection[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is WebsiteSection => Boolean(s && typeof s === 'object' && typeof s.heading === 'string' && typeof s.body === 'string'))
    .slice(0, 20)
    .map((s) => ({ heading: s.heading.slice(0, 500), body: s.body.slice(0, 50000) }));
}

export function resolveWebsitePages(rawPages: unknown): WebsitePage[] {
  if (!Array.isArray(rawPages)) return [];
  const seen = new Set<string>();
  const pages: WebsitePage[] = [];
  for (const candidate of rawPages) {
    if (pages.length >= MAX_WEBSITE_PAGES) break;
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
    const p = candidate as Record<string, unknown>;
    const slug = normalizeWebsiteSlug(p.slug);
    if (!slug || seen.has(slug)) continue;
    if (typeof p.title !== 'string') continue;
    seen.add(slug);
    const page: WebsitePage = {
      slug,
      title: p.title.slice(0, 200),
      sections: sanitizeSections(p.sections),
    };
    if (typeof p.tagline === 'string' && p.tagline.trim()) {
      page.tagline = p.tagline.slice(0, 20000);
    }
    pages.push(page);
  }
  return pages;
}

export function sanitizeWebsiteDraft(raw: unknown): WebsiteDraft | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.title !== 'string' || typeof d.tagline !== 'string' || !Array.isArray(d.sections)) return null;
  const sections = sanitizeSections(d.sections);
  const theme: WebsiteTheme =
    typeof d.theme === 'string' && (WEBSITE_THEMES as readonly string[]).includes(d.theme)
      ? (d.theme as WebsiteTheme)
      : 'slate';
  const layout: WebsiteLayout =
    typeof d.layout === 'string' && (WEBSITE_LAYOUTS as readonly string[]).includes(d.layout)
      ? (d.layout as WebsiteLayout)
      : 'editorial';
  const draft: WebsiteDraft = {
    title: d.title.slice(0, 500),
    tagline: d.tagline.slice(0, 20000),
    sections,
    theme,
    layout,
  };
  const pages = resolveWebsitePages(d.pages);
  if (pages.length > 0) draft.pages = pages;
  if (typeof d.ctaLabel === 'string' && d.ctaLabel.trim()) draft.ctaLabel = d.ctaLabel.trim().slice(0, 80);
  if (typeof d.ctaHref === 'string' && d.ctaHref.trim()) draft.ctaHref = d.ctaHref.trim().slice(0, 500);
  if (typeof d.heroAlt === 'string' && d.heroAlt.trim()) draft.heroAlt = d.heroAlt.trim().slice(0, 240);
  if (typeof d.footerNote === 'string' && d.footerNote.trim()) draft.footerNote = d.footerNote.trim().slice(0, 400);
  return draft;
}

/** Build an original, static starter from structured copy. Media bytes are not copied here. */
export function buildWebsite(draft: WebsiteDraft, rawPlan: unknown, extensions: Partial<Record<WebsiteAssetRole, string>> = {}): WebsiteBuild {
  const assetPlan = readWebsiteAssetPlan(rawPlan);
  const requiredAssets: WebsiteBuild['requiredAssets'] = [];
  for (const role of WEBSITE_ASSET_ROLES) {
    const ref = assetPlan[role];
    const ext = extensions[role];
    if (ref && ext && /^[a-z0-9]{2,5}$/i.test(ext)) {
      requiredAssets.push({ role, ...ref, fileName: 'assets/' + role + '.' + ext.toLowerCase() });
    }
  }
  const theme: WebsiteTheme =
    draft.theme && (WEBSITE_THEMES as readonly string[]).includes(draft.theme) ? draft.theme : 'slate';
  const layout: WebsiteLayout =
    draft.layout && (WEBSITE_LAYOUTS as readonly string[]).includes(draft.layout) ? draft.layout : 'editorial';
  const colors = THEME_PALETTES[theme];
  const file = (role: WebsiteAssetRole) => requiredAssets.find((a) => a.role === role)?.fileName;
  const siteTitleText = draft.title.trim() || 'Untitled website';
  const title = escapeText(siteTitleText);
  const heroAlt = escapeText((draft.heroAlt ?? '').trim().slice(0, 240));
  const ctaLabel = (draft.ctaLabel ?? '').trim().slice(0, 80);
  const ctaHref = sanitizeWebsiteHref(draft.ctaHref);
  const ctaExternal = ctaHref ? /^https?:\/\//i.test(ctaHref) : false;
  const ctaHtml =
    ctaLabel && ctaHref
      ? `<p class="cta-wrap"><a class="cta" href="${escapeText(ctaHref)}"${ctaExternal ? ' rel="noopener noreferrer"' : ''}>${escapeText(ctaLabel)}</a></p>`
      : '';
  const footerNote = (draft.footerNote ?? '').trim().slice(0, 400);
  const footerHtml = `<footer><div class="footer-inner"><span>${title}</span>${footerNote ? `<span class="footer-note">${escapeText(footerNote)}</span>` : ''}</div></footer>`;
  const renderSections = (sections: WebsiteSection[]) =>
    sections
      .map(
        (section, i) =>
          `<section id="section-${i + 1}"><h2>${escapeText(section.heading)}</h2><p>${escapeText(section.body)}</p></section>`,
      )
      .join('\n');
  const media = (role: WebsiteAssetRole) => {
    const src = file(role);
    if (!src) return '';
    if (role === 'audio') return `<audio controls preload="none" src="${src}"></audio>`;
    if (role === 'background-video') return `<video controls preload="metadata" src="${src}"></video>`;
    return `<img src="${src}" alt="${role === 'hero' ? heroAlt : ''}" loading="${role === 'hero' ? 'eager' : 'lazy'}">`;
  };
  const extraPages = resolveWebsitePages(draft.pages);
  const isMultiPage = extraPages.length > 0;
  const renderHeader = (activeFile: string, sections: WebsiteSection[]) => {
    if (!isMultiPage) {
      const nav = sections.map((s, i) => `<a href="#section-${i + 1}">${escapeText(s.heading)}</a>`).join(' ');
      return `<header><nav aria-label="Page sections">${nav}</nav></header>`;
    }
    const siteLinks = [
      { file: 'index.html', label: 'Home' },
      ...extraPages.map((p) => ({ file: `${p.slug}.html`, label: p.title.trim() || p.slug })),
    ]
      .map(
        (link) =>
          `<a href="${link.file}"${link.file === activeFile ? ' class="active" aria-current="page"' : ''}>${escapeText(link.label)}</a>`,
      )
      .join(' ');
    const sectionLinks = sections
      .map((s, i) => (s.heading.trim() ? `<a href="#section-${i + 1}">${escapeText(s.heading)}</a>` : ''))
      .filter(Boolean)
      .join(' ');
    const subnav = sectionLinks ? `<nav class="subnav" aria-label="Page sections">${sectionLinks}</nav>` : '';
    return `<header><nav class="site-nav" aria-label="Site pages">${siteLinks}</nav>${subnav}</header>`;
  };

  const homeHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title><link rel="stylesheet" href="styles.css"></head>
<body class="theme-${theme} layout-${layout}">${renderHeader('index.html', draft.sections)}<main><div class="hero"><div><h1>${title}</h1><p class="tagline">${escapeText(draft.tagline)}</p>${ctaHtml}</div>${media('hero')}</div>
<div class="sections">
${renderSections(draft.sections)}
</div>
<div class="media-band">
${media('illustration')}
${media('animation')}
${media('background-video')}
${media('audio')}
</div>
</main>${footerHtml}</body></html>`;

  const files: Record<string, string> = { 'index.html': homeHtml };
  for (const page of extraPages) {
    const pageTitleText = page.title.trim() || page.slug;
    const pageTitle = escapeText(pageTitleText);
    const pageTagline = page.tagline?.trim() ? `<p class="tagline">${escapeText(page.tagline)}</p>` : '';
    const pageFile = `${page.slug}.html`;
    files[pageFile] = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${pageTitle} — ${title}</title><link rel="stylesheet" href="styles.css"></head>
<body class="theme-${theme} layout-${layout}">${renderHeader(pageFile, page.sections)}<main><div class="page-head"><h1>${pageTitle}</h1>${pageTagline}</div>
<div class="sections">
${renderSections(page.sections)}
</div>
</main>${footerHtml}</body></html>`;
  }

  const layoutCss =
    layout === 'cards'
      ? `.sections{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem;margin:1.5rem 0}section{padding:1.25rem;border:1px solid var(--border);border-radius:0.9rem;background:var(--surface)}section h2{margin-top:0}`
      : layout === 'split'
        ? `.sections{display:grid;gap:0}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:1rem 2rem;align-items:start;padding:1.75rem 0;border-top:1px solid var(--border)}section h2{margin:0}`
        : `.sections{display:block}section{padding:1.5rem 0;border-top:1px solid var(--border)}`;

  const multiPageCss = isMultiPage
    ? `nav.site-nav a.active{font-weight:700;text-decoration:underline;text-underline-offset:0.25rem}nav.subnav{margin-top:0.5rem;padding-top:0.5rem;border-top:1px solid rgba(255,255,255,.18);font-size:0.875rem;opacity:.9}.page-head{padding:1.75rem 0 0.75rem}`
    : '';

  const css = `:root{--bg:${colors.bg};--surface:${colors.surface};--text:${colors.text};--muted:${colors.muted};--header-bg:${colors.headerBg};--header-text:${colors.headerText};--accent:${colors.accent};--accent-text:${colors.accentText};--border:${colors.border}}*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:var(--text);background:var(--bg);line-height:1.6}header,footer{padding:1rem max(1rem,calc((100% - 72rem)/2));background:var(--header-bg);color:var(--header-text)}nav{display:flex;gap:1rem;flex-wrap:wrap}nav a{color:inherit;text-decoration:none}nav a:hover{text-decoration:underline}${multiPageCss}main{max-width:74rem;margin:auto;padding:clamp(1rem,4vw,3rem)}.hero{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,20rem),1fr));align-items:center;gap:2rem;padding:2rem 0}h1{margin:0 0 0.75rem;font-size:clamp(2rem,5vw,4rem);line-height:1.1}.tagline{color:var(--muted);font-size:clamp(1rem,1.8vw,1.25rem)}.cta-wrap{margin:1.25rem 0 0}.cta{display:inline-block;padding:0.7rem 1.25rem;border-radius:0.6rem;background:var(--accent);color:var(--accent-text);font-weight:600;text-decoration:none}.cta:hover{opacity:.92}${layoutCss}.media-band{display:grid;gap:1rem;margin-top:1.5rem}.footer-inner{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0.5rem 1rem;font-size:0.9rem}.footer-note{opacity:.8}img,video{max-width:100%;height:auto;border-radius:1rem}audio{max-width:100%}p{white-space:pre-wrap;overflow-wrap:anywhere}`;
  files['styles.css'] = css;
  return { files, assetPlan, requiredAssets };
}

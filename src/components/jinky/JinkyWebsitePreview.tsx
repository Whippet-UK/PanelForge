import React, { useEffect, useMemo, useState } from 'react';
import {
  buildWebsite,
  MAX_WEBSITE_PAGES,
  normalizeWebsiteSlug,
  sanitizeWebsiteDraft,
  sanitizeWebsiteHref,
  WEBSITE_LAYOUTS,
  WEBSITE_THEMES,
  type WebsiteDraft,
  type WebsiteLayout,
  type WebsitePage,
  type WebsiteTheme,
} from '../../../server/services/jinky-website-builder.ts';
import type { WebsiteAssetPlan } from '../../../server/services/jinky-website-assets.ts';
import type { JinkyProjectAsset, JinkyProjectHistoryEvent } from './JinkyProjectManager.tsx';
import { InfoTooltip } from '../help/InfoTooltip';

const THEME_LABELS: Record<WebsiteTheme, string> = {
  slate: 'Slate Light',
  crimson: 'Crimson Carbon',
  forest: 'Forest',
  sunset: 'Sunset',
  midnight: 'Midnight Dark',
};

const LAYOUT_LABELS: Record<WebsiteLayout, string> = {
  editorial: 'Editorial Stack',
  cards: 'Responsive Cards',
  split: 'Split Rows',
};

interface Props {
  projectId: string;
  sessionId: string;
  plan: WebsiteAssetPlan;
  assets: JinkyProjectAsset[];
  loadHistory: (projectId: string, sessionId: string) => Promise<JinkyProjectHistoryEvent[]>;
  saveDraft: (draft: WebsiteDraft, plan: WebsiteAssetPlan) => Promise<void>;
}

function readDraft(value: unknown): WebsiteDraft | null {
  return sanitizeWebsiteDraft(value);
}

export const JinkyWebsitePreview: React.FC<Props> = ({ projectId, sessionId, plan, assets, loadHistory, saveDraft }) => {
  const [draft, setDraft] = useState<WebsiteDraft>({ title: '', tagline: '', sections: [{ heading: '', body: '' }] });
  const [activePageIndex, setActivePageIndex] = useState<number>(-1);
  const [width, setWidth] = useState('desktop');
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setMessage('');
    setActivePageIndex(-1);
    setDraft({ title: '', tagline: '', sections: [{ heading: '', body: '' }] });
    if (sessionId) void loadHistory(projectId, sessionId).then(events => {
      if (cancelled) return;
      const last = [...events].reverse().find(e => e.type === 'website.draft.saved');
      const restored = readDraft(last?.data.draft);
      if (restored) setDraft(restored);
      setReady(true);
    }).catch(() => { if (!cancelled) setMessage('Could not restore the draft. Reload the session to retry.'); });
    return () => { cancelled = true; };
  }, [projectId, sessionId, loadHistory]);

  const [media, setMedia] = useState<Record<string, string>>({});
  const [mediaNotice, setMediaNotice] = useState('');
  const mediaKey = JSON.stringify([plan, assets.map(a => [a.assetId, a.version, a.mimeType, a.sizeBytes])]);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    setMedia({});
    setMediaNotice('');
    void (async () => {
      const resolved: Record<string, string> = {};
      const warnings: string[] = [];
      for (const [role, ref] of Object.entries(plan)) {
        const asset = assets.find(a => a.assetId === ref.assetId && a.version === ref.version);
        if (!asset || asset.sizeBytes > 32 * 1024 * 1024 || !/^(image\/(png|jpeg|webp|gif|avif|bmp)|audio\/[a-z0-9.+-]+|video\/(mp4|webm))$/i.test(asset.mimeType)) {
          warnings.push(role + ': unavailable, unsupported or over the 32 MB preview limit');
          continue;
        }
        try {
          const response = await fetch('/api/creative-assets/' + ref.assetId + '/' + ref.version + '/content', { signal: controller.signal });
          if (!response.ok) throw new Error('Asset unavailable');
          const blob = await response.blob();
          const url = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(new Error('Could not read asset'));
            reader.readAsDataURL(blob);
          });
          resolved[role] = url;
        } catch { warnings.push(role + ': could not load'); }
      }
      if (!cancelled) { setMedia(resolved); setMediaNotice(warnings.join('; ')); }
    })();
    return () => { cancelled = true; controller.abort(); };
    // The key tracks the exact pinned versions and relevant metadata.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaKey]);

  const pages = draft.pages ?? [];
  const activePage = activePageIndex >= 0 && activePageIndex < pages.length ? pages[activePageIndex] : null;
  const activeSlug = activePage ? normalizeWebsiteSlug(activePage.slug) : null;

  const builtPreview = useMemo(() => {
    const extensions: Parameters<typeof buildWebsite>[2] = {};
    for (const role of Object.keys(media)) extensions[role as keyof typeof extensions] = 'bin';
    const built = buildWebsite(draft, plan, extensions);
    const targetFile = activeSlug && built.files[`${activeSlug}.html`] ? `${activeSlug}.html` : 'index.html';
    let page = built.files[targetFile].replace('<link rel="stylesheet" href="styles.css">', '<style>' + built.files['styles.css'] + '</style>');
    for (const asset of built.requiredAssets) {
      const url = media[asset.role];
      if (url) page = page.replace('src="' + asset.fileName + '"', () => 'src="' + url + '"');
    }
    return {
      html: page,
      htmlFileCount: Object.keys(built.files).filter((k) => k.endsWith('.html')).length,
    };
  }, [draft, plan, media, activeSlug]);
  const html = builtPreview.html;

  const [brief, setBrief] = useState('');
  const [proposal, setProposal] = useState<WebsiteDraft | null>(null);
  const [generating, setGenerating] = useState(false);
  const propose = async () => {
    setGenerating(true);
    setProposal(null);
    setMessage('');
    try {
      const response = await fetch('/api/jinky/website/propose', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ projectId, brief }),
      });
      const result = await response.json() as { draft?: WebsiteDraft; error?: string };
      if (!response.ok || !result.draft) throw new Error(result.error || 'Proposal failed.');
      setProposal(result.draft);
      setMessage('Proposal ready for review. Your current draft has not changed.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Proposal failed.'); }
    finally { setGenerating(false); }
  };
  const [exporting, setExporting] = useState(false);
  const exportWebsite = async () => {
    setExporting(true);
    setMessage('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/website/export', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draft, plan }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(error.error || 'Website export failed.');
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'jinky-website.zip';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      setMessage(
        builtPreview.htmlFileCount > 1
          ? `Website ZIP prepared (${builtPreview.htmlFileCount} HTML pages + linked media). Review asset licences before publishing.`
          : 'Website ZIP prepared with linked media. Review asset licences before publishing.',
      );
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Website export failed.'); }
    finally { setExporting(false); }
  };

  const save = async () => {
    setSaving(true);
    try {
      await saveDraft(draft, plan);
      setMessage('Draft and current asset plan saved to this session.');
    } catch { setMessage('Could not save the draft.'); }
    finally { setSaving(false); }
  };

  const ctaHrefInvalid = Boolean(draft.ctaHref?.trim() && !sanitizeWebsiteHref(draft.ctaHref));
  const slugStatus = useMemo(() => {
    const counts = new Map<string, number>();
    return pages.map((page) => {
      const norm = normalizeWebsiteSlug(page.slug);
      if (!norm) return { norm: null as string | null, invalid: true, duplicate: false };
      const count = (counts.get(norm) ?? 0) + 1;
      counts.set(norm, count);
      return { norm, invalid: false, duplicate: count > 1 };
    });
  }, [pages]);
  const activeSlugIssue = activePageIndex >= 0 && activePageIndex < slugStatus.length ? slugStatus[activePageIndex] : null;

  const updateActivePage = (patch: Partial<WebsitePage>) => {
    if (activePageIndex < 0) return;
    setDraft(prev => {
      const list = [...(prev.pages ?? [])];
      if (!list[activePageIndex]) return prev;
      list[activePageIndex] = { ...list[activePageIndex], ...patch };
      return { ...prev, pages: list };
    });
  };

  const addPage = () => {
    if (pages.length >= MAX_WEBSITE_PAGES) return;
    const used = new Set(pages.map(p => normalizeWebsiteSlug(p.slug)).filter(Boolean));
    let n = pages.length + 1;
    while (used.has(`page-${n}`)) n += 1;
    const nextPage: WebsitePage = { slug: `page-${n}`, title: `Page ${n}`, tagline: '', sections: [{ heading: '', body: '' }] };
    setDraft(prev => ({ ...prev, pages: [...(prev.pages ?? []), nextPage] }));
    setActivePageIndex(pages.length);
  };

  const movePage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setDraft(prev => {
      const next = [...(prev.pages ?? [])];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, pages: next };
    });
    setActivePageIndex(target);
  };

  const removePage = (index: number) => {
    setDraft(prev => {
      const next = (prev.pages ?? []).filter((_, n) => n !== index);
      return { ...prev, pages: next.length ? next : undefined };
    });
    setActivePageIndex(prev => (prev === index ? -1 : prev > index ? prev - 1 : prev));
  };

  const currentSections = activePage ? activePage.sections : draft.sections;
  const setCurrentSections = (sections: WebsiteDraft['sections']) => {
    if (activePage) updateActivePage({ sections });
    else setDraft(prev => ({ ...prev, sections }));
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= currentSections.length) return;
    const next = [...currentSections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCurrentSections(next);
  };

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200 flex items-center gap-1.5">
      <span>Website draft and responsive preview</span>
      <InfoTooltip
        label="Website draft and responsive preview"
        description="Build an original single- or multi-page static HTML/CSS site (up to 10 extra pages) with shared navigation, pinned project media, 5 accessible color themes, 3 responsive layouts, safe call-to-action links, section reordering, desktop/tablet/mobile preview, and standalone ZIP export."
      />
    </summary>
    <p className="mt-2 text-[10px] text-slate-400">Edit structured copy to preview an original static page. Linked media is loaded by pinned version for preview (up to 32 MB per asset). Use the proposal action to request local model copy, then review before applying. Saving records the draft and current asset plan in project history.</p>
    <div className="mt-2 grid gap-2">
      <div className="rounded border border-slate-700 p-2">
        <label className="text-[10px] text-slate-400">Website instructions for local Jinky
          <textarea value={brief} maxLength={12000} onChange={e => setBrief(e.target.value)} placeholder="Describe the audience, page content and design direction." className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
        </label>
        <button type="button" disabled={!ready || generating || !brief.trim()} onClick={() => void propose()} className="rounded border border-slate-600 px-2 py-1 text-[10px] disabled:opacity-40">{generating ? 'Generating…' : 'Propose copy with Jinky'}</button>
        {proposal && <div className="mt-2 space-y-2 text-xs text-slate-200">
          <p><strong>{proposal.title}</strong></p><p>{proposal.tagline}</p>
          {proposal.sections.map((section, i) => <div key={i}><strong>{section.heading}</strong><p>{section.body}</p></div>)}
          <p className="text-[10px] text-slate-400">Applying replaces the current editable copy while keeping your theme, layout, CTA, and footer settings. Save separately to retain it in history.</p>
          <button type="button" onClick={() => { setDraft(prev => ({ ...prev, title: proposal.title, tagline: proposal.tagline, sections: proposal.sections })); setProposal(null); setMessage('Proposal applied to editor. Save to retain it.'); }} className="rounded border border-slate-600 px-2 py-1">Apply proposal</button>
          <button type="button" onClick={() => setProposal(null)} className="ml-2 text-slate-400">Discard</button>
        </div>}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-[10px] text-slate-400">Color theme
          <select value={draft.theme ?? 'slate'} disabled={!ready} onChange={e => setDraft({ ...draft, theme: e.target.value as WebsiteTheme })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-xs text-slate-200">
            {WEBSITE_THEMES.map(theme => <option key={theme} value={theme}>{THEME_LABELS[theme]}</option>)}
          </select>
        </label>
        <label className="text-[10px] text-slate-400">Section layout
          <select value={draft.layout ?? 'editorial'} disabled={!ready} onChange={e => setDraft({ ...draft, layout: e.target.value as WebsiteLayout })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-xs text-slate-200">
            {WEBSITE_LAYOUTS.map(layout => <option key={layout} value={layout}>{LAYOUT_LABELS[layout]}</option>)}
          </select>
        </label>
      </div>
      <div className="rounded border border-slate-700 p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={!ready}
            onClick={() => setActivePageIndex(-1)}
            className={`rounded border px-2 py-1 text-[10px] ${activePageIndex === -1 ? 'border-sky-400 bg-sky-500/20 text-sky-100' : 'border-slate-600 text-slate-300'}`}
          >
            Home (index.html)
          </button>
          {pages.map((page, i) => (
            <button
              key={i}
              type="button"
              disabled={!ready}
              onClick={() => setActivePageIndex(i)}
              className={`rounded border px-2 py-1 text-[10px] ${activePageIndex === i ? 'border-sky-400 bg-sky-500/20 text-sky-100' : 'border-slate-600 text-slate-300'} ${slugStatus[i]?.invalid || slugStatus[i]?.duplicate ? 'border-amber-400/70' : ''}`}
            >
              {page.title.trim() || page.slug || `Page ${i + 1}`}
            </button>
          ))}
          <button
            type="button"
            disabled={!ready || pages.length >= MAX_WEBSITE_PAGES}
            onClick={addPage}
            className="rounded border border-dashed border-slate-500 px-2 py-1 text-[10px] text-slate-300 disabled:opacity-40"
          >
            + Add page
          </button>
        </div>
        {pages.length > 0 && (
          <p className="mt-1.5 text-[10px] text-slate-400">
            Multi-page mode active ({pages.length + 1} HTML files). Export adds shared navigation linking Home and every unique valid sub-page.
          </p>
        )}
      </div>
      {activePage ? (
        <div className="rounded border border-slate-700 p-2 grid gap-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-[10px] text-slate-400">Page title (nav label &amp; heading)
              <input value={activePage.title} maxLength={200} disabled={!ready} onChange={e => updateActivePage({ title: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-xs text-slate-200" />
            </label>
            <label className="text-[10px] text-slate-400">Page slug (filename stem)
              <input value={activePage.slug} maxLength={80} disabled={!ready} placeholder="e.g. about" onChange={e => updateActivePage({ slug: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-xs text-slate-200" />
              {activeSlugIssue?.invalid && <span className="mt-0.5 block text-[10px] text-amber-300">Skipped in export: use letters, numbers, or hyphens (not &quot;index&quot; or &quot;styles&quot;).</span>}
              {activeSlugIssue?.duplicate && <span className="mt-0.5 block text-[10px] text-amber-300">Skipped in export: duplicate slug ({activeSlugIssue.norm}.html).</span>}
              {activeSlugIssue && !activeSlugIssue.invalid && !activeSlugIssue.duplicate && <span className="mt-0.5 block text-[10px] text-slate-500">Exports as {activeSlugIssue.norm}.html</span>}
            </label>
          </div>
          <label className="text-[10px] text-slate-400">Page intro text (optional)
            <textarea value={activePage.tagline ?? ''} maxLength={20000} disabled={!ready} onChange={e => updateActivePage({ tagline: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
          </label>
          <div className="flex flex-wrap gap-3 text-[10px]">
            <button type="button" disabled={!ready || activePageIndex === 0} onClick={() => movePage(activePageIndex, -1)} className="text-slate-300 disabled:opacity-40">Move page left</button>
            <button type="button" disabled={!ready || activePageIndex === pages.length - 1} onClick={() => movePage(activePageIndex, 1)} className="text-slate-300 disabled:opacity-40">Move page right</button>
            <button type="button" disabled={!ready} onClick={() => removePage(activePageIndex)} className="text-rose-300">Remove page</button>
          </div>
        </div>
      ) : (
        <>
          <label className="text-[10px] text-slate-400">Website title
            <input value={draft.title} maxLength={500} disabled={!ready} onChange={e => setDraft({ ...draft, title: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
          </label>
          <label className="text-[10px] text-slate-400">Introductory text
            <textarea value={draft.tagline} maxLength={20000} disabled={!ready} onChange={e => setDraft({ ...draft, tagline: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-[10px] text-slate-400">CTA button label (optional)
              <input value={draft.ctaLabel ?? ''} maxLength={80} disabled={!ready} placeholder="e.g. Get in touch" onChange={e => setDraft({ ...draft, ctaLabel: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-xs text-slate-200" />
            </label>
            <label className="text-[10px] text-slate-400">CTA link (#anchor, /path, https://, mailto:)
              <input value={draft.ctaHref ?? ''} maxLength={500} disabled={!ready} placeholder="#section-1" onChange={e => setDraft({ ...draft, ctaHref: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-xs text-slate-200" />
              {ctaHrefInvalid && <span className="mt-0.5 block text-[10px] text-amber-300">Ignored in preview/export: use #anchor, /path, http(s)://, or mailto:.</span>}
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-[10px] text-slate-400">Hero image alt text (accessibility)
              <input value={draft.heroAlt ?? ''} maxLength={240} disabled={!ready} placeholder="Describe the hero image" onChange={e => setDraft({ ...draft, heroAlt: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-xs text-slate-200" />
            </label>
            <label className="text-[10px] text-slate-400">Footer note (optional)
              <input value={draft.footerNote ?? ''} maxLength={400} disabled={!ready} placeholder="e.g. Built locally with PanelForge" onChange={e => setDraft({ ...draft, footerNote: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-xs text-slate-200" />
            </label>
          </div>
        </>
      )}
      {currentSections.map((section, i) => <div key={i} className="rounded border border-slate-700 p-2">
        <label className="text-[10px] text-slate-400">Section heading
          <input value={section.heading} maxLength={500} disabled={!ready} onChange={e => setCurrentSections(currentSections.map((s, n) => n === i ? { ...s, heading: e.target.value } : s))} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
        </label>
        <label className="text-[10px] text-slate-400">Section text
          <textarea value={section.body} maxLength={50000} disabled={!ready} onChange={e => setCurrentSections(currentSections.map((s, n) => n === i ? { ...s, body: e.target.value } : s))} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
        </label>
        <div className="mt-1 flex flex-wrap gap-3 text-[10px]">
          <button type="button" disabled={!ready || i === 0} onClick={() => moveSection(i, -1)} className="text-slate-300 disabled:opacity-40">Move up</button>
          <button type="button" disabled={!ready || i === currentSections.length - 1} onClick={() => moveSection(i, 1)} className="text-slate-300 disabled:opacity-40">Move down</button>
          <button type="button" disabled={!ready} onClick={() => setCurrentSections(currentSections.filter((_, n) => n !== i))} className="text-slate-400">Remove section</button>
        </div>
      </div>)}
      <div className="flex flex-wrap gap-2 items-center">
        <button type="button" disabled={!ready || currentSections.length >= 20} onClick={() => setCurrentSections([...currentSections, { heading: '', body: '' }])} className="rounded border border-slate-600 px-2 py-1 text-[10px]">Add section</button>
        <button type="button" disabled={!ready || saving} onClick={() => void save()} className="rounded border border-slate-600 px-2 py-1 text-[10px]">Save draft</button>
        <button type="button" disabled={!ready || exporting || !draft.title.trim()} onClick={() => void exportWebsite()} className="rounded border border-slate-600 px-2 py-1 text-[10px]">{exporting ? 'Exporting…' : builtPreview.htmlFileCount > 1 ? `Export website ZIP (${builtPreview.htmlFileCount} pages)` : 'Export website ZIP'}</button>
        {pages.length > 0 && (
          <label className="text-[10px] text-slate-400">Preview page
            <select value={String(activePageIndex)} onChange={e => setActivePageIndex(Number(e.target.value))} className="ml-2 rounded bg-[#0B0F15] p-1 text-slate-200">
              <option value="-1">Home (index.html)</option>
              {pages.map((p, i) => (
                <option key={i} value={String(i)} disabled={slugStatus[i]?.invalid || slugStatus[i]?.duplicate}>
                  {p.title.trim() || p.slug} ({slugStatus[i]?.norm ?? 'invalid'}.html)
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="text-[10px] text-slate-400">Preview width
          <select value={width} onChange={e => setWidth(e.target.value)} className="ml-2 rounded bg-[#0B0F15] p-1 text-slate-200">
            <option value="desktop">Desktop</option><option value="tablet">Tablet</option><option value="mobile">Mobile</option>
          </select>
        </label>
      </div>
      <div className="overflow-auto">
        <iframe title="Isolated website draft preview" sandbox="" srcDoc={html} style={{ width: width === 'mobile' ? 375 : width === 'tablet' ? 768 : 1280, maxWidth: 'none', height: 360, border: '1px solid #475569', background: 'white' }} />
      </div>
      {mediaNotice && <p role="status" className="text-[10px] text-amber-300">{mediaNotice}</p>}
      {message && <p role="status" className="text-[10px] text-slate-300">{message}</p>}
    </div>
  </details>;
};

import React, { useEffect, useMemo, useState } from 'react';
import { buildWebsite, type WebsiteDraft } from '../../../server/services/jinky-website-builder.ts';
import type { WebsiteAssetPlan } from '../../../server/services/jinky-website-assets.ts';
import type { JinkyProjectAsset, JinkyProjectHistoryEvent } from './JinkyProjectManager.tsx';

interface Props {
  projectId: string;
  sessionId: string;
  plan: WebsiteAssetPlan;
  assets: JinkyProjectAsset[];
  loadHistory: (projectId: string, sessionId: string) => Promise<JinkyProjectHistoryEvent[]>;
  saveDraft: (draft: WebsiteDraft, plan: WebsiteAssetPlan) => Promise<void>;
}

function readDraft(value: unknown): WebsiteDraft | null {
  if (!value || typeof value !== 'object') return null;
  const d = value as Record<string, unknown>;
  if (typeof d.title !== 'string' || typeof d.tagline !== 'string' || !Array.isArray(d.sections)) return null;
  const sections = d.sections.filter((s): s is { heading: string; body: string } =>
    Boolean(s && typeof s === 'object' && typeof s.heading === 'string' && typeof s.body === 'string'));
  return { title: d.title, tagline: d.tagline, sections };
}

export const JinkyWebsitePreview: React.FC<Props> = ({ projectId, sessionId, plan, assets, loadHistory, saveDraft }) => {
  const [draft, setDraft] = useState<WebsiteDraft>({ title: '', tagline: '', sections: [{ heading: '', body: '' }] });
  const [width, setWidth] = useState('desktop');
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setMessage('');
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

  const html = useMemo(() => {
    const extensions: Parameters<typeof buildWebsite>[2] = {};
    for (const role of Object.keys(media)) extensions[role as keyof typeof extensions] = 'bin';
    const built = buildWebsite(draft, plan, extensions);
    let page = built.files['index.html'].replace('<link rel="stylesheet" href="styles.css">', '<style>' + built.files['styles.css'] + '</style>');
    for (const asset of built.requiredAssets) {
      const url = media[asset.role];
      if (url) page = page.replace('src="' + asset.fileName + '"', () => 'src="' + url + '"');
    }
    return page;
  }, [draft, plan, media]);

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
      setMessage('Website ZIP prepared with linked media. Review asset licences before publishing.');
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

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Website draft and responsive preview</summary>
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
          <p className="text-[10px] text-slate-400">Applying replaces the current editable draft. Save separately to retain it in history.</p>
          <button type="button" onClick={() => { setDraft(proposal); setProposal(null); setMessage('Proposal applied to editor. Save to retain it.'); }} className="rounded border border-slate-600 px-2 py-1">Apply proposal</button>
          <button type="button" onClick={() => setProposal(null)} className="ml-2 text-slate-400">Discard</button>
        </div>}
      </div>
      <label className="text-[10px] text-slate-400">Website title
        <input value={draft.title} disabled={!ready} onChange={e => setDraft({ ...draft, title: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
      </label>
      <label className="text-[10px] text-slate-400">Introductory text
        <textarea value={draft.tagline} disabled={!ready} onChange={e => setDraft({ ...draft, tagline: e.target.value })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
      </label>
      {draft.sections.map((section, i) => <div key={i} className="rounded border border-slate-700 p-2">
        <label className="text-[10px] text-slate-400">Section heading
          <input value={section.heading} disabled={!ready} onChange={e => setDraft({ ...draft, sections: draft.sections.map((s, n) => n === i ? { ...s, heading: e.target.value } : s) })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
        </label>
        <label className="text-[10px] text-slate-400">Section text
          <textarea value={section.body} disabled={!ready} onChange={e => setDraft({ ...draft, sections: draft.sections.map((s, n) => n === i ? { ...s, body: e.target.value } : s) })} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
        </label>
        <button type="button" disabled={!ready} onClick={() => setDraft({ ...draft, sections: draft.sections.filter((_, n) => n !== i) })} className="text-[10px] text-slate-400">Remove section</button>
      </div>)}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!ready || draft.sections.length >= 20} onClick={() => setDraft({ ...draft, sections: [...draft.sections, { heading: '', body: '' }] })} className="rounded border border-slate-600 px-2 py-1 text-[10px]">Add section</button>
        <button type="button" disabled={!ready || saving} onClick={() => void save()} className="rounded border border-slate-600 px-2 py-1 text-[10px]">Save draft</button>
        <button type="button" disabled={!ready || exporting || !draft.title.trim()} onClick={() => void exportWebsite()} className="rounded border border-slate-600 px-2 py-1 text-[10px]">{exporting ? 'Exporting…' : 'Export website ZIP'}</button>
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

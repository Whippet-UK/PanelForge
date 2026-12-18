import React, { useEffect, useMemo, useState } from 'react';
import { buildWebsite, type WebsiteDraft } from '../../../jinky-website-builder.ts';
import type { WebsiteAssetPlan } from '../../../jinky-website-assets.ts';
import type { JinkyProjectHistoryEvent } from './JinkyProjectManager.tsx';

interface Props {
  projectId: string;
  sessionId: string;
  plan: WebsiteAssetPlan;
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

export const JinkyWebsitePreview: React.FC<Props> = ({ projectId, sessionId, plan, loadHistory, saveDraft }) => {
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

  const html = useMemo(() => {
    const built = buildWebsite(draft, plan);
    return built.files['index.html'].replace('<link rel="stylesheet" href="styles.css">', '<style>' + built.files['styles.css'] + '</style>');
  }, [draft, plan]);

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
    <p className="mt-2 text-[10px] text-slate-400">Edit structured copy to preview an original static page. This preview does not yet load linked media or call the local model. Saving records the draft and current asset plan in project history.</p>
    <div className="mt-2 grid gap-2">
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
        <label className="text-[10px] text-slate-400">Preview width
          <select value={width} onChange={e => setWidth(e.target.value)} className="ml-2 rounded bg-[#0B0F15] p-1 text-slate-200">
            <option value="desktop">Desktop</option><option value="tablet">Tablet</option><option value="mobile">Mobile</option>
          </select>
        </label>
      </div>
      <div className="overflow-auto">
        <iframe title="Isolated website draft preview" sandbox="" srcDoc={html} style={{ width: width === 'mobile' ? 375 : width === 'tablet' ? 768 : 1280, maxWidth: '100%', height: 360, border: '1px solid #475569', background: 'white' }} />
      </div>
      {message && <p role="status" className="text-[10px] text-slate-300">{message}</p>}
    </div>
  </details>;
};

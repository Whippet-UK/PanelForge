import { JinkyWebsitePreview } from './JinkyWebsitePreview.tsx';
import type { WebsiteDraft } from '../../../server/services/jinky-website-builder.ts';
import React, { useEffect, useState } from 'react';
import { acceptsWebsiteAsset, readWebsiteAssetPlan, WEBSITE_ASSET_ROLES, type WebsiteAssetPlan, type WebsiteAssetRole } from '../../../server/services/jinky-website-assets.ts';
import type { JinkyProjectAsset, JinkyProjectHistoryEvent } from './JinkyProjectManager.tsx';

const LABELS: Record<WebsiteAssetRole, string> = {
  hero: 'Hero image', illustration: 'Supporting image', animation: 'Animation',
  'background-video': 'Background video', audio: 'Audio',
};

interface Props {
  projectId: string;
  sessionId: string;
  assets: JinkyProjectAsset[];
  loadHistory: (projectId: string, sessionId: string) => Promise<JinkyProjectHistoryEvent[]>;
  savePlan: (plan: WebsiteAssetPlan) => Promise<void>;
  saveDraft: (draft: WebsiteDraft, plan: WebsiteAssetPlan) => Promise<void>;
}

export const JinkyWebsiteAssetPlanner: React.FC<Props> = ({ projectId, sessionId, assets, loadHistory, savePlan, saveDraft }) => {
  const [plan, setPlan] = useState<WebsiteAssetPlan>({});
  const [ready, setReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setPlan({});
    setDirty(false);
    setMessage('');
    if (!sessionId) return;
    void loadHistory(projectId, sessionId).then(events => {
      if (cancelled) return;
      const last = [...events].reverse().find(event => event.type === 'website.assets.planned' || event.type === 'website.draft.saved');
      setPlan(readWebsiteAssetPlan(last?.data.plan));
      setReady(true);
    }).catch(() => { if (!cancelled) setMessage('Could not restore the website asset plan. Reload the session to retry.'); });
    return () => { cancelled = true; };
  }, [projectId, sessionId, loadHistory]);

  const select = (role: WebsiteAssetRole, value: string) => {
    const next = { ...plan };
    if (!value) delete next[role];
    else {
      const [assetId, version] = value.split('@');
      next[role] = { assetId, version: Number(version) };
    }
    setPlan(next);
    setDirty(true);
    setMessage('');
  };

  const save = async () => {
    setSaving(true);
    setMessage('');
    try {
      await savePlan(plan);
      setDirty(false);
      setMessage('Website asset plan saved to this history session.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the asset plan.');
    } finally { setSaving(false); }
  };

  return (
    <>
    <details className="mt-3 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer text-xs text-slate-200">Website asset planning</summary>
      <p className="mt-2 text-[10px] text-slate-400">Assign linked project assets to website roles. Plans pin exact versions and are saved in the current history session. This does not generate a website yet.</p>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {WEBSITE_ASSET_ROLES.map(role => {
          const candidates = assets.filter(asset => acceptsWebsiteAsset(role, asset.mediaFamily as Parameters<typeof acceptsWebsiteAsset>[1]));
          const ref = plan[role];
          const value = ref ? ref.assetId + '@' + ref.version : '';
          const missing = Boolean(value && !candidates.some(asset => asset.assetId + '@' + asset.version === value));
          return <label key={role} className="text-[10px] text-slate-400">{LABELS[role]}
            <select value={value} disabled={!ready || saving} onChange={event => select(role, event.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] p-1.5 text-slate-200">
              <option value="">Not assigned</option>
              {missing && <option value={value}>Unavailable project reference</option>}
              {candidates.map(asset => <option key={asset.assetId + '@' + asset.version} value={asset.assetId + '@' + asset.version}>{asset.name} · v{asset.version} · {asset.licensing?.status ?? 'unverified'}</option>)}
            </select>
          </label>;
        })}
      </div>
      <button type="button" disabled={!ready || !dirty || saving} onClick={() => void save()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">{saving ? 'Saving…' : 'Save asset plan'}</button>
      {message && <p role="status" className="mt-1 text-[10px] text-slate-300">{message}</p>}
    </details>
    <JinkyWebsitePreview assets={assets} projectId={projectId} sessionId={sessionId} plan={plan} loadHistory={loadHistory} saveDraft={saveDraft} />
    </>
  );
};

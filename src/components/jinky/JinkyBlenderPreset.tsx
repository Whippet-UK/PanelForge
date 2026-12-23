import React, { useState } from 'react';

const PRIMITIVES = ['sphere', 'cube', 'cylinder', 'cone', 'torus'] as const;

export const JinkyBlenderPreset: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record }) => {
  const [status, setStatus] = useState<{ available: boolean; reason: string } | null>(null);
  const [primitive, setPrimitive] = useState<(typeof PRIMITIVES)[number]>('sphere');
  const [mode, setMode] = useState('both');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const check = async () => {
    try { const r = await fetch('/api/jinky/blender/preset-status'); if (!r.ok) throw new Error(); setStatus(await r.json()); }
    catch { setStatus({ available: false, reason: 'Could not check Blender status.' }); }
  };
  const generate = async () => {
    setBusy(true); setNotice('');
    try {
      const r = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/blender/preset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode, primitive }) });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error || 'Blender failed.');
      setNotice('Generated ' + result.assets.length + ' asset(s).');
      try { await record('blender.preset.generated', { jobId: result.jobId, primitive, mode, assets: result.assets.map((a: { assetId: string; version: number }) => ({ assetId: a.assetId, version: a.version })) }); }
      catch { setNotice('Assets generated, but history recording failed.'); }
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Blender failed.'); }
    finally { setBusy(false); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Blender asset preset</summary>
    <p className="mt-2 text-[10px] text-slate-400">Generate a fixed primitive (sphere, cube, cylinder, cone or torus) as a transparent PNG, GLB or both. CPU rendering may take time. Accepts either an executable or install folder in <code>BLENDER_PATH</code> (for example <code>C:\Program Files\Blender Foundation\Blender 5.3\blender.exe</code>; auto-checked at that Windows default when unset). No arbitrary scripts are run.</p>
    <button type="button" onClick={() => void check()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-xs">Check Blender</button>
    {status && <p className="text-xs text-slate-400">{status.reason}</p>}
    <select aria-label="Primitive shape" value={primitive} onChange={e => setPrimitive(e.target.value as (typeof PRIMITIVES)[number])} className="mt-2 mr-2 bg-[#0B0F15] p-1 text-xs">
      {PRIMITIVES.map(item => <option key={item} value={item}>{item}</option>)}
    </select>
    <select aria-label="Output mode" value={mode} onChange={e => setMode(e.target.value)} className="mt-2 bg-[#0B0F15] p-1 text-xs">
      <option value="2d_sprite">PNG sprite</option><option value="3d_glb">GLB model</option><option value="both">Both</option>
    </select>
    <button type="button" disabled={!status?.available || busy} onClick={() => void generate()} className="ml-2 rounded border border-slate-600 px-2 py-1 text-xs disabled:opacity-40">{busy ? 'Rendering…' : 'Generate preset'}</button>
    {notice && <p role="status" className="text-xs text-slate-300">{notice}</p>}
  </details>;
};

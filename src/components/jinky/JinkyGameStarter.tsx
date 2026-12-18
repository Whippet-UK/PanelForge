import React, { useMemo, useState } from 'react';
import { buildPlatformer } from '../../../server/services/jinky-game-starter.ts';

export const JinkyGameStarter: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record }) => {
  const [title, setTitle] = useState('Platform adventure');
  const [show, setShow] = useState(false);
  const [notice, setNotice] = useState('');
  const files = useMemo(() => buildPlatformer(title), [title]);
  const preview = useMemo(() => files['index.html'].replace('<script src="game.js"></script>', () => '<script>' + files['game.js'] + '</script>'), [files]);
  const exportGame = async () => {
    setNotice('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/game-starter/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) });
      if (!response.ok) throw new Error((await response.json()).error || 'Export failed.');
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement('a'); a.href = url; a.download = 'platformer.zip'; a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      try { await record('game.starter.exported', { title }); setNotice('ZIP prepared.'); }
      catch { setNotice('ZIP prepared, but history recording failed.'); }
    } catch (e) { setNotice(e instanceof Error ? e.message : 'Export failed.'); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">2D platformer starter</summary>
    <p className="mt-2 text-[10px] text-slate-400">An offline Canvas starter with keyboard and touch controls. This is a fixed template, not model-generated game logic.</p>
    <label className="block text-xs text-slate-300">Game title<input value={title} maxLength={100} onChange={e => setTitle(e.target.value)} className="mt-1 w-full bg-[#0B0F15] p-1" /></label>
    <div className="mt-2 flex gap-2">
      <button type="button" onClick={() => setShow(!show)} className="rounded border border-slate-600 px-2 py-1 text-xs">{show ? 'Close preview' : 'Open preview'}</button>
      <button type="button" onClick={() => void exportGame()} className="rounded border border-slate-600 px-2 py-1 text-xs">Export ZIP</button>
    </div>
    {show && <iframe title="Isolated platformer preview" sandbox="allow-scripts" srcDoc={preview} className="mt-2 h-96 w-full rounded border border-slate-700" />}
    {notice && <p role="status" className="text-xs text-slate-400">{notice}</p>}
  </details>;
};

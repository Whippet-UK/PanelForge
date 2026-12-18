import React, { useState } from 'react';
import type { JinkyProjectHistoryEvent } from '../../types/jinkyProjects.ts';

export const JinkyActionFeed: React.FC<{ projectId: string; sessionId: string; loadHistory: (projectId: string, sessionId: string) => Promise<JinkyProjectHistoryEvent[]> }> = ({ projectId, sessionId, loadHistory }) => {
  const [events, setEvents] = useState<JinkyProjectHistoryEvent[] | null>(null);
  const [error, setError] = useState('');
  const refresh = async () => {
    setError('');
    try { setEvents((await loadHistory(projectId, sessionId)).filter(e => /^(tool\.|workspace\.|website\.|game\.|blender\.)/.test(e.type)).slice(-50).reverse()); }
    catch { setError('Could not load project activity.'); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Project action feed</summary>
    <p className="mt-2 text-[10px] text-slate-400">Recorded actions in this session. Refresh to load the latest events; this is not live process telemetry.</p>
    <button type="button" onClick={() => void refresh()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-xs">Refresh activity</button>
    {error && <p role="status" className="text-xs text-amber-300">{error}</p>}
    {events?.length === 0 && <p className="text-xs text-slate-400">No matching actions recorded.</p>}
    {events?.map(e => <details key={e.id} className="mt-1 border-l border-slate-600 pl-2 text-[10px] text-slate-300">
      <summary className="cursor-pointer">{e.type} · {new Date(e.timestamp).toLocaleString()}</summary>
      <pre className="max-h-40 overflow-auto whitespace-pre-wrap">{JSON.stringify(e.data, null, 2)}</pre>
    </details>)}
  </details>;
};

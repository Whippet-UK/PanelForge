import React, { useState } from 'react';

export const JinkyWorkspaceBrowser: React.FC<{ projectId: string }> = ({ projectId }) => {
  const [files, setFiles] = useState<Array<{ path: string; size: number }> | null>(null);
  const [selected, setSelected] = useState<{ path: string; content: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const base = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/workspace';
  const load = async (name?: string) => {
    setBusy(true); setError('');
    try {
      const response = await fetch(base + (name ? '/text?path=' + encodeURIComponent(name) : '/files'));
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Workspace unavailable.');
      if (name) setSelected(result); else { setFiles(result.files); setSelected(null); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace unavailable.'); }
    finally { setBusy(false); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Project workspace files</summary>
    <p className="mt-2 text-[10px] text-slate-400">Read-only inspection of the active project's managed workspace. Lists up to 500 files, five folders deep; text previews are limited to 128 KB.</p>
    <button type="button" disabled={busy} onClick={() => void load()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Refresh files</button>
    {error && <p role="status" className="text-xs text-amber-300">{error}</p>}
    {files && <div className="mt-2 max-h-48 overflow-auto">
      {files.length === 0 && <p className="text-xs text-slate-400">No workspace files found.</p>}
      {files.map(file => <button key={file.path} type="button" disabled={busy} onClick={() => void load(file.path)} className="block w-full text-left text-[10px] text-slate-300 hover:text-white">{file.path} · {file.size} B</button>)}
    </div>}
    {selected && <div className="mt-2"><p className="text-xs text-slate-300">{selected.path}</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[10px] text-slate-300">{selected.content}</pre></div>}
  </details>;
};

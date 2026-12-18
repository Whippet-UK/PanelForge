import React, { useState } from 'react';

export const JinkyWorkspaceBrowser: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record }) => {
  const [files, setFiles] = useState<Array<{ path: string; size: number }> | null>(null);
  const [selected, setSelected] = useState<{ path: string; content: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const create = async () => {
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: name, content } }) });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file creation request.');
      const approved = window.confirm('Approve this project write?\\n\\nCreate: ' + prepared.summary.path + '\\nSize: ' + prepared.summary.bytes.toLocaleString() + ' bytes\\n\\nThis creates a new file and will not overwrite an existing file.');
      const response = await fetch(baseUrl + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: prepared.approvalId, approved }) });
      const result = await response.json();
      if (!approved) { if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.'); try { await record('tool.approval_rejected', { tool: 'workspace.create', input: { path: name }, reason: 'User declined the confirmation dialog.' }); } catch { setError('Creation was cancelled, but the rejection could not be recorded.'); return; } setError('File creation cancelled.'); return; }
      if (!response.ok) throw new Error(result.error || 'Creation failed.');
      setName(''); setContent('');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { path: name }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File created, but history recording failed.'); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Creation failed.'); }
    finally { setBusy(false); }
  };
  const load = async (name?: string) => {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: name ? 'workspace.read' : 'workspace.list', input: name ? { path: name } : {} }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Workspace unavailable.');
      if (name) setSelected(result.result); else { setFiles(result.result.files); setSelected(null); }
      try { await record('tool.completed', { tool: result.tool, input: name ? { path: name } : {}, elapsedMs: result.elapsedMs }); }
      catch { setError('Tool completed, but history recording failed.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace unavailable.'); }
    finally { setBusy(false); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Project workspace files</summary>
    <p className="mt-2 text-[10px] text-slate-400">Inspect the active project's managed workspace. Lists up to 500 files, five folders deep; text previews are limited to 128 KB.</p>
    <button type="button" disabled={busy} onClick={() => void load()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Refresh files</button>
    {error && <p role="status" className="text-xs text-amber-300">{error}</p>}
    {files && <div className="mt-2 max-h-48 overflow-auto">
      {files.length === 0 && <p className="text-xs text-slate-400">No workspace files found.</p>}
      {files.map(file => <button key={file.path} type="button" disabled={busy} onClick={() => void load(file.path)} className="block w-full text-left text-[10px] text-slate-300 hover:text-white">{file.path} · {file.size} B</button>)}
    </div>}
    <details className="mt-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Create a text file</summary>
      <p className="text-[10px] text-slate-400">Creates one new text file after a separate approval confirmation. Existing files are never overwritten; the parent folder must already exist. Shell commands and arbitrary code execution are not available.</p>
      <input aria-label="Relative file path" value={name} onChange={e => setName(e.target.value)} placeholder="index.html" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <textarea aria-label="File contents" value={content} onChange={e => setContent(e.target.value)} maxLength={131072} className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <button type="button" disabled={busy || !name.trim()} onClick={() => void create()} className="rounded border border-slate-600 px-2 py-1 text-xs">Create file</button>
    </details>
    {selected && <div className="mt-2"><p className="text-xs text-slate-300">{selected.path}</p><pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[10px] text-slate-300">{selected.content}</pre></div>}
  </details>;
};

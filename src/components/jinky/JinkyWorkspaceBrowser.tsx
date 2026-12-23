import React, { useEffect, useRef, useState } from 'react';
import { InfoTooltip } from '../help/InfoTooltip';

interface PendingApproval {
  title: string;
  details: string[];
  approveLabel: string;
  resolve: (approved: boolean) => void;
}

export const JinkyWorkspaceBrowser: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record }) => {
  const [files, setFiles] = useState<Array<{ path: string; size: number }> | null>(null);
  const [folders, setFolders] = useState<string[]>([]);
  const [folderName, setFolderName] = useState('');
  const [quarantined, setQuarantined] = useState<Array<{ id: string; originalPath: string; quarantinedAt: string; size: number; sha256: string }> | null>(null);
  const [selected, setSelected] = useState<{ path: string; content: string; sha256?: string; truncated?: boolean; sourceBytes?: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [copyDestination, setCopyDestination] = useState('');
  const [moveDestination, setMoveDestination] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [importPath, setImportPath] = useState('');
  const [importContent, setImportContent] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null);
  const approvalResolverRef = useRef<((approved: boolean) => void) | null>(null);

  const requestApproval = (title: string, details: string[], approveLabel = 'Approve'): Promise<boolean> =>
    new Promise((resolve) => {
      if (approvalResolverRef.current) approvalResolverRef.current(false);
      approvalResolverRef.current = resolve;
      setPendingApproval({ title, details, approveLabel, resolve });
    });

  const settleApproval = (approved: boolean) => {
    const resolve = approvalResolverRef.current;
    approvalResolverRef.current = null;
    setPendingApproval(null);
    if (resolve) resolve(approved);
  };

  useEffect(() => {
    return () => {
      if (approvalResolverRef.current) {
        approvalResolverRef.current(false);
        approvalResolverRef.current = null;
      }
    };
  }, []);
  const loadImportFile = async (file: File | null) => {
    if (!file) return;
    setError('');
    if (file.size > 128 * 1024) { setImportFileName(''); setImportContent(''); setError('Import is limited to 128 KB.'); return; }
    try {
      const bytes = await file.arrayBuffer();
      const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      if (new TextEncoder().encode(decoded).byteLength !== bytes.byteLength) throw new Error('The selected file is not valid UTF-8 text.');
      setImportFileName(file.name);
      setImportPath(file.name);
      setImportContent(decoded);
    } catch (e) {
      setImportFileName(''); setImportContent('');
      setError(e instanceof Error ? e.message : 'Could not read the selected UTF-8 text file.');
    }
  };

  const importWorkspaceFile = async () => {
    if (!importFileName || !importPath.trim()) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const input = { path: importPath, content: importContent };
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.import', input }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare workspace import.');
      const approved = await requestApproval(
        'Approve local text-file import',
        [
          'File: ' + prepared.summary.path,
          'Size: ' + prepared.summary.bytes.toLocaleString() + ' bytes',
          'SHA-256: ' + prepared.summary.sha256.slice(0, 16) + '…',
          'Creates a new file only. Existing files are never overwritten; parent folder must already exist.',
        ],
        'Approve import',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.import', input: { path: importPath, fileName: importFileName }, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Import was cancelled, but the rejection could not be recorded.'); return; }
        setError('Import cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Workspace import failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { path: importPath, fileName: importFileName }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File imported, but history recording failed.'); }
      setImportPath(''); setImportContent(''); setImportFileName('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace import failed.'); }
    finally { setBusy(false); }
  };

  const exportSelectedFile = async () => {
    if (!selected?.path) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.export', input: { path: selected.path, expectedSha256: selected.sha256 } }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Workspace export failed.');
      const data = result.result as { path?: string; content?: string; sourceBytes?: number; sha256?: string };
      if (data.path !== selected.path || typeof data.content !== 'string' || typeof data.sourceBytes !== 'number' ||
          data.sourceBytes > 128 * 1024 || typeof data.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(data.sha256)) {
        throw new Error('Export response failed its path, size or checksum metadata checks.');
      }
      const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(data.content));
      const verifiedSha256 = Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
      if (verifiedSha256 !== data.sha256.toLowerCase()) throw new Error('Export checksum verification failed; no file was downloaded.');
      const blob = new Blob([data.content], { type: 'text/plain;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = selected.path.split('/').at(-1) || 'workspace-export.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      try { await record('tool.completed', { tool: 'workspace.export', input: { path: selected.path }, result: { path: data.path, sourceBytes: data.sourceBytes, sha256: verifiedSha256 } }); }
      catch { setError('Export downloaded and verified, but history recording failed.'); return; }
      setError('Export downloaded; SHA-256 verified: ' + verifiedSha256.slice(0, 16) + '…');
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace export failed.'); }
    finally { setBusy(false); }
  };

  const createFolder = async () => {
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const input = { path: folderName };
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.mkdir', input }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare folder creation.');
      const approved = await requestApproval(
        'Approve workspace folder creation',
        [
          'Folder: ' + prepared.summary.path,
          'Parent must already exist. Existing folders are not reused, and no files are created or overwritten.',
        ],
        'Approve folder',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.mkdir', input, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Folder creation was cancelled, but the rejection could not be recorded.'); return; }
        setError('Folder creation cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Folder creation failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('Folder created, but history recording failed.'); }
      setFolderName('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Folder creation failed.'); }
    finally { setBusy(false); }
  };

  const create = async () => {
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: name, content } }) });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file creation request.');
      const approved = await requestApproval(
        'Approve project file creation',
        [
          'Create: ' + prepared.summary.path,
          'Size: ' + prepared.summary.bytes.toLocaleString() + ' bytes',
          'Creates a new file and will not overwrite an existing file.',
        ],
        'Approve create',
      );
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
  const update = async () => {
    if (!selected?.sha256 || !selected.path || !editing) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.update', input: {
          path: selected.path, content: editContent, expectedSha256: selected.sha256,
        } }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file update.');
      const approved = await requestApproval(
        'Approve versioned project edit',
        [
          'Update: ' + prepared.summary.path,
          'Replacement size: ' + prepared.summary.bytes.toLocaleString() + ' bytes',
          'Current SHA-256: ' + selected.sha256.slice(0, 16) + '…',
          'A verified copy of the previous contents is saved before replacement. Rejected if changed since preview.',
        ],
        'Approve update',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.update', input: { path: selected.path }, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Update was cancelled, but the rejection could not be recorded.'); return; }
        setError('File update cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'File update failed.');
      setEditing(false);
      try {
        await record('tool.completed', {
          tool: result.tool, approved: true, input: { path: selected.path },
          result: result.result, elapsedMs: result.elapsedMs,
        });
      } catch { setError('File updated, but history recording failed.'); }
      await load(selected.path);
    } catch (e) { setError(e instanceof Error ? e.message : 'File update failed.'); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    if (!selected?.sha256 || !selected.path || !copyDestination.trim() || selected.truncated) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.copy', input: {
          sourcePath: selected.path, destinationPath: copyDestination, expectedSha256: selected.sha256,
        } }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file copy.');
      const approved = await requestApproval(
        'Approve project file copy',
        [
          'From: ' + prepared.summary.sourcePath,
          'To: ' + prepared.summary.destinationPath,
          'Size: ' + prepared.summary.bytes.toLocaleString() + ' bytes',
          'SHA-256: ' + selected.sha256.slice(0, 16) + '…',
          'Source stays unchanged. Existing destinations are never overwritten.',
        ],
        'Approve copy',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.copy', input: { sourcePath: selected.path, destinationPath: copyDestination }, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Copy was cancelled, but the rejection could not be recorded.'); return; }
        setError('File copy cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'File copy failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { sourcePath: selected.path, destinationPath: copyDestination }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File copied, but history recording failed.'); }
      setCopyDestination('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'File copy failed.'); }
    finally { setBusy(false); }
  };

  const move = async (operation: 'workspace.move' | 'workspace.rename') => {
    if (!selected?.sha256 || !selected.path || !moveDestination.trim() || selected.truncated) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: operation, input: {
          sourcePath: selected.path, destinationPath: moveDestination, expectedSha256: selected.sha256,
        } }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file move.');
      const label = operation === 'workspace.rename' ? 'rename' : 'move';
      const approved = await requestApproval(
        'Approve project file ' + label,
        [
          'From: ' + prepared.summary.sourcePath,
          'To: ' + prepared.summary.destinationPath,
          'Size: ' + prepared.summary.bytes.toLocaleString() + ' bytes',
          'SHA-256: ' + selected.sha256.slice(0, 16) + '…',
          'Destination must not exist. Source is removed only after the reviewed version is verified.',
        ],
        'Approve ' + label,
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: operation, input: { sourcePath: selected.path, destinationPath: moveDestination }, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Operation was cancelled, but the rejection could not be recorded.'); return; }
        setError('File ' + label + ' cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'File ' + label + ' failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { sourcePath: selected.path, destinationPath: moveDestination }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File ' + label + ' completed, but history recording failed.'); }
      setMoveDestination('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'File operation failed.'); }
    finally { setBusy(false); }
  };

  const loadQuarantine = async () => {
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.quarantine.list', input: {} }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Quarantine list unavailable.');
      setQuarantined(result.result.records);
    } catch (e) { setError(e instanceof Error ? e.message : 'Quarantine list unavailable.'); }
  };
  const quarantine = async () => {
    if (!selected?.sha256 || !selected.path || selected.truncated) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const input = { path: selected.path, expectedSha256: selected.sha256 };
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.quarantine', input }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare quarantine.');
      const approved = await requestApproval(
        'Move file to recoverable quarantine',
        [
          'File: ' + prepared.summary.path,
          'Size: ' + prepared.summary.bytes.toLocaleString() + ' bytes',
          'SHA-256: ' + selected.sha256.slice(0, 16) + '…',
          'Contents are retained for later restore. This is not permanent deletion.',
        ],
        'Approve quarantine',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.quarantine', input, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Quarantine was cancelled, but the rejection could not be recorded.'); return; }
        setError('Quarantine cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Quarantine failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File quarantined, but history recording failed.'); }
      setSelected(null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Quarantine failed.'); }
    finally { setBusy(false); }
  };
  const restore = async (id: string) => {
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const input = { id };
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.restore', input }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare restore.');
      const approved = await requestApproval(
        'Restore quarantined file',
        [
          'File: ' + prepared.summary.originalPath,
          'Size: ' + prepared.summary.size.toLocaleString() + ' bytes',
          'Quarantined: ' + prepared.summary.quarantinedAt,
          'Never overwrites an existing file. Quarantine record is removed only after SHA-256 verification.',
        ],
        'Approve restore',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.restore', input, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Restore was cancelled, but the rejection could not be recorded.'); return; }
        setError('Restore cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Restore failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File restored, but history recording failed.'); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Restore failed.'); }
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
      if (name) { setSelected(result.result); setEditContent(result.result.content); setEditing(false); setCopyDestination(''); setMoveDestination(''); } else { setFiles(result.result.files); setFolders(Array.isArray(result.result.folders) ? result.result.folders : []); setSelected(null); setEditing(false); setCopyDestination(''); setMoveDestination(''); await loadQuarantine(); }
      try { await record('tool.completed', { tool: result.tool, input: name ? { path: name } : {}, elapsedMs: result.elapsedMs }); }
      catch { setError('Tool completed, but history recording failed.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace unavailable.'); }
    finally { setBusy(false); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200 flex items-center gap-1.5">
      <span>Project workspace files</span>
      <InfoTooltip
        label="Project workspace files"
        description="Browse, import, create, version-edit, copy, move, rename, quarantine, and restore UTF-8 text files inside the active project using strict allowlisted tools and inline SHA-256 approval cards."
      />
    </summary>
    <p className="mt-2 text-[10px] text-slate-400">Inspect the active project's managed workspace. Lists up to 500 files, five folders deep; text previews are limited to 128 KB.</p>
    {pendingApproval && (
      <div role="alertdialog" aria-modal="false" aria-label={pendingApproval.title} className="mt-2 rounded border border-amber-500/60 bg-amber-950/30 p-2.5 text-[11px] text-slate-100">
        <p className="font-semibold text-amber-200">{pendingApproval.title}</p>
        <ul className="mt-1 space-y-0.5 text-[10px] text-slate-200">
          {pendingApproval.details.map((line, idx) => (
            <li key={idx} className="break-all">{line}</li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => settleApproval(true)}
            className="rounded border border-emerald-500/70 bg-emerald-600/30 px-2.5 py-1 text-[10px] font-semibold text-emerald-100 hover:bg-emerald-600/50 cursor-pointer"
          >
            {pendingApproval.approveLabel}
          </button>
          <button
            type="button"
            onClick={() => settleApproval(false)}
            className="rounded border border-slate-600 bg-slate-800 px-2.5 py-1 text-[10px] text-slate-200 hover:bg-slate-700 cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    )}
    <button type="button" disabled={busy} onClick={() => void load()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Refresh files</button>
    {error && <p role="status" className="text-xs text-amber-300">{error}</p>}
    {files && <div className="mt-2 max-h-48 overflow-auto">
      {files.length === 0 && <p className="text-xs text-slate-400">No workspace files found.</p>}
      {files.map(file => <button key={file.path} type="button" disabled={busy} onClick={() => void load(file.path)} className="block w-full text-left text-[10px] text-slate-300 hover:text-white">{file.path} · {file.size} B</button>)}
    </div>}
    <details className="mt-2 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Recoverable quarantine ({quarantined?.length ?? 'not loaded'})</summary>
      <p className="mt-1 text-[10px] text-slate-400">Quarantined files are retained with integrity metadata. Restore requires approval and never overwrites an existing file. There is no permanent-delete action.</p>
      <button type="button" disabled={busy} onClick={() => void loadQuarantine()} className="mt-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Refresh quarantine</button>
      {quarantined?.length === 0 && <p className="mt-1 text-[10px] text-slate-400">No quarantined files.</p>}
      {quarantined?.map(item => <div key={item.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
        <div className="min-w-0"><p className="break-all text-[10px] text-slate-200">{item.originalPath}</p><p className="text-[9px] text-slate-500">{item.size} B · {new Date(item.quarantinedAt).toLocaleString()}</p></div>
        <button type="button" disabled={busy} onClick={() => void restore(item.id)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Prepare approved restore</button>
      </div>)}
    </details>
    <details className="mt-2 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Import a local text file</summary>
      <p className="mt-1 text-[10px] text-slate-400">Choose a UTF-8 text file up to 128 KB, then review its destination and SHA-256 before approving. Import creates a new file only; the parent folder must already exist and existing files are never overwritten. No external network transfer is used.</p>
      <input aria-label="Choose local text file to import" type="file" accept=".txt,.md,.json,.html,.css,.js,.jsx,.ts,.tsx,.svg,.yaml,.yml" disabled={busy} onChange={e => { const file = e.target.files?.[0] ?? null; e.target.value = ''; void loadImportFile(file); }} className="mt-1 w-full text-[10px] text-slate-300" />
      {importFileName && <p className="mt-1 break-all text-[10px] text-slate-300">Selected: {importFileName} · {new TextEncoder().encode(importContent).length} B</p>}
      <input aria-label="Workspace import destination path" value={importPath} disabled={busy || !importFileName} onChange={e => setImportPath(e.target.value)} placeholder="relative/path/file.md" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <button type="button" disabled={busy || !importFileName || !importPath.trim()} onClick={() => void importWorkspaceFile()} className="mt-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved import</button>
    </details>
    <details className="mt-2 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Create a workspace folder</summary>
      <p className="mt-1 text-[10px] text-slate-400">Creates exactly one new folder inside this project. Its parent must already exist; nested parent paths are not created automatically. Existing folders are never reused. A separate approval confirmation is required.</p>
      <input aria-label="Relative folder path" value={folderName} disabled={busy} onChange={e => setFolderName(e.target.value)} placeholder="src/components" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <button type="button" disabled={busy || !folderName.trim()} onClick={() => void createFolder()} className="mt-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved folder creation</button>
      {folders.length > 0 && <div className="mt-2 border-t border-slate-800 pt-2"><p className="text-[10px] text-slate-400">Managed folders</p>{folders.map(folder => <p key={folder} className="text-[10px] text-slate-300">{folder}/</p>)}</div>}
    </details>
    <details className="mt-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Create a text file</summary>
      <p className="text-[10px] text-slate-400">Creates one new text file after a separate approval confirmation. Existing files are never overwritten; the parent folder must already exist. Shell commands and arbitrary code execution are not available.</p>
      <input aria-label="Relative file path" value={name} onChange={e => setName(e.target.value)} placeholder="index.html" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <textarea aria-label="File contents" value={content} onChange={e => setContent(e.target.value)} maxLength={131072} className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <button type="button" disabled={busy || !name.trim()} onClick={() => void create()} className="rounded border border-slate-600 px-2 py-1 text-xs">Create file</button>
    </details>
    {selected && <div className="mt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-300">{selected.path} · {selected.sourceBytes ?? new TextEncoder().encode(selected.content).length} B</p>
        {!selected.truncated && selected.sha256 && !editing && <button type="button" disabled={busy} onClick={() => { setEditContent(selected.content); setEditing(true); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Edit with backup</button>}
        {!selected.truncated && selected.sha256 && !editing && <button type="button" disabled={busy} onClick={() => void exportSelectedFile()} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Export verified text</button>}
      </div>
      {selected.truncated && <p className="text-[10px] text-amber-300">Preview is truncated; editing is disabled until a smaller file is selected.</p>}
      {!selected.truncated && selected.sha256 && !editing && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] text-slate-400">Copy this text file to a new path inside the managed workspace. Parent folder must already exist; destination is create-only.</p>
        <input aria-label="Copy destination path" value={copyDestination} disabled={busy} onChange={e => setCopyDestination(e.target.value)} placeholder="copies/brief-copy.md" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
        <button type="button" disabled={busy || !copyDestination.trim()} onClick={() => void copy()} className="mt-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved copy</button>
      </div>}

      {!selected.truncated && selected.sha256 && !editing && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] text-slate-400">Move this file to another existing folder, or rename it in its current folder. The source hash is rechecked and the destination is never overwritten.</p>
        <input aria-label="Move or rename destination path" value={moveDestination} disabled={busy} onChange={e => setMoveDestination(e.target.value)} placeholder="archive/brief.md or renamed-brief.md" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
        <div className="mt-1 flex gap-2">
          <button type="button" disabled={busy || !moveDestination.trim()} onClick={() => void move('workspace.move')} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved move</button>
          <button type="button" disabled={busy || !moveDestination.trim()} onClick={() => void move('workspace.rename')} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved rename</button>
        </div>
      </div>}

        <button type="button" disabled={busy} onClick={() => void quarantine()} className="mt-2 rounded border border-amber-800 px-2 py-1 text-[10px] text-amber-200 disabled:opacity-40">Prepare recoverable quarantine</button>
      {editing
        ? <div>
            <p className="mt-1 text-[10px] text-slate-400">Replacement is limited to 128 KB. The current file's SHA-256 is checked again at execution, and its prior contents are backed up first.</p>
            <textarea aria-label="Replacement file contents" value={editContent} onChange={e => setEditContent(e.target.value)} maxLength={131072} rows={8} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-[10px] text-slate-200" />
            <div className="mt-1 flex gap-2">
              <button type="button" disabled={busy || editContent === selected.content} onClick={() => void update()} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Prepare versioned update</button>
              <button type="button" disabled={busy} onClick={() => { setEditing(false); setEditContent(selected.content); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Cancel edit</button>
            </div>
          </div>
        : <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[10px] text-slate-300">{selected.content}</pre>}
    </div>}
  </details>;
};

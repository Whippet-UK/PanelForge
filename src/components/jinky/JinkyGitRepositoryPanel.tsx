import React, { useCallback, useEffect, useState } from 'react';
import { GitBranch, RefreshCw, ShieldAlert, Unlink } from 'lucide-react';

interface RepositoryBinding {
  id: string;
  repositoryId: string;
  path: string;
  remoteName: string | null;
  defaultBranch: string | null;
}
interface RepositoryPreflight {
  bindingId: string;
  repositoryId: string;
  path: string;
  repositoryName: string;
  branch: string | null;
  detachedHead: boolean;
  head: string | null;
  upstream: string | null;
  defaultBranch: string | null;
  remote: { name: string; url: string | null } | null;
  remotes: Array<{ name: string; selected: boolean }>;
  aheadBehind: { ahead: number; behind: number } | null;
  changes: { staged: number; unstaged: number; untracked: number; conflicted: number; clean: boolean };
  shallow: boolean;
  operationState: { merge: boolean; rebase: boolean; cherryPick: boolean };
  branchProtection: 'unknown';
  remotePermission: 'unknown';
  inspectedAt: string;
  capabilities: { readOnly: boolean; fetch: boolean; stage: boolean; commit: boolean; push: boolean; pullRequest: boolean; merge: boolean };
}
interface FeedEntry { id: number; at: string; message: string; tone: 'normal' | 'success' | 'error'; }

async function readApi<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Git repository request failed.');
  return payload;
}

export const JinkyGitRepositoryPanel: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record: recordProject }) => {
  const [folderPath, setFolderPath] = useState('');
  const [remoteChoice, setRemoteChoice] = useState('');
  const [binding, setBinding] = useState<RepositoryBinding | null>(null);
  const [preflight, setPreflight] = useState<RepositoryPreflight | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feed, setFeed] = useState<FeedEntry[]>([]);
  const [feedCollapsed, setFeedCollapsed] = useState(false);
  const base = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/git';

  const record = useCallback((message: string, tone: FeedEntry['tone'] = 'normal') => {
    setFeed(current => [{ id: Date.now() + current.length, at: new Date().toLocaleTimeString(), message, tone }, ...current].slice(0, 20));
  }, []);

  const refreshPreflight = useCallback(async () => {
    if (!binding) return;
    setBusy(true); setError('');
    try {
      const data = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
      setPreflight(data.preflight);
      setRemoteChoice(data.preflight.remote?.name ?? '');
      record('Read-only repository preflight completed for ' + data.preflight.repositoryName + '.', 'success');
      await recordProject('git.repository.preflight', { repositoryId: data.preflight.repositoryId, repositoryName: data.preflight.repositoryName, branch: data.preflight.branch, head: data.preflight.head, remoteName: data.preflight.remote?.name ?? null, changes: data.preflight.changes, inspectedAt: data.preflight.inspectedAt }).catch(() => undefined);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Repository preflight failed.';
      setError(message); record('Repository preflight failed: ' + message, 'error');
    } finally { setBusy(false); }
  }, [base, binding, record, recordProject]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await readApi<{ binding: RepositoryBinding | null }>(await fetch(base, { cache: 'no-store' }));
        if (!active) return;
        setBinding(data.binding);
        if (data.binding) { setFolderPath(data.binding.path); setRemoteChoice(data.binding.remoteName ?? ''); }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load the repository link.');
      }
    })();
    return () => { active = false; };
  }, [base]);

  const linkRepository = async () => {
    if (!folderPath.trim()) return;
    setBusy(true); setError(''); setPreflight(null);
    try {
      const data = await readApi<{ binding: RepositoryBinding }>(await fetch(base + '/bind', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: folderPath.trim(), ...(remoteChoice ? { remoteName: remoteChoice } : {}) }),
      }));
      setBinding(data.binding);
      setRemoteChoice(data.binding.remoteName ?? '');
      record('Linked the explicitly selected local repository. No files were changed.', 'success');
      await recordProject('git.repository.linked', { repositoryId: data.binding.repositoryId, path: data.binding.path, remoteName: data.binding.remoteName, readOnly: true }).catch(() => undefined);
      const checked = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
      setPreflight(checked.preflight);
      setRemoteChoice(checked.preflight.remote?.name ?? '');
      record('Read-only repository preflight completed.', 'success');
      await recordProject('git.repository.preflight', { repositoryId: checked.preflight.repositoryId, repositoryName: checked.preflight.repositoryName, branch: checked.preflight.branch, head: checked.preflight.head, remoteName: checked.preflight.remote?.name ?? null, changes: checked.preflight.changes, inspectedAt: checked.preflight.inspectedAt }).catch(() => undefined);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not link this repository.';
      setError(message); record('Repository link failed: ' + message, 'error');
    } finally { setBusy(false); }
  };

  const unlinkRepository = async () => {
    setBusy(true); setError('');
    try {
      await readApi<{ removed: boolean }>(await fetch(base + '/binding', { method: 'DELETE' }));
      setBinding(null); setPreflight(null);
      record('Removed the repository link. The repository and its files were not changed.', 'success');
      await recordProject('git.repository.unlinked', { filesystemChanged: false }).catch(() => undefined);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not remove the repository link.';
      setError(message); record('Removing the repository link failed: ' + message, 'error');
    } finally { setBusy(false); }
  };

  return (
    <section className="mt-3 rounded-lg border border-slate-800 bg-[#0B0F15] p-3" aria-label="Local Git repository">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-200"><GitBranch size={14} /> Local Git repository</h3>
          <p className="mt-1 max-w-3xl text-[10px] text-slate-400">Link a repository folder on this PC to inspect its current branch, local changes and configured remote. This first stage is read-only; it does not fetch, stage, commit, push or merge.</p>
        </div>
        {binding && <button type="button" onClick={() => void refreshPreflight()} disabled={busy} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1.5 text-[10px] text-slate-300 hover:border-red-400/50 disabled:opacity-40"><RefreshCw size={11} /> Refresh preflight</button>}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="text-[10px] text-slate-400">Local repository folder
          <input value={folderPath} onChange={event => setFolderPath(event.target.value)} placeholder="C:\\Users\\you\\source\\my-repository" maxLength={2048} spellCheck={false} autoComplete="off" className="mt-1 w-full rounded border border-slate-700 bg-[#080B10] px-2 py-2 font-mono text-[11px] text-slate-200 outline-none focus:border-red-400/60" />
        </label>
        <div className="flex items-end gap-2">
          <button type="button" onClick={() => void linkRepository()} disabled={busy || !folderPath.trim()} className="rounded bg-red-500/15 px-3 py-2 text-[10px] font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-40">{binding ? 'Relink folder' : 'Link repository'}</button>
          {binding && <button type="button" onClick={() => void unlinkRepository()} disabled={busy} title="Remove the link only; leave repository files unchanged" className="rounded border border-slate-700 p-2 text-slate-400 hover:text-red-300 disabled:opacity-40"><Unlink size={13} /></button>}
        </div>
      </div>
      <p className="mt-1 text-[9px] text-slate-500">Paste the full repository root folder path, not a subfolder. Access is limited to your user folder and any administrator-configured JINKY_GIT_ALLOWED_ROOTS. PanelForge's own application folder and sensitive system/credential folders are blocked.</p>
      {error && <p role="alert" className="mt-2 rounded border border-red-500/30 bg-red-500/5 p-2 text-[10px] text-red-200">{error}</p>}
      {preflight && (
        <div className="mt-3 space-y-2 rounded border border-slate-800 p-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="text-[11px] font-semibold text-slate-200">{preflight.repositoryName}</p><p className="break-all font-mono text-[9px] text-slate-500">{preflight.path}</p></div>
            <span className="rounded bg-amber-500/10 px-2 py-1 text-[9px] text-amber-200">Read-only inspection</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded bg-slate-900/70 p-2"><p className="text-[9px] text-slate-500">Current branch</p><p className="mt-1 text-[11px] text-slate-200">{preflight.branch || (preflight.detachedHead ? 'Detached HEAD' : 'No commit yet')}</p><p className="mt-1 break-all font-mono text-[9px] text-slate-500">{preflight.head || 'HEAD unavailable'}</p></div>
            <div className="rounded bg-slate-900/70 p-2"><p className="text-[9px] text-slate-500">Local changes</p><p className="mt-1 text-[11px] text-slate-200">{preflight.changes.clean ? 'Clean worktree' : 'Changes detected'}</p><p className="mt-1 text-[9px] text-slate-400">Staged {preflight.changes.staged} · Unstaged {preflight.changes.unstaged} · Untracked {preflight.changes.untracked} · Conflicts {preflight.changes.conflicted}</p></div>
            <div className="rounded bg-slate-900/70 p-2"><p className="text-[9px] text-slate-500">Remote</p><p className="mt-1 text-[11px] text-slate-200">{preflight.remote?.name || 'No remote configured'}</p><p className="mt-1 break-all text-[9px] text-slate-400">{preflight.remote?.url || 'Remote URL unavailable'}</p></div>
            <div className="rounded bg-slate-900/70 p-2"><p className="text-[9px] text-slate-500">Upstream</p><p className="mt-1 break-all text-[10px] text-slate-200">{preflight.upstream || 'Not configured'}</p><p className="mt-1 text-[9px] text-slate-400">{preflight.aheadBehind ? 'Ahead ' + preflight.aheadBehind.ahead + ' · Behind ' + preflight.aheadBehind.behind : 'Ahead/behind unavailable'}</p></div>
          </div>
          {preflight.remotes.length > 1 && <div className="flex flex-wrap items-end gap-2"><label className="text-[9px] text-slate-400">Remote to inspect<select value={remoteChoice} onChange={event => setRemoteChoice(event.target.value)} className="mt-1 block rounded border border-slate-700 bg-[#080B10] px-2 py-1.5 text-[10px] text-slate-200">{preflight.remotes.map(remote => <option key={remote.name} value={remote.name}>{remote.name}</option>)}</select></label>{remoteChoice !== (preflight.remote?.name ?? '') && <button type="button" onClick={() => void linkRepository()} disabled={busy} className="rounded border border-slate-700 px-2 py-1.5 text-[9px] text-slate-300 hover:border-red-400/50 disabled:opacity-40">Use selected remote</button>}</div>}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[9px] text-slate-400"><span>Default branch: {preflight.defaultBranch || 'Unknown'}</span><span>Shallow: {preflight.shallow ? 'Yes' : 'No'}</span><span>Merge: {preflight.operationState.merge ? 'Active' : 'No'}</span><span>Rebase: {preflight.operationState.rebase ? 'Active' : 'No'}</span><span>Cherry-pick: {preflight.operationState.cherryPick ? 'Active' : 'No'}</span></div>
          <div className="flex items-start gap-2 rounded border border-amber-500/20 bg-amber-500/5 p-2"><ShieldAlert size={13} className="mt-0.5 shrink-0 text-amber-300" /><p className="text-[9px] text-amber-100">Branch protection and remote write permission are unknown. This inspection makes no network request and cannot confirm either. No Git write actions are available in G1.</p></div>
          <p className="text-[9px] text-slate-600">Inspected {new Date(preflight.inspectedAt).toLocaleString()} · Binding {preflight.bindingId.slice(0, 8)} · {preflight.remotes.length} configured remote(s)</p>
        </div>
      )}
      <div className="mt-3 border-t border-slate-800 pt-2">
        <div className="mb-1 flex items-center justify-between"><p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Live Action Feed</p><div className="flex gap-2"><button type="button" onClick={() => setFeed([])} className="text-[9px] text-slate-500 hover:text-slate-300">Clear</button><button type="button" onClick={() => setFeedCollapsed(value => !value)} className="text-[9px] text-slate-500 hover:text-slate-300">{feedCollapsed ? 'Expand' : 'Collapse'}</button></div></div>
        {!feedCollapsed && (feed.length === 0 ? <p className="text-[9px] text-slate-600">No repository actions recorded in this session.</p> : <ol role="log" aria-live="polite" className="space-y-1">{feed.map(item => <li key={item.id} className="flex gap-2 text-[9px]"><time className="shrink-0 text-slate-600">{item.at}</time><span className={item.tone === 'error' ? 'text-red-300' : item.tone === 'success' ? 'text-emerald-300' : 'text-slate-400'}>{item.message}</span></li>)}</ol>)}
      </div>
    </section>
  );
};

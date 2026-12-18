import React, { useEffect, useState } from 'react';

type ApiPayload = Record<string, any>;
async function requestJson(url: string, init?: RequestInit): Promise<ApiPayload> {
  const response = await fetch(url, init);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || 'Git request failed with HTTP ' + response.status + '.');
  return payload;
}

export const JinkyGitDeliveryPanel: React.FC<{ projectId: string }> = ({ projectId }) => {
  const base = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/git/';
  const [repositoryPath, setRepositoryPath] = useState('');
  const [remoteName, setRemoteName] = useState('');
  const [branch, setBranch] = useState('');
  const [prTitle, setPrTitle] = useState('');
  const [prBody, setPrBody] = useState('');
  const [prNumber, setPrNumber] = useState('');
  const [ciSummary, setCiSummary] = useState<ApiPayload | null>(null);
  const [mergePreflight, setMergePreflight] = useState<ApiPayload | null>(null);
  const [mergeApprovalId, setMergeApprovalId] = useState('');
  const [mergeResult, setMergeResult] = useState<ApiPayload | null>(null);
  const [binding, setBinding] = useState<ApiPayload | null>(null);
  const [preflight, setPreflight] = useState<ApiPayload | null>(null);
  const [review, setReview] = useState<ApiPayload | null>(null);
  const [remoteDiagnostic, setRemoteDiagnostic] = useState<ApiPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    void requestJson(base + 'binding')
      .then(result => {
        if (cancelled) return;
        setBinding(result.binding);
        setRepositoryPath(result.binding?.path || '');
        setRemoteName(result.binding?.remoteName || '');
        setPreflight(result.preflight || null);
      })
      .catch(() => { /* No binding is a normal first-use state. */ });
    return () => { cancelled = true; };
  }, [base]);


  const run = async (operation: () => Promise<void>) => {
    setBusy(true); setError(''); setMessage('');
    try { await operation(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Git operation failed.'); }
    finally { setBusy(false); }
  };
  const json = (value: unknown) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

  const bindRepository = () => run(async () => {
    const result = await requestJson(base + 'bind', json({ path: repositoryPath.trim(), remoteName: remoteName.trim() || undefined }));
    setBinding(result.binding); setPreflight(result.preflight); setReview(null); setRemoteDiagnostic(null);
    setMessage('Repository bound. No Git files or refs were changed.');
  });
  const refreshPreflight = () => run(async () => {
    const result = await requestJson(base + 'preflight');
    setPreflight(result.preflight);
    setMessage('Read-only repository preflight refreshed.');
  });
  const inspectChanges = () => run(async () => {
    const result = await requestJson(base + 'review');
    setReview(result.review);
    setMessage('Read-only diff review loaded. Untracked file contents are excluded.');
  });
  const inspectRemote = () => run(async () => {
    const result = await requestJson(base + 'remote-check');
    setRemoteDiagnostic(result.diagnostic);
    setMessage('Remote connectivity check completed: ' + result.diagnostic.status + '.');
  });
  const pullFastForward = () => run(async () => {
    const prepared = await requestJson(base + 'pull/prepare', json({}));
    const approved = window.confirm(
      'Approve fast-forward-only pull?\n\nBranch: ' + prepared.branch +
      '\nLocal HEAD: ' + prepared.localHead + '\nRemote HEAD: ' + prepared.remoteHead +
      '\n\nRequires a clean worktree. Diverged history is refused. No merge commit, reset or conflict resolution will be attempted.',
    );
    const result = await requestJson(base + 'pull/approve', json({ approvalId: prepared.approvalId, approved }));
    setMessage(result.message || (approved ? 'Fast-forward pull completed.' : 'Pull declined.'));
    if (approved) setPreflight((await requestJson(base + 'preflight')).preflight);
  });
  const fetchBranch = () => run(async () => {
    const prepared = await requestJson(base + 'fetch/prepare', json({ branch: branch.trim() }));
    const approved = window.confirm(
      'Approve Git fetch?\n\nRemote: ' + prepared.remoteName + '\nBranch: ' + prepared.branch +
      '\n\nThis updates FETCH_HEAD only. It does not change your current branch, index or working tree. Network/timeout retries are bounded.',
    );
    const result = await requestJson(base + 'fetch/approve', json({ approvalId: prepared.approvalId, approved }));
    setMessage(result.message || (approved ? 'Fetch completed.' : 'Fetch declined.'));
    if (approved) setPreflight((await requestJson(base + 'preflight')).preflight);
  });
  const pushBranch = () => run(async () => {
    const prepared = await requestJson(base + 'push/prepare', json({ branch: branch.trim() }));
    const approved = window.confirm(
      'Approve non-force push to a NEW feature branch?\n\nRemote: ' + prepared.remoteName +
      '\nBranch: ' + prepared.branch + '\nDefault branch: ' + prepared.defaultBranch +
      '\nApproved local HEAD: ' + prepared.localHead +
      '\n\nRequires a clean worktree. Existing remote branches and the default branch are rejected. No pull request is merged.',
    );
    const result = await requestJson(base + 'push/approve', json({ approvalId: prepared.approvalId, approved }));
    setMessage(result.message || (approved ? 'Feature branch delivery completed.' : 'Push declined.'));
    if (result.compareUrl) setRemoteDiagnostic({ ...(remoteDiagnostic || {}), compareUrl: result.compareUrl, status: 'reachable' });
    if (approved) setPreflight((await requestJson(base + 'preflight')).preflight);
  });
  const prepareProtectedMerge = () => run(async () => {
    setMergeApprovalId('');
    const response = await fetch(base + 'pull-request/merge/prepare', json({ number: Number(prNumber.trim()) }));
    const payload = await response.json().catch(() => ({})) as ApiPayload;
    if (payload.preflight) setMergePreflight(payload.preflight);
    if (!response.ok) throw new Error(payload.error || 'Protected merge preflight failed.');
    setMergeApprovalId(payload.approvalId);
    setMergeResult(null);
    setMessage('Protected merge preflight passed. Review every requirement below before approving.');
  });
  const approveProtectedMerge = () => run(async () => {
    const approved = window.confirm(
      'Approve protected GitHub merge?\\n\\nPR #' + mergePreflight?.pullRequest +
      '\\nBase: ' + mergePreflight?.base + ' @ ' + String(mergePreflight?.baseSha || '').slice(0, 12) +
      '\\nHead: ' + mergePreflight?.head + ' @ ' + String(mergePreflight?.headSha || '').slice(0, 12) +
      '\\nMethod: ' + mergePreflight?.mergeMethod +
      '\\nRequired checks: ' + (mergePreflight?.requiredChecks || []).join(', ') +
      '\\nApprovals: ' + mergePreflight?.approvals?.observed + '/' + mergePreflight?.approvals?.required +
      '\\n\\nThe server will recheck policy, CI, reviews and exact SHAs before merging. No force-push or policy bypass is permitted.',
    );
    const approvalId = mergeApprovalId;
    setMergeApprovalId('');
    const response = await fetch(base + 'pull-request/merge/approve', json({ approvalId, approved }));
    const result = await response.json().catch(() => ({})) as ApiPayload;
    setMergeResult(result);
    if (!response.ok) throw new Error(result.error || 'Protected merge request failed. Check the merge state before any further action.');
    setMessage(result.message || (result.merged ? 'Protected merge verified.' : 'Merge declined.'));
    if (result.merged) {
      setPreflight((await requestJson(base + 'preflight')).preflight);
      setCiSummary(null);
    }
  });

  const inspectPullRequestChecks = () => run(async () => {
    const result = await requestJson(base + 'pull-request/' + encodeURIComponent(prNumber.trim()) + '/checks');
    setCiSummary(result);
    setMessage('CI snapshot for PR #' + result.pullRequest.number + ': ' + result.summary.state + '.');
  });

  const createPullRequest = () => run(async () => {
    const prepared = await requestJson(base + 'pull-request/prepare', json({ branch: branch.trim(), title: prTitle.trim(), body: prBody }));
    const approved = window.confirm(
      'Approve GitHub pull request ' + (prepared.action === 'update-existing-pull-request' ? 'update' : 'creation') + '?\n\n' +
      prepared.title + '\n' + prepared.branch + ' → ' + prepared.base +
      (prepared.existingPullRequest?.url ? '\nExisting PR: ' + prepared.existingPullRequest.url : '') +
      '\n\nThis changes PR metadata only. It does not merge the PR.',
    );
    const result = await requestJson(base + 'pull-request/approve', json({ approvalId: prepared.approvalId, approved }));
    if (result.pullRequest?.number) setPrNumber(String(result.pullRequest.number));
    setMessage(result.pullRequest?.url ? 'Pull request ready for review: ' + result.pullRequest.url : result.message || 'Pull request action declined.');
  });

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Jinky Git delivery and recovery</summary>
    <p className="mt-2 text-[10px] text-slate-400">Bind one local repository to this project by entering its absolute folder path. Inspection is read-only. Fetch, feature-branch push, PR metadata changes and protected merges each require a separate one-use approval. Force-push, direct default-branch push, reset and policy bypass are never offered.</p>
    <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_auto]">
      <input value={repositoryPath} onChange={event => setRepositoryPath(event.target.value)} placeholder="Absolute local repository folder path" className="min-w-0 rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200" />
      <input value={remoteName} onChange={event => setRemoteName(event.target.value)} placeholder="Remote (optional)" className="rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200" />
      <button type="button" disabled={busy || !repositoryPath.trim()} onClick={bindRepository} className="rounded border border-slate-600 px-2 py-1.5 text-[10px] text-slate-200 disabled:opacity-40">Bind repository</button>
    </div>
    {binding && <div className="mt-2 rounded border border-slate-800 p-2 text-[10px] text-slate-300">
      <p className="break-all">Bound: {binding.path} · remote: {binding.remoteName || 'none'} · ID: {binding.repositoryId}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={refreshPreflight} className="rounded border border-slate-600 px-2 py-1">Refresh preflight</button>
        <button type="button" disabled={busy} onClick={inspectChanges} className="rounded border border-slate-600 px-2 py-1">Review diff</button>
        <button type="button" disabled={busy} onClick={inspectRemote} className="rounded border border-slate-600 px-2 py-1">Check remote</button>
      </div>
    </div>}
    {preflight && <div className="mt-2 rounded border border-slate-800 p-2 text-[10px] text-slate-300">
      <p>Branch: {preflight.branch || 'detached'} · HEAD: {String(preflight.head || '').slice(0, 12)} · staged {preflight.staged} · unstaged {preflight.unstaged} · untracked {preflight.untracked}</p>
      <p>Upstream: {preflight.upstream || 'none'} · ahead {preflight.ahead ?? 'unknown'} · behind {preflight.behind ?? 'unknown'} · operation: {preflight.operation} · conflicts: {preflight.conflicts?.count ?? 0}</p>
      {preflight.recoveryHints?.map((hint: string, index: number) => <p key={index} className="mt-1 text-amber-200">{hint}</p>)}
    </div>}
    {remoteDiagnostic && <div className="mt-2 break-all rounded border border-slate-800 p-2 text-[10px] text-slate-300">
      <p>Remote: {remoteDiagnostic.status} · default branch: {remoteDiagnostic.defaultBranch || 'unknown'} · HEAD: {remoteDiagnostic.head || 'not advertised'}</p>
      <p>{remoteDiagnostic.message}</p>
      {remoteDiagnostic.compareUrl && <a className="mt-1 inline-block text-sky-300 underline" href={remoteDiagnostic.compareUrl} target="_blank" rel="noreferrer">Open branch comparison</a>}
    </div>}
    {review && <div className="mt-2 rounded border border-slate-800 p-2">
      <p className="text-[10px] font-semibold text-slate-200">Working-tree review · {review.files?.length || 0} tracked file(s)</p>
      {review.files?.map((file: any) => <div key={file.path} className="mt-2">
        <p className="break-all text-[10px] text-slate-300">{file.path}{file.sensitive ? ' · sensitive patch withheld' : ''}</p>
        {file.diff && <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded bg-[#080B10] p-2 text-[9px] text-slate-400">{file.diff}</pre>}
        {file.omittedReason && <p className="text-[9px] text-slate-500">{file.omittedReason}</p>}
      </div>)}
      {review.untracked?.length > 0 && <p className="mt-2 text-[9px] text-slate-500">Untracked paths: {review.untracked.map((item: any) => item.path).join(', ')}. Contents are not included.</p>}
    </div>}
    {binding && <div className="mt-2 rounded border border-slate-800 p-2">
      <label className="block text-[10px] text-slate-300">Remote feature branch
        <input value={branch} onChange={event => setBranch(event.target.value)} placeholder="feature/my-change" className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200" />
      </label>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" disabled={busy || !branch.trim()} onClick={fetchBranch} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare fetch</button>
        <button type="button" disabled={busy} onClick={pullFastForward} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare fast-forward pull</button>
        <button type="button" disabled={busy || !branch.trim()} onClick={pushBranch} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare feature-branch push</button>
      </div>
      <div className="mt-3 grid gap-2">
        <input value={prTitle} onChange={event => setPrTitle(event.target.value)} placeholder="Pull request title" maxLength={200} className="rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200" />
        <textarea value={prBody} onChange={event => setPrBody(event.target.value)} placeholder="Pull request description" maxLength={8000} rows={3} className="rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200" />
        <button type="button" disabled={busy || !branch.trim() || !prTitle.trim()} onClick={createPullRequest} className="self-start rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">Prepare GitHub PR</button>
        <div className="flex flex-wrap items-center gap-2">
          <input value={prNumber} onChange={event => setPrNumber(event.target.value)} placeholder="PR number" inputMode="numeric" className="w-28 rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200" />
          <button type="button" disabled={busy || !/^\d+$/.test(prNumber.trim())} onClick={inspectPullRequestChecks} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Inspect CI checks</button>
          <button type="button" disabled={busy || !/^\d+$/.test(prNumber.trim())} onClick={prepareProtectedMerge} className="rounded border border-amber-700 px-2 py-1 text-[10px] text-amber-100 disabled:opacity-40">Prepare protected merge</button>
        </div>
        {mergePreflight && <div className="rounded border border-slate-800 p-2 text-[10px] text-slate-300">
          <p className="font-semibold">Protected merge preflight · PR #{mergePreflight.pullRequest} · {mergePreflight.eligible ? 'eligible' : 'blocked'}</p>
          <p>Policy known: {String(mergePreflight.policyKnown)} · protected: {String(mergePreflight.protected)} · method: {mergePreflight.mergeMethod || 'none'}</p>
          <p className="break-all">Base: {mergePreflight.base} @ {String(mergePreflight.baseSha || '').slice(0, 12)} · Head: {mergePreflight.head} @ {String(mergePreflight.headSha || '').slice(0, 12)}</p>
          <p>Required checks: {(mergePreflight.requiredChecks || []).join(', ') || 'none declared'} · pending {mergePreflight.checks?.pending ?? '?'} · failures {mergePreflight.checks?.failed ?? '?'} · missing {mergePreflight.checks?.requiredMissing?.join(', ') || 'none'}</p>
          <p>Approvals: {mergePreflight.approvals?.observed ?? '?'} / {mergePreflight.approvals?.required ?? '?'}</p>
          {mergePreflight.reasons?.map((reason: string, index: number) => <p key={index} className="mt-1 text-amber-200">{reason}</p>)}
          {mergeApprovalId && mergePreflight.eligible && <button type="button" disabled={busy} onClick={approveProtectedMerge} className="mt-2 rounded border border-emerald-700 px-3 py-1.5 text-[10px] text-emerald-100 disabled:opacity-40">Approve and merge this exact SHA</button>}
        </div>}
        {mergeResult && <div className="rounded border border-slate-800 p-2 text-[10px] text-slate-300">
          <p>Merge: {mergeResult.merged ? 'completed' : 'not completed'} · verified: {String(mergeResult.verified ?? false)} · commit: {mergeResult.mergeCommitSha || 'unknown'} · base SHA: {mergeResult.baseShaAfter || 'unknown'}</p>
          {mergeResult.error && <p className="mt-1 text-amber-200">{mergeResult.error}</p>}
        </div>}
        {ciSummary && <div className="rounded border border-slate-800 p-2 text-[10px] text-slate-300">
          <p>PR #{ciSummary.pullRequest.number} · head {String(ciSummary.pullRequest.headSha).slice(0, 12)} · checks {ciSummary.summary.checkRunCount} · statuses {ciSummary.summary.statusCount} · pending {ciSummary.summary.pending} · failures {ciSummary.summary.failures} · {ciSummary.summary.state}</p>
          <p className="mt-1 text-amber-200">Read-only CI snapshot. Use the separate protected-merge preflight to inspect branch rules, required reviews and exact SHA eligibility.</p>
          {ciSummary.checks?.map((item: any, index: number) => <p key={index} className="mt-1">{item.name}: {item.status}{item.conclusion ? ' · ' + item.conclusion : ''}</p>)}
        </div>}

      </div>
    </div>}
    {message && <p role="status" className="mt-2 break-all text-[10px] text-emerald-300">{message}</p>}
    {error && <p role="alert" className="mt-2 break-words text-[10px] text-rose-300">{error}</p>}
    {busy && <p className="mt-2 text-[10px] text-slate-500">Git operation in progress…</p>}
  </details>;
};

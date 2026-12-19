import React, { useCallback, useEffect, useRef, useState } from 'react';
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
interface FeedEntry { id: number; at: string; stage: string; message: string; details: string; tone: 'normal' | 'success' | 'error'; }

interface DiffCandidates {
  trackedPaths: string[];
  untracked: Array<{ path: string; size: number }>;
  trackedTruncated: boolean;
  untrackedTruncated: boolean;
  limits: { maxFiles: number; maxFileBytes: number; maxTotalBytes: number };
}

interface StageApprovalRequest {
  approvalId: string;
  previewId: string;
  selectedPaths: string[];
  commitMessage: string;
  expiresInMs: number;
  writePerformed: false;
}
interface CommitPreparation {
  id: string;
  commitMessage: string;
  selectedPaths: string[];
  head: string;
  preparedAt: string;
  expiresInMs: number;
  commitCreated: false;
}
interface RecoverySnapshotSummary {
  snapshotId: string; createdAt: string; expiresInMs: number; branch: string; head: string;
  paths: string[]; pathCount: number; beforeIndexFingerprint: string; afterIndexFingerprint: string;
  currentStateMatches: boolean | null; recoveryScope: 'git-index-only'; worktreeRestoreAvailable: false; snapshotStorage: 'server-memory-only';
}
interface RecoveryApprovalRequest { approvalId: string; snapshot: RecoverySnapshotSummary; expiresInMs: number; writePerformed: false; warning: string; }
interface RecoveryResult { approved: boolean; restorePerformed: boolean; restoreVerified?: boolean; worktreeChanged?: false; message?: string; }
interface StageApprovalResult {
  approved: boolean;
  writePerformed: boolean;
  stagedPaths?: string[];
  commitPreparation?: CommitPreparation;
  recoverySnapshot?: RecoverySnapshotSummary | null;
}
interface DeliveryApproval {
  approvalId: string; branchName: string; baseBranch: string; remoteHeadSha: string;
  commitMessage: string; selectedPaths: string[]; stagedFileCount: number; stagedBytes: number;
  expiresInMs: number; writePerformed: false;
}
interface DeliveryResult {
  approved: boolean; branchCreated: boolean; pullRequestCreated: boolean; writePerformed: boolean;
  commitSha?: string | null; branchName?: string; branchUrl?: string; compareUrl?: string;
  pullRequest?: { number: number; url: string; title: string };
  selectedPaths?: string[]; message?: string;
}

interface FastForwardPreparation {
  approvalId: string; defaultBranch: string; parentSha: string; commitMessage: string;
  selectedPaths: string[]; stagedFileCount: number; stagedBytes: number; expiresInMs: number; writePerformed: false;
  assessment: { eligible: boolean; blockers: string[]; defaultBranch: string; defaultBranchSha: string; protected: boolean | null; activeRuleCount: number | null; fingerprint: string };
  warning: string;
}
interface FastForwardResult {
  approved: boolean; defaultBranchUpdated: boolean | null; commitReachable: boolean; writePerformed: boolean;
  commitSha?: string; defaultBranch?: string; defaultBranchHeadSha?: string; message?: string;
}

interface PullRequestInspection {
  pullRequest: { number: number; title: string; state: string; draft: boolean; merged: boolean; mergeable: boolean | null; mergeableState: string; url: string | null; baseBranch: string; headBranch: string; headSha: string };
  checks: { required: Array<{ context: string; result: 'success' | 'pending' | 'failure' | 'missing' }>; requiredCount: number; allRequiredSuccessful: boolean; checkRuns: Array<{ name: string; status: string; conclusion: string | null; app: string; startedAt: string | null; completedAt: string | null }>; statusContexts: Array<{ context: string; state: string; description: string; updatedAt: string | null }>; truncated: boolean };
  reviews: { requiredApprovals: number; approvedCount: number; changesRequestedCount: number; latest: Array<{ login: string; state: string; submittedAt: string }>; truncated: boolean };
  branchPolicy: { branchProtection: boolean; rulesetCount: number; rulesetTypes: string[]; requiredConversationResolution: boolean };
  inspectedAt: string; writePerformed: false; capabilities: { merge: false; branchCleanup: false }; note: string;
}

interface PullRequestMergePreparation {
  approvalId: string; expiresInMs: number; writePerformed: false;
  assessment: {
    eligible: boolean; blockers: string[];
    pullRequest: { number: number; title: string; headSha: string; baseBranch: string; baseSha: string; mergeableState: string };
    mergeMethod: 'merge' | 'squash' | 'rebase'; allowedMergeMethods: Array<'merge' | 'squash' | 'rebase'>;
    requiredChecks: Array<{ context: string; appId: number | null; result: 'success' | 'pending' | 'failure' | 'missing' }>;
    requiredApprovals: number; approvedCount: number; changesRequestedCount: number;
    unresolvedReviewThreads: number | null; requiredConversationResolution: boolean; rulesetTypes: string[];
    inspectedAt: string; fingerprint: string;
  };
}
interface PullRequestMergeResult {
  approved: boolean; mergePerformed: boolean | null; mergeVerified: boolean; writePerformed: boolean;
  mergeSha?: string | null; defaultBranchSha?: string | null; pullRequestNumber?: number;
  mergeMethod?: string; message?: string;
}
interface BranchCleanupPreparation {
  approvalId: string; expiresInMs: number; writePerformed: false;
  assessment: { eligible: boolean; blockers: string[]; branchName: string; headSha: string; mergeSha: string | null; defaultBranch: string; defaultBranchSha: string; commitCount: number | null; openPullRequestCount: number | null; protected: boolean | null; fingerprint: string };
}
interface BranchCleanupResult { approved: boolean; cleanupPerformed: boolean | null; cleanupVerified: boolean; writePerformed: boolean; branchName?: string; message?: string; }

interface RemotePreflight {
  remote: { provider: 'github'; owner: string; repository: string; canonicalName: string; defaultBranch: string; headSha: string };
  local: { branch: string | null; head: string | null; clean: boolean; staged: number; unstaged: number; untracked: number; conflicted: number; headMatchesRemote: boolean };
  branchProtection: 'unknown';
  remotePermission: 'unknown';
  authentication: 'anonymous-public-read-only';
  writePerformed: false;
  capabilities: { fetch: false; stage: false; commit: false; push: false; pullRequest: false; merge: false };
  inspectedAt: string;
}

interface RemoteAuthSession {
  sessionId: string; expiresInMs: number;
  remote: { canonicalName: string; defaultBranch: string; headSha: string };
  accountPermission: { push: boolean };
  branchProtection: 'protected' | 'unprotected'; activeRuleCount: number;
  tokenStorage: 'server-memory-only'; tokenReturned: false;
  requiredTokenPermissions: string[]; writeEnabled: false;
  capabilities: { push: false; pullRequest: false; merge: false };
  inspectedAt: string;
}

interface DiffPreview {
  previewId: string;
  expiresInMs: number;
  repositoryId: string;
  head: string;
  indexFingerprint: string;
  worktreeFingerprint: string;
  files: Array<{ path: string; kind: 'tracked' | 'untracked'; diff: string; bytes: number; sourceSha256?: string }>;
  totalBytes: number;
  writePerformed: false;
}


function formatElapsed(milliseconds: number): string {
  const tenths = Math.floor((milliseconds % 1000) / 100);
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0') + '.' + tenths;
}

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
  const [remotePreflight, setRemotePreflight] = useState<RemotePreflight | null>(null);
  const [tokenDraft, setTokenDraft] = useState('');
  const [remoteAuth, setRemoteAuth] = useState<RemoteAuthSession | null>(null);
  const [diffCandidates, setDiffCandidates] = useState<DiffCandidates | null>(null);
  const [selectedTracked, setSelectedTracked] = useState<string[]>([]);
  const [selectedUntracked, setSelectedUntracked] = useState<string[]>([]);
  const [diffPreview, setDiffPreview] = useState<DiffPreview | null>(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [stageApproval, setStageApproval] = useState<StageApprovalRequest | null>(null);
  const [commitPreparation, setCommitPreparation] = useState<CommitPreparation | null>(null);
  const [recoverySnapshot, setRecoverySnapshot] = useState<RecoverySnapshotSummary | null>(null);
  const [recoveryEligible, setRecoveryEligible] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [recoveryApproval, setRecoveryApproval] = useState<RecoveryApprovalRequest | null>(null);
  const [recoveryResult, setRecoveryResult] = useState<RecoveryResult | null>(null);
  const [deliveryApproval, setDeliveryApproval] = useState<DeliveryApproval | null>(null);
  const [deliveryResult, setDeliveryResult] = useState<DeliveryResult | null>(null);
  const [fastForwardPreparation, setFastForwardPreparation] = useState<FastForwardPreparation | null>(null);
  const [fastForwardResult, setFastForwardResult] = useState<FastForwardResult | null>(null);
  const [pullRequestInspection, setPullRequestInspection] = useState<PullRequestInspection | null>(null);
  const [mergeMethod, setMergeMethod] = useState<'merge' | 'squash' | 'rebase'>('squash');
  const [mergePreparation, setMergePreparation] = useState<PullRequestMergePreparation | null>(null);
  const [mergeResult, setMergeResult] = useState<PullRequestMergeResult | null>(null);
  const [cleanupPreparation, setCleanupPreparation] = useState<BranchCleanupPreparation | null>(null);
  const [cleanupResult, setCleanupResult] = useState<BranchCleanupResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feed, setFeed] = useState<FeedEntry[]>([]);
  const [feedCollapsed, setFeedCollapsed] = useState(false);
  const [activeStage, setActiveStage] = useState('');
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const feedSequence = useRef(0);
  const runStartedAtRef = useRef<number | null>(null);
  const base = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/git';

  const record = useCallback((message: string, tone: FeedEntry['tone'] = 'normal', stage = 'Update', details = '') => {
    feedSequence.current += 1;
    const entry: FeedEntry = { id: feedSequence.current, at: new Date().toLocaleTimeString(), stage, message, details, tone };
    setFeed(current => [...current, entry].slice(-40));
  }, []);
  const beginRun = useCallback((stage: string, details: string) => {
    const startedAt = Date.now();
    runStartedAtRef.current = startedAt;
    setActiveStage(stage);
    setRunStartedAt(startedAt);
    setElapsedMs(0);
    record(stage + ' started.', 'normal', stage, details);
  }, [record]);
  const finishRun = useCallback((message: string, tone: FeedEntry['tone'], details: string) => {
    const startedAt = runStartedAtRef.current;
    const duration = startedAt === null ? 0 : Date.now() - startedAt;
    record(message, tone, 'Complete', details + ' Elapsed: ' + formatElapsed(duration) + '.');
    runStartedAtRef.current = null;
    setActiveStage('');
    setRunStartedAt(null);
  }, [record, runStartedAt]);

  useEffect(() => {
    if (runStartedAt === null) return;
    const updateElapsed = () => setElapsedMs(Date.now() - runStartedAt);
    updateElapsed();
    const timer = window.setInterval(updateElapsed, 100);
    return () => window.clearInterval(timer);
  }, [runStartedAt]);

  const refreshPreflight = useCallback(async () => {
    if (!binding) return;
    setBusy(true); setError(''); setRemotePreflight(null); setDiffCandidates(null); setDiffPreview(null); setStageApproval(null); setDeliveryApproval(null); setPullRequestInspection(null); setMergePreparation(null); setMergeResult(null); setCleanupPreparation(null); setCleanupResult(null);
    beginRun('Repository preflight', 'Read-only local inspection. No remote network request or Git mutation is performed.');
    try {
      const data = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
      setPreflight(data.preflight);
      setRemoteChoice(data.preflight.remote?.name ?? '');
      await recordProject('git.repository.preflight', { repositoryId: data.preflight.repositoryId, repositoryName: data.preflight.repositoryName, branch: data.preflight.branch, head: data.preflight.head, remoteName: data.preflight.remote?.name ?? null, changes: data.preflight.changes, inspectedAt: data.preflight.inspectedAt }).catch(() => undefined);
      finishRun('Read-only repository preflight completed.', 'success', 'Repository: ' + data.preflight.repositoryName + '; branch: ' + (data.preflight.branch || 'detached/unborn') + '; HEAD: ' + (data.preflight.head || 'unavailable') + '.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Repository preflight failed.';
      setError(message); finishRun('Repository preflight failed.', 'error', message);
    } finally { setBusy(false); }
  }, [base, binding, beginRun, finishRun, recordProject]);

  const inspectRemote = async () => {
    if (!binding) return;
    setBusy(true); setError(''); setRemotePreflight(null);
    beginRun('Remote target preflight', 'Read-only anonymous HTTPS inspection of a standard public GitHub remote. No credential helper, fetch, stage, commit or remote write is used.');
    try {
      const data = await readApi<RemotePreflight>(await fetch(base + '/remote/preflight', { cache: 'no-store' }));
      setRemotePreflight(data);
      await recordProject('git.repository.remote.preflight', {
        repositoryId: preflight?.repositoryId, remote: data.remote.canonicalName,
        defaultBranch: data.remote.defaultBranch, remoteHead: data.remote.headSha,
        localHeadMatchesRemote: data.local.headMatchesRemote, writePerformed: false,
      }).catch(() => undefined);
      finishRun('Public GitHub remote inspected.', 'success', data.remote.canonicalName + '; default branch ' + data.remote.defaultBranch + '; remote HEAD ' + data.remote.headSha + '. Branch protection and write permission remain unknown; no write capability was enabled.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Remote target inspection failed.';
      setError(message); finishRun('Remote target inspection failed.', 'error', message);
    } finally { setBusy(false); }
  };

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
    setBusy(true); setError(''); setPreflight(null); setRemotePreflight(null); setDiffCandidates(null); setDiffPreview(null); setSelectedTracked([]); setSelectedUntracked([]); setStageApproval(null); setCommitPreparation(null); setDeliveryApproval(null); setDeliveryResult(null);
    beginRun('Repository binding', 'Validate the exact repository-root folder and store a project-bound local link. No repository files or refs are changed.');
    try {
      const data = await readApi<{ binding: RepositoryBinding }>(await fetch(base + '/bind', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: folderPath.trim(), ...(remoteChoice ? { remoteName: remoteChoice } : {}) }),
      }));
      if (remoteAuth) await fetch(base + '/remote/authenticate', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: remoteAuth.sessionId }) }).catch(() => undefined);
      setRemoteAuth(null); setFastForwardPreparation(null); setFastForwardResult(null); setTokenDraft('');
      setBinding(data.binding);
      setRemoteChoice(data.binding.remoteName ?? '');
      record('Repository link verified.', 'success', 'Binding', 'Canonical path: ' + data.binding.path + '; repository identity: ' + data.binding.repositoryId + '.');
      await recordProject('git.repository.linked', { repositoryId: data.binding.repositoryId, repositoryName: data.binding.path.split(/[\\/]/).filter(Boolean).pop() || 'repository', remoteName: data.binding.remoteName, readOnly: true }).catch(() => undefined);
      setActiveStage('Read-only preflight');
      record('Read-only preflight started.', 'normal', 'Preflight', 'Inspect branch, HEAD, local worktree status and redacted remote metadata.');
      const checked = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
      setPreflight(checked.preflight);
      setRemoteChoice(checked.preflight.remote?.name ?? '');
      await recordProject('git.repository.preflight', { repositoryId: checked.preflight.repositoryId, repositoryName: checked.preflight.repositoryName, branch: checked.preflight.branch, head: checked.preflight.head, remoteName: checked.preflight.remote?.name ?? null, changes: checked.preflight.changes, inspectedAt: checked.preflight.inspectedAt }).catch(() => undefined);
      finishRun('Repository linked and preflight completed.', 'success', 'Repository: ' + checked.preflight.repositoryName + '; branch: ' + (checked.preflight.branch || 'detached/unborn') + '; HEAD: ' + (checked.preflight.head || 'unavailable') + '.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not link this repository.';
      setError(message); finishRun('Repository binding failed.', 'error', message);
    } finally { setBusy(false); }
  };


  const refreshDiffCandidates = async () => {
    if (!binding) return;
    setBusy(true); setError(''); setDiffPreview(null); setStageApproval(null); setDeliveryApproval(null); setDeliveryResult(null);
    beginRun('Changed-file discovery', 'Read-only local Git inspection. No staging, commit or remote operation is performed.');
    try {
      const data = await readApi<DiffCandidates>(await fetch(base + '/diff/candidates', { cache: 'no-store' }));
      setDiffCandidates(data);
      setSelectedTracked([]);
      setSelectedUntracked([]);
      finishRun('Changed-file candidates loaded.', 'success', 'Tracked changed files: ' + data.trackedPaths.length + '; eligible untracked text files: ' + data.untracked.length + '.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not inspect changed files.';
      setError(message); finishRun('Changed-file discovery failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const createDiffPreview = async () => {
    if (!binding || !diffCandidates) return;
    setBusy(true); setError(''); setDiffPreview(null); setStageApproval(null);
    beginRun('Bounded diff preview', 'Read only the tracked and untracked text files explicitly selected below. No repository writes occur.');
    try {
      const data = await readApi<DiffPreview>(await fetch(base + '/diff/preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackedPaths: selectedTracked, untrackedPaths: selectedUntracked }),
      }));
      setDiffPreview(data);
      await recordProject('git.repository.diff.previewed', {
        repositoryId: data.repositoryId, head: data.head,
        files: data.files.map(file => ({ path: file.path, kind: file.kind, bytes: file.bytes })),
        totalBytes: data.totalBytes, writePerformed: false,
      }).catch(() => undefined);
      finishRun('Bounded diff preview generated.', 'success', data.files.length + ' file(s), ' + data.totalBytes + ' bytes. Preview expires in two minutes; no Git write was performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare the diff preview.';
      setError(message); finishRun('Diff preview failed.', 'error', message);
    } finally { setBusy(false); }
  };


  const prepareStagingApproval = async () => {
    if (!binding || !diffPreview || !commitMessage.trim()) return;
    setBusy(true); setError(''); setStageApproval(null); setDeliveryApproval(null);
    beginRun('Prepare staging approval', 'Requesting a one-use approval for exactly the files shown in this diff preview. No repository write occurs yet.');
    try {
      const data = await readApi<StageApprovalRequest>(await fetch(base + '/stage/prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previewId: diffPreview.previewId,
          selectedPaths: diffPreview.files.map(file => file.path),
          commitMessage: commitMessage.trim(),
        }),
      }));
      setStageApproval(data);
      finishRun('One-use staging approval prepared.', 'success', data.selectedPaths.length + ' explicitly selected path(s). Repository index unchanged until the approval is confirmed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare staging approval.';
      setError(message); finishRun('Staging approval preparation failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const refreshRecovery = useCallback(async () => {
    try {
      const data = await readApi<{ snapshot: RecoverySnapshotSummary | null; eligible?: boolean; message?: string }>(await fetch(base + '/recovery', { cache: 'no-store' }));
      setRecoverySnapshot(data.snapshot);
      setRecoveryEligible(data.eligible === true);
      setRecoveryMessage(data.message || (data.snapshot ? 'Recovery state inspected.' : 'No recent recovery snapshot is available.'));
      if (!data.snapshot) setRecoveryApproval(null);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not inspect Git recovery state.';
      setRecoveryMessage(message);
      setRecoveryEligible(false);
    }
  }, [base]);

  const prepareRecovery = async () => {
    if (!recoverySnapshot || !recoveryEligible) return;
    setBusy(true); setError(''); setRecoveryApproval(null); setRecoveryResult(null);
    beginRun('Prepare Git recovery', 'Rechecking the exact branch, HEAD, index and worktree before presenting a one-use index restore approval.');
    try {
      const data = await readApi<RecoveryApprovalRequest>(await fetch(base + '/recovery/prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ snapshotId: recoverySnapshot.snapshotId }),
      }));
      setRecoveryApproval(data);
      finishRun('Git index recovery preview prepared.', 'success', 'No write performed. Approval expires in two minutes.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare Git recovery.';
      setError(message); finishRun('Git recovery preparation failed.', 'error', message);
      await refreshRecovery();
    } finally { setBusy(false); }
  };

  const decideRecovery = async (approved: boolean) => {
    if (!recoveryApproval) return;
    setBusy(true); setError('');
    beginRun(approved ? 'Approve Git index recovery' : 'Decline Git recovery', approved ? 'Restoring only the exact saved pre-staging Git index after a final state check. The working tree will not be changed.' : 'Declining recovery. No repository write will occur.');
    try {
      const data = await readApi<RecoveryResult>(await fetch(base + '/recovery/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: recoveryApproval.approvalId, approved }),
      }));
      setRecoveryApproval(null); setRecoveryResult(data);
      if (data.restoreVerified) {
        setCommitPreparation(null);
        const refreshed = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
        setPreflight(refreshed.preflight);
        await refreshRecovery();
      }
      finishRun(data.restoreVerified ? 'Git index recovery verified.' : approved ? 'Git recovery result requires inspection.' : 'Git recovery declined.', data.restoreVerified || !approved ? 'success' : 'error', data.message || 'Inspect the repository status before continuing.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Git recovery could not be completed.';
      setRecoveryApproval(null); setError(message); finishRun('Git recovery failed.', 'error', message);
      await refreshRecovery();
    } finally { setBusy(false); }
  };

  useEffect(() => {
    if (binding) void refreshRecovery();
    else { setRecoverySnapshot(null); setRecoveryEligible(false); setRecoveryApproval(null); setRecoveryResult(null); setRecoveryMessage(''); }
  }, [binding?.id, refreshRecovery]);

  const decideStagingApproval = async (approved: boolean) => {
    if (!stageApproval) return;
    setBusy(true); setError('');
    beginRun(approved ? 'Approved staging' : 'Decline staging', approved ? 'Consuming the one-use approval and staging only the listed literal paths. No commit is created.' : 'Declining the one-use approval. No repository write will occur.');
    try {
      const result = await readApi<StageApprovalResult>(await fetch(base + '/stage/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: stageApproval.approvalId, approved }),
      }));
      setStageApproval(null); setDeliveryApproval(null);
      if (approved && result.approved) {
        if (!result.commitPreparation) throw new Error('Staging completed without a commit-preparation record. Inspect the repository before continuing.');
        const stagedPaths = result.stagedPaths ?? result.commitPreparation.selectedPaths;
        setCommitPreparation(result.commitPreparation);
        if (result.recoverySnapshot) { setRecoverySnapshot(result.recoverySnapshot); await refreshRecovery(); }
        setDiffPreview(null); setDiffCandidates(null); setSelectedTracked([]); setSelectedUntracked([]);
        const refreshed = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
        setPreflight(refreshed.preflight);
        await recordProject('git.repository.stage.approved', {
          repositoryId: binding?.repositoryId, head: result.commitPreparation.head,
          paths: stagedPaths, commitMessage: result.commitPreparation.commitMessage,
          commitCreated: false, remoteOperation: false,
        }).catch(() => undefined);
        finishRun('Approved files staged; commit prepared, not created.', 'success', stagedPaths.length + ' path(s) staged. No commit or remote operation was performed.');
      } else {
        finishRun('Staging approval declined.', 'success', 'The repository index was not changed.');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The staging approval could not be completed.';
      setStageApproval(null); setDiffPreview(null); setDiffCandidates(null); setSelectedTracked([]); setSelectedUntracked([]); setError(message); finishRun('Staging approval failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const authenticateRemote = async () => {
    if (!binding || !preflight?.remote || !tokenDraft.trim()) return;
    const token = tokenDraft.trim();
    setTokenDraft('');
    setBusy(true); setError(''); setRemoteAuth(null); setFastForwardPreparation(null); setFastForwardResult(null); setDeliveryApproval(null); setDeliveryResult(null); setPullRequestInspection(null); setCleanupPreparation(null); setCleanupResult(null);
    beginRun('Authenticated GitHub policy preflight', 'The fine-grained token is sent only to the local PanelForge service. It is not written to history, settings, Git configuration or the remote URL.');
    try {
      const data = await readApi<RemoteAuthSession>(await fetch(base + '/remote/authenticate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      }));
      setRemoteAuth(data); setFastForwardPreparation(null); setFastForwardResult(null);
      await recordProject('git.repository.remote.authenticated', {
        repositoryId: binding.repositoryId, remote: data.remote.canonicalName,
        defaultBranch: data.remote.defaultBranch, branchProtection: data.branchProtection,
        activeRuleCount: data.activeRuleCount, expiresInMs: data.expiresInMs,
        tokenStored: false, writeEnabled: false,
      }).catch(() => undefined);
      finishRun('Authenticated GitHub policy preflight completed.', 'success',
        data.remote.canonicalName + '; push permission confirmed; default branch protection: ' + data.branchProtection +
        '; active rulesets: ' + data.activeRuleCount + '. Token retained in server memory for up to 10 minutes. No remote write was performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Authenticated GitHub preflight failed.';
      setError(message); finishRun('Authenticated GitHub preflight failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const prepareDelivery = async () => {
    if (!remoteAuth || !commitPreparation) return;
    setBusy(true); setError(''); setDeliveryApproval(null); setDeliveryResult(null);
    beginRun('Prepare remote delivery approval', 'Revalidate the staged index and exact authenticated default-branch HEAD. No remote write occurs until the separate one-use approval is confirmed.');
    try {
      const data = await readApi<DeliveryApproval>(await fetch(base + '/delivery/prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: remoteAuth.sessionId, commitPreparationId: commitPreparation.id }),
      }));
      setDeliveryApproval(data);
      finishRun('One-use delivery approval prepared.', 'success', 'Dedicated branch ' + data.branchName + ' from ' + data.baseBranch + '; ' + data.selectedPaths.length + ' reviewed file(s). No remote write has occurred.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare remote delivery.';
      setError(message); finishRun('Delivery approval preparation failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const prepareFastForward = async () => {
    if (!remoteAuth || !commitPreparation) return;
    setBusy(true); setError(''); setFastForwardPreparation(null); setFastForwardResult(null);
    beginRun('Prepare default-branch fast-forward approval', 'Revalidate the exact local staged snapshot, unprotected default-branch policy and matching remote HEAD. No ref update occurs during preparation.');
    try {
      const prepared = await readApi<FastForwardPreparation>(await fetch(base + '/delivery/fast-forward/prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: remoteAuth.sessionId, commitPreparationId: commitPreparation.id }),
      }));
      setFastForwardPreparation(prepared);
      finishRun('Fast-forward assessment ready.', 'success', prepared.defaultBranch + ' at ' + prepared.parentSha + '; ' + prepared.selectedPaths.length + ' reviewed file(s). No remote write has occurred.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare default-branch delivery.';
      setError(message); finishRun('Fast-forward delivery blocked.', 'error', message);
    } finally { setBusy(false); }
  };

  const decideFastForward = async (approved: boolean) => {
    if (!fastForwardPreparation) return;
    setBusy(true); setError('');
    beginRun(approved ? 'Approve default-branch fast-forward' : 'Decline default-branch fast-forward',
      approved ? 'Create one commit parented to the exact approved default-branch SHA and attempt one normal non-force push. GitHub must accept it as a fast-forward; the result is reconciled by read-only inspection. No retry.' : 'Declining the fast-forward approval. No remote ref update will occur.');
    try {
      const response = await fetch(base + '/delivery/fast-forward/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: fastForwardPreparation.approvalId, approved }),
      });
      const payload = await response.json() as FastForwardResult & { error?: string };
      if (!response.ok && payload.commitReachable === undefined) throw new Error(payload.error || 'Default-branch delivery could not be completed.');
      setFastForwardResult(payload); setFastForwardPreparation(null);
      if (payload.commitReachable) {
        setCommitPreparation(null);
        await recordProject('git.repository.delivery.fast-forward', {
          repositoryId: binding?.repositoryId, defaultBranch: payload.defaultBranch,
          commit: payload.commitSha, resultingHead: payload.defaultBranchHeadSha,
          updateConfirmed: payload.defaultBranchUpdated, commitReachable: true,
        }).catch(() => undefined);
        finishRun(payload.defaultBranchUpdated ? 'Default-branch fast-forward verified.' : 'Commit found on default branch; push attribution unknown.',
          payload.defaultBranchUpdated ? 'success' : 'error', payload.message || 'The commit is reachable from the current default-branch HEAD. No force-push or pull request was used.');
        const refreshed = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
        setPreflight(refreshed.preflight);
      } else if (approved) {
        finishRun('Default-branch update not verified.', 'error', payload.message || 'No retry was attempted. Use the pull-request delivery route after inspecting GitHub.');
      } else {
        finishRun('Fast-forward approval declined.', 'success', 'No remote ref update was performed.');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Default-branch delivery failed or requires inspection.';
      setFastForwardPreparation(null); setError(message); finishRun('Fast-forward delivery failed or requires inspection.', 'error', message);
    } finally { setBusy(false); }
  };

  const decideDelivery = async (approved: boolean) => {
    if (!deliveryApproval) return;
    setBusy(true); setError('');
    beginRun(approved ? 'Approved GitHub delivery' : 'Decline GitHub delivery', approved ? 'Consume the one-use approval, revalidate local and remote state, create the reviewed remote commit, create one delivery branch and open one pull request. No merge or branch deletion is permitted.' : 'Declining the one-use delivery approval. No remote write will occur.');
    try {
      const result = await readApi<DeliveryResult>(await fetch(base + '/delivery/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: deliveryApproval.approvalId, approved }),
      }));
      setDeliveryApproval(null);
      if (approved && result.branchCreated) {
        setDeliveryResult(result); setPullRequestInspection(null); setMergePreparation(null); setMergeResult(null); setCleanupPreparation(null); setCleanupResult(null);
        setCommitPreparation(null);
        if (result.pullRequestCreated) {
          await recordProject('git.repository.delivery.pull-request-created', {
            repositoryId: binding?.repositoryId, branch: result.branchName, commit: result.commitSha,
            pullRequestNumber: result.pullRequest?.number, pullRequestUrl: result.pullRequest?.url,
            files: result.selectedPaths ?? deliveryApproval.selectedPaths, mergePerformed: false, branchDeleted: false,
          }).catch(() => undefined);
          finishRun('Delivery branch and pull request verified.', 'success', result.message || 'The reviewed commit is on a dedicated branch. No merge or branch deletion was performed.');
        } else {
          await recordProject('git.repository.delivery.branch-created-pr-unconfirmed', {
            repositoryId: binding?.repositoryId, branch: result.branchName, commit: result.commitSha,
            files: deliveryApproval.selectedPaths, mergePerformed: false, branchDeleted: false,
          }).catch(() => undefined);
          finishRun('Delivery branch created; pull request not confirmed.', 'error', result.message || 'The branch was retained. No blind PR retry or branch deletion was performed. Use the compare link after checking repository permissions.');
        }
        const refreshed = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
        setPreflight(refreshed.preflight);
      } else if (approved) {
        setError('The delivery did not create a verified branch. Review the returned repository state before trying again.');
        finishRun('Delivery did not create a verified branch.', 'error', result.message || 'No verified branch was created. No blind retry was performed.');
      } else {
        finishRun('Delivery approval declined.', 'success', 'No remote write was performed.');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The approved delivery could not be completed.';
      setDeliveryApproval(null); setError(message); finishRun('GitHub delivery failed or requires inspection.', 'error', message);
    } finally { setBusy(false); }
  };

  const inspectDeliveryPullRequest = async () => {
    if (!remoteAuth || !deliveryResult?.pullRequestCreated || !deliveryResult.pullRequest?.number) return;
    setBusy(true); setError(''); setPullRequestInspection(null); setMergePreparation(null); setMergeResult(null);
    beginRun('Inspect pull-request checks and reviews', 'Read-only authenticated GitHub inspection of the exact delivery PR, required status checks, current check runs and submitted reviews. No merge or branch operation is available.');
    try {
      const number = deliveryResult.pullRequest.number;
      const data = await readApi<PullRequestInspection>(await fetch(
        base + '/delivery/pull-request/' + number + '/preflight?sessionId=' + encodeURIComponent(remoteAuth.sessionId),
        { cache: 'no-store' },
      ));
      setPullRequestInspection(data);
      await recordProject('git.repository.delivery.pull-request-preflight', {
        repositoryId: binding?.repositoryId, pullRequestNumber: number,
        headSha: data.pullRequest.headSha, state: data.pullRequest.state,
        requiredChecks: data.checks.required, approvedCount: data.reviews.approvedCount,
        requiredApprovals: data.reviews.requiredApprovals,
        changesRequestedCount: data.reviews.changesRequestedCount,
        writePerformed: false, mergePerformed: false,
      }).catch(() => undefined);
      finishRun('Pull-request checks and reviews inspected.', 'success',
        data.checks.requiredCount + ' required check(s); ' + data.reviews.approvedCount + '/' + data.reviews.requiredApprovals +
        ' required approval(s); ' + data.reviews.changesRequestedCount + ' latest change-request review(s). Inspection only; no merge performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Pull-request inspection failed.';
      setError(message); finishRun('Pull-request inspection failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const preparePullRequestMerge = async () => {
    if (!remoteAuth || !deliveryResult?.pullRequestCreated || !deliveryResult.pullRequest?.number) return;
    setBusy(true); setError(''); setMergePreparation(null); setMergeResult(null);
    beginRun('Prepare pull-request merge', 'Freshly inspect repository policy, target branch, mergeability, required checks, latest reviews and required conversation resolution. This step performs no remote write.');
    try {
      const number = deliveryResult.pullRequest.number;
      const prepared = await readApi<PullRequestMergePreparation>(await fetch(
        base + '/delivery/pull-request/' + number + '/merge/prepare',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: remoteAuth.sessionId, mergeMethod }) },
      ));
      setMergePreparation(prepared);
      finishRun('Merge assessment ready for explicit approval.', 'success',
        'PR #' + number + ' is eligible using ' + mergeMethod + '. Approval expires in ' + Math.ceil(prepared.expiresInMs / 1000) + ' seconds. No remote write was performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The merge assessment could not be completed.';
      setError(message); finishRun('Merge assessment blocked.', 'error', message);
    } finally { setBusy(false); }
  };

  const decidePullRequestMerge = async (approved: boolean) => {
    if (!remoteAuth || !deliveryResult?.pullRequest?.number || !mergePreparation) return;
    setBusy(true); setError(''); setMergeResult(null);
    beginRun(approved ? 'Approve and merge pull request' : 'Decline pull-request merge',
      approved ? 'Consume the one-use approval, repeat the complete policy/check/review preflight, then request one SHA-pinned GitHub merge. The request is never retried.' : 'Consume the one-use approval without making a remote write.');
    try {
      const number = deliveryResult.pullRequest.number;
      const response = await fetch(
        base + '/delivery/pull-request/' + number + '/merge/approve',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: mergePreparation.approvalId, approved }) },
      );
      const payload = await response.json() as PullRequestMergeResult & { error?: string };
      if (!response.ok && payload.mergePerformed === undefined) {
        throw new Error(payload.error || 'The merge approval could not be completed.');
      }
      const result: PullRequestMergeResult = payload;
      setMergeResult(result); setMergePreparation(null);
      await recordProject('git.repository.delivery.pull-request-merge', {
        repositoryId: binding?.repositoryId, pullRequestNumber: number,
        mergePerformed: result.mergePerformed, mergeVerified: result.mergeVerified,
        mergeSha: result.mergeSha || null, defaultBranchSha: result.defaultBranchSha || null,
        mergeMethod: mergeMethod, writePerformed: result.writePerformed,
      }).catch(() => undefined);
      if (!result.approved) finishRun('Merge declined.', 'success', result.message || 'No remote write was performed.');
      else if (result.mergeVerified) finishRun('Pull request merged and verified.', 'success',
        'GitHub confirms merge commit ' + result.mergeSha + ' is reachable from ' + (pullRequestInspection?.pullRequest.baseBranch || 'the default branch') + ' at ' + result.defaultBranchSha + '.');
      else if (result.mergePerformed === null) finishRun('Merge outcome unknown; manual inspection required.', 'error',
        result.message || 'The merge request was attempted but could not be reconciled. No retry was attempted.');
      else if (result.mergePerformed) finishRun('Merge detected but verification incomplete.', 'error',
        result.message || 'The PR is merged, but default-branch ancestry could not be verified.');
      else finishRun('Merge not confirmed.', 'error', result.message || 'No retry was attempted. Inspect GitHub before taking further action.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The approved merge could not be completed.';
      setError(message); setMergePreparation(null); finishRun('Pull-request merge failed or needs inspection.', 'error', message);
    } finally { setBusy(false); }
  };

  const prepareDeliveryBranchCleanup = async () => {
    if (!remoteAuth || !deliveryResult?.pullRequest?.number || !mergeResult?.mergeVerified) return;
    setBusy(true); setError(''); setCleanupPreparation(null); setCleanupResult(null);
    beginRun('Prepare remote branch cleanup', 'Recheck that the exact generated delivery branch belongs only to this merged PR, that its single commit is merged, no other open PR uses it, and the merge commit is on the default branch. No remote write occurs.');
    try {
      const number = deliveryResult.pullRequest.number;
      const prepared = await readApi<BranchCleanupPreparation>(await fetch(
        base + '/delivery/pull-request/' + number + '/cleanup/prepare',
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: remoteAuth.sessionId }) },
      ));
      setCleanupPreparation(prepared);
      finishRun('Remote branch cleanup assessment ready.', 'success',
        'Branch ' + prepared.assessment.branchName + ' is eligible. Approval expires in ' + Math.ceil(prepared.expiresInMs / 1000) + ' seconds. No remote write was performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare delivery branch cleanup.';
      setError(message); finishRun('Remote branch cleanup blocked.', 'error', message);
    } finally { setBusy(false); }
  };

  const decideDeliveryBranchCleanup = async (approved: boolean) => {
    if (!remoteAuth || !deliveryResult?.pullRequest?.number || !cleanupPreparation) return;
    setBusy(true); setError('');
    beginRun(approved ? 'Approve remote branch deletion' : 'Decline remote branch deletion',
      approved ? 'Delete only the exact generated delivery branch after revalidating the merged PR, unchanged branch SHA, single merged commit, absence of other open PRs and default-branch ancestry. The request will never be retried.' : 'Declining cleanup. No remote write will occur.');
    try {
      const number = deliveryResult.pullRequest.number;
      const response = await fetch(base + '/delivery/pull-request/' + number + '/cleanup/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: cleanupPreparation.approvalId, approved }),
      });
      const payload = await response.json() as BranchCleanupResult & { error?: string };
      if (!response.ok && payload.cleanupPerformed === undefined) throw new Error(payload.error || 'The branch cleanup approval could not be completed.');
      const result: BranchCleanupResult = payload;
      setCleanupResult(result); setCleanupPreparation(null);
      await recordProject('git.repository.delivery.branch-cleanup', {
        repositoryId: binding?.repositoryId, pullRequestNumber: number, branchName: result.branchName || cleanupPreparation.assessment.branchName,
        cleanupPerformed: result.cleanupPerformed, cleanupVerified: result.cleanupVerified, writePerformed: result.writePerformed,
      }).catch(() => undefined);
      if (!result.approved) finishRun('Remote branch cleanup declined.', 'success', result.message || 'No remote write was performed.');
      else if (result.cleanupVerified) finishRun('Remote delivery branch deletion verified.', 'success', result.message || 'The remote branch is absent; the local repository and default branch were not changed.');
      else finishRun('Remote branch deletion requires inspection.', 'error', result.message || 'The delete outcome is unknown. No retry was attempted.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Remote branch cleanup could not be completed.';
      setError(message); setCleanupPreparation(null); finishRun('Remote branch cleanup failed or needs inspection.', 'error', message);
    } finally { setBusy(false); }
  };

  const clearRemoteAuth = async () => {
    if (!remoteAuth) return;
    setBusy(true); setError('');
    beginRun('Clear GitHub authentication', 'Revoke the short-lived in-memory token session for this project and repository.');
    try {
      await readApi<{ cleared: boolean }>(await fetch(base + '/remote/authenticate', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: remoteAuth.sessionId }),
      }));
      setRemoteAuth(null); setFastForwardPreparation(null); setFastForwardResult(null); setDeliveryApproval(null); setPullRequestInspection(null); setMergePreparation(null); setMergeResult(null); setCleanupPreparation(null); setCleanupResult(null);
      await recordProject('git.repository.remote.authentication-cleared', {
        repositoryId: binding?.repositoryId, tokenStored: false, writeEnabled: false,
      }).catch(() => undefined);
      finishRun('GitHub authentication cleared.', 'success', 'The in-memory session was revoked. No remote write was performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not clear GitHub authentication.';
      setError(message); finishRun('Clearing GitHub authentication failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const unlinkRepository = async () => {
    setBusy(true); setError('');
    beginRun('Remove repository link', 'Delete only the project-bound binding record. The linked Git repository and all files remain untouched.');
    try {
      await readApi<{ removed: boolean }>(await fetch(base + '/binding', { method: 'DELETE' }));
      if (remoteAuth) await fetch(base + '/remote/authenticate', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: remoteAuth.sessionId }) }).catch(() => undefined);
      setRemoteAuth(null); setTokenDraft(''); setFastForwardPreparation(null); setFastForwardResult(null); setDeliveryApproval(null); setDeliveryResult(null); setPullRequestInspection(null); setMergePreparation(null); setMergeResult(null); setCleanupPreparation(null); setCleanupResult(null);
      setBinding(null); setPreflight(null); setRemotePreflight(null); setDiffCandidates(null); setDiffPreview(null); setSelectedTracked([]); setSelectedUntracked([]); setStageApproval(null); setCommitPreparation(null);
      await recordProject('git.repository.unlinked', { filesystemChanged: false }).catch(() => undefined);
      finishRun('Repository link removed.', 'success', 'Only the local binding record was removed; filesystemChanged=false.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not remove the repository link.';
      setError(message); finishRun('Removing the repository link failed.', 'error', message);
    } finally { setBusy(false); }
  };

  return (
    <section className="mt-3 rounded-lg border border-slate-800 bg-[#0B0F15] p-3" aria-label="Local Git repository">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-200"><GitBranch size={14} /> Local Git repository</h3>
          <p className="mt-1 max-w-3xl text-[10px] text-slate-400">Link a repository folder on this PC to inspect its current branch, local changes and configured remote. G1 is local-only; a separate G3 check can inspect public GitHub remote HEAD without credentials or writes.</p>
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
          {preflight.remotes.length > 1 && <div className="flex flex-wrap items-end gap-2"><label className="text-[9px] text-slate-400">Remote to inspect<select value={remoteChoice} onChange={event => { setRemoteChoice(event.target.value); setRemotePreflight(null); }} className="mt-1 block rounded border border-slate-700 bg-[#080B10] px-2 py-1.5 text-[10px] text-slate-200">{preflight.remotes.map(remote => <option key={remote.name} value={remote.name}>{remote.name}</option>)}</select></label>{remoteChoice !== (preflight.remote?.name ?? '') && <button type="button" onClick={() => void linkRepository()} disabled={busy} className="rounded border border-slate-700 px-2 py-1.5 text-[9px] text-slate-300 hover:border-red-400/50 disabled:opacity-40">Use selected remote</button>}</div>}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[9px] text-slate-400"><span>Default branch: {preflight.defaultBranch || 'Unknown'}</span><span>Shallow: {preflight.shallow ? 'Yes' : 'No'}</span><span>Merge: {preflight.operationState.merge ? 'Active' : 'No'}</span><span>Rebase: {preflight.operationState.rebase ? 'Active' : 'No'}</span><span>Cherry-pick: {preflight.operationState.cherryPick ? 'Active' : 'No'}</span></div>
          <div className="rounded border border-slate-800 bg-slate-900/40 p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="text-[9px] font-semibold text-slate-300">G3 remote target verification · read-only</p><p className="mt-0.5 text-[9px] text-slate-500">Checks the public GitHub repository's advertised HEAD using anonymous HTTPS. Embedded credentials and Git credential helpers are not used.</p></div>
              <button type="button" onClick={() => void inspectRemote()} disabled={busy || !preflight.remote} className="rounded border border-slate-700 px-2 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Verify public GitHub remote</button>
            </div>
            {remotePreflight && (
              <div className="mt-2 space-y-1 border-t border-slate-800 pt-2">
                <p className="text-[10px] font-semibold text-slate-200">{remotePreflight.remote.canonicalName}</p>
                <p className="text-[9px] text-slate-400">Remote default branch: {remotePreflight.remote.defaultBranch}</p>
                <p className="break-all font-mono text-[9px] text-slate-500">Remote HEAD {remotePreflight.remote.headSha}</p>
                <p className="text-[9px] text-slate-400">Local HEAD {remotePreflight.local.head || 'Unavailable'} · {remotePreflight.local.headMatchesRemote ? 'Matches remote HEAD' : 'Does not match remote HEAD'}</p>
                <p className="text-[9px] text-amber-200">This read-only check does not fetch or change refs. Remote delivery is a separate authenticated, one-use-approved operation.</p>
              </div>
            )}
            <div className="mt-2 flex items-start gap-2"><ShieldAlert size={13} className="mt-0.5 shrink-0 text-amber-300" /><p className="text-[9px] text-amber-100">Remote verification supports GitHub HTTPS/SSH identities. No fetch, push, PR or merge is performed by these checks.</p></div>
            {remotePreflight && (
              <div className="mt-3 space-y-2 border-t border-slate-800 pt-2">
                <p className="text-[9px] font-semibold text-slate-300">G3B authenticated permission and policy check</p>
                <p className="text-[9px] text-slate-500">Use a fine-grained GitHub token restricted to this repository. Required permissions: Metadata read, Contents read/write, Pull requests read/write and Administration read. Set a short GitHub expiry. The token is held in PanelForge server memory for at most 10 minutes and is never saved to project history, settings or Git configuration.</p>
                {!remoteAuth ? (
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="min-w-0 flex-1 text-[9px] text-slate-400">Fine-grained GitHub token
                      <input type="password" value={tokenDraft} onChange={event => setTokenDraft(event.target.value)} autoComplete="new-password" spellCheck={false} disabled={busy} placeholder="github_pat_…" className="mt-1 w-full rounded border border-slate-700 bg-[#080B10] px-2 py-1.5 font-mono text-[10px] text-slate-200 outline-none focus:border-red-400" />
                    </label>
                    <button type="button" onClick={() => void authenticateRemote()} disabled={busy || !tokenDraft.trim()} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-200 disabled:opacity-40">Authenticate and inspect policy</button>
                  </div>
                ) : (
                  <div className="rounded border border-emerald-500/30 bg-emerald-500/5 p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold text-emerald-200">Authenticated · {remoteAuth.remote.canonicalName}</p>
                      <button type="button" onClick={() => void clearRemoteAuth()} disabled={busy} className="rounded border border-slate-700 px-2 py-1 text-[9px] text-slate-300 disabled:opacity-40">Clear token session</button>
                    </div>
                    <p className="mt-1 text-[9px] text-slate-300">Account push access: confirmed · Token Contents write/PR write: unverified · Default branch: {remoteAuth.remote.defaultBranch} · Branch protection: {remoteAuth.branchProtection} · Active rulesets: {remoteAuth.activeRuleCount}</p>
                    <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Remote HEAD {remoteAuth.remote.headSha}</p>
                    <p className="mt-1 text-[9px] text-amber-200">Session expires in up to 10 minutes. The token remains only in server memory. Delivery branch and PR creation require a separate one-use approval; default-branch push, merge and branch deletion remain disabled.</p>
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="text-[9px] text-slate-600">Inspected {new Date(preflight.inspectedAt).toLocaleString()} · Binding {preflight.bindingId.slice(0, 8)} · {preflight.remotes.length} configured remote(s)</p>
        </div>
      )}

      {binding && preflight && (
        <div className="mt-3 rounded border border-slate-800 p-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="text-[10px] font-semibold text-slate-200">Review local changes · G2 diff preview</h4>
              <p className="mt-1 max-w-3xl text-[9px] text-slate-500">Build a bounded, read-only diff from tracked text changes. Untracked files are included only when you select them. Secrets, hidden files, binaries, links and oversized files are excluded. This preview does not stage or commit anything.</p>
            </div>
            <button type="button" onClick={() => void refreshDiffCandidates()} disabled={busy} className="rounded border border-slate-700 px-2 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Find changed files</button>
          </div>
          {diffCandidates && (
            <div className="mt-2 space-y-2">
              <div>
                <p className="text-[9px] font-semibold text-slate-400">Tracked changed files · select to preview</p>
                {diffCandidates.trackedPaths.length === 0 ? <p className="mt-1 text-[9px] text-slate-600">No eligible tracked text changes.</p> : <div className="mt-1 grid gap-1 sm:grid-cols-2">{diffCandidates.trackedPaths.map(file => <label key={file} className="flex min-w-0 items-center gap-2 rounded bg-slate-900/60 p-1.5 text-[9px] text-slate-300"><input type="checkbox" checked={selectedTracked.includes(file)} onChange={event => setSelectedTracked(current => event.target.checked ? [...current, file] : current.filter(item => item !== file))} disabled={busy} /><span className="min-w-0 flex-1 break-all font-mono">{file}</span></label>)}</div>}
                {diffCandidates.trackedTruncated && <p className="mt-1 text-[9px] text-amber-200">Showing the first 100 eligible tracked paths. Narrow the worktree before previewing if more are present.</p>}
              </div>
              <div>
                <p className="text-[9px] font-semibold text-slate-400">Untracked text files · select explicitly</p>
                {diffCandidates.untracked.length === 0 ? <p className="mt-1 text-[9px] text-slate-600">No eligible untracked text files.</p> : <div className="mt-1 grid gap-1 sm:grid-cols-2">{diffCandidates.untracked.map(file => <label key={file.path} className="flex min-w-0 items-center gap-2 rounded bg-slate-900/60 p-1.5 text-[9px] text-slate-300"><input type="checkbox" checked={selectedUntracked.includes(file.path)} onChange={event => setSelectedUntracked(current => event.target.checked ? [...current, file.path] : current.filter(item => item !== file.path))} disabled={busy} /><span className="min-w-0 flex-1 break-all font-mono">{file.path}</span><span className="shrink-0 text-slate-500">{file.size.toLocaleString()} B</span></label>)}</div>}
                {diffCandidates.untrackedTruncated && <p className="mt-1 text-[9px] text-amber-200">Showing the first 100 eligible untracked paths.</p>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[9px] text-slate-500">Limits: {diffCandidates.limits.maxFiles} files · {Math.round(diffCandidates.limits.maxFileBytes / 1024)} KB/file · {Math.round(diffCandidates.limits.maxTotalBytes / 1024)} KB total</p>
                <button type="button" onClick={() => void createDiffPreview()} disabled={busy || selectedTracked.length + selectedUntracked.length === 0} className="rounded bg-red-500/15 px-3 py-1.5 text-[9px] font-medium text-red-200 disabled:opacity-40">Generate diff preview</button>
              </div>
            </div>
          )}
          {diffPreview && (
            <div className="mt-3 space-y-2 border-t border-slate-800 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[9px] text-emerald-300">{diffPreview.files.length} file(s) · {diffPreview.totalBytes.toLocaleString()} bytes · read-only snapshot</p><button type="button" onClick={() => setDiffPreview(null)} className="text-[9px] text-slate-500 hover:text-slate-300">Close preview</button></div>
              <p className="break-all font-mono text-[8px] text-slate-600">HEAD {diffPreview.head} · Preview {diffPreview.previewId} · expires in 2 minutes</p>
              {diffPreview.files.map(file => <details key={file.path} className="rounded border border-slate-800 bg-[#080B10]"><summary className="cursor-pointer px-2 py-1.5 text-[9px] text-slate-300">{file.kind === 'tracked' ? 'Tracked' : 'Selected untracked'} · {file.path} · {file.bytes.toLocaleString()} B</summary><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-t border-slate-800 p-2 font-mono text-[9px] leading-relaxed text-slate-300">{file.diff}</pre></details>)}
              <div className="rounded border border-slate-800 bg-slate-900/40 p-2">
                <label className="block text-[9px] font-semibold text-slate-300">Commit subject · required for commit preparation</label>
                <input value={commitMessage} onChange={event => setCommitMessage(event.target.value)} maxLength={200} placeholder="Describe the selected changes in one line" disabled={busy} className="mt-1 w-full rounded border border-slate-700 bg-[#080B10] px-2 py-1.5 text-[10px] text-slate-200 outline-none focus:border-red-400" />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[9px] text-slate-500">Preparing approval does not stage files. A second explicit confirmation is required.</p>
                  <button type="button" onClick={() => void prepareStagingApproval()} disabled={busy || !commitMessage.trim()} className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[9px] font-medium text-amber-200 disabled:opacity-40">Request staging approval</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

          {stageApproval && (
            <div className="mt-3 rounded border border-amber-500/40 bg-amber-500/5 p-2">
              <p className="text-[10px] font-semibold text-amber-200">One-use staging approval · confirmation required</p>
              <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Approval {stageApproval.approvalId} · expires in {Math.ceil(stageApproval.expiresInMs / 1000)} seconds</p>
              <p className="mt-2 text-[9px] text-slate-300">Selected paths ({stageApproval.selectedPaths.length}):</p>
              <ul className="mt-1 space-y-1">{stageApproval.selectedPaths.map(file => <li key={file} className="break-all font-mono text-[9px] text-slate-300">{file}</li>)}</ul>
              <p className="mt-2 text-[9px] text-slate-300">Commit subject: <span className="font-medium">{stageApproval.commitMessage}</span></p>
              <p className="mt-2 text-[9px] text-amber-200">Approving writes only these paths to the Git index. It does not create a commit, push, create a PR or merge.</p>
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" onClick={() => void decideStagingApproval(false)} disabled={busy} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Decline</button>
                <button type="button" onClick={() => void decideStagingApproval(true)} disabled={busy} className="rounded bg-amber-500/20 px-3 py-1.5 text-[9px] font-semibold text-amber-100 disabled:opacity-40">Approve and stage selected files</button>
              </div>
            </div>
          )}
          {commitPreparation && (
            <div className="mt-3 rounded border border-emerald-500/30 bg-emerald-500/5 p-2">
              <p className="text-[10px] font-semibold text-emerald-200">Commit prepared · no commit created</p>
              <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Preparation {commitPreparation.id} · expires in 10 minutes · HEAD {commitPreparation.head}</p>
              <p className="mt-2 text-[9px] text-slate-300">Commit subject: <span className="font-medium">{commitPreparation.commitMessage}</span></p>
              <p className="mt-1 text-[9px] text-slate-400">Staged paths ({commitPreparation.selectedPaths.length}):</p>
              <ul className="mt-1 space-y-1">{commitPreparation.selectedPaths.map(file => <li key={file} className="break-all font-mono text-[9px] text-slate-300">{file}</li>)}</ul>
              <p className="mt-2 text-[9px] text-emerald-200">Only the index was updated. No local commit was created. A later, separate approval is required before a remote commit, branch or pull request can be created.</p>
              {remoteAuth && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/20 pt-2">
                <p className="text-[9px] text-slate-400">Local HEAD must equal the authenticated remote default-branch HEAD. Direct delivery is available only when GitHub confirms the default branch is unprotected and has no active rulesets; otherwise use the PR route.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => void prepareFastForward()} disabled={busy || remoteAuth.branchProtection !== 'unprotected' || remoteAuth.activeRuleCount !== 0} className="rounded border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[9px] font-medium text-emerald-100 disabled:opacity-40">Prepare safe fast-forward</button>
                  <button type="button" onClick={() => void prepareDelivery()} disabled={busy} className="rounded border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[9px] font-medium text-sky-100 disabled:opacity-40">Prepare delivery branch + PR</button>
                </div>
              </div>}
            </div>
          )}
      {fastForwardPreparation && (
        <div className="mt-3 rounded border border-emerald-500/40 bg-emerald-500/5 p-2">
          <p className="text-[10px] font-semibold text-emerald-100">One-use default-branch fast-forward approval · confirmation required</p>
          <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Approval {fastForwardPreparation.approvalId} · expires in {Math.ceil(fastForwardPreparation.expiresInMs / 1000)} seconds</p>
          <p className="mt-2 text-[9px] text-slate-300">Target: {fastForwardPreparation.defaultBranch} · exact parent HEAD {fastForwardPreparation.parentSha}</p>
          <p className="mt-1 text-[9px] text-slate-300">Commit subject: <span className="font-medium">{fastForwardPreparation.commitMessage}</span></p>
          <p className="mt-1 text-[9px] text-slate-400">Exactly {fastForwardPreparation.stagedFileCount} staged file(s) · {fastForwardPreparation.stagedBytes.toLocaleString()} bytes:</p>
          <ul className="mt-1 space-y-1">{fastForwardPreparation.selectedPaths.map(file => <li key={file} className="break-all font-mono text-[9px] text-slate-300">{file}</li>)}</ul>
          <p className="mt-2 text-[9px] text-amber-200">{fastForwardPreparation.warning} A normal non-force push is used; concurrent changes and server-side protection reject the update.</p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => void decideFastForward(false)} disabled={busy} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Decline</button>
            <button type="button" onClick={() => void decideFastForward(true)} disabled={busy} className="rounded bg-emerald-500/20 px-3 py-1.5 text-[9px] font-semibold text-emerald-100 disabled:opacity-40">Approve fast-forward to default branch</button>
          </div>
        </div>
      )}
      {fastForwardResult && (
        <div className={'mt-3 rounded border p-2 ' + (fastForwardResult.commitReachable && fastForwardResult.defaultBranchUpdated ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/40 bg-amber-500/5')}>
          <p className="text-[10px] font-semibold text-slate-100">{fastForwardResult.defaultBranchUpdated ? 'Default-branch update verified' : fastForwardResult.commitReachable ? 'Commit reachable · push attribution unknown' : 'Default-branch update not verified'}</p>
          {fastForwardResult.commitSha && <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Commit {fastForwardResult.commitSha}</p>}
          {fastForwardResult.defaultBranchHeadSha && <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Current HEAD {fastForwardResult.defaultBranchHeadSha}</p>}
          <p className="mt-2 text-[9px] text-slate-300">{fastForwardResult.message}</p>
        </div>
      )}
      {deliveryApproval && (
        <div className="mt-3 rounded border border-sky-500/40 bg-sky-500/5 p-2">
          <p className="text-[10px] font-semibold text-sky-100">One-use remote delivery approval · confirmation required</p>
          <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Approval {deliveryApproval.approvalId} · expires in {Math.ceil(deliveryApproval.expiresInMs / 1000)} seconds</p>
          <p className="mt-2 text-[9px] text-slate-300">Target: {deliveryApproval.baseBranch} → {deliveryApproval.branchName}</p>
          <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Parent HEAD {deliveryApproval.remoteHeadSha}</p>
          <p className="mt-2 text-[9px] text-slate-300">Commit subject: <span className="font-medium">{deliveryApproval.commitMessage}</span></p>
          <p className="mt-1 text-[9px] text-slate-400">Exactly {deliveryApproval.stagedFileCount} staged file(s) · {deliveryApproval.stagedBytes.toLocaleString()} bytes:</p>
          <ul className="mt-1 space-y-1">{deliveryApproval.selectedPaths.map(file => <li key={file} className="break-all font-mono text-[9px] text-slate-300">{file}</li>)}</ul>
          <p className="mt-2 text-[9px] text-amber-200">Approval creates a GitHub commit from the exact staged index, creates only the named delivery branch and opens one PR. If PR permission is denied after branch creation, the branch is retained for inspection. No default-branch push, merge, force-push, cleanup or blind retry occurs.</p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => void decideDelivery(false)} disabled={busy} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Decline</button>
            <button type="button" onClick={() => void decideDelivery(true)} disabled={busy} className="rounded bg-sky-500/20 px-3 py-1.5 text-[9px] font-semibold text-sky-100 disabled:opacity-40">Approve branch + create PR</button>
          </div>
        </div>
      )}
      {deliveryResult && (
        <div className={'mt-3 rounded border p-2 ' + (deliveryResult.pullRequestCreated ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/40 bg-amber-500/5')}>
          <p className="text-[10px] font-semibold text-slate-100">{deliveryResult.pullRequestCreated ? 'Pull request created and verified' : 'Delivery branch created · PR not confirmed'}</p>
          {deliveryResult.commitSha && <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Commit {deliveryResult.commitSha}</p>}
          {deliveryResult.branchUrl && <p className="mt-2 text-[9px]"><a href={deliveryResult.branchUrl} target="_blank" rel="noreferrer" className="text-sky-300 underline">Open delivery branch</a></p>}
          {deliveryResult.pullRequest?.url && <p className="mt-1 text-[9px]"><a href={deliveryResult.pullRequest.url} target="_blank" rel="noreferrer" className="text-emerald-300 underline">Open pull request #{deliveryResult.pullRequest.number}</a></p>}
          {!deliveryResult.pullRequestCreated && deliveryResult.compareUrl && <p className="mt-1 text-[9px]"><a href={deliveryResult.compareUrl} target="_blank" rel="noreferrer" className="text-amber-200 underline">Review branch against default branch</a></p>}
          <p className="mt-2 text-[9px] text-slate-300">{deliveryResult.message}</p>
          <p className="mt-1 text-[9px] text-slate-500">The pull request is not merged. No branch deletion was performed.</p>
          {deliveryResult.pullRequestCreated && remoteAuth && <button type="button" onClick={() => void inspectDeliveryPullRequest()} disabled={busy} className="mt-2 rounded border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[9px] text-sky-100 disabled:opacity-40">Inspect checks and reviews</button>}
        </div>
      )}
      {pullRequestInspection && (
        <div className="mt-3 rounded border border-slate-700 bg-slate-950/60 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold text-slate-100">Pull request #{pullRequestInspection.pullRequest.number} · read-only inspection</p>
            <span className="text-[9px] text-slate-400">{pullRequestInspection.pullRequest.state}{pullRequestInspection.pullRequest.draft ? ' · draft' : ''} · mergeable: {pullRequestInspection.pullRequest.mergeable === null ? 'unknown' : String(pullRequestInspection.pullRequest.mergeable)}</span>
          </div>
          <p className="mt-1 break-words text-[9px] text-slate-300">{pullRequestInspection.pullRequest.title}</p>
          <p className="mt-1 break-all font-mono text-[8px] text-slate-500">{pullRequestInspection.pullRequest.baseBranch} ← {pullRequestInspection.pullRequest.headBranch} · {pullRequestInspection.pullRequest.headSha}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded border border-slate-800 p-2">
              <p className="text-[9px] font-semibold text-slate-300">Required checks ({pullRequestInspection.checks.requiredCount})</p>
              {pullRequestInspection.checks.required.length === 0 && <p className="mt-1 text-[9px] text-slate-500">No required status contexts reported by branch protection or rulesets.</p>}
              {pullRequestInspection.checks.required.map(item => <p key={item.context} className="mt-1 break-words text-[9px] text-slate-400">{item.result.toUpperCase()} · {item.context}</p>)}
              <p className="mt-1 text-[8px] text-slate-500">{pullRequestInspection.checks.checkRuns.length} check run(s) · {pullRequestInspection.checks.statusContexts.length} commit status(es){pullRequestInspection.checks.truncated ? ' · truncated' : ''}</p>
            </div>
            <div className="rounded border border-slate-800 p-2">
              <p className="text-[9px] font-semibold text-slate-300">Reviews</p>
              <p className="mt-1 text-[9px] text-slate-400">{pullRequestInspection.reviews.approvedCount}/{pullRequestInspection.reviews.requiredApprovals} required approvals</p>
              <p className="mt-1 text-[9px] text-slate-400">{pullRequestInspection.reviews.changesRequestedCount} latest change requests</p>
              {pullRequestInspection.reviews.latest.map(item => <p key={item.login} className="mt-1 text-[9px] text-slate-500">{item.login} · {item.state}</p>)}
              {pullRequestInspection.reviews.truncated && <p className="mt-1 text-[8px] text-amber-300">Review list reached the inspection limit.</p>}
            </div>
          </div>
          <p className="mt-2 text-[9px] text-amber-200">This is read-only inspection. The separate merge gate performs a fresh policy/check/review assessment and requires a new one-use approval.</p>
          <div className="mt-2 flex flex-wrap items-end gap-2 border-t border-slate-800 pt-2">
            <label className="text-[9px] text-slate-400">Merge method
              <select value={mergeMethod} onChange={event => { setMergeMethod(event.target.value as 'merge' | 'squash' | 'rebase'); setMergePreparation(null); setMergeResult(null); }} disabled={busy} className="mt-1 block rounded border border-slate-700 bg-[#080B10] px-2 py-1.5 text-[10px] text-slate-200">
                <option value="squash">Squash</option><option value="merge">Merge commit</option><option value="rebase">Rebase</option>
              </select>
            </label>
            <button type="button" onClick={() => void preparePullRequestMerge()} disabled={busy || !remoteAuth} className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[9px] text-amber-100 disabled:opacity-40">Prepare merge approval</button>
          </div>
          {mergePreparation && (
            <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/5 p-2">
              <p className="text-[10px] font-semibold text-amber-100">Explicit merge approval required</p>
              <p className="mt-1 text-[9px] text-slate-300">Method: {mergePreparation.assessment.mergeMethod} · expires in {Math.ceil(mergePreparation.expiresInMs / 1000)}s · no remote write yet</p>
              <p className="mt-1 break-all font-mono text-[8px] text-slate-500">PR head {mergePreparation.assessment.pullRequest.headSha} · base {mergePreparation.assessment.pullRequest.baseSha}</p>
              <p className="mt-1 text-[9px] text-slate-400">Required checks: {mergePreparation.assessment.requiredChecks.length} · approvals: {mergePreparation.assessment.approvedCount}/{mergePreparation.assessment.requiredApprovals} · unresolved conversations: {mergePreparation.assessment.unresolvedReviewThreads === null ? 'not required' : mergePreparation.assessment.unresolvedReviewThreads}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => void decidePullRequestMerge(true)} disabled={busy} className="rounded bg-red-500/20 px-3 py-1.5 text-[9px] font-semibold text-red-100 disabled:opacity-40">Approve and merge PR</button>
                <button type="button" onClick={() => void decidePullRequestMerge(false)} disabled={busy} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Decline</button>
              </div>
            </div>
          )}
          {mergeResult && (
            <div className="mt-2 rounded border border-slate-700 bg-slate-900/50 p-2">
              <p className="text-[9px] font-semibold text-slate-200">{!mergeResult.approved ? 'Merge declined' : mergeResult.mergeVerified ? 'Merge verified' : mergeResult.mergePerformed === null ? 'Merge outcome unknown' : mergeResult.mergePerformed ? 'Merge detected; verification incomplete' : 'Merge not confirmed'}</p>
              <p className="mt-1 text-[9px] text-slate-400">{mergeResult.message || 'Inspect the pull request before taking further action.'}</p>
              {mergeResult.mergeSha && <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Merge SHA: {mergeResult.mergeSha}</p>}
              {mergeResult.defaultBranchSha && <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Default branch HEAD: {mergeResult.defaultBranchSha}</p>}
            </div>
          )}
          {mergeResult?.mergeVerified && deliveryResult?.branchName && remoteAuth && (
            <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/5 p-2">
              <p className="text-[10px] font-semibold text-amber-100">Separate remote branch cleanup</p>
              <p className="mt-1 text-[9px] text-slate-300">The merged delivery branch is retained unless you separately approve its deletion. This never deletes a local branch or changes the default branch.</p>
              {!cleanupPreparation && !cleanupResult && <button type="button" onClick={() => void prepareDeliveryBranchCleanup()} disabled={busy} className="mt-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[9px] text-amber-100 disabled:opacity-40">Prepare branch deletion approval</button>}
              {cleanupPreparation && (
                <div className="mt-2 rounded border border-amber-500/30 bg-slate-950/50 p-2">
                  <p className="text-[9px] font-semibold text-amber-100">Explicit deletion approval required</p>
                  <p className="mt-1 text-[9px] text-slate-300">{cleanupPreparation.assessment.branchName} · expires in {Math.ceil(cleanupPreparation.expiresInMs / 1000)}s · no remote write yet</p>
                  <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Branch SHA {cleanupPreparation.assessment.headSha} · merged SHA {cleanupPreparation.assessment.mergeSha}</p>
                  <p className="mt-1 text-[9px] text-slate-400">Verified PR commits: {cleanupPreparation.assessment.commitCount ?? 'unknown'} · other open PRs: {cleanupPreparation.assessment.openPullRequestCount ?? 'unknown'} · protected: {cleanupPreparation.assessment.protected === null ? 'unknown' : cleanupPreparation.assessment.protected ? 'yes' : 'no'}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" onClick={() => void decideDeliveryBranchCleanup(true)} disabled={busy} className="rounded bg-red-500/20 px-3 py-1.5 text-[9px] font-semibold text-red-100 disabled:opacity-40">Approve and delete remote branch</button>
                    <button type="button" onClick={() => void decideDeliveryBranchCleanup(false)} disabled={busy} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Decline</button>
                  </div>
                </div>
              )}
              {cleanupResult && (
                <div className="mt-2 rounded border border-slate-700 bg-slate-900/50 p-2">
                  <p className="text-[9px] font-semibold text-slate-200">{!cleanupResult.approved ? 'Branch cleanup declined' : cleanupResult.cleanupVerified && cleanupResult.cleanupPerformed ? 'Remote branch deletion verified' : cleanupResult.cleanupVerified ? 'Remote branch absence verified; deletion attribution unknown or not needed' : cleanupResult.cleanupPerformed === null ? 'Branch deletion outcome unknown' : 'Branch remains or verification incomplete'}</p>
                  <p className="mt-1 text-[9px] text-slate-400">{cleanupResult.message || 'Inspect GitHub before taking further action.'}</p>
                </div>
              )}
            </div>
          )}
          {pullRequestInspection.pullRequest.url && <a href={pullRequestInspection.pullRequest.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[9px] text-sky-300 underline">Open pull request on GitHub</a>}
        </div>
      )}
      {recoverySnapshot && (
        <div className="mt-3 rounded border border-amber-500/30 bg-amber-500/5 p-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[10px] font-semibold text-amber-100">Git recovery snapshot · index only</p>
            <button type="button" onClick={() => void refreshRecovery()} disabled={busy} className="text-[9px] text-slate-400 underline disabled:opacity-40">Recheck state</button>
          </div>
          <p className="mt-1 text-[9px] text-slate-300">{recoveryMessage}</p>
          <p className="mt-1 break-all font-mono text-[8px] text-slate-500">{recoverySnapshot.branch} · HEAD {recoverySnapshot.head} · expires in {Math.ceil(recoverySnapshot.expiresInMs / 1000)}s</p>
          <p className="mt-1 text-[9px] text-slate-400">Saved before staging {recoverySnapshot.pathCount} path(s): {recoverySnapshot.paths.join(', ')}</p>
          <p className="mt-1 text-[9px] text-amber-200">Recovery restores only the exact prior Git index. It does not restore or discard working-tree files. Snapshot is held in server memory for up to 30 minutes and is lost if PanelForge restarts.</p>
          {!recoveryApproval && <button type="button" onClick={() => void prepareRecovery()} disabled={busy || !recoveryEligible} className="mt-2 rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[9px] text-amber-100 disabled:opacity-40">Preview index recovery</button>}
          {recoveryApproval && (
            <div className="mt-2 rounded border border-amber-500/30 bg-slate-950/50 p-2">
              <p className="text-[9px] font-semibold text-amber-100">One-use approval · expires in {Math.ceil(recoveryApproval.expiresInMs / 1000)}s</p>
              <p className="mt-1 text-[9px] text-slate-300">{recoveryApproval.warning}</p>
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" onClick={() => void decideRecovery(false)} disabled={busy} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Decline</button>
                <button type="button" onClick={() => void decideRecovery(true)} disabled={busy} className="rounded bg-amber-500/20 px-3 py-1.5 text-[9px] font-semibold text-amber-100 disabled:opacity-40">Approve index restore</button>
              </div>
            </div>
          )}
          {recoveryResult && <p className="mt-2 text-[9px] text-slate-300">{recoveryResult.restoreVerified ? 'Verified: ' : 'Result: '}{recoveryResult.message}</p>}
        </div>
      )}
      <div className="mt-3 border-t border-slate-800 pt-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Live Action Feed</p><p className="mt-0.5 text-[9px] text-slate-600">Chronological local repository activity · {feed.length} events</p></div>
          <div className="flex flex-wrap items-center gap-2">
            {busy && <span role="status" className="rounded border border-slate-700 px-2 py-1 text-[9px] text-slate-300">{activeStage || 'Working'} · {formatElapsed(elapsedMs)}</span>}
            <button type="button" onClick={() => setFeed([])} className="text-[9px] text-slate-500 hover:text-slate-300">Clear</button>
            <button type="button" onClick={() => setFeedCollapsed(value => !value)} className="text-[9px] text-slate-500 hover:text-slate-300">{feedCollapsed ? 'Expand' : 'Collapse'}</button>
          </div>
        </div>
        {!feedCollapsed && (feed.length === 0 ? <p className="text-[9px] text-slate-600">No repository actions recorded in this session.</p> : <ol role="log" aria-live="polite" aria-relevant="additions text" className="space-y-2">
          {feed.map(item => <li key={item.id} className="flex items-start gap-2 text-[9px]">
            <time className="shrink-0 text-slate-600">{item.at}</time>
            <span className={'shrink-0 rounded px-1 py-0.5 ' + (item.tone === 'error' ? 'bg-red-500/10 text-red-300' : item.tone === 'success' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-slate-800 text-slate-400')}>{item.tone === 'error' ? 'ERROR' : item.tone === 'success' ? 'SUCCESS' : 'INFO'}</span>
            <span className="shrink-0 text-slate-500">{item.stage}</span>
            <div className="min-w-0 flex-1"><p className="text-slate-300">{item.message}</p>{item.details && <details className="mt-0.5 text-slate-500"><summary className="cursor-pointer select-none">Details</summary><p className="mt-1 whitespace-pre-wrap break-words">{item.details}</p></details>}</div>
          </li>)}
        </ol>)}
      </div>
    </section>
  );
};

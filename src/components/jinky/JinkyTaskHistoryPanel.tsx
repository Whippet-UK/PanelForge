import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Clock3, GitCompareArrows, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';

type TaskStatus = 'running' | 'completed' | 'failed' | 'cancelled';
interface TaskJob {
  id: string;
  summary: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
  completedNodeIds: string[];
  totalNodes: number;
  errorCode: string | null;
  parentJobId?: string;
  skippedNodeIds?: string[];
}
interface RetainedAssetRef {
  assetId: string;
  version: number;
  name: string;
  mediaFamily: string;
  sha256: string;
  sizeBytes: number;
}
interface ResumeNodeOutput {
  capabilityId: string;
  operation: string;
  recordedAt: string;
  jobId?: string;
  message?: string;
  assets: RetainedAssetRef[];
}
interface ResumeNode {
  nodeId: string;
  state: 'completed' | 'failed' | 'unconfirmed' | 'not-started';
  guidance: string;
  output?: ResumeNodeOutput;
}
interface ResumePlan {
  jobId: string;
  jobStatus: TaskStatus;
  resumable: boolean;
  reason: string;
  nodes: ResumeNode[];
  skippableVerifiedNodeIds?: string[];
  requiresFreshApproval: boolean;
  autoExecutes: boolean;
  outputsRetained: boolean;
  hasPlanSnapshot?: boolean;
  parentJobId?: string | null;
  skippedNodeIds?: string[];
  notes: string[];
}
interface PreparedContinuation {
  approvalId: string;
  expiresInMs: number;
  continuation: {
    parentJobId: string;
    skippedNodeIds: string[];
    rerunNodeIds: string[];
    verifyFirstNodeIds: string[];
    warnings: string[];
  };
}
interface RunComparisonNode {
  nodeId: string;
  baseState: ResumeNode['state'] | 'absent';
  candidateState: ResumeNode['state'] | 'absent';
  changed: boolean;
  baseAssetCount: number;
  candidateAssetCount: number;
  outputFingerprintChanged: boolean;
}
interface RunComparison {
  baseJobId: string;
  candidateJobId: string;
  sameNodeOrder: boolean;
  sameCapabilities: boolean;
  statusChange: string;
  nodes: RunComparisonNode[];
  summary: string;
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString();
}

const statusClasses: Record<TaskStatus, string> = {
  running: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
  completed: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
  failed: 'border-red-500/30 bg-red-500/10 text-red-200',
  cancelled: 'border-slate-600 bg-slate-700/30 text-slate-300',
};
const nodeStateClasses: Record<ResumeNode['state'], string> = {
  completed: 'text-emerald-300',
  failed: 'text-red-300',
  unconfirmed: 'text-amber-300',
  'not-started': 'text-slate-300',
};

export const JinkyTaskHistoryPanel: React.FC = () => {
  const [jobs, setJobs] = useState<TaskJob[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
  const [plans, setPlans] = useState<Record<string, ResumePlan>>({});
  const [loadingPlanId, setLoadingPlanId] = useState<string | null>(null);
  const [planErrors, setPlanErrors] = useState<Record<string, string>>({});
  const [compareBaseId, setCompareBaseId] = useState('');
  const [compareCandidateId, setCompareCandidateId] = useState('');
  const [comparison, setComparison] = useState<RunComparison | null>(null);
  const [comparing, setComparing] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  const [preparingResumeId, setPreparingResumeId] = useState<string | null>(null);
  const [preparedContinuations, setPreparedContinuations] = useState<Record<string, PreparedContinuation>>({});
  const [runningResumeId, setRunningResumeId] = useState<string | null>(null);
  const [resumeStatusMessage, setResumeStatusMessage] = useState<Record<string, string>>({});
  const [resumeError, setResumeError] = useState<Record<string, string>>({});
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [deletingJobId, setDeletingJobId] = useState<string | null>(null);
  const [historyNotice, setHistoryNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/jinky/tasks/jobs?limit=30', { cache: 'no-store' });
      const data = await response.json() as { jobs?: TaskJob[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Task history could not be loaded.');
      setJobs(Array.isArray(data.jobs) ? data.jobs : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Task history could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const clearHistory = async () => {
    setClearing(true);
    setError(null);
    setHistoryNotice(null);
    try {
      const response = await fetch('/api/jinky/tasks/jobs/clear', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await response.json() as { clearedCount?: number; keptRunningCount?: number; error?: string };
      if (!response.ok) throw new Error(data.error || 'Task history could not be cleared.');
      setConfirmClear(false);
      setExpandedJobId(null);
      setPlans({});
      setPlanErrors({});
      setCompareBaseId('');
      setCompareCandidateId('');
      setComparison(null);
      setCompareError(null);
      setPreparedContinuations({});
      setResumeStatusMessage({});
      setResumeError({});
      const clearedCount = data.clearedCount ?? 0;
      const keptCount = data.keptRunningCount ?? 0;
      setHistoryNotice(
        keptCount > 0
          ? `Cleared ${clearedCount} task history record${clearedCount === 1 ? '' : 's'} (kept ${keptCount} running).`
          : `Cleared ${clearedCount} task history record${clearedCount === 1 ? '' : 's'}.`,
      );
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Task history could not be cleared.');
    } finally {
      setClearing(false);
    }
  };

  const deleteJob = async (jobId: string) => {
    setDeletingJobId(jobId);
    setError(null);
    setHistoryNotice(null);
    try {
      const response = await fetch(`/api/jinky/tasks/jobs/${encodeURIComponent(jobId)}`, { method: 'DELETE' });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || 'Task history record could not be deleted.');
      setJobs(current => current.filter(item => item.id !== jobId));
      if (expandedJobId === jobId) setExpandedJobId(null);
      setPlans(current => { const next = { ...current }; delete next[jobId]; return next; });
      setPlanErrors(current => { const next = { ...current }; delete next[jobId]; return next; });
      setPreparedContinuations(current => { const next = { ...current }; delete next[jobId]; return next; });
      if (compareBaseId === jobId) setCompareBaseId('');
      if (compareCandidateId === jobId) setCompareCandidateId('');
      if (compareBaseId === jobId || compareCandidateId === jobId) setComparison(null);
      setHistoryNotice('Deleted task history record.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Task history record could not be deleted.');
    } finally {
      setDeletingJobId(null);
    }
  };

  const togglePlan = async (jobId: string) => {
    if (expandedJobId === jobId) {
      setExpandedJobId(null);
      return;
    }
    setExpandedJobId(jobId);
    if (plans[jobId]) return;
    setLoadingPlanId(jobId);
    setPlanErrors(current => ({ ...current, [jobId]: '' }));
    try {
      const response = await fetch('/api/jinky/tasks/jobs/' + encodeURIComponent(jobId) + '/resume-plan', { cache: 'no-store' });
      const data = await response.json() as { resumePlan?: ResumePlan; error?: string };
      if (!response.ok || !data.resumePlan) throw new Error(data.error || 'Resume plan could not be loaded.');
      setPlans(current => ({ ...current, [jobId]: data.resumePlan! }));
    } catch (cause) {
      setPlanErrors(current => ({ ...current, [jobId]: cause instanceof Error ? cause.message : 'Resume plan could not be loaded.' }));
    } finally {
      setLoadingPlanId(null);
    }
  };

  const runComparison = async () => {
    if (!compareBaseId || !compareCandidateId || compareBaseId === compareCandidateId) return;
    setComparing(true);
    setCompareError(null);
    setComparison(null);
    try {
      const response = await fetch(
        `/api/jinky/tasks/jobs/${encodeURIComponent(compareBaseId)}/compare/${encodeURIComponent(compareCandidateId)}`,
        { cache: 'no-store' },
      );
      const data = await response.json() as { comparison?: RunComparison; error?: string };
      if (!response.ok || !data.comparison) throw new Error(data.error || 'Run comparison could not be loaded.');
      setComparison(data.comparison);
    } catch (cause) {
      setCompareError(cause instanceof Error ? cause.message : 'Run comparison could not be loaded.');
    } finally {
      setComparing(false);
    }
  };

  const prepareContinuation = async (jobId: string) => {
    setPreparingResumeId(jobId);
    setResumeError(current => ({ ...current, [jobId]: '' }));
    setResumeStatusMessage(current => ({ ...current, [jobId]: '' }));
    try {
      const response = await fetch(`/api/jinky/tasks/jobs/${encodeURIComponent(jobId)}/prepare-resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await response.json() as Partial<PreparedContinuation> & { error?: string };
      if (!response.ok || !data.approvalId || !data.continuation) {
        throw new Error(data.error || 'Continuation plan could not be prepared.');
      }
      setPreparedContinuations(current => ({
        ...current,
        [jobId]: { approvalId: data.approvalId!, expiresInMs: data.expiresInMs ?? 120000, continuation: data.continuation! },
      }));
    } catch (cause) {
      setResumeError(current => ({ ...current, [jobId]: cause instanceof Error ? cause.message : 'Continuation plan could not be prepared.' }));
    } finally {
      setPreparingResumeId(null);
    }
  };

  const resolveContinuation = async (jobId: string, approved: boolean) => {
    const ticket = preparedContinuations[jobId];
    if (!ticket) return;
    setRunningResumeId(jobId);
    setResumeError(current => ({ ...current, [jobId]: '' }));
    setResumeStatusMessage(current => ({ ...current, [jobId]: approved ? 'Starting approved continuation…' : 'Declining continuation…' }));
    try {
      if (!approved) {
        await fetch('/api/jinky/tasks/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalId: ticket.approvalId, approved: false }),
        });
        setPreparedContinuations(current => { const next = { ...current }; delete next[jobId]; return next; });
        setResumeStatusMessage(current => ({ ...current, [jobId]: 'Continuation declined; no steps were run.' }));
        return;
      }
      const response = await fetch('/api/jinky/tasks/approve/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: ticket.approvalId, approved: true }),
      });
      if (!response.ok || !response.body) {
        const errPayload = await response.json().catch(() => ({})) as { error?: string };
        throw new Error(errPayload.error || 'Continuation stream failed to start.');
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let terminalMessage = 'Continuation finished.';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split(/\r?\n\r?\n/);
        buffer = blocks.pop() ?? '';
        for (const block of blocks) {
          const eventLine = block.split(/\r?\n/).find(l => l.startsWith('event:'));
          const dataLine = block.split(/\r?\n/).find(l => l.startsWith('data:'));
          if (!dataLine) continue;
          const eventName = eventLine?.slice(6).trim() ?? '';
          const payload = JSON.parse(dataLine.slice(5).trim()) as { message?: string; error?: string; jobId?: string };
          if (eventName === 'progress' && payload.message) {
            setResumeStatusMessage(current => ({ ...current, [jobId]: payload.message! }));
          } else if (eventName === 'complete') {
            terminalMessage = `Continuation completed (${payload.jobId ? payload.jobId.slice(0, 8) : 'saved'}).`;
          } else if (eventName === 'error') {
            throw new Error(payload.error || 'Continuation execution failed.');
          }
        }
      }
      setPreparedContinuations(current => { const next = { ...current }; delete next[jobId]; return next; });
      setResumeStatusMessage(current => ({ ...current, [jobId]: terminalMessage }));
      await refresh();
    } catch (cause) {
      setPreparedContinuations(current => { const next = { ...current }; delete next[jobId]; return next; });
      setResumeError(current => ({ ...current, [jobId]: cause instanceof Error ? cause.message : 'Continuation failed.' }));
    } finally {
      setRunningResumeId(null);
    }
  };

  return (
    <section className="mt-5 rounded-xl border border-slate-800 bg-[#0E1218] p-4" aria-labelledby="jinky-task-history-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 id="jinky-task-history-title" className="text-sm font-semibold text-slate-100">Task Execution History</h2>
            <InfoTooltip label="Task Execution History" description="Read-only view of past Jinky task runs, retained public asset references, safe resume plans, and side-by-side run comparisons. Resuming always requires fresh one-use approval." />
          </div>
          <p className="mt-1 text-xs text-slate-400">Review recorded Jinky task runs, inspect read-only continuation plans with retained public asset references, and compare two runs side by side.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {confirmClear ? (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-red-500/50 bg-red-950/40 px-2.5 py-1 text-xs">
              <span className="text-red-100">Clear all finished runs?</span>
              <button
                type="button"
                disabled={clearing}
                onClick={() => void clearHistory()}
                className="rounded bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {clearing ? 'Clearing…' : 'Confirm'}
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={() => setConfirmClear(false)}
                className="rounded border border-slate-600 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              disabled={loading || clearing || jobs.every(job => job.status === 'running')}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:border-red-500/50 hover:text-red-200 disabled:opacity-40"
              title="Clear all non-running task history records from this PC (running jobs are kept)"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear history
            </button>
          )}
          <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50" title="Refresh task history">
            <RefreshCw className={'h-3.5 w-3.5 ' + (loading ? 'animate-spin' : '')} /> Refresh
          </button>
        </div>
      </div>
      {historyNotice && <p className="mt-3 rounded border border-emerald-500/30 bg-emerald-950/30 px-2.5 py-1.5 text-xs text-emerald-200">{historyNotice}</p>}
      {jobs.length >= 2 && (
        <div className="mt-3 rounded-lg border border-slate-800 bg-[#111720] p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
            <GitCompareArrows className="h-3.5 w-3.5 text-cyan-300" />
            Compare runs (read-only)
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <select aria-label="Base run" value={compareBaseId} onChange={e => setCompareBaseId(e.target.value)} className="rounded border border-slate-700 bg-[#0B1016] px-2 py-1 text-xs text-slate-200">
              <option value="">Select base run…</option>
              {jobs.map(job => <option key={job.id} value={job.id}>[{job.status}] {(job.summary || 'Untitled').slice(0, 48)} · {formatDate(job.createdAt)}</option>)}
            </select>
            <select aria-label="Candidate run" value={compareCandidateId} onChange={e => setCompareCandidateId(e.target.value)} className="rounded border border-slate-700 bg-[#0B1016] px-2 py-1 text-xs text-slate-200">
              <option value="">Select run to compare…</option>
              {jobs.map(job => <option key={job.id} value={job.id}>[{job.status}] {(job.summary || 'Untitled').slice(0, 48)} · {formatDate(job.createdAt)}</option>)}
            </select>
            <button type="button" disabled={comparing || !compareBaseId || !compareCandidateId || compareBaseId === compareCandidateId} onClick={() => void runComparison()} className="rounded border border-cyan-700/70 px-3 py-1 text-xs text-cyan-100 hover:bg-cyan-950/40 disabled:opacity-40">
              {comparing ? 'Comparing…' : 'Compare'}
            </button>
          </div>
          {compareError && <p role="alert" className="text-xs text-red-300">{compareError}</p>}
          {comparison && (
            <div className="rounded border border-slate-800 bg-[#0B1016] p-2.5 text-[11px] space-y-1.5">
              <p className="text-slate-200">
                <span className="font-medium">{comparison.statusChange}</span> · {comparison.summary}
                {!comparison.sameNodeOrder && <span className="ml-2 text-amber-300">Different step order</span>}
                {!comparison.sameCapabilities && <span className="ml-2 text-amber-300">Different capabilities</span>}
              </p>
              <ul className="space-y-1">
                {comparison.nodes.map(node => (
                  <li key={node.nodeId} className="flex flex-wrap items-center justify-between gap-2 text-slate-300">
                    <span className="font-mono">{node.nodeId}</span>
                    <span>
                      {node.baseState} → {node.candidateState}
                      {(node.baseAssetCount > 0 || node.candidateAssetCount > 0) && (
                        <span className="ml-2 text-slate-400">assets {node.baseAssetCount} → {node.candidateAssetCount}</span>
                      )}
                      {node.outputFingerprintChanged && <span className="ml-2 text-cyan-300">SHA-256 changed</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-xs text-red-300">{error}</p>}
      {loading && jobs.length === 0 ? <p className="mt-3 text-xs text-slate-400">Loading task history…</p>
        : jobs.length === 0 ? <p className="mt-3 text-xs text-slate-500">No recorded Jinky task runs yet.</p>
          : <div className="mt-3 space-y-2">
            {jobs.map(job => {
              const expanded = expandedJobId === job.id;
              const plan = plans[job.id];
              return (
                <article key={job.id} className="rounded-lg border border-slate-800 bg-[#111720]">
                  <div className="flex flex-wrap items-center justify-between gap-3 p-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={'rounded border px-2 py-0.5 text-[10px] uppercase tracking-wide ' + statusClasses[job.status]}>{job.status}</span>
                        <span className="text-[10px] text-slate-500">{job.completedNodeIds?.length ?? 0}/{job.totalNodes} steps complete</span>
                      </div>
                      <p className="mt-1 truncate text-xs font-medium text-slate-200">{job.summary || 'Untitled task'}</p>
                      <p className="mt-1 flex items-center gap-1 text-[10px] text-slate-500"><Clock3 className="h-3 w-3" /> {formatDate(job.createdAt)}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => void togglePlan(job.id)} aria-expanded={expanded} className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:border-red-400/40 hover:text-white">
                        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        {expanded ? 'Hide plan' : 'Inspect plan'}
                      </button>
                      {job.status !== 'running' && (
                        <button
                          type="button"
                          disabled={deletingJobId === job.id || clearing}
                          onClick={() => void deleteJob(job.id)}
                          aria-label={`Delete task history entry ${job.summary || job.id}`}
                          title="Delete this task history record"
                          className="inline-flex items-center justify-center rounded-md border border-slate-700 p-1.5 text-slate-400 hover:border-red-500/50 hover:text-red-300 disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  {expanded && <div className="border-t border-slate-800 p-3">
                    {loadingPlanId === job.id && <p className="text-xs text-slate-400">Preparing read-only plan…</p>}
                    {planErrors[job.id] && <p role="alert" className="text-xs text-red-300">{planErrors[job.id]}</p>}
                    {plan && <>
                      <p className="text-xs text-slate-200">{plan.reason}</p>
                      <div className="mt-3 flex items-center gap-2 text-[11px] text-slate-300"><ShieldCheck className="h-4 w-4 text-emerald-300" /> Safety: no automatic execution; fresh approval is required.</div>
                      <ul className="mt-2 space-y-2">
                        {plan.nodes.map(node => <li key={node.nodeId} className="rounded-md bg-[#0B1016] p-2">
                          <div className={'text-xs font-medium ' + nodeStateClasses[node.state]}>{node.nodeId} · {node.state.replace('-', ' ')}</div>
                          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{node.guidance}</p>
                          {node.output && node.output.assets.length > 0 && (
                            <ul className="mt-1.5 space-y-0.5 text-[10px] font-mono text-cyan-200/90">
                              {node.output.assets.map(asset => (
                                <li key={`${asset.assetId}@${asset.version}`}>
                                  {asset.name} · {asset.assetId}@v{asset.version} · sha256 {asset.sha256.slice(0, 12)}…
                                </li>
                              ))}
                            </ul>
                          )}
                        </li>)}
                      </ul>
                      {plan.notes.length > 0 && <ul className="mt-3 list-disc space-y-1 pl-4 text-[11px] text-slate-400">{plan.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>}
                      {plan.resumable && (
                        <div className="mt-3 rounded-md border border-slate-700/80 bg-[#0B1016] p-2.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-300">
                              {plan.hasPlanSnapshot
                                ? 'Plan snapshot available: prepare a fresh continuation ticket that skips SHA-256 verified completed steps.'
                                : 'No retained plan snapshot on this older record; prepare a new plan manually if needed.'}
                            </span>
                            {plan.hasPlanSnapshot && !preparedContinuations[job.id] && (
                              <button
                                type="button"
                                disabled={preparingResumeId === job.id || runningResumeId === job.id}
                                onClick={() => void prepareContinuation(job.id)}
                                className="rounded border border-cyan-600/60 bg-cyan-950/40 px-2.5 py-1 text-[11px] text-cyan-100 hover:bg-cyan-900/50 disabled:opacity-40"
                              >
                                {preparingResumeId === job.id ? 'Verifying assets…' : 'Prepare continuation'}
                              </button>
                            )}
                          </div>
                          {preparedContinuations[job.id] && (
                            <div className="rounded border border-amber-500/30 bg-amber-950/20 p-2 text-[11px] space-y-2">
                              <p className="text-amber-100">
                                Skipped (verified): <span className="font-mono">{preparedContinuations[job.id].continuation.skippedNodeIds.join(', ') || 'none'}</span>
                                {' · '}
                                To run: <span className="font-mono">{preparedContinuations[job.id].continuation.rerunNodeIds.join(', ')}</span>
                              </p>
                              {preparedContinuations[job.id].continuation.warnings.length > 0 && (
                                <ul className="list-disc pl-4 text-amber-200/90 space-y-0.5">
                                  {preparedContinuations[job.id].continuation.warnings.map((warning, idx) => <li key={idx}>{warning}</li>)}
                                </ul>
                              )}
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  disabled={runningResumeId === job.id}
                                  onClick={() => void resolveContinuation(job.id, true)}
                                  className="rounded border border-emerald-500/50 bg-emerald-950/50 px-2.5 py-1 text-[11px] font-medium text-emerald-100 hover:bg-emerald-900/60 disabled:opacity-40"
                                >
                                  {runningResumeId === job.id ? 'Running…' : 'Approve & Run Continuation'}
                                </button>
                                <button
                                  type="button"
                                  disabled={runningResumeId === job.id}
                                  onClick={() => void resolveContinuation(job.id, false)}
                                  className="rounded border border-slate-600 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          )}
                          {resumeStatusMessage[job.id] && <p className="text-[11px] text-cyan-200">{resumeStatusMessage[job.id]}</p>}
                          {resumeError[job.id] && <p role="alert" className="text-[11px] text-red-300">{resumeError[job.id]}</p>}
                        </div>
                      )}
                      <p className="mt-3 border-t border-slate-800 pt-2 text-[10px] text-slate-500">Advisory until approved · {plan.resumable ? 'Continuation available with fresh ticket' : 'Not currently resumable'} · Auto-executes: {plan.autoExecutes ? 'yes' : 'no'} · Outputs retained: {plan.outputsRetained ? 'yes' : 'no'} · Fresh approval: {plan.requiresFreshApproval ? 'required' : 'not required'}{job.parentJobId ? ` · Continued from ${job.parentJobId.slice(0, 8)}` : ''}</p>
                    </>}
                  </div>}
                </article>
              );
            })}
          </div>}
    </section>
  );
};

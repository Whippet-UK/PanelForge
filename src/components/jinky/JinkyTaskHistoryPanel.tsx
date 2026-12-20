import React, { useCallback, useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Clock3, GitCompareArrows, RefreshCw, ShieldCheck } from 'lucide-react';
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
  notes: string[];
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
        <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50" title="Refresh task history">
          <RefreshCw className={'h-3.5 w-3.5 ' + (loading ? 'animate-spin' : '')} /> Refresh
        </button>
      </div>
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
                    <button type="button" onClick={() => void togglePlan(job.id)} aria-expanded={expanded} className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:border-red-400/40 hover:text-white">
                      {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      {expanded ? 'Hide plan' : 'Inspect plan'}
                    </button>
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
                      <p className="mt-3 border-t border-slate-800 pt-2 text-[10px] text-slate-500">Advisory only · {plan.resumable ? 'Continuation may be planned manually' : 'Not currently resumable'} · Auto-executes: {plan.autoExecutes ? 'yes' : 'no'} · Outputs retained: {plan.outputsRetained ? 'yes' : 'no'} · Fresh approval: {plan.requiresFreshApproval ? 'required' : 'not required'}</p>
                    </>}
                  </div>}
                </article>
              );
            })}
          </div>}
    </section>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import { Play, RotateCcw, ShieldAlert, Undo2, Wrench } from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';
import { useInlineConfirm } from '../common/InlineConfirmDialog';

interface RepairDiagnostic {
  file: string;
  line: number;
  column: number;
  code: string;
  message: string;
}

interface RepairLoopState {
  phase: 'idle' | 'checking' | 'diagnostics-found' | 'awaiting-approval' | 'applied' | 'verified' | 'failed' | 'rolled-back';
  checkId: 'typecheck' | 'build';
  attempt: number;
  maxRetries: number;
  lastExitCode: number | null;
  lastOutput: string;
  diagnostics: RepairDiagnostic[];
  staged: {
    approvalId: string;
    relativePath: string;
    expectedSha256: string;
    summary: string;
    expiresAt: number;
    originalLines: number;
    proposedLines: number;
  } | null;
  canRollback: boolean;
  lastUpdatedAt: string | null;
}

export const JinkyRepairLoopPanel: React.FC<{
  onActivity?: (message: string, detail?: string, tone?: 'normal' | 'error') => void;
}> = ({ onActivity }) => {
  const { requestConfirm, confirmDialog } = useInlineConfirm();
  const [state, setState] = useState<RepairLoopState | null>(null);
  const [checkId, setCheckId] = useState<'typecheck' | 'build'>('typecheck');
  const [maxRetries, setMaxRetries] = useState(2);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadState = useCallback(async () => {
    try {
      const response = await fetch('/api/jinky/repair-loop/status', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await response.json() as RepairLoopState;
      setState(data);
      setCheckId(data.checkId);
      setMaxRetries(data.maxRetries);
    } catch {
      // Leave panel idle if unavailable.
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const runCheck = async (resetAttempts = false) => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/jinky/repair-loop/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ checkId, maxRetries, resetAttempts }),
      });
      const data = await response.json() as RepairLoopState & { state?: RepairLoopState; error?: string };
      if (data.state) setState(data.state);
      else if (data.phase) setState(data);
      if (!response.ok) throw new Error(data.error || 'Repair check blocked.');
      const diagCount = data.diagnostics?.length ?? 0;
      setNotice(
        data.phase === 'verified'
          ? `${checkId} passed cleanly (attempt ${data.attempt}/${data.maxRetries}).`
          : `${diagCount} TypeScript diagnostic${diagCount === 1 ? '' : 's'} found (attempt ${data.attempt}/${data.maxRetries}).`,
      );
      onActivity?.(`Repair check: ${checkId}`, `${data.phase} · ${diagCount} diagnostics`, data.phase === 'verified' ? 'normal' : 'error');
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Repair check failed.';
      setError(msg);
      onActivity?.('Repair check failed', msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const applyStaged = async (approved: boolean) => {
    if (!state?.staged) return;
    if (approved) {
      const ok = await requestConfirm({
        title: `Apply repair patch to ${state.staged.relativePath}?`,
        message: `${state.staged.summary}. SHA-256 is verified and an exact rollback snapshot is kept before writing.`,
        confirmLabel: 'Approve & apply',
        cancelLabel: 'Cancel',
      });
      if (!ok) return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/jinky/repair-loop/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: state.staged.approvalId, approved }),
      });
      const data = await response.json() as { applied?: boolean; state?: RepairLoopState; error?: string };
      if (data.state) setState(data.state);
      if (!response.ok) throw new Error(data.error || 'Repair patch action failed.');
      setNotice(data.applied ? 'Repair patch applied. Re-run the check to verify.' : 'Repair patch rejected.');
      onActivity?.(data.applied ? 'Applied repair patch' : 'Rejected repair patch', state.staged.relativePath);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Repair patch action failed.');
    } finally {
      setBusy(false);
    }
  };

  const rollback = async () => {
    const ok = await requestConfirm({
      title: 'Roll back the last applied repair patch?',
      message: 'Restores the exact original file contents captured before the patch was applied.',
      confirmLabel: 'Roll back',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/jinky/repair-loop/rollback', { method: 'POST' });
      const data = await response.json() as { restoredPath?: string; state?: RepairLoopState; error?: string };
      if (data.state) setState(data.state);
      if (!response.ok) throw new Error(data.error || 'Rollback failed.');
      setNotice(`Restored original contents of ${data.restoredPath}.`);
      onActivity?.('Rolled back repair patch', data.restoredPath ?? '');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Rollback failed.');
    } finally {
      setBusy(false);
    }
  };

  const resetLoop = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/jinky/repair-loop/reset', { method: 'POST' });
      if (response.ok) setState(await response.json() as RepairLoopState);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Bounded Autonomous Repair Loop" className="rounded-lg border border-slate-800 bg-[#0A0D12] p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
          <Wrench className="h-3.5 w-3.5 text-amber-400" />
          <span>Autonomous Repair Loop (allowlisted checks)</span>
          <InfoTooltip
            label="Autonomous Repair Loop"
            description="Runs only fixed allowlisted checks (tsc --noEmit or npm run build) with bounded retries (1–3). Never executes model-generated shell commands. Candidate edits require SHA-256 verification and explicit approval, with one-click rollback."
          />
        </div>
        {state && (
          <span className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] uppercase text-slate-300 tabular-nums">
            {state.phase} · {state.attempt}/{state.maxRetries}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[10px]">
        <label className="inline-flex items-center gap-1 text-slate-400">
          Check
          <select
            value={checkId}
            onChange={(e) => setCheckId(e.target.value === 'build' ? 'build' : 'typecheck')}
            disabled={busy}
            className="rounded border border-slate-700 bg-[#0D1016] px-1.5 py-1 text-slate-200"
          >
            <option value="typecheck">TypeScript (tsc --noEmit)</option>
            <option value="build">Production build (npm run build)</option>
          </select>
        </label>
        <label className="inline-flex items-center gap-1 text-slate-400">
          Max retries
          <select
            value={String(maxRetries)}
            onChange={(e) => setMaxRetries(Number(e.target.value))}
            disabled={busy}
            className="rounded border border-slate-700 bg-[#0D1016] px-1.5 py-1 text-slate-200"
          >
            {[1, 2, 3].map((n) => (
              <option key={n} value={String(n)}>{n}</option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={busy}
          onClick={() => void runCheck(false)}
          className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/25 disabled:opacity-40"
        >
          <Play className="h-3 w-3" /> {busy ? 'Running…' : 'Run check'}
        </button>
        {state?.canRollback && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void rollback()}
            className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-1 text-[10px] text-rose-200 hover:bg-rose-500/10 disabled:opacity-40"
          >
            <Undo2 className="h-3 w-3" /> Roll back last patch
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void resetLoop()}
          className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
      </div>

      {error && <p role="alert" className="text-[10px] text-rose-300">{error}</p>}
      {notice && <p role="status" className="text-[10px] text-emerald-300">{notice}</p>}

      {state?.staged && (
        <div className="rounded border border-amber-500/40 bg-amber-950/20 p-2 text-[10px] space-y-1.5">
          <p className="flex items-center gap-1 font-semibold text-amber-200">
            <ShieldAlert className="h-3.5 w-3.5" /> Approval required: {state.staged.relativePath}
          </p>
          <p className="text-slate-300">
            {state.staged.summary} ({state.staged.originalLines} → {state.staged.proposedLines} lines · SHA-256 {state.staged.expectedSha256.slice(0, 12)}…)
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void applyStaged(true)}
              className="rounded border border-emerald-500/50 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-40"
            >
              Approve &amp; apply
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void applyStaged(false)}
              className="rounded border border-slate-700 px-2 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-40"
            >
              Reject
            </button>
          </div>
        </div>
      )}

      {state && state.diagnostics.length > 0 && (
        <div className="max-h-36 overflow-auto divide-y divide-slate-800 rounded border border-slate-800 bg-[#0D1016] text-[10px]">
          {state.diagnostics.map((d, i) => (
            <div key={`${d.file}:${d.line}:${d.code}:${i}`} className="px-2 py-1">
              <span className="font-mono text-amber-300">{d.file}:{d.line}:{d.column}</span>{' '}
              <span className="font-mono text-rose-300">{d.code}</span>{' '}
              <span className="text-slate-300">{d.message}</span>
            </div>
          ))}
        </div>
      )}

      {confirmDialog}
    </section>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Loader2, Power, Square } from 'lucide-react';
import { createGifStoryApi } from '../api';
import type { BackendHealth, LocalAiHealth } from '../types';
import { useGifStoryLive } from '../useGifStoryLive';

interface Props {
  apiBase?: string;
}

export const GifStoryServicesToolbar: React.FC<Props> = ({ apiBase = '/api/gif-story' }) => {
  const api = useMemo(() => createGifStoryApi(apiBase), [apiBase]);
  const live = useGifStoryLive(apiBase);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [confirmStopOpen, setConfirmStopOpen] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setHealth(await api.getHealth());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Health check failed');
    }
  }, [api]);

  useEffect(() => {
    void refresh();
    const t = window.setInterval(() => void refresh(), 8000);
    return () => window.clearInterval(t);
  }, [refresh]);

  const run = live.state?.run;
  const comfy = live.state?.comfy;
  // The live stream knows first; fall back to the polled health snapshot until it connects.
  const online = live.connected && comfy ? comfy.online : Boolean(health?.ai?.comfyui_online);
  const starting = busy || Boolean(comfy?.starting);
  const generating = Boolean(run?.active);

  useEffect(() => {
    if (!generating && confirmStopOpen) setConfirmStopOpen(false);
  }, [generating, confirmStopOpen]);

  useEffect(() => {
    if (!confirmStopOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setConfirmStopOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmStopOpen]);

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    setMessage('Starting ComfyUI...');
    try {
      const result = await api.startServices();
      setMessage(result.message);
      if (result.ai) {
        setHealth((prev) =>
          prev
            ? {
                ...prev,
                ai: {
                  ...prev.ai,
                  ...(result.ai as LocalAiHealth),
                  comfyui_online: result.online || Boolean(result.ai?.comfyui_online),
                  active_provider: result.online || result.ai?.comfyui_online ? 'comfyui' : prev.ai.active_provider,
                },
              }
            : prev,
        );
      }
      if (!result.online) setError(result.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start services';
      setError(msg);
      setMessage(msg);
    } finally {
      setBusy(false);
      await refresh();
    }
  }, [api, refresh]);

  const executeStop = useCallback(async () => {
    setConfirmStopOpen(false);
    setStopping(true);
    setError(null);
    setMessage('Stopping ComfyUI...');
    try {
      const result = await api.stopServices();
      setMessage(result.message);
      if (!result.stopped && online) setError(result.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to stop services';
      setError(msg);
      setMessage(msg);
    } finally {
      setStopping(false);
      await refresh();
    }
  }, [api, online, refresh]);

  const stop = useCallback(() => {
    if (generating) {
      setConfirmStopOpen(true);
      return;
    }
    void executeStop();
  }, [executeStop, generating]);

  const cancel = useCallback(async () => {
    if (run?.cancelling) {
      setMessage('Resetting live state...');
      try {
        await api.resetLiveRun();
        setMessage('Run state reset.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Reset failed');
      }
      return;
    }
    setMessage('Cancelling generation...');
    try {
      await api.interruptGeneration();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed');
    }
  }, [api, run?.cancelling]);

  const speedTag =
    generating && run && run.iterPerSec && run.iterPerSec > 0
      ? (() => {
          const r =
            run.iterPerSec >= 1
              ? `${run.iterPerSec.toFixed(2)} it/s`
              : `${(run.secPerIter ?? 1 / run.iterPerSec).toFixed(1)} s/it (${run.iterPerSec.toFixed(2)} it/s)`;
          if (run.stepEtaSec && run.stepEtaSec > 0) {
            const m = Math.floor(run.stepEtaSec / 60);
            const s = Math.round(run.stepEtaSec % 60);
            return ` · ${r} · ETA ${m > 0 ? `${m}m ${s}s` : `${s}s`}`;
          }
          return ` · ${r}`;
        })()
      : '';

  const progressSummary =
    generating && run
      ? `${run.stageLabel || 'Working'}${run.nodeLabel ? ` · ${run.nodeLabel}` : ''}${run.steps > 0 ? ` (${run.step}/${run.steps})` : ''}${speedTag}`
      : starting
        ? live.state?.ticker || 'Starting ComfyUI...'
        : message;

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 bg-slate-950/90 px-4 py-2 text-xs shrink-0">
      <span className={online ? 'font-medium text-emerald-400' : 'font-medium text-amber-400'}>
        AI: {online ? 'ComfyUI Ready' : 'Procedural Fallback (ComfyUI Offline)'}
      </span>

      {!online && (
        <button
          type="button"
          onClick={() => void start()}
          disabled={starting || stopping}
          title="Start ComfyUI from C:\Gina_AI"
          className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {starting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
          <span>{starting ? 'Starting…' : 'Start GIF Story Services'}</span>
        </button>
      )}

      {(online || stopping) && !confirmStopOpen && (
        <button
          type="button"
          onClick={() => stop()}
          disabled={stopping}
          title="Stop ComfyUI and close its process (frees GPU memory)"
          className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {stopping ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3.5 w-3.5" />}
          <span>{stopping ? 'Stopping…' : 'Stop Services'}</span>
        </button>
      )}

      {confirmStopOpen && (
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label="Confirm stopping ComfyUI"
          className="inline-flex flex-wrap items-center gap-2 rounded-md border border-rose-500/50 bg-rose-950/70 px-2.5 py-1 text-xs text-rose-100"
        >
          <span>A panel is still generating. Stop ComfyUI anyway? The panel will be lost.</span>
          <button
            type="button"
            onClick={() => void executeStop()}
            disabled={stopping}
            className="rounded border border-rose-400/60 bg-rose-600/80 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
          >
            Stop anyway
          </button>
          <button
            type="button"
            autoFocus
            onClick={() => setConfirmStopOpen(false)}
            className="rounded border border-slate-600 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800"
          >
            Keep running
          </button>
        </div>
      )}

      {generating && (
        <button
          type="button"
          onClick={() => void cancel()}
          title={run?.cancelling ? 'Force-clear a stuck run state' : 'Interrupt the current generation and clear ComfyUI\'s queue'}
          className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/20"
        >
          <Ban className="h-3.5 w-3.5" />
          <span>{run?.cancelling ? 'Force Reset' : 'Cancel Generation'}</span>
        </button>
      )}

      {progressSummary && (
        <span className="max-w-[580px] truncate font-mono tabular-nums text-slate-300" title={progressSummary}>
          {progressSummary}
        </span>
      )}
      {error && !starting && !stopping && (
        <span className="max-w-[360px] truncate text-rose-400" title={error}>
          {error}
        </span>
      )}
    </div>
  );
};

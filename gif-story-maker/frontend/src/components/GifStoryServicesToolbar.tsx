import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Ban, ChevronDown, ChevronUp, Loader2, Power, Square } from 'lucide-react';
import { createGifStoryApi } from '../api';
import type { BackendHealth, LocalAiHealth } from '../types';
import { useGifStoryLive } from '../useGifStoryLive';
import { GifStoryLiveDrawer } from './GifStoryLiveDrawer';

interface Props {
  apiBase?: string;
}

export const GifStoryServicesToolbar: React.FC<Props> = ({ apiBase = '/api/gif-story' }) => {
  const api = useMemo(() => createGifStoryApi(apiBase), [apiBase]);
  const live = useGifStoryLive(apiBase);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [busy, setBusy] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const userClosedRef = useRef(false);
  const wasActiveRef = useRef(false);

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

  // Open the drawer automatically when a generation (or a service start) begins, unless the user closed it.
  useEffect(() => {
    const active = generating || Boolean(comfy?.starting);
    if (active && !wasActiveRef.current && !userClosedRef.current) setDrawerOpen(true);
    if (!active) userClosedRef.current = false; // a manual close only suppresses auto-open for the current run
    wasActiveRef.current = active;
  }, [generating, comfy?.starting]);

  const toggleDrawer = () => {
    setDrawerOpen((open) => {
      if (open) userClosedRef.current = true;
      return !open;
    });
  };

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    setMessage('Starting ComfyUI... (watch the live log)');
    setDrawerOpen(true);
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

  const stop = useCallback(async () => {
    if (generating && !window.confirm('A panel is still generating. Stop ComfyUI anyway? The panel will be lost.')) return;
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
  }, [api, generating, online, refresh]);

  const cancel = useCallback(async () => {
    setMessage('Cancelling generation...');
    try {
      await api.interruptGeneration();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancel failed');
    }
  }, [api]);

  const progressLabel =
    generating && run
      ? `${run.stageLabel || 'Working'}${run.steps > 0 ? ` ${run.step}/${run.steps}` : ''}`
      : starting
        ? 'Starting…'
        : '';

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 bg-slate-950/90 px-4 py-2 text-xs">
        <span className={online ? 'font-medium text-emerald-400' : 'font-medium text-amber-400'}>
          AI: {online ? 'ComfyUI Ready' : 'Procedural Fallback (ComfyUI Offline)'}
        </span>

        {!online && (
          <button
            type="button"
            onClick={() => void start()}
            disabled={starting || stopping}
            title="Start ComfyUI from C:\Gina_AI (hidden, output streams into the live log)"
            className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {starting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
            <span>{starting ? 'Starting…' : 'Start GIF Story Services'}</span>
          </button>
        )}

        {(online || stopping) && (
          <button
            type="button"
            onClick={() => void stop()}
            disabled={stopping}
            title="Stop ComfyUI and close its process (frees GPU memory)"
            className="inline-flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {stopping ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3.5 w-3.5" />}
            <span>{stopping ? 'Stopping…' : 'Stop Services'}</span>
          </button>
        )}

        {generating && (
          <button
            type="button"
            onClick={() => void cancel()}
            disabled={run?.cancelling}
            title="Interrupt the current generation and clear ComfyUI's queue"
            className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/20 disabled:opacity-50"
          >
            <Ban className="h-3.5 w-3.5" />
            <span>{run?.cancelling ? 'Cancelling…' : 'Cancel Generation'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={toggleDrawer}
          title="Live activity: preview, steps, logs"
          className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold ${
            drawerOpen ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100' : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Activity className={`h-3.5 w-3.5 ${generating || starting ? 'animate-pulse text-cyan-300' : ''}`} />
          <span>Live{progressLabel ? ` · ${progressLabel}` : ''}</span>
          {drawerOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>

        {message && (
          <span className="max-w-[420px] truncate text-slate-400" title={message}>
            {message}
          </span>
        )}
        {error && !starting && !stopping && (
          <span className="max-w-[320px] truncate text-rose-400" title={error}>
            {error}
          </span>
        )}
      </div>
      {drawerOpen && (
        <GifStoryLiveDrawer state={live.state} logs={live.logs} preview={live.preview} connected={live.connected} onClear={live.clearLogs} />
      )}
    </>
  );
};

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Power } from 'lucide-react';
import { createGifStoryApi } from '../api';
import type { BackendHealth, LocalAiHealth } from '../types';

interface Props {
  apiBase?: string;
}

export const GifStoryServicesToolbar: React.FC<Props> = ({ apiBase = '/api/gif-story' }) => {
  const api = useMemo(() => createGifStoryApi(apiBase), [apiBase]);
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const h = await api.getHealth();
      setHealth(h);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Health check failed');
    }
  }, [api]);

  useEffect(() => {
    void refresh();
    const t = window.setInterval(() => {
      void refresh();
    }, 8000);
    return () => window.clearInterval(t);
  }, [refresh]);

  const start = useCallback(async () => {
    setBusy(true);
    setError(null);
    setMessage('Starting ComfyUI from Gina (C:\\Gina_AI)...');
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
                  active_provider:
                    result.online || result.ai?.comfyui_online ? 'comfyui' : prev.ai.active_provider,
                },
              }
            : prev,
        );
      }
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        await refresh();
        const st = await api.getServicesStatus().catch(() => null);
        if (st?.comfyui_online) {
          setMessage('ComfyUI ready at ' + st.comfyui_url);
          break;
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start services';
      setError(msg);
      setMessage(msg);
    } finally {
      setBusy(false);
      await refresh();
    }
  }, [api, refresh]);

  const online = Boolean(health?.ai?.comfyui_online);

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 bg-slate-950/90 px-4 py-2 text-xs">
      <span className={online ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
        AI: {online ? 'ComfyUI Ready' : 'Procedural Fallback (ComfyUI Offline)'}
      </span>
      <button
        type="button"
        onClick={() => void start()}
        disabled={busy || online}
        title={
          online
            ? 'ComfyUI is already online'
            : 'Start ComfyUI from C:\\Gina_AI for real diffusion panels'
        }
        className="inline-flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
        <span>{busy ? 'Starting…' : online ? 'Services Ready' : 'Start GIF Story Services'}</span>
      </button>
      {message && (
        <span className="max-w-[420px] truncate text-slate-400" title={message}>
          {message}
        </span>
      )}
      {error && !busy && (
        <span className="max-w-[320px] truncate text-rose-400" title={error}>
          {error}
        </span>
      )}
    </div>
  );
};

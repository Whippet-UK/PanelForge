import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, CircleStop, Cpu, Play, RefreshCw, Send, Square } from 'lucide-react';

interface JinkyServiceStatus {
  runtimeExists: boolean;
  modelExists: boolean;
  runtimePath: string;
  modelPath: string;
  modelName: string;
  loadedModelName: string | null;
  apiUrl: string;
  processRunning: boolean;
  managedByPanelForge: boolean;
  ready: boolean;
  configuredContextSize: number;
  configuredGpuLayers: number;
  configuredCpuThreads: number;
  startedAt: number | null;
  lastError: string | null;
  diagnostics: string | null;
}

interface InferenceMetrics {
  promptTokens: number | null;
  completionTokens: number | null;
  timeToFirstTokenMs: number | null;
  totalTimeMs: number | null;
}

async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    const body = await response.text().catch(() => '');
    if (body.trimStart().toLowerCase().startsWith('<!doctype html') || body.includes('/@vite/client')) {
      throw new Error('The PanelForge server is running an older version without the Jinky API. Restart PanelForge from its normal launcher to load the new service routes.');
    }
    throw new Error('The PanelForge server returned a non-JSON response for the Jinky service. Restart PanelForge and try again.');
  }
  return await response.json() as Record<string, unknown>;
}

export const JinkyServiceWorkspace: React.FC = () => {
  const [status, setStatus] = useState<JinkyServiceStatus | null>(null);
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState('');
  const [metrics, setMetrics] = useState<InferenceMetrics | null>(null);
  const [busyAction, setBusyAction] = useState<'start' | 'stop' | 'refresh' | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/jinky/status', { cache: 'no-store' });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Jinky status is unavailable.');
      setStatus(data as unknown as JinkyServiceStatus);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Jinky status is unavailable.');
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    const timer = window.setInterval(() => void refreshStatus(), 3000);
    return () => {
      window.clearInterval(timer);
      abortRef.current?.abort();
    };
  }, [refreshStatus]);

  const controlService = async (action: 'start' | 'stop') => {
    setBusyAction(action);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`/api/jinky/${action}`, { method: 'POST' });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : `Could not ${action} Jinky.`);
      setNotice(typeof data.message === 'string' ? data.message : `Jinky ${action} request sent.`);
      await refreshStatus();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not ${action} Jinky.`);
      await refreshStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const stopGeneration = () => abortRef.current?.abort();

  const sendPrompt = async (event: React.FormEvent) => {
    event.preventDefault();
    const promptText = prompt.trim();
    if (!promptText || !status?.ready || generating) return;
    const controller = new AbortController();
    abortRef.current = controller;
    const requestStartedAt = performance.now();
    let firstTokenAt: number | null = null;
    let result = '';
    let reportedPromptTokens: number | null = null;
    let reportedCompletionTokens: number | null = null;
    setAnswer('');
    setMetrics(null);
    setError(null);
    setNotice(null);
    setGenerating(true);

    try {
      const response = await fetch('/api/jinky/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: promptText }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = await readJsonResponse(response);
        throw new Error(typeof data.error === 'string' ? data.error : `Inference request failed with HTTP ${response.status}.`);
      }
      if (!response.body) throw new Error('Jinky returned no response stream.');

      const decoder = new TextDecoder();
      const reader = response.body.getReader();
      let buffer = '';
      const processEventLine = (line: string) => {
        if (!line.startsWith('data:')) return;
        const payloadText = line.slice(5).trim();
        if (!payloadText || payloadText === '[DONE]') return;
        const payload = JSON.parse(payloadText) as {
          error?: string;
          choices?: Array<{ delta?: { content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        if (payload.error) throw new Error(payload.error);
        const content = payload.choices?.[0]?.delta?.content;
        if (typeof content === 'string' && content.length > 0) {
          if (firstTokenAt === null) firstTokenAt = performance.now();
          result += content;
          setAnswer(result);
        }
        if (typeof payload.usage?.prompt_tokens === 'number') reportedPromptTokens = payload.usage.prompt_tokens;
        if (typeof payload.usage?.completion_tokens === 'number') reportedCompletionTokens = payload.usage.completion_tokens;
      };

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) processEventLine(line);
        if (done) break;
      }
      if (buffer) processEventLine(buffer);
      const completedAt = performance.now();
      setMetrics({
        promptTokens: reportedPromptTokens,
        completionTokens: reportedCompletionTokens,
        timeToFirstTokenMs: firstTokenAt === null ? null : firstTokenAt - requestStartedAt,
        totalTimeMs: completedAt - requestStartedAt,
      });
      if (!result) setNotice('The local server completed without visible text output.');
    } catch (cause) {
      if (controller.signal.aborted) {
        setNotice('Generation stopped.');
      } else {
        setError(cause instanceof Error ? cause.message : 'Jinky generation failed.');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
      void refreshStatus();
    }
  };

  const statusLabel = !status
    ? error?.includes('Restart PanelForge') ? 'Restart PanelForge' : 'Checking service…'
    : !status.runtimeExists || !status.modelExists
      ? 'Required local files missing'
      : status.ready
        ? 'Ready'
        : status.lastError
          ? 'Startup error'
          : status.processRunning
          ? 'Loading model'
          : 'Stopped';
  const statusColor = status?.ready ? 'text-emerald-300' : status?.processRunning ? 'text-amber-300' : 'text-slate-400';

  return (
    <main className="flex-1 min-h-0 overflow-y-auto bg-[#0A0C10] p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <header>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-300"><Bot className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-semibold text-slate-100">Jinky · Local Model Service</h1>
              <p className="text-xs text-slate-400">Private, local inference through the existing llama.cpp runtime.</p>
            </div>
          </div>
        </header>

        <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-400">Service status</div>
              <div className={`mt-1 text-sm font-semibold ${statusColor}`} role="status">{statusLabel}</div>
              {status?.ready && !status.managedByPanelForge && <div className="mt-1 text-[11px] text-slate-500">Connected to an existing local llama.cpp service.</div>}
              {status?.ready && status.loadedModelName && <div className="mt-1 text-[11px] text-slate-500">Server-reported model: {status.loadedModelName}</div>}
              {status?.lastError && <div className="mt-1 max-w-2xl text-[11px] text-red-300">{status.lastError}</div>}
              {status?.diagnostics && !status?.ready && <div className="mt-1 max-w-2xl text-[10px] text-slate-500 break-words">{status.diagnostics}</div>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => void refreshStatus()} disabled={busyAction !== null} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-3 py-2 text-xs text-slate-200 disabled:opacity-50">
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
              {!status?.processRunning ? (
                <button onClick={() => void controlService('start')} disabled={busyAction !== null || !status?.runtimeExists || !status?.modelExists || status?.ready} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                  <Play className="h-3.5 w-3.5" /> {busyAction === 'start' ? 'Starting…' : 'Start Jinky'}
                </button>
              ) : (
                <button onClick={() => void controlService('stop')} disabled={busyAction !== null} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-3 py-2 text-xs text-slate-200 disabled:opacity-50">
                  <CircleStop className="h-3.5 w-3.5" /> {busyAction === 'stop' ? 'Stopping…' : 'Stop Jinky'}
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Model</div>
              <div className="mt-1 break-all text-xs text-slate-200">{status?.modelPath ?? 'Checking…'}</div>
              {!status?.modelExists && status && <div className="mt-1 text-[10px] text-red-300">Model file not found. No model was copied or downloaded.</div>}
            </div>
            <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">llama.cpp server</div>
              <div className="mt-1 break-all text-xs text-slate-200">{status?.runtimePath ?? 'Checking…'}</div>
              <div className="mt-1 text-[10px] text-slate-500">Local API: {status?.apiUrl ?? 'checking'}</div>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-md border border-slate-800 bg-[#0D1016] p-3 text-[11px] text-slate-400">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>Configured start profile: {status?.configuredGpuLayers ?? 28} GPU layers, {status?.configuredContextSize ?? 4096} context, {status?.configuredCpuThreads ?? 6} CPU threads. These are launch settings, not measured performance. Starting loads the 5.4 GB model and uses system memory and GPU resources.</span>
          </div>
        </section>

        <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">Local inference check</h2>
            <p className="mt-1 text-[11px] text-slate-500">Send one prompt to verify the real model stream. Prompt history and coding tools are part of a later phase.</p>
          </div>
          <form onSubmit={sendPrompt} className="space-y-2">
            <textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={20000} rows={4} placeholder="Enter a short prompt for Jinky…" className="w-full resize-y rounded-md border border-slate-800 bg-[#0D1016] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none" />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-slate-500">{prompt.length.toLocaleString()} / 20,000 characters</span>
              {generating ? (
                <button type="button" onClick={stopGeneration} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-200"><Square className="h-3 w-3" /> Stop generation</button>
              ) : (
                <button type="submit" disabled={!status?.ready || !prompt.trim()} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><Send className="h-3.5 w-3.5" /> Send prompt</button>
              )}
            </div>
          </form>

          {error && <p role="alert" className="rounded-md border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-300">{error}</p>}
          {notice && <p role="status" className="rounded-md border border-slate-700 bg-[#0D1016] p-2.5 text-xs text-slate-300">{notice}</p>}
          {answer && <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-md border border-slate-800 bg-[#0D1016] p-3 text-xs leading-relaxed text-slate-200">{answer}</pre>}
          {metrics && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ['Prompt tokens', metrics.promptTokens === null ? 'Not reported' : metrics.promptTokens.toLocaleString()],
                ['Output tokens', metrics.completionTokens === null ? 'Not reported' : metrics.completionTokens.toLocaleString()],
                ['Time to first token', metrics.timeToFirstTokenMs === null ? 'Unavailable' : `${(metrics.timeToFirstTokenMs / 1000).toFixed(2)} s`],
                ['Total request time', metrics.totalTimeMs === null ? 'Unavailable' : `${(metrics.totalTimeMs / 1000).toFixed(2)} s`],
              ].map(([label, value]) => <div key={label} className="rounded-md border border-slate-800 bg-[#0D1016] p-2"><div className="text-[9px] uppercase tracking-wide text-slate-500">{label}</div><div className="mt-1 text-xs tabular-nums text-slate-200">{value}</div></div>)}
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

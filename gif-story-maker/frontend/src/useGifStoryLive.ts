import { useCallback, useEffect, useRef, useState } from 'react';

export type LiveLogSource = 'service' | 'comfy' | 'graph' | 'engine';
export type LiveLogLevel = 'info' | 'warn' | 'error' | 'success';
export type LiveStageState = 'pending' | 'active' | 'done' | 'skipped' | 'failed';

export interface LiveLog {
  seq: number;
  t: number;
  source: LiveLogSource;
  level: LiveLogLevel;
  text: string;
}

export interface LiveState {
  comfy: { online: boolean; managed: boolean; pid: number | null; ws: boolean; starting: boolean; stopping: boolean; url: string };
  run: {
    active: boolean;
    cancelling: boolean;
    jobId: string | null;
    promptId: string | null;
    prompt: string;
    stage: string;
    stageLabel: string;
    stageDetail: string;
    stages: Record<string, LiveStageState>;
    node: string | null;
    nodeLabel: string;
    step: number;
    steps: number;
    iterPerSec: number | null;
    secPerIter: number | null;
    stepEtaSec: number | null;
    startedAt: number | null;
    finishedAt: number | null;
    queueRemaining: number;
    error: string | null;
  };
  ticker: string;
}

export interface LiveWorkflowSnapshot {
  seq: number;
  nodeCount: number;
  label: string;
  json: Record<string, unknown>;
}

const MAX_LOGS = 1500;

/** Subscribes to the GIF Story live stream (Server-Sent Events) and keeps logs / state / preview / workflow in React state. */
export function useGifStoryLive(apiBase: string) {
  const [connected, setConnected] = useState(false);
  const [state, setState] = useState<LiveState | null>(null);
  const [logs, setLogs] = useState<LiveLog[]>([]);
  const [preview, setPreview] = useState<string | null>(null);
  const [workflow, setWorkflow] = useState<LiveWorkflowSnapshot | null>(null);
  const bufferRef = useRef<LiveLog[]>([]);
  const flushRef = useRef<number | null>(null);

  const clearLogs = useCallback(() => {
    bufferRef.current = [];
    setLogs([]);
  }, []);

  useEffect(() => {
    const url = `${apiBase.replace(/\/$/, '')}/live/stream`;
    const source = new EventSource(url);

    // Batch log updates so a chatty ComfyUI start-up does not re-render once per line.
    const scheduleFlush = () => {
      if (flushRef.current !== null) return;
      flushRef.current = window.setTimeout(() => {
        flushRef.current = null;
        setLogs(bufferRef.current.slice());
      }, 100);
    };

    source.onopen = () => setConnected(true);
    source.onerror = () => setConnected(false);
    source.addEventListener('snapshot', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as {
        state: LiveState;
        logs: LiveLog[];
        preview: { src: string } | null;
        latestWorkflow?: LiveWorkflowSnapshot | null;
        workflow?: LiveWorkflowSnapshot | null;
      };
      setState(data.state);
      bufferRef.current = data.logs.slice(-MAX_LOGS);
      setLogs(bufferRef.current.slice());
      setPreview(data.preview?.src ?? null);
      setWorkflow(data.latestWorkflow ?? data.workflow ?? null);
      setConnected(true);
    });
    source.addEventListener('state', (ev) => setState(JSON.parse((ev as MessageEvent).data) as LiveState));
    source.addEventListener('log', (ev) => {
      bufferRef.current.push(JSON.parse((ev as MessageEvent).data) as LiveLog);
      if (bufferRef.current.length > MAX_LOGS) bufferRef.current.splice(0, bufferRef.current.length - MAX_LOGS);
      scheduleFlush();
    });
    source.addEventListener('preview', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as { src: string } | null;
      setPreview(data?.src ?? null);
    });
    source.addEventListener('workflow', (ev) => {
      const data = JSON.parse((ev as MessageEvent).data) as LiveWorkflowSnapshot | null;
      setWorkflow(data ?? null);
    });

    return () => {
      source.close();
      if (flushRef.current !== null) window.clearTimeout(flushRef.current);
      flushRef.current = null;
    };
  }, [apiBase]);

  return { connected, state, logs, preview, workflow, clearLogs };
}

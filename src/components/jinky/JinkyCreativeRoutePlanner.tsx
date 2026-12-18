import React, { useEffect, useRef, useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';
import { createJinkyImageStudioTaskPlan, MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS } from '../../../server/services/jinky-image-studio-task-plan.ts';
import JinkyAgentFlowCanvas from './JinkyAgentFlowCanvas';

function readClientDisplayTelemetry(): { width: number; height: number; devicePixelRatio: number } | undefined {
  if (typeof window === 'undefined' || !window.screen) return undefined;
  const profile = { width: window.screen.width, height: window.screen.height, devicePixelRatio: window.devicePixelRatio || 1 };
  return Number.isInteger(profile.width) && profile.width >= 320 && Number.isInteger(profile.height) && profile.height >= 240 && Number.isFinite(profile.devicePixelRatio) && profile.devicePixelRatio >= 0.5 && profile.devicePixelRatio <= 8 ? profile : undefined;
}

type PreparedTask = {
  approvalId: string;
  preview: {
    plan: { summary: string; nodes: Array<{ id: string; capabilityId: string; operation: string; purpose: string; dependsOn: string[]; outputFormats: string[]; inputs: Record<string, unknown> }> };
    executionOrder: string[];
    approvalsRequired: Array<{ nodeId: string; permission: string }>;
    warnings: string[];
    declaredPeakDemand: { estimatedVramMb: number | null; estimatedRamMb: number | null; exclusiveGpu: boolean; sequentialOnly: true };
  };
};

type GeneratedImage = { dataUrl: string; filename: string };
type RegisteredAsset = { assetId: string; version: number; name: string; sha256: string };
type TaskProgress = { stage: 'preflight' | 'running' | 'completed' | 'failed' | 'cancelled'; nodeId?: string; capabilityId?: string; message: string; completedNodeIds: string[]; totalNodes: number };
type TaskHistoryItem = { id: string; summary: string; status: 'running' | 'completed' | 'failed' | 'cancelled'; createdAt: string; completedNodeIds: string[]; totalNodes: number; events: Array<{ stage: string; message: string }> };

export const JinkyCreativeRoutePlanner: React.FC<{ initialBrief: string; projectId?: string; onAssetsChanged?: () => void | Promise<void>; onTaskEvent?: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ initialBrief, projectId, onAssetsChanged, onTaskEvent }) => {
  const [brief, setBrief] = useState(initialBrief);
  const [generationPrompts, setGenerationPrompts] = useState<string[]>([initialBrief]);
  const [routes, setRoutes] = useState<ReturnType<typeof planCreativeRequest> | null>(null);
  const [prepared, setPrepared] = useState<PreparedTask | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskMessage, setTaskMessage] = useState('');
  const [taskError, setTaskError] = useState('');
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [assets, setAssets] = useState<RegisteredAsset[]>([]);
  const [projectLinkBusyId, setProjectLinkBusyId] = useState('');
  const [projectLinkMessages, setProjectLinkMessages] = useState<Record<string, string>>({});
  const [projectLinkErrors, setProjectLinkErrors] = useState<Record<string, string>>({});
  const [taskProgress, setTaskProgress] = useState<TaskProgress[]>([]);
  const [canCancelTask, setCanCancelTask] = useState(false);
  const [taskJobId, setTaskJobId] = useState('');
  const [taskHistory, setTaskHistory] = useState<TaskHistoryItem[]>([]);
  const [capabilityCatalogue, setCapabilityCatalogue] = useState<Array<{ id: string; purpose: string; availability: string; permission: string; operations: string[]; dependencies: string[]; health: string }>>([]);
  const [catalogueError, setCatalogueError] = useState('');
  const [cuaStatus, setCuaStatus] = useState<Record<string, unknown> | null>(null);
  const [cuaAudit, setCuaAudit] = useState<Array<Record<string, unknown>>>([]);

  const taskAbortRef = useRef<AbortController | null>(null);
  const generalAbortRef = useRef<AbortController | null>(null);
  const [generalPrepared, setGeneralPrepared] = useState<PreparedTask | null>(null);
  const [generalDraftJson, setGeneralDraftJson] = useState('');
  const [generalBusy, setGeneralBusy] = useState(false);
  const [generalMessage, setGeneralMessage] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [generalProgress, setGeneralProgress] = useState<TaskProgress[]>([]);
  const [generalOutputs, setGeneralOutputs] = useState<Record<string, unknown> | null>(null);
  const [generalAssets, setGeneralAssets] = useState<RegisteredAsset[]>([]);


  const loadTaskHistory = async () => {
    try {
      const response = await fetch('/api/jinky/tasks/jobs?limit=10', { cache: 'no-store' });
      if (!response.ok) return;
      const payload = await response.json();
      setTaskHistory(Array.isArray(payload?.jobs) ? payload.jobs : []);
    } catch { /* task history remains available when the local service responds */ }
  };

  useEffect(() => { void loadTaskHistory(); }, []);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      fetch('/api/jinky/cua/status', { cache: 'no-store' }).then(response => response.ok ? response.json() : null),
      fetch('/api/jinky/cua/audit?limit=20', { cache: 'no-store' }).then(response => response.ok ? response.json() : null),
    ]).then(([status, audit]) => {
      if (cancelled) return;
      if (status?.status) setCuaStatus(status.status);
      if (Array.isArray(audit?.entries)) setCuaAudit(audit.entries);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    let cancelled = false;
    void fetch('/api/jinky/capabilities', { cache: 'no-store' })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || 'Capability catalogue is unavailable.');
        if (!cancelled) setCapabilityCatalogue(Array.isArray(payload?.capabilities) ? payload.capabilities : []);
      })
      .catch(error => { if (!cancelled) setCatalogueError(error instanceof Error ? error.message : 'Capability catalogue is unavailable.'); });
    return () => { cancelled = true; };
  }, []);



  const planWithJinky = async () => {
    setGeneralBusy(true); setGeneralError(''); setGeneralMessage('Jinky is analysing the brief and selecting registered executable capabilities…');
    setGeneralPrepared(null); setGeneralDraftJson(''); setGeneralOutputs(null); setGeneralAssets([]); setGeneralProgress([]);
    try {
      const response = await fetch('/api/jinky/tasks/plan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ request: brief, projectId, display: readClientDisplayTelemetry() }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.preview?.plan) throw new Error(payload?.error || payload?.errors?.join(' ') || 'Jinky could not create a valid task plan.');
      setGeneralDraftJson(JSON.stringify(payload.preview.plan, null, 2));
      setGeneralMessage('Jinky drafted a task graph. Edit the JSON if needed, then prepare it for a separate approval review. Nothing has started.');
    } catch (error) {
      setGeneralError(error instanceof Error ? error.message : 'Jinky task planning failed.');
      setGeneralMessage('');
    } finally { setGeneralBusy(false); }
  };


  const prepareGeneralPlan = async () => {
    setGeneralBusy(true); setGeneralError('');
    try {
      let plan: unknown;
      try { plan = JSON.parse(generalDraftJson); }
      catch { throw new Error('The edited task graph is not valid JSON.'); }
      const response = await fetch('/api/jinky/tasks/prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan, projectId, display: readClientDisplayTelemetry() }),
      });
      const payload = await response.json();
      if (!response.ok || typeof payload?.approvalId !== 'string' || !payload?.preview) throw new Error(payload?.error || payload?.errors?.join(' ') || 'The edited task graph did not pass validation.');
      setGeneralPrepared(payload);
      setGeneralMessage('Review the exact validated graph and approval requirements. No work has started.');
    } catch (error) { setGeneralError(error instanceof Error ? error.message : 'Task graph preparation failed.'); }
    finally { setGeneralBusy(false); }
  };

  const decideGeneralTask = async (approved: boolean) => {
    if (!generalPrepared) return;
    setGeneralBusy(true); setGeneralError(''); setGeneralProgress([]); setGeneralOutputs(null);
    let taskProgressSnapshot: TaskProgress[] = [];
    setGeneralMessage(approved ? 'Approval accepted. Checking engines and resources…' : 'Declining the task plan…');
    try {
      if (!approved) {
        const response = await fetch('/api/jinky/tasks/approve', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalId: generalPrepared.approvalId, approved: false }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || 'The plan could not be declined.');
        setGeneralPrepared(null); setGeneralDraftJson(''); setGeneralMessage('Declined. No task nodes were started.');
        return;
      }
      const controller = new AbortController();
      generalAbortRef.current = controller;
      const response = await fetch('/api/jinky/tasks/approve/stream', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: generalPrepared.approvalId, approved: true }),
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || 'The approved task could not be started.');
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completed: any = null;
      let taskJobId = '';
      let streamError: Error | null = null;
      const consume = (block: string) => {
        const lines = block.split(/\r?\n/);
        const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
        if (!event || !data) return;
        const payload = JSON.parse(data);
        if (event === 'job' && typeof payload.jobId === 'string') taskJobId = payload.jobId;
        else if (event === 'progress') { taskProgressSnapshot = [...taskProgressSnapshot.slice(-39), payload as TaskProgress]; setGeneralProgress(taskProgressSnapshot); }
        else if (event === 'complete') completed = payload;
        else if (event === 'error') streamError = new Error(payload.error || 'Task execution failed.');
      };
      try {
        while (true) {
          const chunk = await reader.read();
          buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || '';
          blocks.forEach(consume);
          if (streamError) throw streamError;
          if (chunk.done) break;
        }
        if (buffer.trim()) consume(buffer);
      } finally { reader.releaseLock(); }
      if (streamError) throw streamError;
      if (!completed?.result?.ok) throw new Error('Task stream ended without a successful completion record.');
      const outputs = (completed.result.outputs || {}) as Record<string, any>;
      const linkedAssets = Object.values(outputs).flatMap(output => {
        if (!output || typeof output !== 'object' || (output as any).projectLinked === true) return [];
        const candidates = [
          ...(Array.isArray(output.assets) ? output.assets : []),
          ...(output.asset && typeof output.asset === 'object' ? [output.asset] : []),
        ];
        return candidates.filter((asset: any) =>
          typeof asset?.assetId === 'string' && Number.isSafeInteger(asset?.version) &&
          typeof asset?.name === 'string' && typeof asset?.sha256 === 'string',
        ).map((asset: any) => ({ assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 }));
      });
      setGeneralOutputs(outputs);
      const uniqueAssets = linkedAssets.filter((asset, index) => linkedAssets.findIndex(item => item.assetId === asset.assetId && item.version === asset.version) === index);
      const projectLinkedAssets = Object.values(outputs).flatMap(output => output && typeof output === 'object' && (output as any).projectLinked === true && Array.isArray((output as any).assets) ? (output as any).assets : [])
        .filter((asset: any) => typeof asset?.assetId === 'string' && Number.isSafeInteger(asset?.version) && typeof asset?.sha256 === 'string');
      const sourceAssetReferences = Object.values(outputs).flatMap(output => output && typeof output === 'object' && Array.isArray((output as any).sourceAssetReferences) ? (output as any).sourceAssetReferences : [])
        .filter((asset: any) => typeof asset?.assetId === 'string' && Number.isSafeInteger(asset?.version));
      setGeneralAssets(uniqueAssets);
      try {
        await onTaskEvent?.('task.completed', {
          jobId: taskJobId || null, summary: generalPrepared.preview.plan.summary,
          completedNodeIds: completed.result.completedNodeIds || [],
          assetReferences: [...uniqueAssets, ...projectLinkedAssets].map((asset: any) => ({ assetId: asset.assetId, version: asset.version, sha256: asset.sha256 })),
          inputAssetReferences: sourceAssetReferences.map((asset: any) => ({ assetId: asset.assetId, version: asset.version })),
        });
      } catch { setGeneralError('Task completed, but its project history event could not be saved.'); }
      if (projectLinkedAssets.length) await onAssetsChanged?.();
      setGeneralPrepared(null); setGeneralDraftJson('');
      setGeneralMessage('Task graph completed. Outputs and exact asset references are shown below.');
      void loadTaskHistory();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Task execution failed.';
      try {
        await onTaskEvent?.('task.failed', {
          summary: generalPrepared.preview.plan.summary,
          message: message.slice(0, 400),
          completedNodeIds: taskProgressSnapshot.filter(item => item.stage === 'completed' && item.nodeId).map(item => item.nodeId),
          inputAssetReferences: generalPrepared.preview.plan.nodes.flatMap(node => node.inputAssets || []).map(asset => ({ assetId: asset.assetId, version: asset.version })),
          sourceNodeIds: generalPrepared.preview.plan.nodes.flatMap(node => Array.isArray(node.inputs?.sourceNodeIds) ? node.inputs.sourceNodeIds : []),
        });
      } catch { /* the execution error remains primary; the server task log is still retained */ }
      setGeneralPrepared(null);
      setGeneralError(message);
      setGeneralMessage('');
    } finally { generalAbortRef.current = null; setGeneralBusy(false); }
  };

  const prepareImageTask = async () => {
    setTaskBusy(true);
    setTaskError('');
    setTaskMessage('');
    setImages([]);
    setAssets([]);
    setTaskProgress([]);
    setTaskJobId('');
    setProjectLinkMessages({});
    setProjectLinkErrors({});
    try {
      const response = await fetch('/api/jinky/tasks/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: createJinkyImageStudioTaskPlan(generationPrompts),
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.approvalId || !payload?.preview) throw new Error(payload?.error || payload?.errors?.join(' ') || 'Unable to prepare the Image Studio task.');
      setPrepared(payload);
      setTaskMessage('Review the exact prompt and settings below. No image generation has started.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the Image Studio task.');
    } finally {
      setTaskBusy(false);
    }
  };

  const decideTask = async (approved: boolean) => {
    if (!prepared) return;
    setTaskBusy(true);
    setTaskError('');
    setTaskProgress([]);
    setTaskJobId('');
    setTaskMessage(approved ? 'Approval accepted. Checking resources and Image Studio health…' : 'Declining the task…');
    try {
      if (!approved) {
        const response = await fetch('/api/jinky/tasks/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ approvalId: prepared.approvalId, approved: false }),
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload?.error || 'The task could not be declined.');
        setTaskMessage('Declined. The one-use approval ticket has been consumed; no nodes were started.');
        setPrepared(null);
        return;
      }

      const controller = new AbortController();
      taskAbortRef.current = controller;
      setCanCancelTask(true);
      const response = await fetch('/api/jinky/tasks/approve/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved: true }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error || 'The task could not be completed.');
      }
      if (!response.body) throw new Error('The task progress stream is unavailable.');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completedPayload: any = null;
      let streamError: Error | null = null;
      const consumeBlock = (block: string) => {
        const lines = block.split(/\r?\n/);
        const event = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trim()).join('\n');
        if (!event || !data) return;
        const payload = JSON.parse(data);
        if (event === 'job') {
          if (typeof payload.jobId === 'string') setTaskJobId(payload.jobId);
        } else if (event === 'progress') {
          setTaskProgress(current => [...current.slice(-39), payload as TaskProgress]);
          setTaskMessage(payload.message || 'Task is running…');
        } else if (event === 'complete') {
          completedPayload = payload;
          if (typeof payload.jobId === 'string') setTaskJobId(payload.jobId);
        } else if (event === 'error') {
          streamError = new Error(payload.error || 'The task failed.');
        }
      };
      try {
        while (true) {
          const chunk = await reader.read();
          buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || '';
          for (const block of blocks) consumeBlock(block);
          if (streamError) throw streamError;
          if (chunk.done) break;
        }
        if (buffer.trim()) consumeBlock(buffer);
      } finally {
        reader.releaseLock();
      }
      if (streamError) throw streamError;
      const outputs = completedPayload?.result?.outputs;
      const generatedOutputs = outputs && typeof outputs === 'object'
        ? Object.values(outputs).filter((output: any) => Array.isArray(output?.images))
        : [];
      const generatedImages = generatedOutputs.flatMap((output: any) => output.images);
      const generatedAssets = generatedOutputs.flatMap((output: any) => Array.isArray(output.assets) ? output.assets : []);
      if (!completedPayload?.ok || generatedImages.length !== generationPrompts.length) {
        throw new Error('The task stream ended without all expected image results.');
      }
      setImages(generatedImages);
      setAssets(generatedAssets);
      setTaskMessage(`Image Studio completed ${generatedImages.length} sequential image step(s). Each PNG is registered as a versioned shared asset.`);
      setPrepared(null);
      await loadTaskHistory();
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      setTaskError(aborted ? 'Cancellation requested. The server has been notified to stop the active task.' : error instanceof Error ? error.message : 'The task could not be completed.');
      setPrepared(null);
      await loadTaskHistory();
    } finally {
      taskAbortRef.current = null;
      setCanCancelTask(false);
      setTaskBusy(false);
    }
  };

  const linkAssetToProject = async (asset: RegisteredAsset) => {
    if (!projectId) return;
    const key = `${asset.assetId}:${asset.version}`;
    setProjectLinkBusyId(key);
    setProjectLinkErrors(current => ({ ...current, [key]: '' }));
    setProjectLinkMessages(current => ({ ...current, [key]: '' }));
    try {
      const response = await fetch(`/api/jinky/projects/${encodeURIComponent(projectId)}/assets/reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: asset.assetId, version: asset.version }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'The asset could not be linked to this project.');
      try { await onAssetsChanged?.(); }
      catch { setProjectLinkErrors(current => ({ ...current, [key]: 'Asset linked successfully, but the project asset tray could not be refreshed.' })); }
      try { await onTaskEvent?.('asset.linked', { assetId: asset.assetId, version: asset.version, name: asset.name, sha256: asset.sha256 }); }
      catch { setProjectLinkErrors(current => ({ ...current, [key]: 'Asset linked successfully, but the project history event could not be saved.' })); }
      setProjectLinkMessages(current => ({ ...current, [key]: `Linked exact asset version v${asset.version} to the active project.` }));
    } catch (error) {
      setProjectLinkErrors(current => ({ ...current, [key]: error instanceof Error ? error.message : 'The asset could not be linked to this project.' }));
    } finally {
      setProjectLinkBusyId('');
    }
  };

  const hasImageStudio = Boolean(routes?.some(route => route.id === 'image-studio'));

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Creative route planner</summary>
    <section className="mt-2 rounded border border-slate-700 p-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-[10px] font-semibold text-slate-200">Registered capability catalogue</h4>
        <button type="button" onClick={() => {
          setCatalogueError('');
          void fetch('/api/jinky/capabilities?probe=1', { cache: 'no-store' })
            .then(async response => { const payload = await response.json(); if (!response.ok) throw new Error(payload?.error || 'Capability probe failed.'); setCapabilityCatalogue(Array.isArray(payload?.capabilities) ? payload.capabilities : []); })
            .catch(error => setCatalogueError(error instanceof Error ? error.message : 'Capability probe failed.'));
        }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300">Probe available engines</button>
      </div>
      <p className="mt-1 text-[10px] text-slate-400">One registry drives routing and execution. Probes are read-only; unknown means no authoritative live probe is registered.</p>
      {catalogueError && <p role="alert" className="mt-1 text-[10px] text-rose-300">{catalogueError}</p>}
      <ul className="mt-2 space-y-1">
        {capabilityCatalogue.map(item => <li key={item.id} className="rounded border border-slate-800 p-2 text-[10px]">
          <div className="flex flex-wrap items-center gap-2"><strong className="text-slate-200">{item.id}</strong><span className="text-slate-400">{item.availability}</span><span className="text-slate-500">permission: {item.permission}</span><span className={item.health === 'available' ? 'text-emerald-300' : item.health === 'unavailable' ? 'text-rose-300' : 'text-slate-500'}>health: {item.health}</span></div>
          <p className="mt-1 text-slate-300">{item.purpose}</p>
          <p className="mt-1 text-slate-500">Operations: {item.operations.join(', ')} · Dependencies: {item.dependencies.join(', ') || 'none declared'}</p>
        </li>)}
      </ul>
      {!capabilityCatalogue.length && !catalogueError && <p className="mt-2 text-[10px] text-slate-500">Loading registered capabilities…</p>}
    </section>

    <section className="mt-2 rounded border border-slate-700 p-2">
      <h4 className="text-[10px] font-semibold text-slate-200">Computer-use agent readiness</h4>
      <p className="mt-1 text-[10px] text-slate-400">CUA is the final-stage desktop fallback. It remains unavailable until all local native providers are installed, registered and pass their safety checks.</p>
      <div className="mt-2 flex flex-wrap gap-2 text-[10px]">
        {(['screenCapture','accessibility','vision','input'] as const).map(key => <span key={key} className={cuaStatus?.[key] === true ? 'text-emerald-300' : 'text-amber-300'}>{key}: {cuaStatus?.[key] === true ? 'ready' : 'not registered'}</span>)}
      </div>
      <p className="mt-1 text-[10px] text-slate-500">State: {String(cuaStatus?.execution || 'checking')}</p>
      {cuaAudit.length > 0 && <div className="mt-2"><p className="text-[10px] text-slate-400">Recent local CUA audit</p>{cuaAudit.slice(-5).map((entry, index) => <p key={String(entry.id || index)} className="mt-1 text-[9px] text-slate-500">{String(entry.timestamp || '')} · {String(entry.actionType || '')} · {String(entry.outcome || '')} · {String(entry.summary || '')}</p>)}</div>}
    </section>
    <p className="mt-2 text-[10px] text-slate-400">Suggest compatible studio capabilities for a mixed-media brief. Suggestions do not start engines or modify files. Availability describes implementation state, not live engine health.</p>
    <section className="mt-3 rounded border border-sky-900/50 p-2">
      <h4 className="text-xs font-semibold text-slate-100">Jinky multi-studio Agent Flow</h4>
      <p className="mt-1 text-[10px] text-slate-400">Ask Jinky to turn the brief into a dependency-aware task graph using only registered adapters. The exact plan is reviewed and approved before any studio starts.</p>
      <button type="button" disabled={generalBusy || !brief.trim() || Boolean(generalPrepared)} onClick={() => void planWithJinky()} className="mt-2 rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">{generalBusy ? 'Working…' : 'Plan with Jinky'}</button>
      {generalMessage && <p className="mt-2 text-[10px] text-slate-300">{generalMessage}</p>}
      {generalError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{generalError}</p>}
      {generalDraftJson && !generalPrepared && <div className="mt-2 rounded border border-slate-700 p-2">
        <label className="block text-[10px] text-slate-300">Editable task graph JSON
          <textarea value={generalDraftJson} onChange={event => setGeneralDraftJson(event.target.value)} disabled={generalBusy} rows={12} className="mt-1 w-full rounded bg-[#0B0F15] p-2 font-mono text-[9px] text-slate-200" spellCheck={false} />
        </label>
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={generalBusy || !generalDraftJson.trim()} onClick={() => void prepareGeneralPlan()} className="rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">Validate and prepare for approval</button>
          <button type="button" disabled={generalBusy} onClick={() => { setGeneralDraftJson(''); setGeneralMessage('Draft discarded.'); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300 disabled:opacity-40">Discard draft</button>
        </div>
      </div>}
      {generalPrepared && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[11px] font-semibold text-slate-100">{generalPrepared.preview.plan.summary}</p>
        <ol className="mt-2 space-y-2">
          {generalPrepared.preview.plan.nodes.map((node, index) => <li key={node.id} className="rounded border border-slate-800 p-2">
            <p className="text-[10px] font-semibold text-slate-200">{index + 1}. {node.purpose}</p>
            <p className="mt-1 text-[10px] text-sky-200">{node.capabilityId} · {node.operation} · {node.id}</p>
            <p className="mt-1 text-[10px] text-slate-400">Depends on: {node.dependsOn.length ? node.dependsOn.join(', ') : 'none'} · Outputs: {node.outputFormats.join(', ') || 'adapter-defined'}</p>
            <pre className="mt-1 max-h-28 overflow-auto whitespace-pre-wrap break-words text-[9px] text-slate-500">{JSON.stringify(node.inputs, null, 2)}</pre>
          </li>)}
        </ol>
        <p className="mt-2 text-[10px] text-amber-200">Approval required for: {generalPrepared.preview.approvalsRequired.map(item => item.nodeId + ' (' + item.permission + ')').join(', ') || 'none (read-only plan)'}.</p>
        <p className="mt-1 text-[10px] text-slate-400">Declared peak demand: RAM {generalPrepared.preview.declaredPeakDemand.estimatedRamMb ?? 'unknown'} MB · VRAM {generalPrepared.preview.declaredPeakDemand.estimatedVramMb ?? 'unknown'} MB · exclusive GPU {generalPrepared.preview.declaredPeakDemand.exclusiveGpu ? 'yes' : 'no'}. These are declared estimates, not live reservations.</p>
        {generalPrepared.preview.warnings.map((warning, index) => <p key={index} className="mt-1 text-[9px] text-slate-500">{warning}</p>)}
        <JinkyAgentFlowCanvas nodes={generalPrepared.preview.plan.nodes} executionOrder={generalPrepared.preview.executionOrder} progress={generalProgress} />
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={generalBusy} onClick={() => void decideGeneralTask(true)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Approve and run graph</button>
          <button type="button" disabled={generalBusy} onClick={() => void decideGeneralTask(false)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Decline</button>
        </div>
      </div>}
      {generalBusy && generalPrepared && <button type="button" onClick={() => generalAbortRef.current?.abort()} className="mt-2 rounded border border-rose-800 px-2 py-1 text-[10px] text-rose-200">Stop graph</button>}
      {generalProgress.length > 0 && <ol className="mt-2 space-y-1" aria-live="polite">{generalProgress.map((item, index) => <li key={index} className="text-[10px] text-slate-400"><span className="text-sky-300">{item.stage}</span> · {item.nodeId || ''} · {item.message}</li>)}</ol>}
      {generalAssets.length > 0 && <div className="mt-2 rounded border border-emerald-900/60 p-2">
        <h5 className="text-[10px] font-semibold text-emerald-200">Generated shared assets</h5>
        {generalAssets.map(asset => <div key={asset.assetId + '@' + asset.version} className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <span className="min-w-0 break-all text-slate-300">{asset.name} · v{asset.version} · SHA-256 {asset.sha256.slice(0, 16)}…</span>
          {projectId ? <button type="button" disabled={Boolean(projectLinkBusyId)} onClick={() => void linkAssetToProject(asset)} className="rounded border border-slate-600 px-2 py-1 text-slate-200 disabled:opacity-40">{projectLinkBusyId === asset.assetId + ':' + asset.version ? 'Linking…' : 'Link exact version to project'}</button> : <span className="text-slate-500">No active project</span>}
          {projectLinkMessages[asset.assetId + ':' + asset.version] && <span className="text-emerald-300">{projectLinkMessages[asset.assetId + ':' + asset.version]}</span>}
          {projectLinkErrors[asset.assetId + ':' + asset.version] && <span className="text-rose-300">{projectLinkErrors[asset.assetId + ':' + asset.version]}</span>}
        </div>)}
      </div>}
      {generalOutputs && <div className="mt-2 rounded border border-emerald-900/60 p-2"><h5 className="text-[10px] font-semibold text-emerald-200">Task outputs</h5>{Object.entries(generalOutputs).map(([nodeId, output]) => <div key={nodeId} className="mt-2"><p className="text-[10px] text-slate-200">{nodeId}</p><pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words text-[9px] text-slate-400">{JSON.stringify(output, (key, value) => key === 'dataUrl' ? '[image data omitted]' : value, 2).slice(0, 6000)}</pre></div>)}</div>}
    </section>

    <label className="mt-2 block text-[10px] text-slate-400">Creative brief
      <textarea value={brief} onChange={e => { setBrief(e.target.value); setGenerationPrompts([e.target.value]); setRoutes(null); setPrepared(null); setImages([]); setAssets([]); setTaskMessage(''); setTaskError(''); setProjectLinkMessages({}); setProjectLinkErrors({}); setTaskProgress([]); }} maxLength={6000} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
    </label>
    <button type="button" disabled={!brief.trim() || taskBusy} onClick={() => { setRoutes(planCreativeRequest(brief)); setPrepared(null); setImages([]); setTaskMessage(''); setTaskError(''); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Suggest routes</button>
    {routes && (routes.length ? <ul className="mt-2 space-y-1 text-[10px] text-slate-300">{routes.map(route => <li key={route.id} className="rounded border border-slate-700 p-2"><strong>{route.purpose}</strong> · {route.availability} · {route.resource}<p>{route.notes}</p></li>)}</ul> : <p className="mt-2 text-[10px] text-slate-400">No matching capability found. Refine the brief.</p>)}
    {routes && hasImageStudio && <section className="mt-3 rounded border border-sky-800/60 bg-sky-950/20 p-2">
      <h4 className="text-xs font-semibold text-slate-100">Approval-gated Image Studio generation</h4>
      <p className="mt-1 text-[10px] text-slate-300">Prepare a one-image task using the existing ComfyUI generation route. Defaults: 1024×1024, 25 steps, CFG 6.5. The adapter does not upload references, change models or purge VRAM. Generation starts only after you review and approve the exact plan.</p>
      <div className="mt-2 rounded border border-slate-700 p-2">
        <div className="flex items-center justify-between gap-2">
          <h5 className="text-[10px] font-semibold text-slate-200">Sequential image steps ({generationPrompts.length}/{MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS})</h5>
          <button type="button" disabled={taskBusy || generationPrompts.length >= MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS || Boolean(prepared)} onClick={() => setGenerationPrompts(current => [...current, ''])} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Add step</button>
        </div>
        <p className="mt-1 text-[10px] text-slate-400">Each step has its own prompt and generates one PNG. Steps run in order, one at a time, and the full graph is reviewed before approval.</p>
        {generationPrompts.map((prompt, index) => <div key={index} className="mt-2">
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor={`jinky-image-step-${index}`} className="text-[10px] text-slate-300">Step {index + 1} prompt</label>
            {generationPrompts.length > 1 && <button type="button" disabled={taskBusy || Boolean(prepared)} onClick={() => setGenerationPrompts(current => current.filter((_, itemIndex) => itemIndex !== index))} className="text-[10px] text-rose-300 disabled:opacity-40">Remove</button>}
          </div>
          <textarea id={`jinky-image-step-${index}`} value={prompt} maxLength={6000} disabled={taskBusy || Boolean(prepared)} onChange={event => setGenerationPrompts(current => current.map((value, itemIndex) => itemIndex === index ? event.target.value : value))} className="w-full rounded bg-[#0B0F15] p-2 text-[10px] text-slate-200 disabled:opacity-60" rows={2} />
        </div>)}
      </div>
      {!prepared && <button type="button" disabled={taskBusy || !brief.trim() || generationPrompts.some(prompt => !prompt.trim())} onClick={prepareImageTask} className="mt-2 rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare generation for approval'}</button>}
      {prepared && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] font-semibold text-slate-100">{prepared.preview.plan.summary}</p>
        <ol className="mt-2 space-y-2">{prepared.preview.plan.nodes.map((node, index) => <li key={node.id} className="rounded border border-slate-700/70 p-2">
          <p className="text-[10px] font-semibold text-slate-200">{index + 1}. {node.purpose}</p>
          <p className="mt-1 whitespace-pre-wrap break-words text-[10px] text-slate-300">{String(node.inputs.prompt || '')}</p>
          <p className="mt-1 text-[10px] text-slate-500">1024×1024 · 1 image · 25 steps · CFG 6.5 · {(node.dependsOn || []).length ? `after ${(node.dependsOn || []).join(', ')}` : 'first step'}</p>
        </li>)}</ol>
        <p className="mt-1 text-[10px] text-slate-400">All steps are sequential. VRAM purge remains off.</p>
        <p className="mt-1 text-[10px] text-amber-200">Requires explicit approval ({prepared.preview.approvalsRequired.map(item => item.permission).join(', ') || 'review'}). Estimated VRAM metadata: {prepared.preview.declaredPeakDemand.estimatedVramMb === null ? 'unknown' : prepared.preview.declaredPeakDemand.estimatedVramMb + ' MB'}; this is a declared estimate, not live telemetry.</p>
        {prepared.preview.warnings.map((warning, index) => <p key={index} className="mt-1 text-[10px] text-slate-400">{warning}</p>)}
        <JinkyAgentFlowCanvas nodes={prepared.preview.plan.nodes} executionOrder={prepared.preview.executionOrder} progress={taskProgress} />
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={taskBusy} onClick={() => decideTask(true)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Approve and generate</button>
          <button type="button" disabled={taskBusy} onClick={() => decideTask(false)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Decline</button>
        </div>
      </div>}
      {taskMessage && <p className="mt-2 text-[10px] text-slate-300">{taskMessage}</p>}
      {canCancelTask && <button type="button" onClick={() => taskAbortRef.current?.abort()} className="mt-2 rounded border border-rose-800 px-2 py-1 text-[10px] text-rose-200">Stop task</button>}
      {taskProgress.length > 0 && <section className="mt-3 rounded border border-slate-700 p-2" aria-live="polite"><h4 className="text-xs font-semibold text-slate-100">Live Agent Flow</h4><ol className="mt-2 space-y-1">{taskProgress.map((event, index) => <li key={index} className="flex gap-2 text-[10px] text-slate-300"><span className={event.stage === 'failed' ? 'text-rose-300' : event.stage === 'completed' ? 'text-emerald-300' : 'text-sky-300'}>{event.stage}</span><span className="min-w-0 break-words">{event.nodeId ? event.nodeId + ' · ' : ''}{event.message}<span className="ml-1 text-slate-500">({event.completedNodeIds.length}/{event.totalNodes})</span></span></li>)}</ol>{taskJobId && <p className="mt-2 break-all text-[10px] text-slate-500">Saved task record: {taskJobId}</p>}</section>}
      <section className="mt-3 rounded border border-slate-700 p-2"><div className="flex items-center justify-between"><h4 className="text-xs font-semibold text-slate-100">Recent task history</h4><button type="button" onClick={() => void loadTaskHistory()} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300">Refresh</button></div>{taskHistory.length ? <ul className="mt-2 space-y-1">{taskHistory.map(job => <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300"><span>{job.summary} · {job.completedNodeIds.length}/{job.totalNodes} nodes · {new Date(job.createdAt).toLocaleString()}</span><span className={job.status === 'completed' ? 'text-emerald-300' : job.status === 'failed' ? 'text-rose-300' : job.status === 'cancelled' ? 'text-amber-300' : 'text-sky-300'}>{job.status}</span></li>)}</ul> : <p className="mt-2 text-[10px] text-slate-500">No approved task history yet.</p>}</section>
      {taskError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{taskError}</p>}
      {assets.map(asset => {
        const key = `${asset.assetId}:${asset.version}`;
        return <div key={key} className="mt-2 rounded border border-emerald-900/60 p-2">
          <p className="break-all text-[10px] text-emerald-200">Saved in Creative Asset Registry: {asset.name} · v{asset.version} · {asset.assetId} · SHA-256 {asset.sha256}</p>
          {projectId
            ? <button type="button" disabled={Boolean(projectLinkBusyId)} onClick={() => linkAssetToProject(asset)} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">{projectLinkBusyId === key ? 'Linking…' : 'Link this exact version to active project'}</button>
            : <p className="mt-2 text-[10px] text-slate-400">No active project. The asset remains available in the shared registry.</p>}
          {projectLinkMessages[key] && <p className="mt-1 text-[10px] text-emerald-200">{projectLinkMessages[key]}</p>}
          {projectLinkErrors[key] && <p role="alert" className="mt-1 text-[10px] text-rose-300">{projectLinkErrors[key]}</p>}
        </div>;
      })}
      {images.map((image, index) => <figure key={image.filename + index} className="mt-3">
        <img src={image.dataUrl} alt="Generated Image Studio output" className="max-h-96 max-w-full rounded border border-slate-700 object-contain" />
        <figcaption className="mt-1 text-[10px] text-slate-400">{image.filename} · <a href={image.dataUrl} download={image.filename} className="text-sky-300 underline">Save PNG</a></figcaption>
      </figure>)}
    </section>}
  </details>;
};

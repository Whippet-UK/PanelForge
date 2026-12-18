# v1.6.183 — Code and configuration archive

Exact complete source snapshots for the Jinky Agent Flow graph canvas increment. Archive file is self-referential and is not embedded in itself.


## `src/components/jinky/JinkyAgentFlowCanvas.tsx`

`````text
import React, { useMemo, useRef, useState } from 'react';
import { layoutJinkyAgentFlow, type JinkyAgentFlowNode } from './jinkyAgentFlowLayout';

export interface JinkyAgentFlowProgress {
  stage: 'preflight' | 'running' | 'completed' | 'failed' | 'cancelled';
  nodeId?: string;
  message: string;
  completedNodeIds: string[];
  totalNodes: number;
}

interface Props {
  nodes: JinkyAgentFlowNode[];
  executionOrder: string[];
  progress: JinkyAgentFlowProgress[];
}

type NodeState = 'pending' | 'running' | 'completed' | 'failed';

export function JinkyAgentFlowCanvas({ nodes, executionOrder, progress }: Props) {
  const layout = useMemo(() => layoutJinkyAgentFlow(nodes, executionOrder), [nodes, executionOrder]);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);

  const stateFor = (id: string): NodeState => {
    if (progress.some(event => event.completedNodeIds.includes(id))) return 'completed';
    const latest = [...progress].reverse().find(event => event.nodeId === id);
    if (latest?.stage === 'failed' || latest?.stage === 'cancelled') return 'failed';
    if (latest?.stage === 'running') return 'running';
    return 'pending';
  };
  const colors: Record<NodeState, { fill: string; stroke: string; label: string }> = {
    pending: { fill: '#172033', stroke: '#64748b', label: 'Pending' },
    running: { fill: '#102b45', stroke: '#38bdf8', label: 'Running' },
    completed: { fill: '#123226', stroke: '#34d399', label: 'Completed' },
    failed: { fill: '#3a1d27', stroke: '#fb7185', label: 'Failed' },
  };
  const latestMessage = progress[progress.length - 1]?.message || 'Awaiting approval and execution.';
  const onPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.target !== event.currentTarget) return;
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, originX: offset.x, originY: offset.y };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    setOffset({ x: active.originX + event.clientX - active.startX, y: active.originY + event.clientY - active.startY });
  };
  const onPointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };
  const zoom = (direction: number) => setScale(current => Math.max(0.5, Math.min(2, Number((current + direction).toFixed(2)))));

  return <section className="mt-3 rounded border border-slate-700 bg-slate-950/60 p-2">
    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
      <div><h4 className="text-xs font-semibold text-slate-100">Agent Flow graph</h4><p className="text-[10px] text-slate-500">{nodes.length} task node{nodes.length === 1 ? '' : 's'} · dependency order · {Math.round(scale * 100)}%</p></div>
      <div className="flex gap-1">
        <button type="button" onClick={() => zoom(0.1)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300" aria-label="Zoom in">+</button>
        <button type="button" onClick={() => zoom(-0.1)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300" aria-label="Zoom out">−</button>
        <button type="button" onClick={() => { setScale(1); setOffset({ x: 0, y: 0 }); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300">Reset</button>
      </div>
    </div>
    <div className="overflow-hidden rounded border border-slate-800 bg-slate-950">
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} width="100%" height="260" role="img" aria-label="Dependency graph of the approved Jinky task plan" style={{ touchAction: 'none', cursor: 'grab' }} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
        <defs><marker id="jinky-flow-arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L6,3 z" fill="#64748b" /></marker></defs>
        <g transform={`translate(${offset.x} ${offset.y}) scale(${scale})`}>
          {layout.edges.map((edge, index) => {
            const from = layout.nodes.find(node => node.id === edge.from);
            const to = layout.nodes.find(node => node.id === edge.to);
            if (!from || !to) return null;
            const x1 = from.x + 184, y1 = from.y + 42, x2 = to.x, y2 = to.y + 42;
            const middle = (x1 + x2) / 2;
            return <path key={index} d={`M ${x1} ${y1} C ${middle} ${y1}, ${middle} ${y2}, ${x2} ${y2}`} fill="none" stroke="#64748b" strokeWidth="2" markerEnd="url(#jinky-flow-arrow)" />;
          })}
          {layout.nodes.map(position => {
            const node = nodes.find(item => item.id === position.id)!;
            const state = stateFor(node.id);
            const color = colors[state];
            return <g key={node.id} transform={`translate(${position.x} ${position.y})`}>
              <rect width="184" height="84" rx="9" fill={color.fill} stroke={color.stroke} strokeWidth="2" />
              <text x="12" y="19" fill="#f8fafc" fontSize="11" fontWeight="600">{node.id.slice(0, 24)}</text>
              <text x="12" y="37" fill="#cbd5e1" fontSize="9">{(node.capabilityId + ' · ' + node.operation).slice(0, 32)}</text>
              <text x="12" y="54" fill="#94a3b8" fontSize="8">{node.purpose.slice(0, 34)}</text>
              <text x="12" y="73" fill={color.stroke} fontSize="9" fontWeight="600">{color.label}</text>
            </g>;
          })}
        </g>
      </svg>
    </div>
    <p className="mt-2 text-[10px] text-slate-400" aria-live="polite">{latestMessage}</p>
    <p className="mt-1 text-[9px] text-slate-600">Drag the graph background to pan. Node state reflects actual server progress events.</p>
  </section>;
}

export default JinkyAgentFlowCanvas;

`````

## `src/components/jinky/jinkyAgentFlowLayout.ts`

`````text
export interface JinkyAgentFlowNode {
  id: string;
  capabilityId: string;
  operation: string;
  purpose: string;
  dependsOn?: string[];
}

export interface JinkyAgentFlowPosition {
  id: string;
  x: number;
  y: number;
  layer: number;
  row: number;
}

export interface JinkyAgentFlowLayout {
  width: number;
  height: number;
  nodes: JinkyAgentFlowPosition[];
  edges: Array<{ from: string; to: string }>;
}

/** Deterministic left-to-right DAG layout using the validated execution order. */
export function layoutJinkyAgentFlow(
  nodes: JinkyAgentFlowNode[],
  executionOrder: string[],
): JinkyAgentFlowLayout {
  const byId = new Map(nodes.map(node => [node.id, node]));
  const orderedIds = [...executionOrder.filter(id => byId.has(id))];
  for (const node of nodes) if (!orderedIds.includes(node.id)) orderedIds.push(node.id);

  const layers = new Map<string, number>();
  const rowCounts = new Map<number, number>();
  const positions: JinkyAgentFlowPosition[] = [];

  for (const id of orderedIds) {
    const node = byId.get(id)!;
    const layer = Math.max(0, ...(node.dependsOn ?? []).filter(dep => byId.has(dep)).map(dep => (layers.get(dep) ?? 0) + 1));
    const row = rowCounts.get(layer) ?? 0;
    rowCounts.set(layer, row + 1);
    layers.set(id, layer);
    positions.push({ id, x: 48 + layer * 252, y: 40 + row * 132, layer, row });
  }

  const known = new Set(byId.keys());
  const edges = nodes.flatMap(node => (node.dependsOn ?? [])
    .filter(dep => known.has(dep))
    .map(dep => ({ from: dep, to: node.id })));
  const maxLayer = Math.max(0, ...positions.map(node => node.layer));
  const maxRows = Math.max(1, ...rowCounts.values());
  return {
    width: 48 + (maxLayer + 1) * 252 + 48,
    height: 40 + maxRows * 132 + 40,
    nodes: positions,
    edges,
  };
}

`````

## `src/components/jinky/JinkyCreativeRoutePlanner.tsx`

`````text
import React, { useEffect, useRef, useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';
import JinkyAgentFlowCanvas from './JinkyAgentFlowCanvas';

type PreparedTask = {
  approvalId: string;
  preview: {
    plan: { summary: string; nodes: Array<{ id: string; capabilityId: string; operation: string; purpose: string; dependsOn?: string[]; inputs: Record<string, unknown> }> };
    executionOrder: string[];
    approvalsRequired: Array<{ nodeId: string; permission: string }>;
    warnings: string[];
    declaredPeakDemand: { estimatedVramMb: number | null; estimatedRamMb: number | null; exclusiveGpu: boolean };
  };
};

type GeneratedImage = { dataUrl: string; filename: string };
type RegisteredAsset = { assetId: string; version: number; name: string; sha256: string };
type TaskProgress = { stage: 'preflight' | 'running' | 'completed' | 'failed' | 'cancelled'; nodeId?: string; capabilityId?: string; message: string; completedNodeIds: string[]; totalNodes: number };
type TaskHistoryItem = { id: string; summary: string; status: 'running' | 'completed' | 'failed' | 'cancelled'; createdAt: string; completedNodeIds: string[]; totalNodes: number; events: Array<{ stage: string; message: string }> };

export const JinkyCreativeRoutePlanner: React.FC<{ initialBrief: string; projectId?: string }> = ({ initialBrief, projectId }) => {
  const [brief, setBrief] = useState(initialBrief);
  const [routes, setRoutes] = useState<ReturnType<typeof planCreativeRequest> | null>(null);
  const [prepared, setPrepared] = useState<PreparedTask | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskMessage, setTaskMessage] = useState('');
  const [taskError, setTaskError] = useState('');
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [assets, setAssets] = useState<RegisteredAsset[]>([]);
  const [projectLinkBusy, setProjectLinkBusy] = useState(false);
  const [projectLinkMessage, setProjectLinkMessage] = useState('');
  const [projectLinkError, setProjectLinkError] = useState('');
  const [taskProgress, setTaskProgress] = useState<TaskProgress[]>([]);
  const [canCancelTask, setCanCancelTask] = useState(false);
  const [taskJobId, setTaskJobId] = useState('');
  const [taskHistory, setTaskHistory] = useState<TaskHistoryItem[]>([]);
  const taskAbortRef = useRef<AbortController | null>(null);

  const loadTaskHistory = async () => {
    try {
      const response = await fetch('/api/jinky/tasks/jobs?limit=10', { cache: 'no-store' });
      if (!response.ok) return;
      const payload = await response.json();
      setTaskHistory(Array.isArray(payload?.jobs) ? payload.jobs : []);
    } catch { /* task history remains available when the local service responds */ }
  };

  useEffect(() => { void loadTaskHistory(); }, []);

  const prepareImageTask = async () => {
    setTaskBusy(true);
    setTaskError('');
    setTaskMessage('');
    setImages([]);
    setAssets([]);
    setTaskProgress([]);
    setTaskJobId('');
    setProjectLinkMessage('');
    setProjectLinkError('');
    try {
      const response = await fetch('/api/jinky/tasks/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan: {
            schemaVersion: 1,
            summary: 'Generate one image in the existing Image Studio pipeline.',
            nodes: [{
              id: 'image-generation',
              capabilityId: 'image-studio',
              operation: 'generate',
              purpose: 'Generate one PNG from the reviewed prompt.',
              dependsOn: [],
              inputAssets: [],
              outputFormats: ['png'],
              inputs: { prompt: brief.trim(), width: 1024, height: 1024, steps: 25, cfg: 6.5 },
            }],
          },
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
      const output = completedPayload?.result?.outputs?.['image-generation'];
      if (!completedPayload?.ok || !Array.isArray(output?.images)) throw new Error('The task stream ended without a usable image result.');
      setImages(output.images);
      setAssets(Array.isArray(output.assets) ? output.assets : []);
      setTaskMessage('Image Studio generation completed. The PNG is registered as a versioned shared asset.');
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
    setProjectLinkBusy(true);
    setProjectLinkError('');
    setProjectLinkMessage('');
    try {
      const response = await fetch(`/api/jinky/projects/${encodeURIComponent(projectId)}/assets/reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: asset.assetId, version: asset.version }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'The asset could not be linked to this project.');
      setProjectLinkMessage(`Linked exact asset version v${asset.version} to the active project.`);
    } catch (error) {
      setProjectLinkError(error instanceof Error ? error.message : 'The asset could not be linked to this project.');
    } finally {
      setProjectLinkBusy(false);
    }
  };

  const hasImageStudio = Boolean(routes?.some(route => route.id === 'image-studio'));

  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Creative route planner</summary>
    <p className="mt-2 text-[10px] text-slate-400">Suggest compatible studio capabilities for a mixed-media brief. Suggestions do not start engines or modify files. Availability describes implementation state, not live engine health.</p>
    <label className="mt-2 block text-[10px] text-slate-400">Creative brief
      <textarea value={brief} onChange={e => { setBrief(e.target.value); setRoutes(null); setPrepared(null); setImages([]); setAssets([]); setTaskMessage(''); setTaskError(''); setProjectLinkMessage(''); setProjectLinkError(''); setTaskProgress([]); }} maxLength={6000} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
    </label>
    <button type="button" disabled={!brief.trim() || taskBusy} onClick={() => { setRoutes(planCreativeRequest(brief)); setPrepared(null); setImages([]); setTaskMessage(''); setTaskError(''); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Suggest routes</button>
    {routes && (routes.length ? <ul className="mt-2 space-y-1 text-[10px] text-slate-300">{routes.map(route => <li key={route.id} className="rounded border border-slate-700 p-2"><strong>{route.purpose}</strong> · {route.availability} · {route.resource}<p>{route.notes}</p></li>)}</ul> : <p className="mt-2 text-[10px] text-slate-400">No matching capability found. Refine the brief.</p>)}
    {routes && hasImageStudio && <section className="mt-3 rounded border border-sky-800/60 bg-sky-950/20 p-2">
      <h4 className="text-xs font-semibold text-slate-100">Approval-gated Image Studio generation</h4>
      <p className="mt-1 text-[10px] text-slate-300">Prepare a one-image task using the existing ComfyUI generation route. Defaults: 1024×1024, 25 steps, CFG 6.5. The adapter does not upload references, change models or purge VRAM. Generation starts only after you review and approve the exact plan.</p>
      {!prepared && <button type="button" disabled={taskBusy || !brief.trim()} onClick={prepareImageTask} className="mt-2 rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare generation for approval'}</button>}
      {prepared && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] font-semibold text-slate-100">{prepared.preview.plan.summary}</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-[10px] text-slate-300">{String(prepared.preview.plan.nodes[0]?.inputs.prompt || '')}</p>
        <p className="mt-1 text-[10px] text-slate-400">1024×1024 · 1 image · 25 steps · CFG 6.5 · VRAM purge off</p>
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
      {assets.map(asset => <div key={asset.assetId + ':' + asset.version} className="mt-2 rounded border border-emerald-900/60 p-2">
        <p className="break-all text-[10px] text-emerald-200">Saved in Creative Asset Registry: {asset.name} · v{asset.version} · {asset.assetId} · SHA-256 {asset.sha256}</p>
        {projectId
          ? <button type="button" disabled={projectLinkBusy} onClick={() => linkAssetToProject(asset)} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">{projectLinkBusy ? 'Linking…' : 'Link this exact version to active project'}</button>
          : <p className="mt-2 text-[10px] text-slate-400">No active project. The asset remains available in the shared registry.</p>}
        {projectLinkMessage && <p className="mt-1 text-[10px] text-emerald-200">{projectLinkMessage}</p>}
        {projectLinkError && <p role="alert" className="mt-1 text-[10px] text-rose-300">{projectLinkError}</p>}
      </div>)}
      {images.map((image, index) => <figure key={image.filename + index} className="mt-3">
        <img src={image.dataUrl} alt="Generated Image Studio output" className="max-h-96 max-w-full rounded border border-slate-700 object-contain" />
        <figcaption className="mt-1 text-[10px] text-slate-400">{image.filename} · <a href={image.dataUrl} download={image.filename} className="text-sky-300 underline">Save PNG</a></figcaption>
      </figure>)}
    </section>}
  </details>;
};

`````

## `tests/jinky-agent-flow-layout.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutJinkyAgentFlow } from '../src/components/jinky/jinkyAgentFlowLayout.ts';

test('lays out dependencies left-to-right and siblings in stable rows', () => {
  const layout = layoutJinkyAgentFlow([
    { id: 'prepare', capabilityId: 'project', operation: 'read', purpose: 'Read references.' },
    { id: 'image', capabilityId: 'image-studio', operation: 'generate', purpose: 'Generate image.', dependsOn: ['prepare'] },
    { id: 'caption', capabilityId: 'text', operation: 'write', purpose: 'Write caption.', dependsOn: ['prepare'] },
    { id: 'publish', capabilityId: 'project', operation: 'link', purpose: 'Link outputs.', dependsOn: ['image', 'caption'] },
  ], ['prepare', 'image', 'caption', 'publish']);

  const position = (id: string) => layout.nodes.find(node => node.id === id)!;
  assert.ok(position('image').x > position('prepare').x);
  assert.ok(position('caption').x > position('prepare').x);
  assert.notEqual(position('image').y, position('caption').y);
  assert.ok(position('publish').x > position('image').x);
  assert.deepEqual(layout.edges, [
    { from: 'prepare', to: 'image' },
    { from: 'prepare', to: 'caption' },
    { from: 'image', to: 'publish' },
    { from: 'caption', to: 'publish' },
  ]);
});

test('handles an empty graph and ignores unknown dependency edges', () => {
  const empty = layoutJinkyAgentFlow([], []);
  assert.equal(empty.nodes.length, 0);
  assert.equal(empty.edges.length, 0);
  const partial = layoutJinkyAgentFlow([
    { id: 'node', capabilityId: 'text', operation: 'write', purpose: 'Write.', dependsOn: ['missing'] },
  ], ['node']);
  assert.equal(partial.edges.length, 0);
  assert.equal(partial.nodes[0].layer, 0);
});

`````

## `package.json`

`````text
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit",
    "test:audiodeck": "tsx --test tests/unified-audio-deck-api.test.ts",
    "test:jinky-projects": "tsx --test tests/jinky-project-services.test.ts",
    "test:jinky-website-reference": "tsx --test tests/jinky-website-reference.test.ts",
    "test:jinky-github-research": "tsx --test tests/jinky-github-research.test.ts",
    "test:jinky-website-builder": "tsx --test tests/jinky-website-builder.test.ts",
    "test:jinky-tool-runner": "tsx --test tests/jinky-tool-runner.test.ts",
    "test:jinky-project-tool-services": "tsx --test tests/jinky-project-tool-services.test.ts",
    "test:jinky-patch-approval": "tsx --test tests/jinky-patch-approval.test.ts",
    "test:jinky-game-starter": "tsx --test tests/jinky-game-starter.test.ts",
    "test:jinky-workspace-tools": "tsx --test tests/jinky-workspace-tools.test.ts",
    "test:jinky-creative-capabilities": "tsx --test tests/jinky-creative-capabilities.test.ts tests/jinky-capability-registry.test.ts tests/jinky-hardware-profile.test.ts",
    "test:jinky-website-assets": "tsx --test tests/jinky-website-assets.test.ts",
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts tests/jinky-task-orchestrator.test.ts",
    "test:jinky-studio-adapters": "tsx --test tests/jinky-studio-adapters.test.ts",
    "test:jinky-task-execution": "tsx --test tests/jinky-task-execution.test.ts",
    "test:jinky-resource-scheduler": "tsx --test tests/jinky-resource-scheduler.test.ts",
    "test:jinky-task-job-store": "tsx --test tests/jinky-task-job-store.test.ts",
    "test:jinky-agent-flow-layout": "tsx --test tests/jinky-agent-flow-layout.test.ts",
    "test:jinky-task-approval": "tsx --test tests/jinky-task-approval.test.ts",
    "test:jinky-image-studio-task-adapter": "tsx --test tests/jinky-image-studio-task-adapter.test.ts",
    "test:jinky-task-services": "tsx --test tests/jinky-task-services.test.ts",
    "test:creative-asset-buffer": "tsx --test tests/creative-asset-buffer.test.ts"
  },
  "dependencies": {
    "@google/genai": "^3.8.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "playwright-core": "^1.66.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.28.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  },
  "license": "MIT"
}

`````

## `.github/workflows/panelforge-validation.yml`

`````text
name: PanelForge validation

on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  validate:
    concurrency:
      group: panelforge-validation-${{ github.ref }}-${{ matrix.os }}
      cancel-in-progress: true
    name: TypeScript, AudioDeck API and production build (${{ matrix.os }})
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
    runs-on: ${{ matrix.os }}
    timeout-minutes: 25
    steps:
      - name: Check out source
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install locked dependencies
        run: npm ci
      - name: Install FFmpeg (Ubuntu)
        if: runner.os == 'Linux'
        run: sudo apt-get update && sudo apt-get install -y ffmpeg
      - name: Install FFmpeg (Windows)
        if: runner.os == 'Windows'
        shell: pwsh
        run: |
          choco install ffmpeg --no-progress -y
          $ffmpeg = Get-ChildItem "$env:ProgramData\chocolatey\lib\ffmpeg" -Filter ffmpeg.exe -Recurse | Select-Object -First 1
          if (-not $ffmpeg) { throw "FFmpeg executable was not found after installation." }
          $ffmpeg.DirectoryName | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8
      - name: TypeScript validation
        run: npm run lint
      - name: AudioDeck API and bundle tests
        run: npm run test:audiodeck
      - name: Jinky project, history and checkpoint tests
        run: npm run test:jinky-projects
      - name: Jinky website reference routing tests
        run: npm run test:jinky-website-reference
      - name: Jinky GitHub repository research tests
        run: npm run test:jinky-github-research
      - name: Jinky website builder tests
        run: npm run test:jinky-website-builder
      - name: Jinky website asset planning tests
        run: npm run test:jinky-website-assets
      - name: Test creative capability routing
        run: npm run test:jinky-creative-capabilities
      - name: Test workspace paths
        run: npm run test:jinky-workspace-tools
      - name: Test platformer starter
        run: npm run test:jinky-game-starter
      - name: Test project tool allowlist
        run: npm run test:jinky-tool-runner
      - name: Test project tool API integration
        run: npm run test:jinky-project-tool-services
      - name: Test patch approval tickets
        run: npm run test:jinky-patch-approval
      - name: Test structured project tool planning
        run: npm run test:jinky-tool-planner
      - name: Test approval-gated task execution
        run: npm run test:jinky-task-execution
      - name: Test measured task resource preflight
        run: npm run test:jinky-resource-scheduler
      - name: Test server-side task approval tickets
        run: npm run test:jinky-task-approval
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Test approval-gated Image Studio task adapter
        run: npm run test:jinky-image-studio-task-adapter
      - name: Test local Jinky task approval API
        run: npm run test:jinky-task-services
      - name: Test persistent Jinky task history
        run: npm run test:jinky-task-job-store
      - name: Test Jinky Agent Flow graph layout
        run: npm run test:jinky-agent-flow-layout
      - name: Test generated Creative Asset registration
        run: npm run test:creative-asset-buffer
      - name: Production build
        run: npm run build

`````

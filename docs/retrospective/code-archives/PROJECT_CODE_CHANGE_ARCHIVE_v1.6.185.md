# v1.6.185 — Code and configuration archive

Exact complete repository snapshots at the v1.6.185 delivery branch. Archive files are self-referential records and are not embedded in themselves.


## `server/services/jinky-image-studio-task-plan.ts`

`````text
export const MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS = 4;

export interface JinkyImageStudioTaskPlan {
  schemaVersion: 1;
  summary: string;
  nodes: Array<{
    id: string;
    capabilityId: 'image-studio';
    operation: 'generate';
    purpose: string;
    dependsOn: string[];
    inputAssets: [];
    outputFormats: ['png'];
    inputs: { prompt: string; width: number; height: number; steps: number; cfg: number };
  }>;
}

/**
 * Build a bounded, user-authored sequential Image Studio graph.
 * This only creates inert plan data; the normal server validation and one-use
 * approval gateway remain authoritative before any engine call.
 */
export function createJinkyImageStudioTaskPlan(prompts: readonly string[]): JinkyImageStudioTaskPlan {
  if (!Array.isArray(prompts) || prompts.length < 1 || prompts.length > MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS) {
    throw new Error(`Choose between 1 and ${MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS} image steps.`);
  }
  const cleanPrompts = prompts.map((prompt, index) => {
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) {
      throw new Error(`Image step ${index + 1} needs a prompt of 1–6000 characters.`);
    }
    return prompt.trim();
  });
  const nodes = cleanPrompts.map((prompt, index) => ({
    id: index === 0 ? 'image-generation' : `image-generation-${index + 1}`,
    capabilityId: 'image-studio' as const,
    operation: 'generate' as const,
    purpose: `Generate image step ${index + 1} from its reviewed prompt.`,
    dependsOn: index === 0 ? [] : [index === 1 ? 'image-generation' : `image-generation-${index}`],
    inputAssets: [] as [],
    outputFormats: ['png'] as ['png'],
    inputs: { prompt, width: 1024, height: 1024, steps: 25, cfg: 6.5 },
  }));
  return {
    schemaVersion: 1,
    summary: `Generate ${nodes.length} image ${nodes.length === 1 ? 'step' : 'steps'} sequentially using the existing Image Studio pipeline.`,
    nodes,
  };
}

`````


## `tests/jinky-image-studio-task-plan.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJinkyImageStudioTaskPlan,
  MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS,
} from '../server/services/jinky-image-studio-task-plan.ts';

test('builds a single Image Studio node with the established safe defaults', () => {
  const plan = createJinkyImageStudioTaskPlan(['  a lighthouse at dusk  ']);
  assert.equal(plan.nodes.length, 1);
  assert.equal(plan.summary, 'Generate 1 image step sequentially using the existing Image Studio pipeline.');
  assert.equal(plan.nodes[0].id, 'image-generation');
  assert.deepEqual(plan.nodes[0].dependsOn, []);
  assert.equal(plan.nodes[0].inputs.prompt, 'a lighthouse at dusk');
  assert.deepEqual(plan.nodes[0].inputs, {
    prompt: 'a lighthouse at dusk', width: 1024, height: 1024, steps: 25, cfg: 6.5,
  });
});

test('builds a dependency-ordered graph for multiple separately authored prompts', () => {
  const plan = createJinkyImageStudioTaskPlan(['first scene', 'second scene', 'third scene']);
  assert.deepEqual(plan.nodes.map(node => node.id), [
    'image-generation', 'image-generation-2', 'image-generation-3',
  ]);
  assert.deepEqual(plan.nodes.map(node => node.dependsOn), [
    [], ['image-generation'], ['image-generation-2'],
  ]);
  assert.deepEqual(plan.nodes.map(node => node.inputs.prompt), [
    'first scene', 'second scene', 'third scene',
  ]);
  assert.match(plan.summary, /3 image steps sequentially/);
});

test('rejects empty, oversized, blank and overlong prompt lists', () => {
  assert.throws(() => createJinkyImageStudioTaskPlan([]), /between 1 and 4/);
  assert.throws(() => createJinkyImageStudioTaskPlan(Array(MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS + 1).fill('prompt')), /between 1 and 4/);
  assert.throws(() => createJinkyImageStudioTaskPlan(['   ']), /Image step 1/);
  assert.throws(() => createJinkyImageStudioTaskPlan(['x'.repeat(6001)]), /Image step 1/);
});

`````


## `src/components/jinky/JinkyCreativeRoutePlanner.tsx`

`````text
import React, { useEffect, useRef, useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';
import { createJinkyImageStudioTaskPlan, MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS } from '../../../server/services/jinky-image-studio-task-plan.ts';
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
    <p className="mt-2 text-[10px] text-slate-400">Suggest compatible studio capabilities for a mixed-media brief. Suggestions do not start engines or modify files. Availability describes implementation state, not live engine health.</p>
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

`````


## `server/services/jinky-task-services.ts`

`````text
import type { Express, Request, Response } from 'express';
import { validateJinkyTaskPlan } from './jinky-task-orchestrator.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError } from './jinky-task-execution.ts';
import { consumeJinkyTaskApproval, prepareJinkyTaskApproval } from './jinky-task-approval-services.ts';
import { appendJinkyTaskJobProgress, createJinkyTaskJob, finishJinkyTaskJob, getJinkyTaskJob, listJinkyTaskJobs } from './jinky-task-job-store.ts';

export interface JinkyTaskServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  appendDebugLog?: (subsystem: 'Jinky / Project tools', severity: 'info' | 'error', message: string, detail?: string) => unknown;
}

/** Local-only task preview and explicit one-use execution approval gateway. */
export function registerJinkyTaskServices(app: Express, deps: JinkyTaskServicesDeps): void {
  app.get('/api/jinky/tasks/jobs', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const limit = Number(req.query.limit);
    return res.json({ jobs: await listJinkyTaskJobs(Number.isFinite(limit) && limit > 0 ? limit : 30) });
  });

  app.get('/api/jinky/tasks/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const job = await getJinkyTaskJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Task history record was not found.' });
    return res.json({ job });
  });

  app.post('/api/jinky/tasks/prepare', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task planning is available only on this PC.' });
    const preview = validateJinkyTaskPlan(req.body?.plan);
    if (!preview.ok) return res.status(400).json({ ok: false, errors: preview.errors });
    try {
      const ticket = prepareJinkyTaskApproval(preview);
      return res.status(201).json({ ...ticket, preview });
    } catch (error) {
      return res.status(429).json({ error: error instanceof Error ? error.message : 'Unable to prepare task approval.' });
    }
  });

  const approve = async (req: Request, res: Response, stream: boolean) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task execution is available only on this PC.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A task approval identifier and explicit approval decision are required.' });
    }
    const approval = consumeJinkyTaskApproval(req.body.approvalId, req.body.approved);
    if (approval.status === 'invalid') return res.status(404).json({ error: 'Task approval is missing, expired or already used.' });
    if (approval.status === 'rejected') return res.json({ ok: false, approved: false, message: 'Task execution was declined; no nodes were started.' });

    let job;
    try {
      job = await createJinkyTaskJob({
        summary: approval.preview.plan.summary,
        capabilityIds: approval.preview.plan.nodes.map(node => node.capabilityId),
        nodeIds: approval.preview.executionOrder,
      });
    } catch (error) {
      deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to create the local task history record.', error instanceof Error ? error.message : 'task-history-error');
      return res.status(503).json({ error: 'Task history storage is unavailable; no task nodes were started.', code: 'task-history-unavailable' });
    }

    if (stream) {
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
    }

    const sendEvent = (event: string, data: unknown) => {
      if (!stream || res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    sendEvent('job', { jobId: job.id, status: job.status, createdAt: job.createdAt });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const result = await executeJinkyTaskPlan(approval.preview, {
        approvedNodeIds: approval.preview.approvalsRequired.map(item => item.nodeId),
        signal: controller.signal,
        onProgress: progress => {
          void appendJinkyTaskJobProgress(job.id, progress).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist task progress.', error instanceof Error ? error.message : 'task-history-write-error'));
          deps.appendDebugLog?.(
            'Jinky / Project tools',
            progress.stage === 'failed' ? 'error' : 'info',
            progress.message,
            JSON.stringify({ stage: progress.stage, nodeId: progress.nodeId, completedNodeIds: progress.completedNodeIds, totalNodes: progress.totalNodes }),
          );
          sendEvent('progress', progress);
        },
      });
      await finishJinkyTaskJob(job.id, 'completed', { completedNodeIds: result.completedNodeIds, message: 'Task execution completed.' }).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist the completed task state.', error instanceof Error ? error.message : 'task-history-write-error'));
      const payload = { ok: true, approved: true, jobId: job.id, result };
      if (stream) {
        sendEvent('complete', payload);
        res.end();
        return;
      }
      return res.json(payload);
    } catch (error) {
      const taskError = error instanceof JinkyTaskExecutionError ? error : null;
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        await finishJinkyTaskJob(job.id, 'cancelled', { errorCode: 'cancelled', message: 'Task cancelled after the client disconnected.' }).catch(() => undefined);
        return;
      }
      await finishJinkyTaskJob(job.id, taskError?.code === 'cancelled' ? 'cancelled' : 'failed', {
        errorCode: taskError?.code || 'execution-failed',
        message: taskError?.message || 'Jinky task execution failed.',
      }).catch(() => undefined);
      const status = taskError?.code === 'executor-unavailable' || taskError?.code === 'capability-unavailable' || taskError?.code === 'resource-unavailable' ? 503
        : taskError?.code === 'cancelled' ? 409
          : taskError?.code === 'node-failed' ? 502 : 400;
      const message = taskError?.message || 'Jinky task execution failed.';
      deps.appendDebugLog?.('Jinky / Project tools', 'error', message, taskError?.code || 'unexpected-error');
      if (stream) {
        sendEvent('error', { ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
        res.end();
        return;
      }
      return res.status(status).json({ ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
    } finally {
      res.off('close', abortIfClosed);
    }
  };

  app.post('/api/jinky/tasks/approve', (req, res) => { void approve(req, res, false); });
  app.post('/api/jinky/tasks/approve/stream', (req, res) => { void approve(req, res, true); });
}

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
    "test:jinky-image-studio-task-plan": "tsx --test tests/jinky-image-studio-task-plan.test.ts",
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
      - name: Test multi-step Image Studio task plans
        run: npm run test:jinky-image-studio-task-plan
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

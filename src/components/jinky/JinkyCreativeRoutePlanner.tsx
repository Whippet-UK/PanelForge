import React, { useEffect, useRef, useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';
import { createJinkyImageStudioTaskPlan, MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS } from '../../../server/services/jinky-image-studio-task-plan.ts';
import JinkyAgentFlowCanvas from './JinkyAgentFlowCanvas';
import { InfoTooltip } from '../help/InfoTooltip';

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
type StudioHealthStatus = { online: boolean; summary: string; detail?: string };
type StudiosHealthSnapshot = {
  checkedAt: string;
  renderStudio: StudioHealthStatus;
  imageStudio: StudioHealthStatus;
  musicStudio: StudioHealthStatus;
  gifStory: StudioHealthStatus;
  blender: StudioHealthStatus;
  assetRegistry: StudioHealthStatus & { assetCount: number | null };
};
type RegistryAssetItem = { assetId: string; version: number; name: string; mediaFamily: string; sizeBytes?: number; registeredAt: string; source?: { studio?: string } };
type VerifyOutcome = { valid: boolean; reason?: string };
type GifStoryProjectItem = { id: string; title: string; width: number | null; height: number | null; fps: number | null; panelCount: number; totalDurationSec: number };
type MusicInventorySnapshot = {
  checkedAt: string;
  engines: { models: Array<{ id: string; available: boolean }>; demucs: { checkpointPresent: boolean }; activeJobActive: boolean } | null;
  enginesError: string | null;
  tracks: Array<{ name: string; source: 'import' | 'generated' | 'stem'; size: number; modifiedAt: string }>;
  totalTracks: number;
  tracksTruncated: boolean;
  tracksError: string | null;
};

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
  const [studioHealth, setStudioHealth] = useState<StudiosHealthSnapshot | null>(null);
  const [studioHealthBusy, setStudioHealthBusy] = useState(false);
  const [studioHealthError, setStudioHealthError] = useState('');
  const [registryOpen, setRegistryOpen] = useState(false);
  const [registryBusy, setRegistryBusy] = useState(false);
  const [registryError, setRegistryError] = useState('');
  const [registryAssets, setRegistryAssets] = useState<RegistryAssetItem[]>([]);
  const [verifyBusyKey, setVerifyBusyKey] = useState('');
  const [verifyResults, setVerifyResults] = useState<Record<string, VerifyOutcome>>({});
  const [gifProjectsOpen, setGifProjectsOpen] = useState(false);
  const [gifProjectsBusy, setGifProjectsBusy] = useState(false);
  const [gifProjectsError, setGifProjectsError] = useState('');
  const [gifProjects, setGifProjects] = useState<GifStoryProjectItem[]>([]);
  const [gifProjectsTotal, setGifProjectsTotal] = useState(0);
  const [musicInvOpen, setMusicInvOpen] = useState(false);
  const [musicInvBusy, setMusicInvBusy] = useState(false);
  const [musicInvError, setMusicInvError] = useState('');
  const [musicInv, setMusicInv] = useState<MusicInventorySnapshot | null>(null);
  const taskAbortRef = useRef<AbortController | null>(null);

  const loadGifStoryProjects = async () => {
    setGifProjectsBusy(true);
    setGifProjectsError('');
    try {
      const response = await fetch('/api/gif-story/projects/index', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'GIF Story project index is unavailable.');
      const items = Array.isArray(payload?.projects) ? payload.projects.slice(0, 20) : [];
      setGifProjects(items as GifStoryProjectItem[]);
      setGifProjectsTotal(Number.isFinite(Number(payload?.totalCount)) ? Number(payload.totalCount) : items.length);
    } catch (error) {
      setGifProjectsError(error instanceof Error ? error.message : 'GIF Story project index is unavailable.');
    } finally {
      setGifProjectsBusy(false);
    }
  };

  const loadMusicInventory = async () => {
    setMusicInvBusy(true);
    setMusicInvError('');
    try {
      const response = await fetch('/api/jinky/music-studio/inventory', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'Music Studio inventory is unavailable.');
      setMusicInv(payload as MusicInventorySnapshot);
    } catch (error) {
      setMusicInvError(error instanceof Error ? error.message : 'Music Studio inventory is unavailable.');
    } finally {
      setMusicInvBusy(false);
    }
  };

  const checkStudiosHealth = async () => {
    setStudioHealthBusy(true);
    setStudioHealthError('');
    try {
      const response = await fetch('/api/jinky/studios/health', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'Studio health inspection is unavailable.');
      setStudioHealth(payload as StudiosHealthSnapshot);
    } catch (error) {
      setStudioHealthError(error instanceof Error ? error.message : 'Studio health inspection is unavailable.');
    } finally {
      setStudioHealthBusy(false);
    }
  };

  const loadRegistryAssets = async () => {
    setRegistryBusy(true);
    setRegistryError('');
    try {
      const response = await fetch('/api/creative-assets', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'Shared asset registry is unavailable.');
      const items = Array.isArray(payload?.assets) ? payload.assets.slice(0, 20) : [];
      setRegistryAssets(items as RegistryAssetItem[]);
    } catch (error) {
      setRegistryError(error instanceof Error ? error.message : 'Shared asset registry is unavailable.');
    } finally {
      setRegistryBusy(false);
    }
  };

  const verifyRegistryAsset = async (assetId: string, version: number) => {
    const key = `${assetId}:${version}`;
    setVerifyBusyKey(key);
    try {
      const response = await fetch(`/api/creative-assets/${encodeURIComponent(assetId)}/${version}/verify`, { cache: 'no-store' });
      const payload = await response.json();
      setVerifyResults(current => ({
        ...current,
        [key]: {
          valid: Boolean(payload?.valid),
          reason: typeof payload?.error === 'string' ? payload.error : undefined,
        },
      }));
    } catch {
      setVerifyResults(current => ({
        ...current,
        [key]: { valid: false, reason: 'Verification request failed.' },
      }));
    } finally {
      setVerifyBusyKey('');
    }
  };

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
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button type="button" disabled={!brief.trim() || taskBusy} onClick={() => { setRoutes(planCreativeRequest(brief)); setPrepared(null); setImages([]); setTaskMessage(''); setTaskError(''); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Suggest routes</button>
      <button type="button" disabled={studioHealthBusy} onClick={() => void checkStudiosHealth()} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
        {studioHealthBusy ? 'Checking studios…' : 'Check studio health'}
      </button>
      <button type="button" aria-expanded={registryOpen} onClick={() => { const next = !registryOpen; setRegistryOpen(next); if (next && !registryAssets.length) void loadRegistryAssets(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {registryOpen ? 'Hide shared assets' : 'Inspect shared assets'}
      </button>
      <button type="button" aria-expanded={gifProjectsOpen} onClick={() => { const next = !gifProjectsOpen; setGifProjectsOpen(next); if (next && !gifProjects.length) void loadGifStoryProjects(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {gifProjectsOpen ? 'Hide GIF Story projects' : 'GIF Story projects'}
      </button>
      <button type="button" aria-expanded={musicInvOpen} onClick={() => { const next = !musicInvOpen; setMusicInvOpen(next); if (next && !musicInv) void loadMusicInventory(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {musicInvOpen ? 'Hide Music inventory' : 'Music inventory'}
      </button>
      <InfoTooltip
        label="Read-Only Studio Health & Inventory"
        description="Checks live local status across Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, and the Shared Creative Asset Registry on demand, plus read-only GIF Story project summaries and cached Music Studio engines/tracks. Never starts services, loads models, creates default projects, exposes local file paths, or modifies assets."
      />
    </div>
    {studioHealthError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{studioHealthError}</p>}
    {studioHealth && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="Live local studio health">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <strong className="text-slate-200">Live local studio health</strong>
          <span className="text-slate-500">Checked {new Date(studioHealth.checkedAt).toLocaleTimeString()}</span>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {([
            ['Render Studio', studioHealth.renderStudio],
            ['Image Studio', studioHealth.imageStudio],
            ['Music Studio', studioHealth.musicStudio],
            ['GIF Story', studioHealth.gifStory],
            ['Blender', studioHealth.blender],
            ['Asset Registry', studioHealth.assetRegistry],
          ] as Array<[string, StudioHealthStatus]>).map(([label, item]) => (
            <div key={label} className="rounded border border-slate-800 px-2 py-1 text-[10px]">
              <div className="flex items-center justify-between gap-1">
                <span className="font-medium text-slate-200">{label}</span>
                <span className={item.online ? 'text-emerald-300' : 'text-amber-300'}>{item.summary}</span>
              </div>
              {item.detail && <p className="mt-0.5 truncate text-[9px] text-slate-400" title={item.detail}>{item.detail}</p>}
            </div>
          ))}
        </div>
      </section>
    )}
    {registryOpen && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="Shared creative asset inspector">
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[10px] text-slate-200">Shared Creative Assets (latest 20)</strong>
          <button type="button" disabled={registryBusy} onClick={() => void loadRegistryAssets()} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
            {registryBusy ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {registryError && <p role="alert" className="text-[10px] text-rose-300">{registryError}</p>}
        {!registryBusy && !registryError && registryAssets.length === 0 && (
          <p className="text-[10px] text-slate-500">No shared creative assets are registered yet.</p>
        )}
        {registryAssets.length > 0 && (
          <ul className="max-h-48 divide-y divide-slate-800/80 overflow-y-auto rounded border border-slate-800">
            {registryAssets.map(item => {
              const key = `${item.assetId}:${item.version}`;
              const verified = verifyResults[key];
              return (
                <li key={key} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-[10px]">
                  <div className="min-w-0 flex-1">
                    <span className="font-medium text-slate-200">{item.name}</span>
                    <span className="ml-1.5 text-slate-500">v{item.version} · {item.mediaFamily}{item.source?.studio ? ` · ${item.source.studio}` : ''}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {verified && (
                      <span className={verified.valid ? 'text-emerald-300' : 'text-rose-300'} title={verified.reason}>
                        {verified.valid ? 'SHA-256 OK' : 'Verify failed'}
                      </span>
                    )}
                    <button type="button" disabled={verifyBusyKey === key} onClick={() => void verifyRegistryAsset(item.assetId, item.version)} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                      {verifyBusyKey === key ? 'Checking…' : 'Verify'}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    )}
    {gifProjectsOpen && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="GIF Story project index">
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[10px] text-slate-200">GIF Story projects ({gifProjectsTotal})</strong>
          <button type="button" disabled={gifProjectsBusy} onClick={() => void loadGifStoryProjects()} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
            {gifProjectsBusy ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {gifProjectsError && <p role="alert" className="text-[10px] text-rose-300">{gifProjectsError}</p>}
        {!gifProjectsBusy && !gifProjectsError && gifProjects.length === 0 && (
          <p className="text-[10px] text-slate-500">No GIF Story projects exist yet. Read-only inspection did not create one.</p>
        )}
        {gifProjects.length > 0 && (
          <ul className="max-h-40 divide-y divide-slate-800/80 overflow-y-auto rounded border border-slate-800">
            {gifProjects.map(project => (
              <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-[10px]">
                <span className="font-medium text-slate-200">{project.title}</span>
                <span className="text-slate-500">
                  {project.panelCount} panel{project.panelCount === 1 ? '' : 's'} · {project.totalDurationSec.toFixed(1)}s
                  {project.width && project.height ? ` · ${project.width}×${project.height}` : ''}
                  {project.fps ? ` · ${project.fps} fps` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    )}
    {musicInvOpen && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="Music Studio read-only inventory">
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[10px] text-slate-200">Music Studio cached engines &amp; library</strong>
          <button type="button" disabled={musicInvBusy} onClick={() => void loadMusicInventory()} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
            {musicInvBusy ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {musicInvError && <p role="alert" className="text-[10px] text-rose-300">{musicInvError}</p>}
        {musicInv && (
          <div className="space-y-1.5 text-[10px]">
            {musicInv.enginesError && <p className="text-amber-300">{musicInv.enginesError}</p>}
            {musicInv.engines && (
              <div className="flex flex-wrap gap-1.5">
                {musicInv.engines.models.map(model => (
                  <span key={model.id} className={`rounded border px-1.5 py-0.5 text-[9px] ${model.available ? 'border-emerald-800/70 text-emerald-300' : 'border-slate-800 text-slate-500'}`}>
                    {model.id}: {model.available ? 'cached' : 'missing'}
                  </span>
                ))}
                <span className={`rounded border px-1.5 py-0.5 text-[9px] ${musicInv.engines.demucs.checkpointPresent ? 'border-emerald-800/70 text-emerald-300' : 'border-slate-800 text-slate-500'}`}>
                  Demucs: {musicInv.engines.demucs.checkpointPresent ? 'present' : 'missing'}
                </span>
              </div>
            )}
            {musicInv.tracksError && <p className="text-amber-300">{musicInv.tracksError}</p>}
            {!musicInv.tracksError && musicInv.tracks.length === 0 && (
              <p className="text-slate-500">No local Music Studio tracks found.</p>
            )}
            {musicInv.tracks.length > 0 && (
              <ul className="max-h-36 divide-y divide-slate-800/80 overflow-y-auto rounded border border-slate-800">
                {musicInv.tracks.map((track, idx) => (
                  <li key={`${track.source}-${track.name}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1">
                    <span className="min-w-0 truncate text-slate-200">{track.name}</span>
                    <span className="shrink-0 text-slate-500">{track.source} · {(track.size / 1024).toFixed(0)} KB</span>
                  </li>
                ))}
              </ul>
            )}
            {musicInv.tracksTruncated && (
              <p className="text-[9px] text-slate-500">Showing first {musicInv.tracks.length} of {musicInv.totalTracks} tracks.</p>
            )}
          </div>
        )}
      </section>
    )}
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

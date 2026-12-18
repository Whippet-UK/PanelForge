import React, { useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';

type PreparedTask = {
  approvalId: string;
  preview: {
    plan: { summary: string; nodes: Array<{ id: string; purpose: string; inputs: Record<string, unknown> }> };
    approvalsRequired: Array<{ nodeId: string; permission: string }>;
    warnings: string[];
    declaredPeakDemand: { estimatedVramMb: number | null; estimatedRamMb: number | null; exclusiveGpu: boolean };
  };
};

type GeneratedImage = { dataUrl: string; filename: string };
type RegisteredAsset = { assetId: string; version: number; name: string; sha256: string };
type ResourceAssessment = { status: 'ready' | 'insufficient' | 'unknown'; availableRamMb: number; requiredRamMb: number | null; availableVramMb: number | null; requiredVramMb: number | null; warnings: string[] };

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
  const [resourceAssessment, setResourceAssessment] = useState<ResourceAssessment | null>(null);

  const prepareImageTask = async () => {
    setTaskBusy(true);
    setTaskError('');
    setTaskMessage('');
    setImages([]);
    setAssets([]);
    setResourceAssessment(null);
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
    setTaskMessage(approved ? 'Approval accepted. Checking ComfyUI and starting the approved task…' : 'Declining the task…');
    try {
      const response = await fetch('/api/jinky/tasks/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'The task could not be completed.');
      if (!approved) {
        setTaskMessage('Declined. The one-use approval ticket has been consumed; no nodes were started.');
        setPrepared(null);
        return;
      }
      const output = payload?.result?.outputs?.['image-generation'];
      if (!Array.isArray(output?.images)) throw new Error('The task completed without a usable image output.');
      setImages(output.images);
      setAssets(Array.isArray(output.assets) ? output.assets : []);
      setResourceAssessment(payload?.result?.resourceAssessments?.['image-studio'] ?? null);
      setTaskMessage(Array.isArray(output.assets) && output.assets.length ? 'Image Studio generation completed. The PNG is registered as a versioned shared asset.' : 'Image Studio generation completed; the shared asset record was not returned. Save the PNG preview.');
      setPrepared(null);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'The task could not be completed.');
      setPrepared(null);
    } finally {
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
      <textarea value={brief} onChange={e => { setBrief(e.target.value); setRoutes(null); setPrepared(null); setImages([]); setAssets([]); setTaskMessage(''); setTaskError(''); setProjectLinkMessage(''); setProjectLinkError(''); }} maxLength={6000} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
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
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={taskBusy} onClick={() => decideTask(true)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Approve and generate</button>
          <button type="button" disabled={taskBusy} onClick={() => decideTask(false)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Decline</button>
        </div>
      </div>}
      {taskMessage && <p className="mt-2 text-[10px] text-slate-300">{taskMessage}</p>}
      {taskError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{taskError}</p>}
      {resourceAssessment && <p className={`mt-2 text-[10px] ${resourceAssessment.status === 'ready' ? 'text-emerald-200' : 'text-amber-200'}`}>Measured preflight: {resourceAssessment.availableRamMb} MB free RAM{resourceAssessment.availableVramMb === null ? ' · GPU/VRAM telemetry unknown' : ` · ${resourceAssessment.availableVramMb} MB free VRAM`}{resourceAssessment.requiredVramMb === null ? '' : ` · ${resourceAssessment.requiredVramMb} MB required with reserve`}. {resourceAssessment.warnings.join(' ')}</p>}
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

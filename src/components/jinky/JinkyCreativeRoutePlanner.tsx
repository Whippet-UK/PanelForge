import React, { useEffect, useRef, useState } from 'react';
import { planCreativeRequest } from '../../../server/services/jinky-creative-capabilities.ts';
import { createJinkyImageStudioTaskPlan, MAX_JINKY_IMAGE_STUDIO_PLAN_STEPS } from '../../../server/services/jinky-image-studio-task-plan.ts';
import {
  AUDIO_DECK_PRODUCTION_TYPES,
  BLENDER_PRESET_MODES,
  BLENDER_PRIMITIVES,
  BLENDER_STYLED_CAMERA_ANGLES,
  BLENDER_STYLED_MATERIALS,
  BLENDER_STYLED_MODIFIERS,
  BLENDER_STYLED_PRIMITIVES,
  BLENDER_STYLED_RESOLUTIONS,
  createJinkyAudioDeckAddSceneTaskPlan,
  createJinkyAudioDeckAddScriptRowTaskPlan,
  createJinkyAudioDeckAddSpeakerTaskPlan,
  createJinkyAudioDeckCreateProjectTaskPlan,
  createJinkyAudioDeckMarkScriptRowReadyTaskPlan,
  createJinkyBlenderPresetTaskPlan,
  createJinkyBlenderStyledAssetTaskPlan,
  createJinkyGifStoryPanelTaskPlan,
  createJinkyImageStudioInpaintTaskPlan,
  createJinkyMusicStudioTaskPlan,
  createJinkyRenderStudioTaskPlan,
  INPAINT_METHODS,
  type AudioDeckProductionType,
  type BlenderPresetMode,
  type BlenderPrimitivePreset,
  type BlenderStyledCameraAnglePreset,
  type BlenderStyledMaterialPreset,
  type BlenderStyledModifierPreset,
  type BlenderStyledPrimitivePreset,
  type BlenderStyledResolutionPreset,
  type ImageStudioInpaintMethod,
} from '../../../server/services/jinky-studio-task-plans.ts';
import type { JinkyDirectCreativeJob } from '../../utils/jinky-direct-job-routing';
import JinkyAgentFlowCanvas from './JinkyAgentFlowCanvas';
import { InfoTooltip } from '../help/InfoTooltip';

type TaskRouteCatalogue = { capabilities: Array<{ id: string; operations: Array<{ id: string; executorRegistered: boolean }> }> };

type PreparedTask = {
  approvalId: string;
  preview: {
    plan: { summary: string; nodes: Array<{ id: string; capabilityId: string; operation: string; purpose: string; dependsOn?: string[]; inputAssets?: Array<{ assetId: string; version: number }>; inputs: Record<string, unknown> }> };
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
  streamInject: StudioHealthStatus;
  audioDeck: StudioHealthStatus;
  assetRegistry: StudioHealthStatus & { assetCount: number | null };
};
type RegistryAssetItem = { assetId: string; version: number; name: string; mediaFamily: string; sizeBytes?: number; registeredAt: string; source?: { studio?: string } };
type VerifyOutcome = { valid: boolean; reason?: string };
type GifStoryProjectItem = { id: string; title: string; width: number | null; height: number | null; fps: number | null; panelCount: number; totalDurationSec: number };
type GifStoryRunStatusSnapshot = {
  active: boolean;
  cancelling: boolean;
  stage: string;
  stageLabel: string;
  stages: { still: string; animate: string; encode: string };
  step: number;
  steps: number;
  queueRemaining: number;
};
type AudioDeckProjectIndexItem = {
  id: string;
  name: string;
  productionType: string;
  updatedAt: string;
  counts: { scenes: number; scriptRows: number; speakers: number; generationJobs: number };
};
type AudioDeckProjectIndexSnapshot = {
  projects: AudioDeckProjectIndexItem[];
  unreadableProjectFiles: number;
  truncated: boolean;
};
type AudioDeckOutlineScene = { id: string; title: string; order: number };
type AudioDeckOutlineSpeaker = { id: string; name: string; language?: string; accent?: string };
type AudioDeckOutlineScriptRow = { id: string; sceneId: string; order: number; speakerId?: string; status: 'draft' | 'ready' };
type AudioDeckProjectOutline = {
  id: string;
  name: string;
  productionType: string;
  updatedAt: string;
  counts: { scenes: number; scriptRows: number; speakers: number };
  scenes: AudioDeckOutlineScene[];
  scriptRows: AudioDeckOutlineScriptRow[];
  speakers: AudioDeckOutlineSpeaker[];
  scriptRowsPage: { offset: number; limit: number; total: number; hasMore: boolean };
};
type AudioDeckEditAction = 'add-scene' | 'add-script-row' | 'add-speaker' | 'mark-script-row-ready';
type MusicInventorySnapshot = {
  checkedAt: string;
  engines: { models: Array<{ id: string; available: boolean }>; demucs: { checkpointPresent: boolean }; activeJobActive: boolean } | null;
  enginesError: string | null;
  tracks: Array<{ name: string; source: 'import' | 'generated' | 'stem'; size: number; modifiedAt: string }>;
  totalTracks: number;
  tracksTruncated: boolean;
  tracksError: string | null;
};
type StreamInjectSummaryStatus = {
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  ffmpegVersion: string | null;
  encoders: { libx264: boolean; mpeg4: boolean; aac: boolean };
  filters: { colorkey: boolean; drawtext: boolean; subtitles: boolean; sidechaincompress: boolean; overlay: boolean };
  checkedAt: string;
};
type StreamInjectSummaryProject = {
  id: string;
  name: string;
  aspect: '16:9' | '9:16';
  width: number;
  height: number;
  fps: number;
  durationSec: number;
  layerCount: number;
  captionCount: number;
  hasPrimaryAudio: boolean;
  hasBgmAudio: boolean;
  updatedAt: string | null;
};
type StreamInjectSummarySnapshot = {
  checkedAt: string;
  status: StreamInjectSummaryStatus | null;
  canRenderMp4: boolean;
  statusError: string | null;
  projects: StreamInjectSummaryProject[];
  totalProjects: number;
  seeded: boolean;
  projectsTruncated: boolean;
  projectsError: string | null;
};
type CuaDriverStatus = { available: boolean; provider: string; reason: string | null; dryRun?: boolean };
type CuaPackageStatus = { name: string; version: string; license: string; purpose: string; installed: boolean; loadable: boolean; reason: string | null };
type CuaActiveSession = { sessionId: string; goal: string; startedAt: string; currentStep: number; maxSteps: number; mode: 'dry-run' | 'live'; lastAction: string | null };
type CuaAuditMarker = { label: string; normalizedX: number; normalizedY: number; monitorId: string };
type CuaAuditEntry = { id: string; sessionId: string; step: number; timestamp: string; actionType: string; rationale: string; outcome: string; detail: string; redacted: boolean; marker: CuaAuditMarker | null };
type CuaPendingConfirmation = {
  id: string;
  sessionId: string;
  step: number;
  actionType: string;
  rationale: string;
  preview: string;
  reasons: string[];
  requestedAt: string;
  expiresAt: string;
};
type CuaRuntimeStatus = {
  checkedAt: string;
  mode: 'core-safeguards-only' | 'ready';
  nativePackagesInstalled: boolean;
  platform: string;
  hasGuiDisplay: boolean;
  packages: CuaPackageStatus[];
  activeSession: CuaActiveSession | null;
  pendingConfirmations?: CuaPendingConfirmation[];
  drivers: {
    screenCapture: CuaDriverStatus;
    inputControl: CuaDriverStatus;
    accessibility: CuaDriverStatus;
    visionProvider: CuaDriverStatus;
  };
  safeguards: {
    allowedActions: string[];
    maxSteps: number;
    maxRollingFrames: number;
    stuckLoopThreshold: number;
    mouseInterruptThresholdPx: number;
    explicitHighImpactConfirmation: boolean;
    redactionBeforeTransmit: boolean;
    noHiddenChainOfThought: boolean;
  };
  auditEntryCount: number;
  approvalNote: string;
};

export const JinkyCreativeRoutePlanner: React.FC<{ initialBrief: string; projectId?: string; autoPrepareImage?: boolean; autoPrepareTask?: JinkyDirectCreativeJob | null; autoProposeDag?: boolean; showBriefControls?: boolean }> = ({ initialBrief, projectId, autoPrepareImage = false, autoPrepareTask = null, autoProposeDag = false, showBriefControls = false }) => {
  const [brief, setBrief] = useState(initialBrief);
  const [generationPrompts, setGenerationPrompts] = useState<string[]>([initialBrief]);
  const [routes, setRoutes] = useState<ReturnType<typeof planCreativeRequest> | null>(() => planCreativeRequest(initialBrief));
  const [taskRouteCatalogue, setTaskRouteCatalogue] = useState<TaskRouteCatalogue | null>(null);
  const [prepared, setPrepared] = useState<PreparedTask | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskMessage, setTaskMessage] = useState('');
  const [taskError, setTaskError] = useState('');
  const [allowLowResources, setAllowLowResources] = useState(false);
  const [lastBlockedPlan, setLastBlockedPlan] = useState<PreparedTask['preview']['plan'] | null>(null);
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [assets, setAssets] = useState<RegisteredAsset[]>([]);
  const [projectLinkBusyId, setProjectLinkBusyId] = useState('');
  const [projectLinkMessages, setProjectLinkMessages] = useState<Record<string, string>>({});
  const [projectLinkErrors, setProjectLinkErrors] = useState<Record<string, string>>({});
  const [taskProgress, setTaskProgress] = useState<TaskProgress[]>([]);
  const [canCancelTask, setCanCancelTask] = useState(false);
  const [taskJobId, setTaskJobId] = useState('');
  const [taskHistory, setTaskHistory] = useState<TaskHistoryItem[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/jinky/tasks/catalogue', { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok || !Array.isArray(payload?.capabilities)) throw new Error('Task route catalogue unavailable.');
        setTaskRouteCatalogue(payload as TaskRouteCatalogue);
      })
      .catch(() => { if (!controller.signal.aborted) setTaskRouteCatalogue(null); });
    return () => controller.abort();
  }, []);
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
  const [gifRunStatus, setGifRunStatus] = useState<GifStoryRunStatusSnapshot | null>(null);
  const [audioDeckOpen, setAudioDeckOpen] = useState(false);
  const [audioDeckBusy, setAudioDeckBusy] = useState(false);
  const [audioDeckError, setAudioDeckError] = useState('');
  const [audioDeckIndex, setAudioDeckIndex] = useState<AudioDeckProjectIndexSnapshot | null>(null);
  const [musicInvOpen, setMusicInvOpen] = useState(false);
  const [musicInvBusy, setMusicInvBusy] = useState(false);
  const [musicInvError, setMusicInvError] = useState('');
  const [musicInv, setMusicInv] = useState<MusicInventorySnapshot | null>(null);
  const [streamInjectOpen, setStreamInjectOpen] = useState(false);
  const [streamInjectBusy, setStreamInjectBusy] = useState(false);
  const [streamInjectError, setStreamInjectError] = useState('');
  const [streamInjectSummary, setStreamInjectSummary] = useState<StreamInjectSummarySnapshot | null>(null);
  const [cuaOpen, setCuaOpen] = useState(false);
  const [cuaBusy, setCuaBusy] = useState(false);
  const [cuaError, setCuaError] = useState('');
  const [cuaStatus, setCuaStatus] = useState<CuaRuntimeStatus | null>(null);
  const [cuaAudit, setCuaAudit] = useState<CuaAuditEntry[]>([]);
  const [cuaStopMessage, setCuaStopMessage] = useState('');
  const [cuaDryRunBusy, setCuaDryRunBusy] = useState(false);
  const [cuaLiveGoal, setCuaLiveGoal] = useState('');
  const [cuaLiveMaxSteps, setCuaLiveMaxSteps] = useState(8);
  const [cuaLiveConsent, setCuaLiveConsent] = useState(false);
  const [cuaLiveBusy, setCuaLiveBusy] = useState(false);
  const [cuaConfirmBusyId, setCuaConfirmBusyId] = useState<string | null>(null);
  const [dagBusy, setDagBusy] = useState(false);
  const [dagError, setDagError] = useState('');
  const [dagProposal, setDagProposal] = useState<{
    ok: boolean;
    unmatchedClauses: string[];
    errors: string[];
    allExecutorsRegistered: boolean;
    preview: { plan: { schemaVersion: 1; summary: string; nodes: unknown[] }; executionOrder: string[] } | null;
    nodeReadiness: Array<{
      nodeId: string;
      capabilityId: string;
      operation: string;
      dependsOn: string[];
      executorRegistered: boolean;
      health: 'available' | 'unavailable' | 'unknown';
      permission: string;
      availability: string;
    }>;
  } | null>(null);
  const proposeAllInOneDag = async (targetBrief: string) => {
    const clean = targetBrief.trim();
    if (!clean) return;
    setDagBusy(true);
    setDagError('');
    try {
      const response = await fetch('/api/jinky/tasks/propose-dag', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: clean }),
      });
      const payload = await response.json();
      if (!response.ok && !Array.isArray(payload?.nodeReadiness)) {
        throw new Error(payload?.error || 'All-in-One DAG proposal unavailable.');
      }
      setDagProposal(payload);
    } catch (cause) {
      setDagError(cause instanceof Error ? cause.message : 'All-in-One DAG proposal failed.');
    } finally {
      setDagBusy(false);
    }
  };
  const prepareProposedDag = async () => {
    if (!dagProposal?.preview?.plan) return;
    setTaskBusy(true);
    setTaskError('');
    setTaskMessage('');
    try {
      const response = await fetch('/api/jinky/tasks/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: dagProposal.preview.plan }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(Array.isArray(payload?.errors) ? payload.errors.join(' ') : payload?.error || 'Failed to prepare DAG approval ticket.');
      setPrepared(payload as PreparedTask);
      setTaskMessage('Multi-stage DAG prepared for review. Nothing starts until you explicitly approve.');
    } catch (cause) {
      setTaskError(cause instanceof Error ? cause.message : 'Failed to prepare DAG.');
    } finally {
      setTaskBusy(false);
    }
  };
  useEffect(() => {
    if (autoProposeDag && initialBrief.trim()) {
      void proposeAllInOneDag(initialBrief);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoProposeDag, initialBrief]);
  const [inpaintSourceId, setInpaintSourceId] = useState('');
  const [inpaintSourceVer, setInpaintSourceVer] = useState('1');
  const [inpaintMaskId, setInpaintMaskId] = useState('');
  const [inpaintMaskVer, setInpaintMaskVer] = useState('1');
  const [inpaintPrompt, setInpaintPrompt] = useState(initialBrief);
  const [inpaintMethod, setInpaintMethod] = useState<ImageStudioInpaintMethod>('default');
  const [blenderWorkflow, setBlenderWorkflow] = useState<'primitive' | 'styled'>('primitive');
  const [blenderPrimitive, setBlenderPrimitive] = useState<BlenderPrimitivePreset>('cube');
  const [blenderStyledPrimitive, setBlenderStyledPrimitive] = useState<BlenderStyledPrimitivePreset>('cube');
  const [blenderModifier, setBlenderModifier] = useState<BlenderStyledModifierPreset>('bevel');
  const [blenderMaterial, setBlenderMaterial] = useState<BlenderStyledMaterialPreset>('brushed_steel');
  const [blenderCameraAngle, setBlenderCameraAngle] = useState<BlenderStyledCameraAnglePreset>('iso');
  const [blenderResolution, setBlenderResolution] = useState<BlenderStyledResolutionPreset>(512);
  const [blenderMode, setBlenderMode] = useState<BlenderPresetMode>('3d_glb');
  const [musicPrompt, setMusicPrompt] = useState(initialBrief);
  const [musicStyle, setMusicStyle] = useState('');
  const [musicMood, setMusicMood] = useState('');
  const [musicTempo, setMusicTempo] = useState('');
  const [musicDuration, setMusicDuration] = useState(() => { const match = initialBrief.match(/\b(\d{1,2})\s*(?:-\s*)?(?:seconds?|secs?|s)\b/i); return match ? Math.max(1, Math.min(30, Number(match[1]))) : 15; });
  const [renderPrompt, setRenderPrompt] = useState(initialBrief);
  const [renderNegativePrompt, setRenderNegativePrompt] = useState('');
  const [renderWidth, setRenderWidth] = useState('768');
  const [renderHeight, setRenderHeight] = useState('768');
  const [renderSteps, setRenderSteps] = useState('6');
  const [renderCfg, setRenderCfg] = useState('2');
  const [renderSeed, setRenderSeed] = useState('');
  const [gifPanelPrompt, setGifPanelPrompt] = useState(initialBrief);
  const [gifPanelWidth, setGifPanelWidth] = useState('512');
  const [gifPanelHeight, setGifPanelHeight] = useState('512');
  const [gifPanelSeed, setGifPanelSeed] = useState('424242');
  const [audioDeckProjectName, setAudioDeckProjectName] = useState('');
  const [audioDeckProductionType, setAudioDeckProductionType] = useState<AudioDeckProductionType>('narration');
  const [audioDeckSelectedProjectId, setAudioDeckSelectedProjectId] = useState('');
  const [audioDeckOutline, setAudioDeckOutline] = useState<AudioDeckProjectOutline | null>(null);
  const [audioDeckOutlineBusy, setAudioDeckOutlineBusy] = useState(false);
  const [audioDeckOutlineError, setAudioDeckOutlineError] = useState('');
  const [audioDeckEditAction, setAudioDeckEditAction] = useState<AudioDeckEditAction>('add-scene');
  const [audioDeckSceneTitle, setAudioDeckSceneTitle] = useState('');
  const [audioDeckSceneNotes, setAudioDeckSceneNotes] = useState('');
  const [audioDeckTargetSceneId, setAudioDeckTargetSceneId] = useState('');
  const [audioDeckTargetSpeakerId, setAudioDeckTargetSpeakerId] = useState('');
  const [audioDeckScriptText, setAudioDeckScriptText] = useState('');
  const [audioDeckSpeakerName, setAudioDeckSpeakerName] = useState('');
  const [audioDeckSpeakerLanguage, setAudioDeckSpeakerLanguage] = useState('');
  const [audioDeckSpeakerAccent, setAudioDeckSpeakerAccent] = useState('');
  const [audioDeckTargetRowId, setAudioDeckTargetRowId] = useState('');
  const audioDeckOutlineSeqRef = useRef(0);
  const taskAbortRef = useRef<AbortController | null>(null);

  const loadGifStoryProjects = async () => {
    setGifProjectsBusy(true);
    setGifProjectsError('');
    try {
      const [projectsRes, runRes] = await Promise.allSettled([
        fetch('/api/gif-story/projects/index', { cache: 'no-store' }),
        fetch('/api/gif-story/live/run-status', { cache: 'no-store' }),
      ]);
      if (runRes.status === 'fulfilled' && runRes.value.ok) {
        const runPayload = await runRes.value.json();
        if (runPayload && typeof runPayload.active === 'boolean') {
          setGifRunStatus({
            active: runPayload.active,
            cancelling: Boolean(runPayload.cancelling),
            stage: typeof runPayload.stage === 'string' ? runPayload.stage : '',
            stageLabel: typeof runPayload.stageLabel === 'string' ? runPayload.stageLabel : 'Idle',
            stages: {
              still: typeof runPayload.stages?.still === 'string' ? runPayload.stages.still : 'idle',
              animate: typeof runPayload.stages?.animate === 'string' ? runPayload.stages.animate : 'idle',
              encode: typeof runPayload.stages?.encode === 'string' ? runPayload.stages.encode : 'idle',
            },
            step: Number.isFinite(Number(runPayload.step)) ? Number(runPayload.step) : 0,
            steps: Number.isFinite(Number(runPayload.steps)) ? Number(runPayload.steps) : 0,
            queueRemaining: Number.isFinite(Number(runPayload.queueRemaining)) ? Number(runPayload.queueRemaining) : 0,
          });
        }
      }
      if (projectsRes.status !== 'fulfilled') {
        throw new Error('GIF Story project index is unavailable.');
      }
      const response = projectsRes.value;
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

  const loadAudioDeckProjects = async () => {
    setAudioDeckBusy(true);
    setAudioDeckError('');
    try {
      const response = await fetch('/api/unified-audio-deck/projects/index', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'AudioDeck project index is unavailable.');
      setAudioDeckIndex({
        projects: Array.isArray(payload?.projects) ? payload.projects.slice(0, 50) as AudioDeckProjectIndexItem[] : [],
        unreadableProjectFiles: Number.isFinite(Number(payload?.unreadableProjectFiles)) ? Number(payload.unreadableProjectFiles) : 0,
        truncated: Boolean(payload?.truncated),
      });
    } catch (error) {
      setAudioDeckError(error instanceof Error ? error.message : 'AudioDeck project index is unavailable.');
    } finally {
      setAudioDeckBusy(false);
    }
  };

  const loadAudioDeckOutline = async (targetProjectId: string, options?: { append?: boolean }) => {
    const cleanId = targetProjectId.trim();
    const requestSeq = ++audioDeckOutlineSeqRef.current;
    if (!cleanId) {
      setAudioDeckOutline(null);
      setAudioDeckOutlineError('');
      setAudioDeckTargetSceneId('');
      setAudioDeckTargetSpeakerId('');
      setAudioDeckTargetRowId('');
      return;
    }
    const append = Boolean(options?.append && audioDeckOutline && audioDeckOutline.id === cleanId);
    const offset = append && audioDeckOutline ? audioDeckOutline.scriptRows.length : 0;
    setAudioDeckOutlineBusy(true);
    setAudioDeckOutlineError('');
    try {
      const query = new URLSearchParams({ rowOffset: String(offset), rowLimit: '250' });
      const response = await fetch(`/api/unified-audio-deck/projects/${encodeURIComponent(cleanId)}/outline?${query}`, { cache: 'no-store' });
      const payload = await response.json();
      if (requestSeq !== audioDeckOutlineSeqRef.current) return;
      if (!response.ok || !payload?.outline) {
        throw new Error(payload?.error || 'AudioDeck project outline is unavailable.');
      }
      const next = payload.outline as AudioDeckProjectOutline;
      const mergedRows = append && audioDeckOutline
        ? Array.from(new Map([...audioDeckOutline.scriptRows, ...next.scriptRows].map(row => [row.id, row])).values())
        : next.scriptRows;
      const nextOutline: AudioDeckProjectOutline = {
        ...next,
        scriptRows: mergedRows,
        scriptRowsPage: {
          ...next.scriptRowsPage,
          hasMore: mergedRows.length < next.counts.scriptRows,
        },
      };
      setAudioDeckOutline(nextOutline);
      setAudioDeckTargetSceneId(current => (nextOutline.scenes.some(scene => scene.id === current) ? current : (nextOutline.scenes[0]?.id ?? '')));
      setAudioDeckTargetSpeakerId(current => (nextOutline.speakers.some(speaker => speaker.id === current) ? current : ''));
      const draftRows = nextOutline.scriptRows.filter(row => row.status === 'draft');
      setAudioDeckTargetRowId(current => (draftRows.some(row => row.id === current) ? current : (draftRows[0]?.id ?? '')));
    } catch (error) {
      if (requestSeq !== audioDeckOutlineSeqRef.current) return;
      if (!append) setAudioDeckOutline(null);
      setAudioDeckOutlineError(error instanceof Error ? error.message : 'AudioDeck project outline is unavailable.');
    } finally {
      if (requestSeq === audioDeckOutlineSeqRef.current) setAudioDeckOutlineBusy(false);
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

  const loadStreamInjectSummary = async () => {
    setStreamInjectBusy(true);
    setStreamInjectError('');
    try {
      const response = await fetch('/api/jinky/stream-inject/summary', { cache: 'no-store' });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload?.error || 'StreamInject summary is unavailable.');
      setStreamInjectSummary(payload as StreamInjectSummarySnapshot);
    } catch (error) {
      setStreamInjectError(error instanceof Error ? error.message : 'StreamInject summary is unavailable.');
    } finally {
      setStreamInjectBusy(false);
    }
  };

  const loadCuaStatus = async (forceRefresh = false) => {
    setCuaBusy(true);
    setCuaError('');
    setCuaStopMessage('');
    try {
      const [statusRes, auditRes] = await Promise.all([
        fetch(`/api/jinky/cua/status${forceRefresh ? '?refresh=1' : ''}`, { cache: 'no-store' }),
        fetch('/api/jinky/cua/audit?limit=20', { cache: 'no-store' }),
      ]);
      const statusPayload = await statusRes.json();
      if (!statusRes.ok) throw new Error(statusPayload?.error || 'CUA runtime status is unavailable.');
      setCuaStatus(statusPayload as CuaRuntimeStatus);
      if (auditRes.ok) {
        const auditPayload = await auditRes.json();
        setCuaAudit(Array.isArray(auditPayload?.entries) ? auditPayload.entries as CuaAuditEntry[] : []);
      }
    } catch (error) {
      setCuaError(error instanceof Error ? error.message : 'CUA runtime status is unavailable.');
    } finally {
      setCuaBusy(false);
    }
  };

  const triggerCuaEmergencyStop = async () => {
    setCuaError('');
    try {
      const res = await fetch('/api/jinky/cua/stop', { method: 'POST', cache: 'no-store' });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'Emergency stop request failed.');
      setCuaStopMessage(payload?.stopped ? `Emergency stop sent to session ${payload.sessionId}.` : 'No CUA session is currently running.');
      await loadCuaStatus(true);
    } catch (error) {
      setCuaError(error instanceof Error ? error.message : 'Emergency stop request failed.');
    }
  };

  const runCuaDryRun = async () => {
    setCuaDryRunBusy(true);
    setCuaError('');
    setCuaStopMessage('');
    try {
      const res = await fetch('/api/jinky/cua/dry-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ goal: 'Verify CUA safeguards in dry-run mode', windowTitle: 'PanelForge Studio', x: 0.5, y: 0.42 }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'CUA dry-run check failed.');
      setCuaStopMessage(`Dry-run ${payload?.status || 'done'}: ${payload?.summary || 'Safeguards verified without OS input.'}`);
      await loadCuaStatus(false);
    } catch (error) {
      setCuaError(error instanceof Error ? error.message : 'CUA dry-run check failed.');
    } finally {
      setCuaDryRunBusy(false);
    }
  };

  const clearCuaAudit = async () => {
    setCuaError('');
    setCuaStopMessage('');
    try {
      const res = await fetch('/api/jinky/cua/audit/clear', { method: 'POST', cache: 'no-store' });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'Could not clear CUA audit log.');
      setCuaAudit([]);
      setCuaStopMessage('Cleared CUA audit history.');
      await loadCuaStatus(false);
    } catch (error) {
      setCuaError(error instanceof Error ? error.message : 'Could not clear CUA audit log.');
    }
  };

  const startCuaLiveSession = async () => {
    const goal = cuaLiveGoal.trim();
    if (!goal || !cuaLiveConsent) return;
    setCuaLiveBusy(true);
    setCuaError('');
    setCuaStopMessage('');
    try {
      const res = await fetch('/api/jinky/cua/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({
          goal,
          maxSteps: Math.max(1, Math.min(25, Math.round(Number(cuaLiveMaxSteps) || 8))),
          confirmLiveControl: true,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload?.summary || payload?.error || 'Live CUA session could not start.');
      }
      setCuaStopMessage(`Live CUA ${payload?.status || 'finished'}: ${payload?.summary || 'Session completed.'}`);
      setCuaLiveConsent(false);
    } catch (error) {
      setCuaError(error instanceof Error ? error.message : 'Live CUA session failed.');
    } finally {
      setCuaLiveBusy(false);
      await loadCuaStatus(false);
    }
  };

  const decideCuaConfirmation = async (id: string, approved: boolean) => {
    setCuaConfirmBusyId(id);
    setCuaError('');
    try {
      const res = await fetch(`/api/jinky/cua/confirmations/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ approved }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'Could not submit CUA confirmation.');
      setCuaStopMessage(approved ? 'Approved high-impact CUA action.' : 'Declined high-impact CUA action; stopping session.');
      await loadCuaStatus(false);
    } catch (error) {
      setCuaError(error instanceof Error ? error.message : 'Could not submit CUA confirmation.');
    } finally {
      setCuaConfirmBusyId(null);
    }
  };

  useEffect(() => {
    if (!cuaLiveBusy && !cuaStatus?.activeSession) return;
    const timer = window.setInterval(() => {
      void loadCuaStatus(false);
    }, 1500);
    return () => window.clearInterval(timer);
  }, [cuaLiveBusy, cuaStatus?.activeSession?.sessionId]);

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

  const submitPreparedPlan = async (plan: unknown, reviewMessage: string, fallbackError: string) => {
    setTaskBusy(true);
    setTaskError('');
    setLastBlockedPlan(null);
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
        body: JSON.stringify({ plan }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.approvalId || !payload?.preview) {
        throw new Error(payload?.error || payload?.errors?.join(' ') || fallbackError);
      }
      setPrepared(payload);
      setTaskMessage(reviewMessage);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : fallbackError);
    } finally {
      setTaskBusy(false);
    }
  };

  const prepareImageTask = async () => {
    try {
      const plan = createJinkyImageStudioTaskPlan(generationPrompts);
      await submitPreparedPlan(plan, 'Review the exact prompt and settings below. No image generation has started.', 'Unable to prepare the Image Studio task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the Image Studio task.');
    }
  };

  const prepareRenderStudioTask = async () => {
    try {
      const plan = createJinkyRenderStudioTaskPlan({ prompt: initialBrief });
      await submitPreparedPlan(plan, 'Review the Jinkymark Render Studio (SD WebUI Forge) prompt and settings below. No image generation has started.', 'Unable to prepare the Render Studio task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the Render Studio task.');
    }
  };

  const prepareRenderStudioFromForm = async () => {
    try {
      const rawSeed = renderSeed.trim();
      const plan = createJinkyRenderStudioTaskPlan({
        prompt: renderPrompt,
        negativePrompt: renderNegativePrompt,
        width: Number(renderWidth),
        height: Number(renderHeight),
        steps: Number(renderSteps),
        cfg: Number(renderCfg),
        ...(rawSeed !== '' ? { seed: Number(rawSeed) } : {}),
      });
      await submitPreparedPlan(plan, 'Review the Jinkymark Render Studio (SD WebUI Forge) prompt and settings below. No image generation has started.', 'Unable to prepare the Render Studio task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the Render Studio task.');
    }
  };

  const prepareGifStoryPanelTask = async () => {
    try {
      const plan = createJinkyGifStoryPanelTaskPlan({ prompt: initialBrief });
      await submitPreparedPlan(plan, 'Review the GIF Maker still-panel prompt and settings below. No generation has started; animation/export remain native GIF Maker workflows.', 'Unable to prepare the GIF Story still-panel task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the GIF Story still-panel task.');
    }
  };

  const prepareGifStoryPanelFromForm = async () => {
    try {
      const plan = createJinkyGifStoryPanelTaskPlan({
        prompt: gifPanelPrompt,
        width: Number(gifPanelWidth),
        height: Number(gifPanelHeight),
        seed: Number(gifPanelSeed),
      });
      await submitPreparedPlan(plan, 'Review the GIF Maker still-panel prompt and settings below. No generation has started; animation/export remain native GIF Maker workflows.', 'Unable to prepare the GIF Story still-panel task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the GIF Story still-panel task.');
    }
  };

  const prepareAudioDeckCreateProjectFromForm = async () => {
    try {
      const plan = createJinkyAudioDeckCreateProjectTaskPlan({
        name: audioDeckProjectName,
        productionType: audioDeckProductionType,
      });
      await submitPreparedPlan(plan, 'Review the empty AudioDeck project details below. No scripts, speakers, media or jobs will be added.', 'Unable to prepare the AudioDeck project creation task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the AudioDeck project creation task.');
    }
  };

  const prepareAudioDeckAddSceneFromForm = async () => {
    try {
      const trimmedNotes = audioDeckSceneNotes.trim();
      const plan = createJinkyAudioDeckAddSceneTaskPlan({
        projectId: audioDeckSelectedProjectId,
        title: audioDeckSceneTitle,
        ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      });
      await submitPreparedPlan(plan, 'Review the AudioDeck scene details below. No scripts, speakers, media or jobs will be changed.', 'Unable to prepare the AudioDeck add-scene task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the AudioDeck add-scene task.');
    }
  };

  const prepareAudioDeckAddScriptRowFromForm = async () => {
    try {
      const plan = createJinkyAudioDeckAddScriptRowTaskPlan({
        projectId: audioDeckSelectedProjectId,
        sceneId: audioDeckTargetSceneId,
        text: audioDeckScriptText,
        ...(audioDeckTargetSpeakerId ? { speakerId: audioDeckTargetSpeakerId } : {}),
      });
      await submitPreparedPlan(plan, 'Review the draft AudioDeck script row below. Speech synthesis will not start.', 'Unable to prepare the AudioDeck add-script-row task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the AudioDeck add-script-row task.');
    }
  };

  const prepareAudioDeckAddSpeakerFromForm = async () => {
    try {
      const trimmedLanguage = audioDeckSpeakerLanguage.trim();
      const trimmedAccent = audioDeckSpeakerAccent.trim();
      const plan = createJinkyAudioDeckAddSpeakerTaskPlan({
        projectId: audioDeckSelectedProjectId,
        name: audioDeckSpeakerName,
        ...(trimmedLanguage ? { language: trimmedLanguage } : {}),
        ...(trimmedAccent ? { accent: trimmedAccent } : {}),
      });
      await submitPreparedPlan(plan, 'Review the metadata-only AudioDeck speaker profile below. No voice samples, engine selection or synthesis will run.', 'Unable to prepare the AudioDeck add-speaker task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the AudioDeck add-speaker task.');
    }
  };

  const prepareAudioDeckMarkRowReadyFromForm = async () => {
    try {
      const plan = createJinkyAudioDeckMarkScriptRowReadyTaskPlan({
        projectId: audioDeckSelectedProjectId,
        rowId: audioDeckTargetRowId,
      });
      await submitPreparedPlan(plan, 'Review the AudioDeck script row readiness change below. Speech synthesis will not start.', 'Unable to prepare the AudioDeck mark-ready task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the AudioDeck mark-ready task.');
    }
  };

  useEffect(() => {
    const task = autoPrepareTask ?? (autoPrepareImage ? 'image-generation' : null);
    if (!task || !initialBrief.trim()) return;
    if (task === 'render-studio-image') void prepareRenderStudioTask();
    else if (task === 'gif-story-panel') void prepareGifStoryPanelTask();
    else if (task === 'music-generation') void prepareMusicGenTask();
    else void prepareImageTask();
  }, [autoPrepareImage, autoPrepareTask, initialBrief]);

  const prepareInpaintTask = async () => {
    try {
      const plan = createJinkyImageStudioInpaintTaskPlan({
        sourceAsset: { assetId: inpaintSourceId, version: Number(inpaintSourceVer) },
        maskAsset: { assetId: inpaintMaskId, version: Number(inpaintMaskVer) },
        prompt: inpaintPrompt,
        inpaintMethod,
      });
      await submitPreparedPlan(plan, 'Review the pinned source/mask asset versions and prompt below. No inpainting has started.', 'Unable to prepare the Image Studio inpaint task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the Image Studio inpaint task.');
    }
  };

  const prepareBlenderTask = async () => {
    try {
      const plan = blenderWorkflow === 'styled'
        ? createJinkyBlenderStyledAssetTaskPlan({
            projectId: projectId || '',
            primitive: blenderStyledPrimitive,
            mode: blenderMode,
            modifier: blenderModifier,
            material: blenderMaterial,
            cameraAngle: blenderCameraAngle,
            resolution: blenderResolution,
          })
        : createJinkyBlenderPresetTaskPlan({
            projectId: projectId || '',
            primitive: blenderPrimitive,
            mode: blenderMode,
          });
      await submitPreparedPlan(
        plan,
        blenderWorkflow === 'styled'
          ? 'Review the bounded Blender styled asset plan below. No Blender process has started.'
          : 'Review the fixed Blender preset plan below. No Blender process has started.',
        'Unable to prepare the Blender preset task.',
      );
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the Blender preset task.');
    }
  };

  const prepareMusicGenTask = async () => {
    try {
      const plan = createJinkyMusicStudioTaskPlan({
        prompt: musicPrompt,
        style: musicStyle,
        mood: musicMood,
        tempo: musicTempo,
        durationSeconds: musicDuration,
      });
      await submitPreparedPlan(plan, 'Review the cached MusicGen Small plan below. No generation has started.', 'Unable to prepare the MusicGen task.');
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'Unable to prepare the MusicGen task.');
    }
  };

  const executeApprovedTicket = async (
    approvalId: string,
    planSnapshot: PreparedTask['preview']['plan'],
    overrideLowResources: boolean,
  ) => {
    const controller = new AbortController();
    taskAbortRef.current = controller;
    setCanCancelTask(true);
    let canOverrideThisError = false;
    try {
      const response = await fetch('/api/jinky/tasks/approve/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId, approved: true, allowLowResources: overrideLowResources }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        canOverrideThisError = payload?.code === 'resource-unavailable' && payload?.canOverrideResources === true;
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
          canOverrideThisError = payload?.code === 'resource-unavailable' && payload?.canOverrideResources === true;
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
      if (!completedPayload?.ok) {
        throw new Error('The task stream ended without completing successfully.');
      }
      const outputs = completedPayload?.result?.outputs;
      const outputList = outputs && typeof outputs === 'object' ? Object.values(outputs) as any[] : [];
      const generatedImages = outputList.flatMap((output: any) => Array.isArray(output?.images) ? output.images : []);
      const generatedAssets = outputList.flatMap((output: any) => Array.isArray(output?.assets) ? output.assets : []);
      const isImageGenPlan = planSnapshot.nodes.every(node => node.capabilityId === 'image-studio' && node.operation === 'generate');
      if (isImageGenPlan && generatedImages.length !== planSnapshot.nodes.length) {
        throw new Error('The task stream ended without all expected image results.');
      }
      setImages(generatedImages);
      setAssets(generatedAssets);
      const customMessage = outputList.find((output: any) => typeof output?.message === 'string')?.message;
      setTaskMessage(
        isImageGenPlan
          ? `Image Studio completed ${generatedImages.length} sequential image step(s). Each PNG is registered as a versioned shared asset.`
          : customMessage || `Task completed (${outputList.length} node result${outputList.length === 1 ? '' : 's'}).`,
      );
      const touchedAudioDeck = planSnapshot.nodes.some(node => node.capabilityId === 'audio-deck');
      setLastBlockedPlan(null);
      setPrepared(null);
      await loadTaskHistory();
      if (touchedAudioDeck) {
        if (audioDeckIndex) void loadAudioDeckProjects();
        if (audioDeckSelectedProjectId) void loadAudioDeckOutline(audioDeckSelectedProjectId);
      }
    } catch (error) {
      const aborted = error instanceof Error && error.name === 'AbortError';
      setLastBlockedPlan(!aborted && canOverrideThisError ? planSnapshot : null);
      setTaskError(aborted ? 'Cancellation requested. The server has been notified to stop the active task.' : error instanceof Error ? error.message : 'The task could not be completed.');
      setPrepared(null);
      await loadTaskHistory();
    } finally {
      taskAbortRef.current = null;
      setCanCancelTask(false);
    }
  };

  const decideTask = async (approved: boolean) => {
    if (!prepared) return;
    setTaskBusy(true);
    setTaskError('');
    setLastBlockedPlan(null);
    setTaskProgress([]);
    setTaskJobId('');
    setTaskMessage(approved ? 'Approval accepted. Checking resources and local studio health…' : 'Declining the task…');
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
      await executeApprovedTicket(prepared.approvalId, prepared.preview.plan, allowLowResources);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'The task could not be completed.');
      setPrepared(null);
    } finally {
      setTaskBusy(false);
    }
  };

  const retryWithLowResources = async () => {
    if (!lastBlockedPlan || taskBusy) return;
    const planSnapshot = lastBlockedPlan;
    setTaskBusy(true);
    setTaskError('');
    setLastBlockedPlan(null);
    setTaskProgress([]);
    setTaskJobId('');
    setTaskMessage('Re-preparing plan and running below the declared RAM/VRAM estimate at your request…');
    try {
      const response = await fetch('/api/jinky/tasks/prepare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: planSnapshot }),
      });
      const payload = await response.json();
      if (!response.ok || !payload?.approvalId || !payload?.preview) {
        throw new Error(payload?.error || payload?.errors?.join(' ') || 'Unable to re-prepare the task.');
      }
      await executeApprovedTicket(payload.approvalId, payload.preview.plan, true);
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : 'The task could not be completed.');
    } finally {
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
  const hasRenderStudio = Boolean(routes?.some(route => route.id === 'render-studio'));
  const hasGifStory = Boolean(routes?.some(route => route.id === 'gif-story'));
  const hasAudioDeck = Boolean(routes?.some(route => route.id === 'audio-deck'));
  const hasBlender = Boolean(routes?.some(route => route.id === 'blender'));
  const hasMusicStudio = Boolean(routes?.some(route => route.id === 'music-studio'));
  const hasApprovalWorkflow = hasImageStudio || hasRenderStudio || hasGifStory || hasAudioDeck || hasBlender || hasMusicStudio;

  const hasVisibleContent = showBriefControls || hasApprovalWorkflow || Boolean(prepared) || taskProgress.length > 0 || Boolean(taskMessage) || Boolean(taskError) || assets.length > 0 || images.length > 0 || Boolean(dagProposal) || Boolean(dagError);
  if (!hasVisibleContent) return null;

  const plannerBody = <>
    {showBriefControls && <>
    <p className="mt-2 text-[10px] text-slate-400">Suggest compatible studio capabilities for a mixed-media brief. Suggestions do not start engines or modify files. Availability describes implementation state, not live engine health.</p>
    <label className="mt-2 block text-[10px] text-slate-400">Creative brief
      <textarea value={brief} onChange={e => { setBrief(e.target.value); setGenerationPrompts([e.target.value]); setRoutes(null); setPrepared(null); setImages([]); setAssets([]); setTaskMessage(''); setTaskError(''); setLastBlockedPlan(null); setProjectLinkMessages({}); setProjectLinkErrors({}); setTaskProgress([]); }} maxLength={6000} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-slate-200" />
    </label>
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <button type="button" disabled={!brief.trim() || taskBusy} onClick={() => { setRoutes(planCreativeRequest(brief)); setPrepared(null); setImages([]); setTaskMessage(''); setTaskError(''); setLastBlockedPlan(null); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Suggest routes</button>
      <button type="button" disabled={!brief.trim() || dagBusy || taskBusy} onClick={() => void proposeAllInOneDag(brief)} className="rounded border border-cyan-600/60 bg-cyan-950/40 px-2 py-1 text-[10px] text-cyan-100 hover:bg-cyan-900/50 disabled:opacity-40">
        {dagBusy ? 'Building DAG…' : 'Propose All-in-One DAG'}
      </button>
      <button type="button" disabled={studioHealthBusy} onClick={() => void checkStudiosHealth()} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
        {studioHealthBusy ? 'Checking studios…' : 'Check studio health'}
      </button>
      <button type="button" aria-expanded={registryOpen} onClick={() => { const next = !registryOpen; setRegistryOpen(next); if (next && !registryAssets.length) void loadRegistryAssets(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {registryOpen ? 'Hide shared assets' : 'Inspect shared assets'}
      </button>
      <button type="button" aria-expanded={gifProjectsOpen} onClick={() => { const next = !gifProjectsOpen; setGifProjectsOpen(next); if (next && !gifProjects.length && !gifRunStatus) void loadGifStoryProjects(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {gifProjectsOpen ? 'Hide GIF Story' : 'GIF Story status'}
      </button>
      <button type="button" aria-expanded={audioDeckOpen} onClick={() => { const next = !audioDeckOpen; setAudioDeckOpen(next); if (next && !audioDeckIndex) void loadAudioDeckProjects(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {audioDeckOpen ? 'Hide AudioDeck' : 'AudioDeck projects'}
      </button>
      <button type="button" aria-expanded={musicInvOpen} onClick={() => { const next = !musicInvOpen; setMusicInvOpen(next); if (next && !musicInv) void loadMusicInventory(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {musicInvOpen ? 'Hide Music inventory' : 'Music inventory'}
      </button>
      <button type="button" aria-expanded={streamInjectOpen} onClick={() => { const next = !streamInjectOpen; setStreamInjectOpen(next); if (next && !streamInjectSummary) void loadStreamInjectSummary(); }} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
        {streamInjectOpen ? 'Hide StreamInject' : 'StreamInject summary'}
      </button>
      <button type="button" aria-expanded={cuaOpen} onClick={() => { const next = !cuaOpen; setCuaOpen(next); if (next && !cuaStatus) void loadCuaStatus(); }} className={`rounded border px-2 py-1 text-[10px] hover:bg-slate-800 ${cuaStatus?.activeSession ? 'border-amber-500 text-amber-200' : 'border-slate-700 text-slate-300'}`}>
        {cuaStatus?.activeSession && <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400 align-middle" aria-hidden="true" />}
        {cuaOpen ? 'Hide CUA status' : cuaStatus?.activeSession ? 'CUA status · Active' : 'CUA status'}
      </button>
      <InfoTooltip
        label="Read-Only Studio Health, Inventory & CUA Status"
        description="Checks live local status across Render Studio (Forge), Image Studio (ComfyUI), Music Studio (ACE-Step), GIF Story, Blender, StreamInject Studio, AudioDeck, and the Shared Creative Asset Registry on demand, plus read-only GIF Story projects and live run progress, AudioDeck project counts, cached Music Studio engines/tracks, StreamInject FFmpeg/project summaries, and Computer-Use Agent (CUA) safeguard/driver status. Never starts services, moves the pointer, installs native packages, loads models, creates default projects, exposes local file paths, or modifies assets."
      />
    </div>
    </>}
    {dagError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{dagError}</p>}
    {dagProposal && (
      <section className="mt-2 rounded border border-cyan-700/50 bg-[#0B0F15] p-2 space-y-2" aria-label="Proposed All-in-One DAG">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <strong className="text-cyan-200">All-in-One DAG proposal ({dagProposal.nodeReadiness.length} stage{dagProposal.nodeReadiness.length === 1 ? '' : 's'})</strong>
          {dagProposal.ok && dagProposal.preview && dagProposal.allExecutorsRegistered && (
            <button
              type="button"
              disabled={taskBusy}
              onClick={() => void prepareProposedDag()}
              className="rounded border border-emerald-500/50 bg-emerald-950/50 px-2 py-0.5 text-[10px] text-emerald-100 hover:bg-emerald-900/60 disabled:opacity-40"
            >
              Prepare DAG for Approval
            </button>
          )}
        </div>
        {dagProposal.nodeReadiness.length > 0 && (
          <ol className="space-y-1 text-[10px]">
            {dagProposal.nodeReadiness.map((node, index) => (
              <li key={node.nodeId} className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#111720] px-2 py-1">
                <span className="font-mono text-slate-200">{index + 1}. {node.nodeId} · {node.capabilityId}:{node.operation}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-[10px]">
                  {node.dependsOn.length > 0 && <span className="text-slate-400">after {node.dependsOn.join(', ')}</span>}
                  <span className={node.executorRegistered ? 'text-emerald-300' : 'text-amber-300'}>
                    {node.executorRegistered ? 'executor ready' : 'no executor'}
                  </span>
                  <span className={node.health === 'available' ? 'text-emerald-300' : node.health === 'unavailable' ? 'text-rose-300' : 'text-slate-400'}>
                    health: {node.health}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        )}
        {dagProposal.unmatchedClauses.length > 0 && (
          <p className="text-[10px] text-amber-200">Unmatched step(s): {dagProposal.unmatchedClauses.join(' | ')}</p>
        )}
        {dagProposal.errors.length > 0 && (
          <p className="text-[10px] text-rose-300">{dagProposal.errors.join(' ')}</p>
        )}
        <p className="text-[10px] text-slate-500">Advisory only · Auto-executes: no · Requires explicit one-use approval before dispatch.</p>
      </section>
    )}
    {studioHealthError && <p role="alert" className="mt-2 text-[10px] text-rose-300">{studioHealthError}</p>}
    {studioHealth && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="Live local studio health">
        <div className="flex items-center justify-between gap-2 text-[10px]">
          <strong className="text-slate-200">Live local studio health</strong>
          <span className="text-slate-500">Checked {new Date(studioHealth.checkedAt).toLocaleTimeString()}</span>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
          {([
            ['Render Studio', studioHealth.renderStudio],
            ['Image Studio', studioHealth.imageStudio],
            ['Music Studio', studioHealth.musicStudio],
            ['GIF Story', studioHealth.gifStory],
            ['Blender', studioHealth.blender],
            ['StreamInject', studioHealth.streamInject],
            ['AudioDeck', studioHealth.audioDeck],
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
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="GIF Story run progress and project index">
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[10px] text-slate-200">GIF Story run progress &amp; projects ({gifProjectsTotal})</strong>
          <button type="button" disabled={gifProjectsBusy} onClick={() => void loadGifStoryProjects()} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
            {gifProjectsBusy ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {gifRunStatus && (
          <div className="flex flex-wrap items-center gap-2 rounded border border-slate-800/90 px-2 py-1 text-[9px]">
            <span className={gifRunStatus.active ? 'text-sky-300' : gifRunStatus.cancelling ? 'text-amber-300' : 'text-slate-300'}>
              Run: {gifRunStatus.stageLabel}
            </span>
            {gifRunStatus.steps > 0 && (
              <span className="text-slate-400">Step {gifRunStatus.step}/{gifRunStatus.steps}</span>
            )}
            <span className="text-slate-500">
              still:{gifRunStatus.stages.still} · animate:{gifRunStatus.stages.animate} · encode:{gifRunStatus.stages.encode}
            </span>
            {gifRunStatus.queueRemaining > 0 && (
              <span className="text-amber-300">Queue: {gifRunStatus.queueRemaining}</span>
            )}
          </div>
        )}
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
    {audioDeckOpen && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="AudioDeck read-only project index">
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[10px] text-slate-200">AudioDeck projects ({audioDeckIndex?.projects.length ?? 0})</strong>
          <button type="button" disabled={audioDeckBusy} onClick={() => void loadAudioDeckProjects()} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
            {audioDeckBusy ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {audioDeckError && <p role="alert" className="text-[10px] text-rose-300">{audioDeckError}</p>}
        {audioDeckIndex && !audioDeckError && audioDeckIndex.projects.length === 0 && (
          <p className="text-[10px] text-slate-500">No AudioDeck projects exist yet. Read-only inspection did not create one.</p>
        )}
        {audioDeckIndex && audioDeckIndex.projects.length > 0 && (
          <ul className="max-h-40 divide-y divide-slate-800/80 overflow-y-auto rounded border border-slate-800">
            {audioDeckIndex.projects.map(project => (
              <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-[10px]">
                <span className="min-w-0 truncate font-medium text-slate-200">{project.name}</span>
                <span className="shrink-0 text-slate-500">
                  {project.productionType} · {project.counts.scenes} sc · {project.counts.scriptRows} rows · {project.counts.speakers} spk · {project.counts.generationJobs} jobs
                </span>
              </li>
            ))}
          </ul>
        )}
        {audioDeckIndex && audioDeckIndex.unreadableProjectFiles > 0 && (
          <p className="text-[9px] text-amber-300">{audioDeckIndex.unreadableProjectFiles} unreadable project file(s) skipped.</p>
        )}
        {audioDeckIndex?.truncated && (
          <p className="text-[9px] text-slate-500">Project list truncated to the first 50 entries.</p>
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
    {streamInjectOpen && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-1.5" aria-label="StreamInject Studio read-only summary">
        <div className="flex items-center justify-between gap-2">
          <strong className="text-[10px] text-slate-200">StreamInject Studio capabilities &amp; projects</strong>
          <button type="button" disabled={streamInjectBusy} onClick={() => void loadStreamInjectSummary()} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
            {streamInjectBusy ? 'Loading…' : 'Refresh'}
          </button>
        </div>
        {streamInjectError && <p role="alert" className="text-[10px] text-rose-300">{streamInjectError}</p>}
        {streamInjectSummary && (
          <div className="space-y-1.5 text-[10px]">
            {streamInjectSummary.statusError && <p className="text-amber-300">{streamInjectSummary.statusError}</p>}
            {streamInjectSummary.status && (
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[9px]">
                  <span className={streamInjectSummary.canRenderMp4 ? 'text-emerald-300' : 'text-amber-300'}>
                    MP4 render: {streamInjectSummary.canRenderMp4 ? 'ready' : 'unavailable'}
                  </span>
                  {streamInjectSummary.status.ffmpegVersion && (
                    <span className="text-slate-400">{streamInjectSummary.status.ffmpegVersion}</span>
                  )}
                  <span className="text-slate-500">Checked {new Date(streamInjectSummary.checkedAt).toLocaleTimeString()}</span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {Object.entries(streamInjectSummary.status.encoders).map(([name, ok]) => (
                    <span key={`enc-${name}`} className={`rounded border px-1.5 py-0.5 text-[9px] ${ok ? 'border-emerald-800/70 text-emerald-300' : 'border-slate-800 text-slate-500'}`}>
                      {name}: {ok ? 'ok' : 'missing'}
                    </span>
                  ))}
                  {Object.entries(streamInjectSummary.status.filters).map(([name, ok]) => (
                    <span key={`flt-${name}`} className={`rounded border px-1.5 py-0.5 text-[9px] ${ok ? 'border-sky-900/70 text-sky-300' : 'border-slate-800 text-slate-500'}`}>
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {streamInjectSummary.projectsError && <p className="text-amber-300">{streamInjectSummary.projectsError}</p>}
            {!streamInjectSummary.projectsError && streamInjectSummary.projects.length === 0 && (
              <p className="text-slate-500">No StreamInject projects returned yet.</p>
            )}
            {!streamInjectSummary.projectsError && streamInjectSummary.seeded && (
              <p className="text-[9px] text-slate-400">No saved StreamInject projects yet; showing the default starter scene only.</p>
            )}
            {streamInjectSummary.projects.length > 0 && (
              <ul className="max-h-36 divide-y divide-slate-800/80 overflow-y-auto rounded border border-slate-800">
                {streamInjectSummary.projects.map(project => (
                  <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 px-2 py-1">
                    <span className="min-w-0 truncate text-slate-200">{project.name}</span>
                    <span className="shrink-0 text-slate-500">
                      {project.aspect} · {project.width}×{project.height} · {project.fps} fps · {project.durationSec}s · {project.layerCount}L/{project.captionCount}C
                      {(project.hasPrimaryAudio || project.hasBgmAudio) ? ` · ${[project.hasPrimaryAudio ? 'audio' : '', project.hasBgmAudio ? 'BGM' : ''].filter(Boolean).join('+')}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {streamInjectSummary.projectsTruncated && (
              <p className="text-[9px] text-slate-500">Showing first {streamInjectSummary.projects.length} of {streamInjectSummary.totalProjects} projects.</p>
            )}
          </div>
        )}
      </section>
    )}
    {cuaStatus?.activeSession && (
      <div role="status" aria-live="assertive" className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded border border-amber-500/70 bg-amber-950/35 px-2.5 py-1.5 text-[10px] text-amber-100">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-block h-2 w-2 shrink-0 animate-pulse rounded-full bg-amber-400" aria-hidden="true" />
          <span className="truncate font-semibold">
            CUA {cuaStatus.activeSession.mode === 'dry-run' ? 'Dry-Run' : 'Live Control'} Active · Step {cuaStatus.activeSession.currentStep}/{cuaStatus.activeSession.maxSteps}
          </span>
          {cuaStatus.activeSession.lastAction && <span className="truncate text-amber-200/80">Last: {cuaStatus.activeSession.lastAction}</span>}
        </div>
        <button type="button" onClick={() => void triggerCuaEmergencyStop()} className="shrink-0 rounded border border-rose-500 bg-rose-900/60 px-2 py-0.5 text-[10px] font-semibold text-rose-100 hover:bg-rose-800">
          Emergency Stop
        </button>
      </div>
    )}
    {cuaOpen && (
      <section className="mt-2 rounded border border-slate-700/80 bg-[#0B0F15] p-2 space-y-2" aria-label="Computer-Use Agent runtime status">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <strong className="text-[10px] text-slate-200">Computer-Use Agent (CUA) status</strong>
            <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] ${cuaStatus?.activeSession ? 'border-amber-500/70 text-amber-200' : 'border-slate-700 text-slate-400'}`}>
              <span className={`inline-block h-1.5 w-1.5 rounded-full ${cuaStatus?.activeSession ? 'animate-pulse bg-amber-400' : 'bg-slate-500'}`} aria-hidden="true" />
              {cuaStatus?.activeSession ? 'Active' : 'Idle'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" disabled={cuaDryRunBusy || Boolean(cuaStatus?.activeSession)} onClick={() => void runCuaDryRun()} className="rounded border border-sky-800 px-1.5 py-0.5 text-[9px] text-sky-200 hover:bg-sky-950/60 disabled:opacity-40" title="Exercises schema validation, DPI click marker, redaction policy, and audit logging on a synthetic frame with zero OS input or external calls.">
              {cuaDryRunBusy ? 'Running dry-run…' : 'Run safeguard dry-run'}
            </button>
            <button type="button" disabled={cuaAudit.length === 0} onClick={() => void clearCuaAudit()} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40" title="Clears the in-memory CUA audit log and click-marker preview.">
              Clear audit
            </button>
            <button type="button" disabled={!cuaStatus?.activeSession} onClick={() => void triggerCuaEmergencyStop()} className="rounded border border-rose-800 px-1.5 py-0.5 text-[9px] text-rose-200 hover:bg-rose-950/60 disabled:opacity-40">
              Emergency Stop
            </button>
            <button type="button" disabled={cuaBusy} onClick={() => void loadCuaStatus(true)} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
              {cuaBusy ? 'Loading…' : 'Refresh'}
            </button>
          </div>
        </div>
        {cuaStopMessage && <p className="text-[10px] text-amber-200">{cuaStopMessage}</p>}
        {cuaError && <p role="alert" className="text-[10px] text-rose-300">{cuaError}</p>}
        {cuaStatus?.pendingConfirmations && cuaStatus.pendingConfirmations.length > 0 && (
          <div role="alertdialog" aria-label="Pending high-impact CUA action confirmations" className="space-y-1.5 rounded border border-rose-500/80 bg-rose-950/35 p-2 text-[10px]">
            <p className="font-semibold text-rose-100">High-impact action awaiting your approval (auto-declines in 60s)</p>
            {cuaStatus.pendingConfirmations.map(item => (
              <div key={item.id} className="space-y-1 rounded border border-rose-700/70 bg-[#0B0F15] p-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-amber-200">Step #{item.step}: {item.preview}</span>
                  <span className="text-[9px] text-slate-400">Expires {new Date(item.expiresAt).toLocaleTimeString()}</span>
                </div>
                <p className="text-[9px] text-slate-300">Reason: {item.rationale}</p>
                <p className="text-[9px] text-rose-300">{item.reasons.join(' · ')}</p>
                <div className="flex gap-1.5">
                  <button type="button" disabled={cuaConfirmBusyId === item.id} onClick={() => void decideCuaConfirmation(item.id, true)} className="rounded border border-emerald-600 bg-emerald-950/70 px-2 py-0.5 text-[9px] font-semibold text-emerald-200 hover:bg-emerald-900 disabled:opacity-40">
                    Approve action
                  </button>
                  <button type="button" disabled={cuaConfirmBusyId === item.id} onClick={() => void decideCuaConfirmation(item.id, false)} className="rounded border border-rose-600 bg-rose-950/70 px-2 py-0.5 text-[9px] font-semibold text-rose-200 hover:bg-rose-900 disabled:opacity-40">
                    Decline &amp; Stop
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {cuaStatus && (
          <div className="space-y-2 text-[10px]">
            <div className="flex flex-wrap items-center gap-2 text-[9px]">
              <span className={cuaStatus.mode === 'ready' ? 'text-emerald-300' : 'text-amber-300'}>
                Mode: {cuaStatus.mode === 'ready' ? 'Ready for live Windows control' : 'Core safeguards only (needs Windows GUI + vision provider)'}
              </span>
              <span className="text-slate-400">Host: {cuaStatus.platform} ({cuaStatus.hasGuiDisplay ? 'GUI detected' : 'headless / no display'})</span>
              <span className="text-slate-400">Approved packages installed: {cuaStatus.nativePackagesInstalled ? 'yes' : 'no'}</span>
              <span className="text-slate-400">Audit entries: {cuaStatus.auditEntryCount}</span>
              <span className="text-slate-500">Checked {new Date(cuaStatus.checkedAt).toLocaleTimeString()}</span>
            </div>
            <div className="rounded border border-slate-800 bg-[#080B10] p-2 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[9px] font-semibold text-slate-200">Live desktop control (consent-gated)</span>
                <span className="text-[9px] text-slate-500">Always prefer direct PanelForge studio APIs when available.</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="text"
                  value={cuaLiveGoal}
                  onChange={e => setCuaLiveGoal(e.target.value)}
                  placeholder="Describe the bounded desktop goal (e.g. Open Export dialog and pause)"
                  className="min-w-[200px] flex-1 rounded border border-slate-700 bg-[#0D121A] px-2 py-1 text-[10px] text-slate-100 placeholder:text-slate-500"
                />
                <label className="flex items-center gap-1 text-[9px] text-slate-300">
                  Max steps
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={cuaLiveMaxSteps}
                    onChange={e => setCuaLiveMaxSteps(Math.max(1, Math.min(25, Number(e.target.value) || 1)))}
                    className="w-12 rounded border border-slate-700 bg-[#0D121A] px-1.5 py-0.5 text-[10px] text-slate-100"
                  />
                </label>
                <button
                  type="button"
                  disabled={cuaLiveBusy || cuaStatus.mode !== 'ready' || !cuaLiveConsent || !cuaLiveGoal.trim() || Boolean(cuaStatus.activeSession)}
                  onClick={() => void startCuaLiveSession()}
                  className="rounded border border-amber-600 bg-amber-950/50 px-2 py-1 text-[9px] font-semibold text-amber-100 hover:bg-amber-900/60 disabled:opacity-40"
                >
                  {cuaLiveBusy ? 'Running live session…' : 'Start live session'}
                </button>
              </div>
              <label className="flex items-center gap-1.5 text-[9px] text-slate-300">
                <input type="checkbox" checked={cuaLiveConsent} onChange={e => setCuaLiveConsent(e.target.checked)} />
                I consent to Jinky capturing redacted frames and executing validated mouse/keyboard actions (press Ctrl+Shift+Escape or Emergency Stop to abort immediately).
              </label>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
              {([
                ['Screen capture', cuaStatus.drivers.screenCapture],
                ['Input control', cuaStatus.drivers.inputControl],
                ['Accessibility', cuaStatus.drivers.accessibility],
                ['Vision provider', cuaStatus.drivers.visionProvider],
              ] as Array<[string, CuaDriverStatus]>).map(([label, driver]) => (
                <div key={label} className="rounded border border-slate-800 px-2 py-1 text-[10px]">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-medium text-slate-200">{label}</span>
                    <span className={driver.available ? 'text-emerald-300' : 'text-amber-300'}>
                      {driver.available ? (driver.dryRun ? 'dry-run' : 'available') : 'unavailable'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[9px] text-slate-500" title={driver.reason || driver.provider}>
                    {driver.reason || driver.provider}
                  </p>
                </div>
              ))}
            </div>
            {cuaStatus.packages?.length > 0 && (
              <div className="space-y-1">
                <p className="text-[9px] font-medium text-slate-300">Approved native packages (global stop hotkey: Ctrl+Shift+Escape on Windows GUI)</p>
                <div className="grid gap-1 sm:grid-cols-2">
                  {cuaStatus.packages.map(pkg => (
                    <div key={pkg.name} className="rounded border border-slate-800/90 px-2 py-1 text-[9px]">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-medium text-slate-200">{pkg.name} <span className="text-slate-500">@{pkg.version} ({pkg.license})</span></span>
                        <span className={pkg.loadable ? 'text-emerald-300' : pkg.installed ? 'text-amber-300' : 'text-rose-300'}>
                          {pkg.loadable ? 'loaded' : pkg.installed ? 'needs GUI' : 'missing'}
                        </span>
                      </div>
                      <p className="mt-0.5 text-slate-500">{pkg.reason || pkg.purpose}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded border border-slate-800 p-1.5">
                <p className="mb-1 text-[9px] font-medium text-slate-300">Click-marker preview (normalized 16:9)</p>
                <div className="relative aspect-video w-full overflow-hidden rounded border border-slate-800 bg-[#05080D]">
                  {cuaAudit.filter(entry => entry.marker).length === 0 ? (
                    <span className="absolute inset-0 flex items-center justify-center text-[9px] text-slate-600">No click markers recorded yet</span>
                  ) : (
                    cuaAudit.filter(entry => entry.marker).slice(0, 12).map((entry, idx) => (
                      <span
                        key={entry.id}
                        title={`Step ${entry.step}: ${entry.actionType} (${entry.outcome})`}
                        style={{ left: `${entry.marker!.normalizedX * 100}%`, top: `${entry.marker!.normalizedY * 100}%` }}
                        className={`absolute flex h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border text-[7px] font-bold ${idx === 0 ? 'border-amber-300 bg-amber-500/80 text-slate-950' : 'border-sky-400/70 bg-sky-500/40 text-sky-100'}`}
                      >
                        {entry.step}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <div className="rounded border border-slate-800 p-1.5">
                <p className="mb-1 text-[9px] font-medium text-slate-300">Recent audit log (latest {cuaAudit.length})</p>
                {cuaAudit.length === 0 ? (
                  <p className="text-[9px] text-slate-600">No CUA actions have been executed or blocked in this session.</p>
                ) : (
                  <ul className="max-h-24 space-y-1 overflow-y-auto text-[9px]">
                    {cuaAudit.slice(0, 10).map(entry => (
                      <li key={entry.id} className="flex items-start justify-between gap-2 border-b border-slate-800/60 pb-0.5 last:border-b-0">
                        <span className="min-w-0 truncate text-slate-300" title={entry.detail}>
                          #{entry.step} {entry.actionType} — {entry.detail}
                        </span>
                        <span className={entry.outcome === 'executed' ? 'text-emerald-300' : entry.outcome === 'blocked' || entry.outcome === 'stopped' ? 'text-amber-300' : 'text-slate-400'}>
                          {entry.outcome}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <p className="text-[9px] text-slate-400">
              Allowed actions ({cuaStatus.safeguards.allowedActions.length}): {cuaStatus.safeguards.allowedActions.join(', ')} ·
              Max steps: {cuaStatus.safeguards.maxSteps} · Rolling frames: {cuaStatus.safeguards.maxRollingFrames} ·
              Stuck-loop stop: {cuaStatus.safeguards.stuckLoopThreshold} repeats · Mouse interrupt: {cuaStatus.safeguards.mouseInterruptThresholdPx} px
            </p>
            <p className="text-[9px] text-slate-500">{cuaStatus.approvalNote}</p>
          </div>
        )}
      </section>
    )}
    {showBriefControls && routes && (routes.length ? <ul className="mt-2 space-y-1 text-[10px] text-slate-300">{routes.map(route => { const operations = route.operations.map(operation => ({ id: operation, connected: Boolean(taskRouteCatalogue?.capabilities.find(item => item.id === route.id)?.operations.find(item => item.id === operation)?.executorRegistered) })); return <li key={route.id} className="rounded border border-slate-700 p-2"><strong>{route.purpose}</strong> · catalogue: {route.availability} · {route.resource}<p>{route.notes}</p><p className="mt-1 text-[10px]">{operations.map(item => `${item.id}: ${taskRouteCatalogue ? (item.connected ? 'executor connected' : 'no task executor') : 'connection not verified'}`).join(' · ')}</p></li>; })}</ul> : <p className="mt-2 text-[10px] text-slate-400">No matching capability found. Refine the brief.</p>)}
    {routes && hasImageStudio && <section className="mt-3 rounded border border-sky-800/60 bg-sky-950/20 p-2 space-y-2">
      <h4 className="text-xs font-semibold text-slate-100">Approval-gated Image Studio generation</h4>
      <p className="text-[10px] text-slate-300">Prepare a one-image task using the existing ComfyUI generation route. Defaults: 1024×1024, 25 steps, CFG 6.5. The adapter does not upload references, change models or purge VRAM. Generation starts only after you review and approve the exact plan.</p>
      <div className="rounded border border-slate-700 p-2">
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
      {!prepared && <button type="button" disabled={taskBusy || !brief.trim() || generationPrompts.some(prompt => !prompt.trim())} onClick={prepareImageTask} className="rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare generation for approval'}</button>}
      <details className="rounded border border-slate-700/80 bg-[#0B0F15]/60 p-2">
        <summary className="cursor-pointer text-[10px] font-semibold text-slate-200">Inpaint with two exact shared asset versions</summary>
        <p className="mt-1 text-[10px] text-slate-400">Pins one source image (PNG/JPEG/WebP) and one PNG mask asset from the Shared Creative Asset Registry. Rights remain Unverified until audited.</p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label className="text-[10px] text-slate-300">Source assetId
            <input value={inpaintSourceId} onChange={e => setInpaintSourceId(e.target.value)} list="jinky-registry-asset-ids" placeholder="source-asset-id" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
          </label>
          <label className="text-[10px] text-slate-300">Source version
            <input type="number" min={1} value={inpaintSourceVer} onChange={e => setInpaintSourceVer(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
          </label>
          <label className="text-[10px] text-slate-300">Mask PNG assetId
            <input value={inpaintMaskId} onChange={e => setInpaintMaskId(e.target.value)} list="jinky-registry-asset-ids" placeholder="mask-asset-id" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
          </label>
          <label className="text-[10px] text-slate-300">Mask version
            <input type="number" min={1} value={inpaintMaskVer} onChange={e => setInpaintMaskVer(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
          </label>
        </div>
        <datalist id="jinky-registry-asset-ids">
          {registryAssets.map(item => <option key={`${item.assetId}:${item.version}`} value={item.assetId}>{item.name} v{item.version}</option>)}
        </datalist>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          <label className="sm:col-span-2 text-[10px] text-slate-300">Inpaint prompt
            <input value={inpaintPrompt} maxLength={6000} onChange={e => setInpaintPrompt(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
          </label>
          <label className="text-[10px] text-slate-300">Method
            <select value={inpaintMethod} onChange={e => setInpaintMethod(e.target.value as ImageStudioInpaintMethod)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {INPAINT_METHODS.map(method => <option key={method} value={method}>{method}</option>)}
            </select>
          </label>
        </div>
        {!prepared && <button type="button" disabled={taskBusy || !inpaintSourceId.trim() || !inpaintMaskId.trim() || !inpaintPrompt.trim()} onClick={() => void prepareInpaintTask()} className="mt-2 rounded border border-sky-700 px-2 py-1 text-[10px] text-sky-100 disabled:opacity-40">Prepare inpaint for approval</button>}
      </details>
    </section>}
    {routes && hasRenderStudio && <section className="mt-3 rounded border border-amber-800/60 bg-amber-950/20 p-2 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-100">Approval-gated Jinkymark Render Studio image</h4>
        <InfoTooltip
          label="Bounded SD WebUI Forge txt2img"
          description="Requests exactly one prompt-only PNG through the local SD WebUI Forge route (http://127.0.0.1:7860) and publishes it as a versioned shared asset. Model switching, img2img, inpainting, reference prompts, face swap, Hires.fix and batch jobs are excluded. Model and output rights remain Unverified."
        />
      </div>
      <p className="text-[10px] text-slate-300">Generates one txt2img PNG (256–1024px, multiples of 8; 1–40 steps; CFG 1–20; optional seed). Batch size is fixed to 1 and Hires.fix is disabled. Rights remain Unverified.</p>
      <label className="block text-[10px] text-slate-300">Prompt
        <textarea value={renderPrompt} maxLength={6000} rows={2} disabled={taskBusy || Boolean(prepared)} onChange={e => setRenderPrompt(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 p-2 text-[10px] text-slate-200 disabled:opacity-60" />
      </label>
      <label className="block text-[10px] text-slate-300">Negative prompt (optional)
        <input value={renderNegativePrompt} maxLength={4000} disabled={taskBusy || Boolean(prepared)} onChange={e => setRenderNegativePrompt(e.target.value)} placeholder="optional" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
      </label>
      <div className="grid gap-2 sm:grid-cols-5">
        <label className="text-[10px] text-slate-300">Width
          <input type="number" min={256} max={1024} step={8} value={renderWidth} disabled={taskBusy || Boolean(prepared)} onChange={e => setRenderWidth(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
        <label className="text-[10px] text-slate-300">Height
          <input type="number" min={256} max={1024} step={8} value={renderHeight} disabled={taskBusy || Boolean(prepared)} onChange={e => setRenderHeight(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
        <label className="text-[10px] text-slate-300">Steps
          <input type="number" min={1} max={40} step={1} value={renderSteps} disabled={taskBusy || Boolean(prepared)} onChange={e => setRenderSteps(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
        <label className="text-[10px] text-slate-300">CFG
          <input type="number" min={1} max={20} step={0.5} value={renderCfg} disabled={taskBusy || Boolean(prepared)} onChange={e => setRenderCfg(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
        <label className="text-[10px] text-slate-300">Seed (optional)
          <input type="number" min={0} max={2000000000} step={1} value={renderSeed} disabled={taskBusy || Boolean(prepared)} onChange={e => setRenderSeed(e.target.value)} placeholder="random" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
      </div>
      {!prepared && <button type="button" disabled={taskBusy || !renderPrompt.trim()} onClick={() => void prepareRenderStudioFromForm()} className="rounded border border-amber-700 px-2 py-1 text-[10px] text-amber-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare Render Studio task for approval'}</button>}
    </section>}
    {routes && hasGifStory && <section className="mt-3 rounded border border-violet-800/60 bg-violet-950/20 p-2 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-100">Approval-gated GIF Story still panel</h4>
        <InfoTooltip
          label="Still-only GIF Maker panel"
          description="Generates one bounded still panel PNG (256–768px, multiples of 64) via the local GIF Story bridge with video_engine forced to none and registers it as a versioned shared asset. Animation, batch storyboards, interpolation and GIF/MP4/APNG export remain native GIF Maker workflows. Model and output rights remain Unverified."
        />
      </div>
      <p className="text-[10px] text-slate-300">Still-only PNG (256–768px, multiples of 64; seed 0–2,000,000,000). Animation, interpolation and export are excluded from this Jinky executor. Rights remain Unverified.</p>
      <label className="block text-[10px] text-slate-300">Panel prompt
        <textarea value={gifPanelPrompt} maxLength={3000} rows={2} disabled={taskBusy || Boolean(prepared)} onChange={e => setGifPanelPrompt(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 p-2 text-[10px] text-slate-200 disabled:opacity-60" />
      </label>
      <div className="grid gap-2 sm:grid-cols-3">
        <label className="text-[10px] text-slate-300">Width
          <input type="number" min={256} max={768} step={64} value={gifPanelWidth} disabled={taskBusy || Boolean(prepared)} onChange={e => setGifPanelWidth(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
        <label className="text-[10px] text-slate-300">Height
          <input type="number" min={256} max={768} step={64} value={gifPanelHeight} disabled={taskBusy || Boolean(prepared)} onChange={e => setGifPanelHeight(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
        <label className="text-[10px] text-slate-300">Seed
          <input type="number" min={0} max={2000000000} step={1} value={gifPanelSeed} disabled={taskBusy || Boolean(prepared)} onChange={e => setGifPanelSeed(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
      </div>
      {!prepared && <button type="button" disabled={taskBusy || !gifPanelPrompt.trim()} onClick={() => void prepareGifStoryPanelFromForm()} className="rounded border border-violet-700 px-2 py-1 text-[10px] text-violet-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare GIF Story panel for approval'}</button>}
    </section>}
    {routes && hasAudioDeck && <section className="mt-3 rounded border border-cyan-800/60 bg-cyan-950/20 p-2 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-slate-100">Approval-gated AudioDeck actions</h4>
        <InfoTooltip
          label="AudioDeck project & outline-backed tasks"
          description="Creates a new empty Unified AudioDeck project (audio-deck:create-project) or updates an existing project selected from the read-only outline (add-scene, add-script-row capped at 6,000 chars, metadata-only add-speaker, mark-script-row-ready). Spoken text, voice IDs, reference samples and asset paths are never read, and speech synthesis never starts automatically."
        />
      </div>
      <p className="text-[10px] text-slate-300">Create a blank AudioDeck project container below, or expand the outline-backed updater to add scenes, draft script rows, metadata-only speakers, or mark a draft row Ready.</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-[10px] text-slate-300">Project name
          <input value={audioDeckProjectName} maxLength={120} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckProjectName(e.target.value)} placeholder="e.g. Chapter 1 Narration" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
        </label>
        <label className="text-[10px] text-slate-300">Production type
          <select value={audioDeckProductionType} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckProductionType(e.target.value as AudioDeckProductionType)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60">
            {AUDIO_DECK_PRODUCTION_TYPES.map(type => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
      </div>
      {!prepared && <button type="button" disabled={taskBusy || !audioDeckProjectName.trim()} onClick={() => void prepareAudioDeckCreateProjectFromForm()} className="rounded border border-cyan-700 px-2 py-1 text-[10px] text-cyan-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare AudioDeck project for approval'}</button>}
      <details
        className="rounded border border-slate-700/80 bg-[#0B0F15]/60 p-2"
        onToggle={event => {
          if (event.currentTarget.open && !audioDeckIndex && !audioDeckBusy) void loadAudioDeckProjects();
        }}
      >
        <summary className="cursor-pointer text-[10px] font-semibold text-slate-200">Update an existing AudioDeck project (scene, script row, speaker, mark ready)</summary>
        <p className="mt-1 text-[10px] text-slate-400">Uses the read-only AudioDeck outline to populate dropdowns without typing UUIDs. Spoken text, voice IDs, reference samples and asset paths are never read.</p>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label className="min-w-[200px] flex-1 text-[10px] text-slate-300">AudioDeck project
            <select
              value={audioDeckSelectedProjectId}
              disabled={taskBusy || Boolean(prepared) || audioDeckBusy}
              onChange={e => {
                const nextId = e.target.value;
                setAudioDeckSelectedProjectId(nextId);
                void loadAudioDeckOutline(nextId);
              }}
              className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60"
            >
              <option value="">Select a project…</option>
              {(audioDeckIndex?.projects ?? []).map(project => (
                <option key={project.id} value={project.id}>
                  {project.name} ({project.productionType} · {project.counts.scenes} sc · {project.counts.scriptRows} rows · {project.counts.speakers} spk)
                </option>
              ))}
            </select>
          </label>
          <button type="button" disabled={audioDeckBusy} onClick={() => void loadAudioDeckProjects()} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
            {audioDeckBusy ? 'Loading…' : 'Refresh projects'}
          </button>
          {audioDeckSelectedProjectId && (
            <button type="button" disabled={audioDeckOutlineBusy} onClick={() => void loadAudioDeckOutline(audioDeckSelectedProjectId)} className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
              {audioDeckOutlineBusy ? 'Loading outline…' : 'Refresh outline'}
            </button>
          )}
        </div>
        {audioDeckError && <p role="alert" className="mt-1.5 text-[10px] text-rose-300">{audioDeckError}</p>}
        {audioDeckOutlineError && <p role="alert" className="mt-1.5 text-[10px] text-rose-300">{audioDeckOutlineError}</p>}
        {audioDeckIndex && audioDeckIndex.projects.length === 0 && !audioDeckBusy && !audioDeckError && (
          <p className="mt-1.5 text-[10px] text-slate-500">No AudioDeck projects exist yet. Create an empty project above first.</p>
        )}
        {audioDeckSelectedProjectId && audioDeckOutline && audioDeckOutline.id === audioDeckSelectedProjectId && (() => {
          const sortedScenes = [...audioDeckOutline.scenes].sort((a, b) => a.order - b.order);
          const sceneById = new Map(sortedScenes.map(scene => [scene.id, scene]));
          const speakerById = new Map(audioDeckOutline.speakers.map(speaker => [speaker.id, speaker]));
          const draftRows = [...audioDeckOutline.scriptRows]
            .filter(row => row.status === 'draft')
            .sort((a, b) => a.order - b.order);
          return (
            <div className="mt-2 space-y-2 border-t border-slate-800 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[9px] text-slate-400">
                <span>
                  Loaded: {audioDeckOutline.counts.scenes} scene{audioDeckOutline.counts.scenes === 1 ? '' : 's'} · {audioDeckOutline.scriptRows.length}/{audioDeckOutline.counts.scriptRows} script row ref{audioDeckOutline.counts.scriptRows === 1 ? '' : 's'} · {audioDeckOutline.counts.speakers} speaker{audioDeckOutline.counts.speakers === 1 ? '' : 's'}
                </span>
                {audioDeckOutline.scriptRowsPage.hasMore && (
                  <button type="button" disabled={audioDeckOutlineBusy} onClick={() => void loadAudioDeckOutline(audioDeckSelectedProjectId, { append: true })} className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                    {audioDeckOutlineBusy ? 'Loading…' : 'Load more rows'}
                  </button>
                )}
              </div>
              <label className="block text-[10px] text-slate-300">Action
                <select
                  value={audioDeckEditAction}
                  disabled={taskBusy || Boolean(prepared)}
                  onChange={e => setAudioDeckEditAction(e.target.value as AudioDeckEditAction)}
                  className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60 sm:w-auto"
                >
                  <option value="add-scene">Add scene</option>
                  <option value="add-script-row">Add draft script row</option>
                  <option value="add-speaker">Add metadata-only speaker</option>
                  <option value="mark-script-row-ready">Mark draft script row Ready</option>
                </select>
              </label>
              {audioDeckEditAction === 'add-scene' && (
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <label className="text-[10px] text-slate-300">Scene title
                      <input value={audioDeckSceneTitle} maxLength={160} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckSceneTitle(e.target.value)} placeholder="e.g. Opening Scene" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
                    </label>
                    <label className="text-[10px] text-slate-300">Notes (optional)
                      <input value={audioDeckSceneNotes} maxLength={1000} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckSceneNotes(e.target.value)} placeholder="optional staging notes" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
                    </label>
                  </div>
                  {!prepared && <button type="button" disabled={taskBusy || !audioDeckSceneTitle.trim()} onClick={() => void prepareAudioDeckAddSceneFromForm()} className="rounded border border-cyan-700 px-2 py-1 text-[10px] text-cyan-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare add-scene for approval'}</button>}
                </div>
              )}
              {audioDeckEditAction === 'add-script-row' && (
                <div className="space-y-2">
                  {sortedScenes.length === 0 ? (
                    <p className="text-[10px] text-amber-300">Add a scene first before creating a draft script row.</p>
                  ) : (
                    <>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <label className="text-[10px] text-slate-300">Scene
                          <select value={audioDeckTargetSceneId} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckTargetSceneId(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60">
                            {sortedScenes.map(scene => <option key={scene.id} value={scene.id}>#{scene.order + 1} · {scene.title}</option>)}
                          </select>
                        </label>
                        <label className="text-[10px] text-slate-300">Speaker (optional)
                          <select value={audioDeckTargetSpeakerId} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckTargetSpeakerId(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60">
                            <option value="">Unassigned</option>
                            {audioDeckOutline.speakers.map(speaker => <option key={speaker.id} value={speaker.id}>{speaker.name}{speaker.language ? ` (${speaker.language})` : ''}</option>)}
                          </select>
                        </label>
                      </div>
                      <label className="block text-[10px] text-slate-300">Draft script text ({audioDeckScriptText.length}/6,000)
                        <textarea value={audioDeckScriptText} maxLength={6000} rows={3} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckScriptText(e.target.value)} placeholder="Line to append as a draft row (never synthesized automatically)" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 p-2 text-[10px] text-slate-200 disabled:opacity-60" />
                      </label>
                      {!prepared && <button type="button" disabled={taskBusy || !audioDeckTargetSceneId || !audioDeckScriptText.trim()} onClick={() => void prepareAudioDeckAddScriptRowFromForm()} className="rounded border border-cyan-700 px-2 py-1 text-[10px] text-cyan-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare draft script row for approval'}</button>}
                    </>
                  )}
                </div>
              )}
              {audioDeckEditAction === 'add-speaker' && (
                <div className="space-y-2">
                  <div className="grid gap-2 sm:grid-cols-3">
                    <label className="text-[10px] text-slate-300">Speaker name
                      <input value={audioDeckSpeakerName} maxLength={120} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckSpeakerName(e.target.value)} placeholder="e.g. Narrator" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
                    </label>
                    <label className="text-[10px] text-slate-300">Language (optional)
                      <input value={audioDeckSpeakerLanguage} maxLength={80} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckSpeakerLanguage(e.target.value)} placeholder="e.g. en-GB" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
                    </label>
                    <label className="text-[10px] text-slate-300">Accent / notes (optional)
                      <input value={audioDeckSpeakerAccent} maxLength={160} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckSpeakerAccent(e.target.value)} placeholder="optional metadata" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60" />
                    </label>
                  </div>
                  <p className="text-[9px] text-slate-400">Metadata only: does not attach reference samples, select a voice engine, or synthesize audio.</p>
                  {!prepared && <button type="button" disabled={taskBusy || !audioDeckSpeakerName.trim()} onClick={() => void prepareAudioDeckAddSpeakerFromForm()} className="rounded border border-cyan-700 px-2 py-1 text-[10px] text-cyan-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare add-speaker for approval'}</button>}
                </div>
              )}
              {audioDeckEditAction === 'mark-script-row-ready' && (
                <div className="space-y-2">
                  {draftRows.length === 0 ? (
                    <p className="text-[10px] text-amber-300">
                      No draft script rows are in the loaded outline{audioDeckOutline.scriptRowsPage.hasMore ? ' page yet. Click Load more rows above to inspect more.' : '.'}
                    </p>
                  ) : (
                    <>
                      <label className="block text-[10px] text-slate-300">Draft script row
                        <select value={audioDeckTargetRowId} disabled={taskBusy || Boolean(prepared)} onChange={e => setAudioDeckTargetRowId(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-60">
                          {draftRows.map(row => {
                            const scene = sceneById.get(row.sceneId);
                            const speaker = row.speakerId ? speakerById.get(row.speakerId) : undefined;
                            return (
                              <option key={row.id} value={row.id}>
                                Row #{row.order + 1} · {scene ? scene.title : 'Scene'} · {speaker ? speaker.name : 'Unassigned'} (draft)
                              </option>
                            );
                          })}
                        </select>
                      </label>
                      <p className="text-[9px] text-slate-400">Marks the selected row Ready for later review without starting speech synthesis.</p>
                      {!prepared && <button type="button" disabled={taskBusy || !audioDeckTargetRowId} onClick={() => void prepareAudioDeckMarkRowReadyFromForm()} className="rounded border border-cyan-700 px-2 py-1 text-[10px] text-cyan-100 disabled:opacity-40">{taskBusy ? 'Preparing…' : 'Prepare mark-ready for approval'}</button>}
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })()}
      </details>
    </section>}
    {routes && hasBlender && <section className="mt-3 rounded border border-indigo-800/60 bg-indigo-950/20 p-2 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h4 className="text-xs font-semibold text-slate-100">Approval-gated Blender asset preset</h4>
          <InfoTooltip
            label="Blender asset workflows"
            description="Choose a fixed basic primitive or a bounded styled asset with modelling modifier, material look, camera angle, and render resolution. Uses only allowlisted server scripts with auto-execution disabled."
          />
        </div>
        <div className="inline-flex rounded border border-indigo-800/70 bg-[#0B0F15] p-0.5 text-[10px]">
          <button
            type="button"
            onClick={() => setBlenderWorkflow('primitive')}
            className={`rounded px-2 py-0.5 ${blenderWorkflow === 'primitive' ? 'bg-indigo-700/60 text-white' : 'text-slate-300 hover:text-white'}`}
          >
            Primitive
          </button>
          <button
            type="button"
            onClick={() => setBlenderWorkflow('styled')}
            className={`rounded px-2 py-0.5 ${blenderWorkflow === 'styled' ? 'bg-indigo-700/60 text-white' : 'text-slate-300 hover:text-white'}`}
          >
            Styled asset
          </button>
        </div>
      </div>
      <p className="text-[10px] text-slate-300">
        {blenderWorkflow === 'styled'
          ? 'Runs fixed geometry + modifier + material + camera framing presets through the configured local Blender executable. Arbitrary scripts and add-ons are rejected. Rights remain Unverified.'
          : 'Runs only fixed sphere, cube, cylinder, cone or torus presets through the configured local Blender executable. Arbitrary scripts and add-ons are rejected. Rights remain Unverified.'}
      </p>
      {blenderWorkflow === 'primitive' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-[10px] text-slate-300">Primitive
            <select value={blenderPrimitive} onChange={e => setBlenderPrimitive(e.target.value as BlenderPrimitivePreset)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {BLENDER_PRIMITIVES.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-[10px] text-slate-300">Output mode
            <select value={blenderMode} onChange={e => setBlenderMode(e.target.value as BlenderPresetMode)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {BLENDER_PRESET_MODES.map(mode => <option key={mode} value={mode}>{mode}</option>)}
            </select>
          </label>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-[10px] text-slate-300">Primitive
            <select value={blenderStyledPrimitive} onChange={e => setBlenderStyledPrimitive(e.target.value as BlenderStyledPrimitivePreset)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {BLENDER_STYLED_PRIMITIVES.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-[10px] text-slate-300">Modifier
            <select value={blenderModifier} onChange={e => setBlenderModifier(e.target.value as BlenderStyledModifierPreset)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {BLENDER_STYLED_MODIFIERS.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-[10px] text-slate-300">Material
            <select value={blenderMaterial} onChange={e => setBlenderMaterial(e.target.value as BlenderStyledMaterialPreset)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {BLENDER_STYLED_MATERIALS.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-[10px] text-slate-300">Camera angle
            <select value={blenderCameraAngle} onChange={e => setBlenderCameraAngle(e.target.value as BlenderStyledCameraAnglePreset)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {BLENDER_STYLED_CAMERA_ANGLES.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-[10px] text-slate-300">Resolution
            <select value={blenderResolution} onChange={e => setBlenderResolution(Number(e.target.value) as BlenderStyledResolutionPreset)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {BLENDER_STYLED_RESOLUTIONS.map(item => <option key={item} value={item}>{item}px</option>)}
            </select>
          </label>
          <label className="text-[10px] text-slate-300">Output mode
            <select value={blenderMode} onChange={e => setBlenderMode(e.target.value as BlenderPresetMode)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200">
              {BLENDER_PRESET_MODES.map(mode => <option key={mode} value={mode}>{mode}</option>)}
            </select>
          </label>
        </div>
      )}
      {!projectId && <p className="text-[10px] text-amber-300">Select or create an active Jinky project before preparing a Blender asset.</p>}
      {!prepared && <button type="button" disabled={taskBusy || !projectId} onClick={() => void prepareBlenderTask()} className="rounded border border-indigo-700 px-2 py-1 text-[10px] text-indigo-100 disabled:opacity-40">{blenderWorkflow === 'styled' ? 'Prepare Blender styled asset for approval' : 'Prepare Blender preset for approval'}</button>}
    </section>}
    {routes && hasMusicStudio && <section className="mt-3 rounded border border-emerald-800/60 bg-emerald-950/20 p-2 space-y-2">
      <h4 className="text-xs font-semibold text-slate-100">Approval-gated MusicGen Small instrumental</h4>
      <p className="text-[10px] text-slate-300">Uses only already-cached facebook/musicgen-small weights (1–30 seconds). Never downloads models; exact model/output rights remain Unverified.</p>
      <label className="block text-[10px] text-slate-300">Musical prompt
        <textarea value={musicPrompt} maxLength={3000} rows={2} onChange={e => setMusicPrompt(e.target.value)} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 p-2 text-[10px] text-slate-200" />
      </label>
      <div className="grid gap-2 sm:grid-cols-4">
        <label className="text-[10px] text-slate-300">Style
          <input value={musicStyle} maxLength={250} onChange={e => setMusicStyle(e.target.value)} placeholder="optional" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
        </label>
        <label className="text-[10px] text-slate-300">Mood
          <input value={musicMood} maxLength={120} onChange={e => setMusicMood(e.target.value)} placeholder="optional" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
        </label>
        <label className="text-[10px] text-slate-300">Tempo
          <input value={musicTempo} maxLength={40} onChange={e => setMusicTempo(e.target.value)} placeholder="optional" className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
        </label>
        <label className="text-[10px] text-slate-300">Duration (s)
          <input type="number" min={1} max={30} value={musicDuration} onChange={e => setMusicDuration(Math.max(1, Math.min(30, Number(e.target.value) || 15)))} className="mt-0.5 w-full rounded bg-[#0B0F15] border border-slate-700 px-2 py-1 text-[10px] text-slate-200" />
        </label>
      </div>
      {!prepared && <button type="button" disabled={taskBusy || !musicPrompt.trim()} onClick={() => void prepareMusicGenTask()} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Prepare MusicGen task for approval</button>}
    </section>}
    {(hasApprovalWorkflow || prepared || taskProgress.length > 0 || taskMessage || taskError || assets.length > 0 || images.length > 0) && <section className="mt-3 rounded border border-slate-700/80 bg-[#0B0F15]/40 p-2">
      {prepared && <div className="rounded border border-slate-700 p-2">
        <p className="text-[10px] font-semibold text-slate-100">{prepared.preview.plan.summary}</p>
        <ol className="mt-2 space-y-2">{prepared.preview.plan.nodes.map((node, index) => <li key={node.id} className="rounded border border-slate-700/70 p-2">
          <p className="text-[10px] font-semibold text-slate-200">{index + 1}. {node.capabilityId}:{node.operation} — {node.purpose}</p>
          {Boolean(node.inputs.prompt) && <p className="mt-1 whitespace-pre-wrap break-words text-[10px] text-slate-300">{String(node.inputs.prompt)}</p>}
          {Array.isArray(node.inputAssets) && node.inputAssets.length > 0 && (
            <p className="mt-1 text-[10px] text-sky-300">Pinned assets: {node.inputAssets.map(ref => `${ref.assetId}@v${ref.version}`).join(', ')}</p>
          )}
          <p className="mt-1 text-[10px] text-slate-500">{(node.dependsOn || []).length ? `after ${(node.dependsOn || []).join(', ')}` : 'first step'}</p>
        </li>)}</ol>
        <p className="mt-1 text-[10px] text-amber-200">Requires explicit approval ({prepared.preview.approvalsRequired.map(item => item.permission).join(', ') || 'review'}). Estimated VRAM metadata: {prepared.preview.declaredPeakDemand.estimatedVramMb === null ? 'unknown' : prepared.preview.declaredPeakDemand.estimatedVramMb + ' MB'}; this is a declared estimate, not live telemetry.</p>
        {prepared.preview.warnings.map((warning, index) => <p key={index} className="mt-1 text-[10px] text-slate-400">{warning}</p>)}
        <JinkyAgentFlowCanvas nodes={prepared.preview.plan.nodes} executionOrder={prepared.preview.executionOrder} progress={taskProgress} />
        <label className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-300">
          <input
            type="checkbox"
            checked={allowLowResources}
            disabled={taskBusy}
            onChange={e => setAllowLowResources(e.target.checked)}
            className="h-3 w-3 rounded border-slate-600 bg-[#0B0F15] accent-amber-500"
          />
          <span>Allow running below RAM/VRAM estimate (local engines like ComfyUI manage memory offloading)</span>
        </label>
        <div className="mt-2 flex gap-2">
          <button type="button" disabled={taskBusy} onClick={() => decideTask(true)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Approve and run</button>
          <button type="button" disabled={taskBusy} onClick={() => decideTask(false)} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Decline</button>
        </div>
      </div>}
      {taskMessage && <p className="mt-2 text-[10px] text-slate-300">{taskMessage}</p>}
      {canCancelTask && <button type="button" onClick={() => taskAbortRef.current?.abort()} className="mt-2 rounded border border-rose-800 px-2 py-1 text-[10px] text-rose-200">Stop task</button>}
      {taskProgress.length > 0 && <section className="mt-3 rounded border border-slate-700 p-2" aria-live="polite"><h4 className="text-xs font-semibold text-slate-100">Live Agent Flow</h4><ol className="mt-2 space-y-1">{taskProgress.map((event, index) => <li key={index} className="flex gap-2 text-[10px] text-slate-300"><span className={event.stage === 'failed' ? 'text-rose-300' : event.stage === 'completed' ? 'text-emerald-300' : 'text-sky-300'}>{event.stage}</span><span className="min-w-0 break-words">{event.nodeId ? event.nodeId + ' · ' : ''}{event.message}<span className="ml-1 text-slate-500">({event.completedNodeIds.length}/{event.totalNodes})</span></span></li>)}</ol>{taskJobId && <p className="mt-2 break-all text-[10px] text-slate-500">Saved task record: {taskJobId}</p>}</section>}
      <section className="mt-3 rounded border border-slate-700 p-2"><div className="flex items-center justify-between"><h4 className="text-xs font-semibold text-slate-100">Recent task history</h4><button type="button" onClick={() => void loadTaskHistory()} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-300">Refresh</button></div>{taskHistory.length ? <ul className="mt-2 space-y-1">{taskHistory.map(job => <li key={job.id} className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-300"><span>{job.summary} · {job.completedNodeIds.length}/{job.totalNodes} nodes · {new Date(job.createdAt).toLocaleString()}</span><span className={job.status === 'completed' ? 'text-emerald-300' : job.status === 'failed' ? 'text-rose-300' : job.status === 'cancelled' ? 'text-amber-300' : 'text-sky-300'}>{job.status}</span></li>)}</ul> : <p className="mt-2 text-[10px] text-slate-500">No approved task history yet.</p>}</section>
      {taskError && (
        <div role="alert" className="mt-2 space-y-1.5 rounded border border-rose-800/60 bg-rose-950/25 p-2">
          <p className="text-[10px] text-rose-300">{taskError}</p>
          {lastBlockedPlan && (
            <button
              type="button"
              disabled={taskBusy}
              onClick={() => void retryWithLowResources()}
              className="rounded border border-amber-600 bg-amber-950/50 px-2 py-1 text-[10px] font-medium text-amber-100 hover:bg-amber-900/60 disabled:opacity-40"
            >
              Run anyway (ignore RAM/VRAM estimate)
            </button>
          )}
        </div>
      )}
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
  </>;

  if (showBriefControls) {
    return (
      <details open={Boolean(routes)} className="mt-3 rounded border border-slate-700 p-2">
        <summary className="cursor-pointer text-xs text-slate-200">Creative route planner</summary>
        {plannerBody}
      </details>
    );
  }
  return <div className="mt-3 space-y-2">{plannerBody}</div>;
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Cpu,
  Download,
  Film,
  HardDrive,
  Layers,
  Loader2,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Square,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import { InfoTooltip } from '../help/InfoTooltip';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import {
  DEFAULT_GPU_VRAM_TIER,
  DEFAULT_VIDEO_PRESET_LEVEL,
  GPU_VRAM_TIERS,
  OFFLOAD_MODE_LABELS,
  VIDEO_PRESET_LEVELS,
  VIDEO_PRESET_MATRIX,
  WAN_MODEL_INVENTORY,
  WAN_TEXT_ENCODER,
  WAN_VAE_21,
  WAN_VAE_22,
  buildSettingsFromPreset,
  detectIsCustomPreset,
  estimateClipDurationSec,
  getVideoPresetCell,
  resolvePairedVae,
  resolveWanModelSpec,
  snapToResolutionMultiple,
  snapToWanFrameCount,
} from '../../utils/videoStudioPresets';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';
import { emitJobProgress } from '../../utils/globalShell';
import type {
  AdaptedComfyWorkflowResult,
  GpuVramTier,
  VideoComfyCapabilities,
  VideoGenerationSettings,
  VideoGpuDetection,
  VideoOffloadMode,
  VideoPresetLevel,
  VideoRenderJob,
  VideoSeedMode,
} from '../../types/videoStudio';
import type { CreativeAssetPublicRecord } from '../../types/creativeAssets';

export interface VideoStudioIncomingAsset {
  asset: CreativeAssetPublicRecord;
  nonce: number;
}

export interface VideoStudioWorkspaceProps {
  incomingStartAsset?: VideoStudioIncomingAsset | null;
  onConsumeIncomingAsset?: () => void;
  incomingAudioAsset?: VideoStudioIncomingAsset | null;
  onConsumeIncomingAudioAsset?: () => void;
}

const STORAGE_KEY = 'panelforge.videoStudio.settings.v1';

function loadInitialSettings(): VideoGenerationSettings {
  const defaults = buildSettingsFromPreset(DEFAULT_GPU_VRAM_TIER, DEFAULT_VIDEO_PRESET_LEVEL);
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<VideoGenerationSettings>;
    const tier = (GPU_VRAM_TIERS as readonly number[]).includes(Number(parsed.vramTier))
      ? (Number(parsed.vramTier) as GpuVramTier)
      : DEFAULT_GPU_VRAM_TIER;
    const level = (VIDEO_PRESET_LEVELS as readonly string[]).includes(String(parsed.presetLevel))
      ? (parsed.presetLevel as VideoPresetLevel)
      : DEFAULT_VIDEO_PRESET_LEVEL;
    const base = buildSettingsFromPreset(tier, level);
    const modelFile = typeof parsed.modelFile === 'string' && !/ltx/i.test(parsed.modelFile)
      ? parsed.modelFile
      : base.modelFile;
    const modelSpec = resolveWanModelSpec(modelFile);
    const width = modelSpec?.maxRecommendedWidth ? snapToResolutionMultiple(Math.min(Number(parsed.width ?? base.width), modelSpec.maxRecommendedWidth), 32, 256, modelSpec.maxRecommendedWidth) : Number(parsed.width ?? base.width);
    const height = modelSpec?.maxRecommendedHeight ? snapToResolutionMultiple(Math.min(Number(parsed.height ?? base.height), modelSpec.maxRecommendedHeight), 32, 256, modelSpec.maxRecommendedHeight) : Number(parsed.height ?? base.height);
    return {
      ...base,
      ...parsed,
      vramTier: tier,
      presetLevel: level,
      width,
      height,
      modelFile,
      vaeFile: resolvePairedVae(modelFile),
      textEncoder: WAN_TEXT_ENCODER,
    };
  } catch {
    return defaults;
  }
}

export const VideoStudioWorkspace: React.FC<VideoStudioWorkspaceProps> = ({
  incomingStartAsset = null,
  onConsumeIncomingAsset,
  incomingAudioAsset = null,
  onConsumeIncomingAudioAsset,
}) => {
  const [settings, setSettings] = useState<VideoGenerationSettings>(loadInitialSettings);
  const [capabilities, setCapabilities] = useState<VideoComfyCapabilities | null>(null);
  const [capsLoading, setCapsLoading] = useState(false);
  const [serviceBusy, setServiceBusy] = useState<'starting' | 'stopping' | null>(null);
  const [gpuDetection, setGpuDetection] = useState<VideoGpuDetection | null>(null);
  const [detectingGpu, setDetectingGpu] = useState(false);
  const [workflowPreview, setWorkflowPreview] = useState<AdaptedComfyWorkflowResult | null>(null);
  const [workflowCopied, setWorkflowCopied] = useState(false);
  const [jobs, setJobs] = useState<VideoRenderJob[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [startImageName, setStartImageName] = useState<string | null>(null);
  const [pinnedStartAssetRef, setPinnedStartAssetRef] = useState<{ assetId: string; version: number; name: string } | null>(null);
  const [uploadingStartFrame, setUploadingStartFrame] = useState(false);
  const [pinnedAudioAsset, setPinnedAudioAsset] = useState<CreativeAssetPublicRecord | null>(null);
  const [audioAssets, setAudioAssets] = useState<CreativeAssetPublicRecord[]>([]);
  const [loadingAudioAssets, setLoadingAudioAssets] = useState(false);
  const [audioVolumeDb, setAudioVolumeDb] = useState(0);
  const [audioLoop, setAudioLoop] = useState(false);
  const [audioTrimToVideo, setAudioTrimToVideo] = useState(true);
  const [muxingAudio, setMuxingAudio] = useState(false);
  const [muxError, setMuxError] = useState<string | null>(null);
  const [muxResult, setMuxResult] = useState<{
    fileName: string;
    outputUrl: string;
    bytes: number;
    durationSec: number | null;
    outputAssetRef: { assetId: string; version: number };
    licenseWarning?: string;
  } | null>(null);
  const [showWorkflowJson, setShowWorkflowJson] = useState(false);
  const [previewEngine, setPreviewEngine] = useState<'auto' | 'wan-video-wrapper'>('auto');
  const [showSegmentPrompts, setShowSegmentPrompts] = useState(false);
  const [showMatrix, setShowMatrix] = useState(true);
  const [previewState, setPreviewState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const lastActiveJobRef = useRef<string | null>(null);

  const activeCell = useMemo(
    () => getVideoPresetCell(settings.vramTier, settings.presetLevel),
    [settings.vramTier, settings.presetLevel],
  );
  const isCustom = useMemo(() => detectIsCustomPreset(settings), [settings]);
  const singlePassDuration = useMemo(
    () => estimateClipDurationSec(settings.frames, settings.fps, 1),
    [settings.frames, settings.fps],
  );
  const totalDuration = useMemo(
    () => estimateClipDurationSec(settings.frames, settings.fps, settings.multiSegmentEnabled ? settings.segments : 1),
    [settings.frames, settings.fps, settings.multiSegmentEnabled, settings.segments],
  );
  const activeModelSpec = useMemo(() => resolveWanModelSpec(settings.modelFile), [settings.modelFile]);

  const activeJob = useMemo(
    () => jobs.find((j) => j.status === 'running' || j.status === 'queued') ?? null,
    [jobs],
  );
  const latestCompletedJob = useMemo(
    () => jobs.find((j) => j.status === 'completed' && j.finalOutputUrl) ?? null,
    [jobs],
  );

  useEffect(() => {
    setPreviewState(latestCompletedJob ? 'loading' : 'idle');
    setPreviewError(null);
  }, [latestCompletedJob?.id, latestCompletedJob?.finalOutputUrl]);

  // Persist user preset/settings locally without overriding the 8 GB / Maximum first-run default.
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota issues.
    }
  }, [settings]);

  const refreshStatus = useCallback(async () => {
    setCapsLoading(true);
    try {
      const resp = await fetch('/api/video-studio/status');
      if (resp.ok) {
        const data = (await resp.json()) as VideoComfyCapabilities;
        setCapabilities(data);
        pushWorkspaceActivity({
          scope: 'videostudio',
          title: data.online ? 'ComfyUI capabilities synced' : 'ComfyUI offline',
          detail: data.online
            ? `${data.comfyuiUrl} · GGUF node: ${data.nodes.unetGguf ? 'yes' : 'missing'} · Tiled VAE: ${data.nodes.vaeDecodeTiled ? 'yes' : 'missing'} · FFmpeg: ${data.ffmpegAvailable ? 'ready' : 'unavailable'}`
            : data.error || 'Start ComfyUI with the matching VRAM launcher flags to run renders.',
          tone: data.online ? 'success' : 'warn',
        });
      }
    } catch {
      // Keep previous status honestly.
    } finally {
      setCapsLoading(false);
    }
  }, []);

  const handleStartComfyUI = useCallback(async () => {
    setServiceBusy('starting');
    setSubmitError(null);
    pushWorkspaceActivity({
      scope: 'videostudio',
      title: 'Starting local ComfyUI service…',
      detail: 'Launching ComfyUI via /api/gif-story/services/start (port 8188).',
      tone: 'normal',
    });
    try {
      const resp = await fetch('/api/gif-story/services/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const json = (await resp.json().catch(() => ({}))) as { online?: boolean; message?: string; error?: string };
      if (!resp.ok || json.online === false) {
        const msg = json.message || json.error || `HTTP ${resp.status}`;
        setSubmitError(`Could not start ComfyUI: ${msg}`);
        pushWorkspaceActivity({
          scope: 'videostudio',
          title: 'ComfyUI startup notice',
          detail: msg,
          tone: 'warn',
        });
      } else {
        pushWorkspaceActivity({
          scope: 'videostudio',
          title: 'ComfyUI online',
          detail: json.message || 'Connected on 127.0.0.1:8188',
          tone: 'success',
        });
      }
      await refreshStatus();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error';
      setSubmitError(`Failed to start ComfyUI: ${msg}`);
      pushWorkspaceActivity({
        scope: 'videostudio',
        title: 'Failed to start ComfyUI',
        detail: msg,
        tone: 'error',
      });
    } finally {
      setServiceBusy(null);
    }
  }, [refreshStatus]);

  const handleStopComfyUI = useCallback(async () => {
    if (activeJob) {
      pushWorkspaceActivity({
        scope: 'videostudio',
        title: 'Cancel active render before stopping ComfyUI.',
        tone: 'warn',
      });
      return;
    }
    setServiceBusy('stopping');
    pushWorkspaceActivity({
      scope: 'videostudio',
      title: 'Stopping local ComfyUI service…',
      tone: 'normal',
    });
    try {
      const resp = await fetch('/api/gif-story/services/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const json = (await resp.json().catch(() => ({}))) as { message?: string };
      pushWorkspaceActivity({
        scope: 'videostudio',
        title: 'ComfyUI stopped',
        detail: json.message || 'ComfyUI shut down cleanly.',
        tone: 'normal',
      });
      await refreshStatus();
    } catch (err) {
      pushWorkspaceActivity({
        scope: 'videostudio',
        title: 'Failed to stop ComfyUI',
        detail: err instanceof Error ? err.message : 'Network error',
        tone: 'error',
      });
    } finally {
      setServiceBusy(null);
    }
  }, [activeJob, refreshStatus]);

  const refreshJobs = useCallback(async () => {
    try {
      const resp = await fetch('/api/video-studio/jobs');
      if (resp.ok) {
        const data = (await resp.json()) as { jobs: VideoRenderJob[] };
        setJobs(Array.isArray(data.jobs) ? data.jobs : []);
      }
    } catch {
      // Ignore transient poll errors.
    }
  }, []);

  const refreshWorkflowPreview = useCallback(async (next: VideoGenerationSettings) => {
    try {
      const resp = await fetch('/api/video-studio/preview-workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: next,
          startImageFile: startImageName,
          segmentIndex: 0,
          engine: previewEngine,
        }),
      });
      if (resp.ok) {
        setWorkflowPreview((await resp.json()) as AdaptedComfyWorkflowResult);
      }
    } catch {
      // Ignore offline preview fetch failures.
    }
  }, [startImageName, previewEngine]);

  const handleDetectGpu = useCallback(async (tierOverride?: GpuVramTier) => {
    setDetectingGpu(true);
    try {
      const resp = await fetch('/api/video-studio/detect-gpu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedTier: tierOverride ?? settings.vramTier }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as VideoGpuDetection;
        setGpuDetection(data);
        pushWorkspaceActivity({
          scope: 'videostudio',
          title: data.gpuName ? `Detected ${data.gpuName}` : 'GPU telemetry unavailable',
          detail: data.vramTotalMb
            ? `${(data.vramTotalMb / 1024).toFixed(1)} GB VRAM (${data.source}) · RAM ${data.ramTotalGb} GB${data.recommendedTier ? ` · Suggested tier: ${data.recommendedTier} GB` : ''}`
            : `RAM ${data.ramTotalGb} GB · ${data.note}`,
          tone: data.lowRamWarningFor8And12Gb ? 'warn' : data.source === 'unavailable' ? 'warn' : 'success',
        });
      }
    } finally {
      setDetectingGpu(false);
    }
  }, [settings.vramTier]);

  useEffect(() => {
    void refreshStatus();
    void refreshJobs();
    void handleDetectGpu(settings.vramTier);
    // Initial mount load only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refreshWorkflowPreview(settings);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [settings, refreshWorkflowPreview]);

  useEffect(() => {
    if (!activeJob) {
      if (lastActiveJobRef.current) {
        setWorkspaceActiveRun('videostudio', { active: false, stepLabel: 'Idle', startedAt: null });
        emitJobProgress({ workspace: 'video-studio', active: false });
        lastActiveJobRef.current = null;
      }
      return;
    }
    lastActiveJobRef.current = activeJob.id;
    const doneCount = activeJob.segments.filter((s) => s.status === 'completed').length;
    const total = Math.max(1, activeJob.segments.length);
    setWorkspaceActiveRun('videostudio', {
      active: true,
      stepLabel: `Segment ${Math.min(doneCount + 1, total)}/${total}`,
      startedAt: activeJob.startedAt ? Date.parse(activeJob.startedAt) : Date.now(),
    });
    emitJobProgress({
      workspace: 'video-studio',
      active: true,
      step: Math.min(doneCount + 1, total),
      totalSteps: total,
      percent: Math.round((doneCount / total) * 100),
    });
    const interval = window.setInterval(() => {
      void refreshJobs();
    }, 2000);
    return () => window.clearInterval(interval);
  }, [activeJob, refreshJobs]);

  const applyPreset = useCallback((tier: GpuVramTier, level: VideoPresetLevel) => {
    const next = buildSettingsFromPreset(tier, level, {
      prompt: settings.prompt,
      negativePrompt: settings.negativePrompt,
      seed: settings.seed,
    });
    setSettings(next);
    setSubmitError(null);
    pushWorkspaceActivity({
      scope: 'videostudio',
      title: `Applied ${tier} GB · ${level.toUpperCase()} preset`,
      detail: `${next.width}×${next.height} @ ${next.fps} fps · ${next.frames} frames (~${estimateClipDurationSec(next.frames, next.fps)}s) · ${next.modelFile} + ${next.vaeFile}`,
      tone: 'normal',
    });
  }, [settings.prompt, settings.negativePrompt, settings.seed]);

  const handleModelChange = useCallback((modelFile: string) => {
    const spec = resolveWanModelSpec(modelFile);
    const pairedVae = resolvePairedVae(modelFile);
    if (spec?.mode === 't2v' || spec?.mode === 'vace') setStartImageName(null);
    setSettings((prev) => ({
      ...prev,
      modelFile,
      vaeFile: pairedVae,
      mode: spec?.mode ?? prev.mode,
      ...(spec?.maxRecommendedWidth ? { width: snapToResolutionMultiple(Math.min(prev.width, spec.maxRecommendedWidth), 32, 256, spec.maxRecommendedWidth) } : {}),
      ...(spec?.maxRecommendedHeight ? { height: snapToResolutionMultiple(Math.min(prev.height, spec.maxRecommendedHeight), 32, 256, spec.maxRecommendedHeight) } : {}),
    }));
  }, []);

  const handleStartFrameUpload = useCallback(async (file: File | null) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setSubmitError('Start frame must be PNG, JPEG or WebP.'); return; }
    if (file.size > 12 * 1024 * 1024) { setSubmitError('Start frame must be no larger than 12 MB.'); return; }
    setUploadingStartFrame(true);
    setSubmitError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Unable to read the selected start frame.'));
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid image data.'));
        reader.readAsDataURL(file);
      });
      const response = await fetch('/api/video-studio/start-frame', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dataUrl }) });
      const result = await response.json() as { ok?: boolean; name?: string; error?: string };
      if (!response.ok || !result.name) throw new Error(result.error || `Start-frame upload failed (${response.status}).`);
      setStartImageName(result.name);
      setPinnedStartAssetRef(null);
      setSettings((prev) => {
        const spec = resolveWanModelSpec(prev.modelFile);
        if (spec?.mode === 't2v' || spec?.mode === 'vace') return { ...prev, modelFile: 'Wan2.2-TI2V-5B-Q4_K_M.gguf', vaeFile: WAN_VAE_22, mode: 'ti2v' };
        return prev;
      });
      pushWorkspaceActivity({ scope: 'videostudio', title: 'I2V start frame uploaded', detail: `${result.name} is ready in ComfyUI input.`, tone: 'success' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to upload start frame.');
    } finally { setUploadingStartFrame(false); }
  }, []);

  useEffect(() => {
    if (!incomingStartAsset) return;
    const { asset } = incomingStartAsset;
    let cancelled = false;
    setPinnedStartAssetRef({ assetId: asset.assetId, version: asset.version, name: asset.name });
    setUploadingStartFrame(true);
    setSubmitError(null);
    setSettings((prev) => {
      const spec = resolveWanModelSpec(prev.modelFile);
      if (spec?.mode === 't2v' || spec?.mode === 'vace') {
        return { ...prev, modelFile: 'Wan2.2-TI2V-5B-Q4_K_M.gguf', vaeFile: WAN_VAE_22, mode: 'ti2v' };
      }
      return prev;
    });
    void (async () => {
      try {
        const contentRes = await fetch(
          `/api/creative-assets/${encodeURIComponent(asset.assetId)}/${asset.version}/content`,
          { cache: 'no-store' },
        );
        if (!contentRes.ok) throw new Error(`Could not read asset ${asset.name} v${asset.version} (HTTP ${contentRes.status}).`);
        const blob = await contentRes.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error('Unable to read incoming asset bytes.'));
          reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid asset image data.')));
          reader.readAsDataURL(blob);
        });
        const uploadRes = await fetch('/api/video-studio/start-frame', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl }),
        });
        const uploadBody = (await uploadRes.json().catch(() => ({}))) as { ok?: boolean; name?: string; error?: string };
        if (cancelled) return;
        if (!uploadRes.ok || !uploadBody.name) {
          throw new Error(uploadBody.error || `Start-frame upload to ComfyUI failed (${uploadRes.status}).`);
        }
        setStartImageName(uploadBody.name);
        pushWorkspaceActivity({
          scope: 'videostudio',
          title: 'Pinned Asset Library start frame',
          detail: `${asset.name} (${asset.assetId.slice(0, 8)}…@v${asset.version}) → ComfyUI input ${uploadBody.name}`,
          tone: 'success',
        });
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Unable to send asset to ComfyUI start-frame input.';
        setSubmitError(`Asset ${asset.name} v${asset.version} is pinned, but ComfyUI upload is unavailable: ${msg}`);
        pushWorkspaceActivity({
          scope: 'videostudio',
          title: 'Asset pinned (ComfyUI upload unavailable)',
          detail: `${asset.assetId.slice(0, 8)}…@v${asset.version} — ${msg}`,
          tone: 'warn',
        });
      } finally {
        if (!cancelled) {
          setUploadingStartFrame(false);
          onConsumeIncomingAsset?.();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [incomingStartAsset, onConsumeIncomingAsset]);

  useEffect(() => {
    if (!incomingAudioAsset) return;
    const { asset } = incomingAudioAsset;
    setPinnedAudioAsset(asset);
    setMuxError(null);
    setMuxResult(null);
    pushWorkspaceActivity({
      scope: 'videostudio',
      title: 'Pinned audio track from handoff',
      detail: `${asset.name} (${asset.assetId.slice(0, 8)}…@v${asset.version})`,
      tone: 'success',
    });
    onConsumeIncomingAudioAsset?.();
  }, [incomingAudioAsset, onConsumeIncomingAudioAsset]);

  const handleLoadAudioAssets = useCallback(async () => {
    setLoadingAudioAssets(true);
    setMuxError(null);
    try {
      const [audioRes, musicRes] = await Promise.all([
        fetch('/api/creative-assets?mediaFamily=audio', { cache: 'no-store' }),
        fetch('/api/creative-assets?mediaFamily=music', { cache: 'no-store' }),
      ]);
      const audioJson = audioRes.ok ? (await audioRes.json() as { assets?: CreativeAssetPublicRecord[] }) : { assets: [] };
      const musicJson = musicRes.ok ? (await musicRes.json() as { assets?: CreativeAssetPublicRecord[] }) : { assets: [] };
      const combined = [...(audioJson.assets || []), ...(musicJson.assets || [])];
      setAudioAssets(combined);
    } catch (err) {
      setMuxError(err instanceof Error ? err.message : 'Unable to load shared audio assets.');
    } finally {
      setLoadingAudioAssets(false);
    }
  }, []);

  const handleMuxAudio = useCallback(async (videoFileName: string, videoAssetRef?: { assetId: string; version: number }) => {
    if (!pinnedAudioAsset) return;
    setMuxingAudio(true);
    setMuxError(null);
    setMuxResult(null);
    try {
      const res = await fetch('/api/video-studio/mux-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoFileName,
          audioAssetId: pinnedAudioAsset.assetId,
          audioAssetVersion: pinnedAudioAsset.version,
          volumeDb: audioVolumeDb,
          loopAudio: audioLoop,
          trimToVideo: audioTrimToVideo,
          ...(videoAssetRef ? { videoAssetId: videoAssetRef.assetId, videoAssetVersion: videoAssetRef.version } : {}),
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        fileName?: string;
        outputUrl?: string;
        bytes?: number;
        durationSec?: number | null;
        outputAssetRef?: { assetId: string; version: number };
        licenseWarning?: string;
        error?: string;
      };
      if (!res.ok || !body.ok || !body.outputUrl || !body.fileName || !body.outputAssetRef) {
        throw new Error(body.error || `Audio muxing failed (HTTP ${res.status}).`);
      }
      setMuxResult({
        fileName: body.fileName,
        outputUrl: body.outputUrl,
        bytes: body.bytes || 0,
        durationSec: body.durationSec ?? null,
        outputAssetRef: body.outputAssetRef,
        licenseWarning: body.licenseWarning,
      });
      pushWorkspaceActivity({
        scope: 'videostudio',
        title: 'Muxed audio track into new MP4',
        detail: `${body.fileName} (asset ${body.outputAssetRef.assetId.slice(0, 8)}…@v${body.outputAssetRef.version})`,
        tone: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to mux audio track.';
      setMuxError(msg);
      pushWorkspaceActivity({
        scope: 'videostudio',
        title: 'Audio mux failed',
        detail: msg,
        tone: 'error',
      });
    } finally {
      setMuxingAudio(false);
    }
  }, [pinnedAudioAsset, audioVolumeDb, audioLoop, audioTrimToVideo]);

  const handleStartJob = useCallback(async () => {
    setSubmitError(null);
    if (!settings.prompt.trim()) {
      setSubmitError('Enter a video prompt before generating.');
      return;
    }
    if (activeModelSpec?.mode === 'i2v' && !startImageName) { setSubmitError('The selected Wan I2V model requires a start image. Upload a PNG, JPEG or WebP frame first.'); return; }
    setSubmitting(true);
    try {
      const resp = await fetch('/api/video-studio/jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings, startImageName }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string; job?: VideoRenderJob };
      if (!resp.ok) {
        setSubmitError(data.error || `Request failed (${resp.status}).`);
        pushWorkspaceActivity({
          scope: 'videostudio',
          title: 'Generation not started',
          detail: data.error || `HTTP ${resp.status}`,
          tone: 'error',
        });
        return;
      }
      if (data.job) {
        setJobs((prev) => [data.job!, ...prev]);
        pushWorkspaceActivity({
          scope: 'videostudio',
          title: `Queued ${data.job.id}`,
          detail: `${settings.vramTier} GB / ${settings.presetLevel} · ${settings.width}×${settings.height} · ${settings.frames}f × ${settings.multiSegmentEnabled ? settings.segments : 1} segment(s)`,
          tone: 'success',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Video Studio backend.';
      setSubmitError(msg);
      pushWorkspaceActivity({ scope: 'videostudio', title: 'Request error', detail: msg, tone: 'error' });
    } finally {
      setSubmitting(false);
    }
  }, [settings, startImageName, activeModelSpec]);

  const handleCancelJob = useCallback(async (jobId: string) => {
    await fetch(`/api/video-studio/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
    pushWorkspaceActivity({ scope: 'videostudio', title: `Cancelled ${jobId}`, detail: 'Sent /interrupt to ComfyUI.', tone: 'warn' });
    await refreshJobs();
  }, [refreshJobs]);

  const handleCopyWorkflow = useCallback(async () => {
    if (!workflowPreview) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(workflowPreview.workflow, null, 2));
      setWorkflowCopied(true);
      window.setTimeout(() => setWorkflowCopied(false), 1800);
    } catch {
      // Clipboard blocked inside sandboxed iframe.
    }
  }, [workflowPreview]);

  const showLowRamWarning = Boolean(
    gpuDetection &&
      (settings.vramTier === 8 || settings.vramTier === 12) &&
      gpuDetection.ramTotalGb < 30,
  );

  const modelChoices = useMemo(() => {
    const allowed = new Set<string>([activeCell.defaultModel]);
    for (const alt of activeCell.alternativeModels) allowed.add(alt.modelFile);
    for (const name of Object.keys(WAN_MODEL_INVENTORY)) allowed.add(name);
    return Array.from(allowed);
  }, [activeCell]);

  const sliderMax = activeCell.framesSliderMax;
  const maxWidth = activeModelSpec?.maxRecommendedWidth ?? 1920;
  const maxHeight = activeModelSpec?.maxRecommendedHeight ?? 1088;
  const wanWrapperReady = Boolean(
    capabilities?.online &&
    capabilities.nodes.wanVideoModelLoader &&
    capabilities.nodes.wanVideoBlockSwap &&
    capabilities.nodes.wanVideoTextEncode &&
    capabilities.nodes.wanVideoVaeLoader &&
    capabilities.nodes.wanVideoSampler &&
    capabilities.nodes.wanVideoDecode &&
    (startImageName || settings.mode === 'i2v'
      ? capabilities.nodes.wanVideoI2vEncode
      : capabilities.nodes.wanVideoEmptyEmbeds),
  );
  const effectiveLaunchFlags = workflowPreview?.launchFlags ?? activeCell.comfyLaunchFlags;
  const displayedJob = activeJob ?? latestCompletedJob ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#0A0C10] text-slate-100">
      {/* Header & 2-Axis Preset Matrix Bar */}
      <header className="shrink-0 border-b border-slate-800 bg-[#11151C] px-4 py-3 lg:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Film className="h-4 w-4 text-red-500" />
              <h1 className="text-sm font-bold tracking-tight lg:text-base" style={{ fontFamily: 'var(--font-display)' }}>
                Video Studio — ComfyUI Wan (Phase 19)
              </h1>
              <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                {settings.vramTier} GB · {settings.presetLevel}
              </span>
              {isCustom && (
                <span
                  data-testid="video-custom-badge"
                  className="rounded border border-amber-500/40 bg-amber-950/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-200"
                >
                  Custom
                </span>
              )}
              <InfoTooltip
                label="2-Axis VRAM & Preset Matrix"
                description="Choose your GPU VRAM tier (default 8 GB) and Quality/Length preset (default Maximum) to load pre-tuned safe Wan model, VAE, resolution, FPS, frame count (4n+1), offload mode, and FFmpeg chaining settings. Editing any control manually marks the profile as Custom."
              />
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Defaults safely to 8 GB VRAM + Maximum (81–97 frames, ~5.0–6.0s single-pass, tiled VAE decode, multi-segment FFmpeg continuation). Active Wan models only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDetectGpu()}
              disabled={detectingGpu}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              title="Probe GPU VRAM via nvidia-smi (or ComfyUI /system_stats fallback) and system RAM without auto-changing your 8 GB default."
            >
              <Cpu className="h-3.5 w-3.5 text-sky-400" />
              <span>{detectingGpu ? 'Detecting…' : 'Detect My GPU'}</span>
            </button>
            <button
              type="button"
              onClick={() => void refreshStatus()}
              disabled={capsLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${capsLoading ? 'animate-spin' : ''}`} />
              <span>{capabilities?.online ? 'ComfyUI Online' : 'Check ComfyUI'}</span>
            </button>
            {!capabilities?.online ? (
              <button
                type="button"
                onClick={() => void handleStartComfyUI()}
                disabled={serviceBusy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50 cursor-pointer"
                title="Start the local ComfyUI backend on port 8188"
              >
                {serviceBusy === 'starting' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
                <span>{serviceBusy === 'starting' ? 'Starting ComfyUI…' : 'Start ComfyUI'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStopComfyUI()}
                disabled={serviceBusy !== null || Boolean(activeJob)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0A0C10] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-red-500/40 hover:bg-red-950/30 hover:text-red-200 disabled:opacity-50 cursor-pointer"
                title={activeJob ? 'Cancel the active render before stopping ComfyUI' : 'Stop the local ComfyUI backend'}
              >
                {serviceBusy === 'stopping' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Square className="h-3.5 w-3.5" />}
                <span>{serviceBusy === 'stopping' ? 'Stopping…' : 'Stop ComfyUI'}</span>
              </button>
            )}
            {isCustom && (
              <button
                type="button"
                onClick={() => applyPreset(settings.vramTier, settings.presetLevel)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-950/40 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-900/40 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset to Preset</span>
              </button>
            )}
          </div>
        </div>

        {/* Linked 2-Axis Selectors */}
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">GPU VRAM Tier</span>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0A0C10] p-1" role="group" aria-label="GPU VRAM Tier Selector">
              {GPU_VRAM_TIERS.map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => applyPreset(tier, settings.presetLevel)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    settings.vramTier === tier
                      ? 'bg-red-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {tier} GB
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Preset Level</span>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0A0C10] p-1" role="group" aria-label="Preset Level Selector">
              {VIDEO_PRESET_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => applyPreset(settings.vramTier, level)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    settings.presetLevel === level
                      ? 'bg-red-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* GPU Detection & RAM Guardrail Strip */}
        {(gpuDetection || showLowRamWarning) && (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {gpuDetection && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-[#0A0C10] px-3 py-1.5 text-[11px] text-slate-300">
                <HardDrive className="h-3.5 w-3.5 text-slate-400" />
                {gpuDetection.gpuName && gpuDetection.vramTotalMb ? (
                  <>
                    <span className="font-semibold text-slate-100">{gpuDetection.gpuName}</span>
                    <span>
                      {(gpuDetection.vramTotalMb / 1024).toFixed(1)} GB VRAM
                      {gpuDetection.vramFreeMb !== null ? ` (${(gpuDetection.vramFreeMb / 1024).toFixed(1)} GB free)` : ''}
                    </span>
                    <span className="text-slate-500">via {gpuDetection.source}</span>
                  </>
                ) : (
                  <span className="text-slate-400">GPU probe unavailable on this host</span>
                )}
                <span className="text-slate-500">·</span>
                <span>System RAM: {gpuDetection.ramTotalGb} GB</span>
                {gpuDetection.recommendedTier && gpuDetection.recommendedTier !== settings.vramTier && (
                  <button
                    type="button"
                    onClick={() => applyPreset(gpuDetection.recommendedTier!, settings.presetLevel)}
                    className="ml-1 rounded border border-sky-500/40 bg-sky-950/60 px-2 py-0.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/60 cursor-pointer"
                  >
                    Switch to {gpuDetection.recommendedTier} GB tier
                  </button>
                )}
              </div>
            )}

            {showLowRamWarning && gpuDetection && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-amber-500/50 bg-amber-950/50 px-3 py-1.5 text-[11px] text-amber-200"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  Low system RAM warning: detected <strong>{gpuDetection.ramTotalGb} GB</strong> (&lt; 32 GB recommended for {settings.vramTier} GB CPU offload / UMT5). Expect heavy paging or lower the frame count.
                </span>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 xl:grid-cols-12 lg:p-6">
        {/* Left Controls Column */}
        <section className="space-y-4 xl:col-span-5">
          {/* Prompt & Generate Card */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#11151C] p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-300">Prompt & Generation</h2>
              <span className="text-[11px] text-slate-400">
                Single pass: <strong className="text-slate-100">{settings.frames}f</strong> (~{singlePassDuration}s)
                {settings.multiSegmentEnabled && settings.segments > 1 && (
                  <> · Total: <strong className="text-emerald-300">{totalDuration}s</strong> ({settings.segments}×)</>
                )}
              </span>
            </div>

            <textarea
              value={settings.prompt}
              onChange={(e) => setSettings((prev) => ({ ...prev, prompt: e.target.value }))}
              rows={3}
              placeholder="Describe the scene, subject motion, camera movement, and lighting..."
              className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
            />
            <input
              type="text"
              value={settings.negativePrompt}
              onChange={(e) => setSettings((prev) => ({ ...prev, negativePrompt: e.target.value }))}
              placeholder="Negative prompt"
              className="w-full rounded-lg border border-slate-800 bg-[#0A0C10] px-3 py-1.5 text-[11px] text-slate-300 placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
            />

            {submitError && (
              <p role="alert" className="rounded-lg border border-red-500/40 bg-red-950/40 px-3 py-2 text-xs text-red-200">
                {submitError}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleStartJob()}
                disabled={submitting || Boolean(activeJob)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
              >
                <Play className="h-3.5 w-3.5" />
                <span>{submitting ? 'Submitting…' : activeJob ? 'Render Running…' : 'Generate Video via ComfyUI'}</span>
              </button>
              {activeJob && (
                <button
                  type="button"
                  onClick={() => void handleCancelJob(activeJob.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 text-red-400" />
                  <span>Cancel</span>
                </button>
              )}
              <span className="text-[11px] text-slate-500">
                {capabilities?.online ? 'ComfyUI connected' : 'ComfyUI offline — preview workflow & presets ready'}
              </span>
              {!capabilities?.online && (
                <button
                  type="button"
                  onClick={() => void handleStartComfyUI()}
                  disabled={serviceBusy !== null}
                  className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/50 disabled:opacity-50 cursor-pointer"
                >
                  {serviceBusy === 'starting' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Power className="h-3 w-3" />}
                  <span>{serviceBusy === 'starting' ? 'Starting…' : 'Start ComfyUI'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Model, VAE & Text Encoder Pairing */}
          <div className="space-y-3 rounded-xl border border-slate-800 bg-[#11151C] p-4">
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-300">Model, Paired VAE & Memory</h2>
              <InfoTooltip
                label="Strict Wan Pairing"
                description="Wan 2.2 TI2V 5B requires wan2.2_vae.safetensors; all Wan 2.1 models require wan_2.1_vae.safetensors. All Wan models strictly require umt5_xxl_fp8_e4m3fn_scaled.safetensors (FLUX t5xxl is blocked)."
              />
            </div>

            <label className="block space-y-1 text-[11px]">
              <span className="text-slate-400">Active Wan Model ({activeModelSpec ? activeModelSpec.loaderNode : 'auto'})</span>
              <select
                value={settings.modelFile}
                onChange={(e) => handleModelChange(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-100"
              >
                {modelChoices.map((file) => {
                  const spec = resolveWanModelSpec(file);
                  return (
                    <option key={file} value={file}>
                      {spec ? `${spec.label} — ${file}` : file}
                    </option>
                  );
                })}
              </select>
            </label>

            <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-2.5 text-[11px]">
              <label className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-slate-300">Optional I2V / TI2V start frame</span>
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploadingStartFrame} onChange={(event) => void handleStartFrameUpload(event.target.files?.[0] ?? null)} className="max-w-[220px] text-[10px] text-slate-400 file:mr-2 file:rounded file:border-0 file:bg-slate-700 file:px-2 file:py-1 file:text-slate-100" />
              </label>
              <p className="mt-1 text-[10px] text-slate-500">PNG, JPEG or WebP · max 12 MB. Upload sends the image to the connected local ComfyUI input folder. Selecting a start frame with a T2V-only model switches to Wan 2.2 TI2V.</p>
              {uploadingStartFrame && <p className="mt-1 text-sky-300">Uploading start frame to ComfyUI…</p>}
              {pinnedStartAssetRef && (
                <div className="mt-1 flex items-center justify-between gap-2 rounded border border-sky-500/30 bg-sky-950/25 px-2 py-1 text-[10px] text-sky-200">
                  <span className="truncate font-mono">
                    Pinned asset: {pinnedStartAssetRef.name} ({pinnedStartAssetRef.assetId.slice(0, 8)}…@v{pinnedStartAssetRef.version})
                  </span>
                  <button type="button" onClick={() => setPinnedStartAssetRef(null)} className="text-slate-400 underline hover:text-white cursor-pointer">
                    Dismiss
                  </button>
                </div>
              )}
              {startImageName && <div className="mt-1 flex items-center justify-between gap-2 text-emerald-300"><span className="truncate">Ready: {startImageName}</span><button type="button" onClick={() => { setStartImageName(null); setPinnedStartAssetRef(null); }} className="text-slate-400 underline hover:text-white cursor-pointer">Clear</button></div>}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-800 bg-[#0A0C10] px-2.5 py-1.5 text-[11px]">
                <span className="block text-[10px] uppercase tracking-wide text-slate-500">Paired VAE (Auto-locked)</span>
                <span className="font-mono text-slate-200">{settings.vaeFile}</span>
                {settings.vaeFile === WAN_VAE_22 && (
                  <span className="ml-1.5 text-[10px] text-emerald-300">Wan 2.2</span>
                )}
                {settings.vaeFile === WAN_VAE_21 && (
                  <span className="ml-1.5 text-[10px] text-sky-300">Wan 2.1</span>
                )}
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#0A0C10] px-2.5 py-1.5 text-[11px]">
                <span className="block text-[10px] uppercase tracking-wide text-slate-500">Text Encoder (Required)</span>
                <span className="font-mono text-slate-200 break-all">{WAN_TEXT_ENCODER}</span>
              </div>
            </div>

            <ModelLicenseNotice
              models={[
                { name: settings.modelFile, role: `Wan video model (${activeModelSpec?.folder ?? 'unet'})` },
                { name: settings.vaeFile, role: 'Paired Wan VAE' },
                { name: WAN_TEXT_ENCODER, role: 'Wan UMT5 text encoder' },
              ]}
              compact
            />

            {/* Resolution, FPS, 4n+1 Frames */}
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1 text-[11px]">
                <span className="text-slate-400">Width{activeModelSpec?.maxRecommendedWidth ? ` (max ${maxWidth})` : ''}</span>
                <input
                  type="number"
                  step={32}
                  min={256}
                  max={maxWidth}
                  value={settings.width}
                  onChange={(e) => setSettings((prev) => ({
                    ...prev,
                    width: snapToResolutionMultiple(Number(e.target.value), 32, 256, maxWidth),
                  }))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100 tabular-nums"
                />
              </label>
              <label className="space-y-1 text-[11px]">
                <span className="text-slate-400">Height{activeModelSpec?.maxRecommendedHeight ? ` (max ${maxHeight})` : ''}</span>
                <input
                  type="number"
                  step={32}
                  min={256}
                  max={maxHeight}
                  value={settings.height}
                  onChange={(e) => setSettings((prev) => ({
                    ...prev,
                    height: snapToResolutionMultiple(Number(e.target.value), 32, 256, maxHeight),
                  }))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100 tabular-nums"
                />
              </label>
              <label className="space-y-1 text-[11px]">
                <span className="text-slate-400">FPS</span>
                <input
                  type="number"
                  min={8}
                  max={60}
                  value={settings.fps}
                  onChange={(e) => setSettings((prev) => ({
                    ...prev,
                    fps: Math.max(8, Math.min(60, Math.round(Number(e.target.value) || 16))),
                  }))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100 tabular-nums"
                />
              </label>
            </div>

            <label className="block space-y-1 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Frames (Wan 4n+1 rule · preset max {activeCell.framesSliderMax}f)</span>
                <span className="font-mono text-slate-100 tabular-nums">{settings.frames}f (~{singlePassDuration}s)</span>
              </div>
              <input
                type="range"
                min={5}
                max={sliderMax}
                step={4}
                value={settings.frames}
                onChange={(e) => setSettings((prev) => ({
                  ...prev,
                  frames: snapToWanFrameCount(Number(e.target.value), 5, sliderMax),
                }))}
                className="w-full accent-red-500"
              />
            </label>

            {/* Offload, Explicit Block Swap, Tiled VAE & Multi-Segment Continuation */}
            <div className="space-y-2">
              <label className="block space-y-1 text-[11px]">
                <span className="text-slate-400">Memory Offload Strategy</span>
                <select
                  value={settings.offloadMode}
                  onChange={(e) => setSettings((prev) => ({
                    ...prev,
                    offloadMode: e.target.value as VideoOffloadMode,
                    blocksToSwap: e.target.value === 'partial-block-swap' ? Math.max(1, prev.blocksToSwap || 20) : 0,
                    umt5OnCpu: e.target.value === 'text-encoder-only' ? true : e.target.value === 'none' ? false : prev.umt5OnCpu,
                  }))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {(Object.keys(OFFLOAD_MODE_LABELS) as VideoOffloadMode[]).map((mode) => (
                    <option key={mode} value={mode}>{OFFLOAD_MODE_LABELS[mode]}</option>
                  ))}
                </select>
                <p className="text-[10px] leading-relaxed text-amber-300">
                  ComfyUI memory flags are startup-only. Stop and restart ComfyUI with the selected tier/preset/offload mode using the Wan reference launcher to apply them.
                </p>
              </label>

              {settings.offloadMode === 'partial-block-swap' && (
                <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0A0C10] p-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-slate-200">Transformer Block Swap (12 GB)</span>
                      <InfoTooltip
                        label="Explicit Transformer Block Swap"
                        description="Sets WanVideoBlockSwap.blocks_to_swap (0–40) when ComfyUI-WanVideoWrapper nodes are detected on your ComfyUI server. Higher counts free more VRAM at a modest speed cost. If the wrapper nodes are not installed, renders honestly fall back to native ComfyUI --lowvram."
                      />
                    </div>
                    <span className="font-mono text-xs text-slate-100 tabular-nums">{settings.blocksToSwap ?? 20} blocks</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={40}
                    step={2}
                    value={settings.blocksToSwap ?? 20}
                    onChange={(e) => setSettings((prev) => ({ ...prev, blocksToSwap: Number(e.target.value) }))}
                    className="w-full accent-red-500"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                    <span className={wanWrapperReady ? 'text-emerald-300' : 'text-amber-300'}>
                      {wanWrapperReady
                        ? 'ComfyUI-WanVideoWrapper detected — explicit block swap active'
                        : 'WanVideoWrapper nodes not detected — using --lowvram fallback'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewEngine('wan-video-wrapper');
                        setShowWorkflowJson(true);
                      }}
                      className="text-sky-300 underline hover:text-sky-200 cursor-pointer"
                    >
                      Inspect BlockSwap graph
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-[11px]">
              <label className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0A0C10] px-2.5 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.umt5OnCpu}
                  onChange={(e) => setSettings((prev) => ({ ...prev, umt5OnCpu: e.target.checked }))}
                  className="accent-red-500"
                />
                <span>Keep UMT5 on CPU</span>
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-slate-800 bg-[#0A0C10] px-2.5 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.tiledVaeDecode}
                  onChange={(e) => setSettings((prev) => ({ ...prev, tiledVaeDecode: e.target.checked }))}
                  className="accent-red-500"
                />
                <span>Tiled VAE Decode ({settings.tileSize}px)</span>
              </label>
            </div>

            <div className="space-y-2 rounded-lg border border-slate-800 bg-[#0A0C10] p-3 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <label className="flex items-center gap-2 font-medium text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.multiSegmentEnabled}
                    onChange={(e) => setSettings((prev) => ({
                      ...prev,
                      multiSegmentEnabled: e.target.checked,
                      segments: e.target.checked ? Math.max(2, prev.segments) : 1,
                    }))}
                    className="accent-red-500"
                  />
                  <span>Multi-segment FFmpeg continuation</span>
                </label>
                <span className="text-[10px] text-slate-400">
                  Total ~{totalDuration}s
                </span>
              </div>
              {settings.multiSegmentEnabled && (
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="text-slate-400">Segments</span>
                    <input
                      type="range"
                      min={2}
                      max={6}
                      step={1}
                      value={Math.max(2, settings.segments)}
                      onChange={(e) => setSettings((prev) => ({ ...prev, segments: Number(e.target.value) }))}
                      className="flex-1 accent-red-500"
                    />
                    <span className="font-mono text-slate-100 tabular-nums">{Math.max(2, settings.segments)}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-[10px] text-slate-300">
                      <span>Continuation seed</span>
                      <select
                        value={settings.seedMode ?? 'increment'}
                        onChange={(e) => setSettings((prev) => ({ ...prev, seedMode: e.target.value as VideoSeedMode }))}
                        className="rounded border border-slate-700 bg-[#11151C] px-1.5 py-0.5 text-[10px] text-slate-100"
                      >
                        <option value="increment">Increment (+1 per segment)</option>
                        <option value="fixed">Fixed seed</option>
                        <option value="random">Random per segment</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowSegmentPrompts((v) => !v)}
                      className="text-[10px] text-sky-300 underline hover:text-sky-200 cursor-pointer"
                    >
                      {showSegmentPrompts ? 'Hide segment prompts' : 'Per-segment prompts'}
                    </button>
                  </div>
                  {showSegmentPrompts && (
                    <div className="space-y-1.5 pt-1">
                      {Array.from({ length: Math.max(2, settings.segments) }, (_, idx) => (
                        <label key={idx} className="block space-y-0.5">
                          <span className="text-[10px] text-slate-400">
                            Segment {idx + 1} prompt override (blank uses main prompt)
                          </span>
                          <input
                            type="text"
                            value={settings.segmentPrompts?.[idx] ?? ''}
                            onChange={(e) => setSettings((prev) => {
                              const nextPrompts = [...(prev.segmentPrompts ?? [])];
                              nextPrompts[idx] = e.target.value;
                              return { ...prev, segmentPrompts: nextPrompts };
                            })}
                            placeholder={idx === 0 ? 'Initial shot...' : 'Continue motion from previous last frame...'}
                            className="w-full rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-[11px] text-slate-100 placeholder:text-slate-600"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <p className="text-[10px] text-slate-500">
                Extracts the last frame of each segment via FFmpeg, feeds it back as an I2V/TI2V start frame, and concatenates clips into one MP4.
              </p>
            </div>

            {/* Steps, CFG, Seed */}
            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <label className="space-y-1">
                <span className="text-slate-400">Steps</span>
                <input
                  type="number"
                  min={4}
                  max={60}
                  value={settings.steps}
                  onChange={(e) => setSettings((prev) => ({ ...prev, steps: Math.max(4, Math.min(60, Number(e.target.value) || 24)) }))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">CFG</span>
                <input
                  type="number"
                  step={0.5}
                  min={1}
                  max={15}
                  value={settings.cfg}
                  onChange={(e) => setSettings((prev) => ({ ...prev, cfg: Math.max(1, Math.min(15, Number(e.target.value) || 6)) }))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100 tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Seed (-1 random)</span>
                <input
                  type="number"
                  min={-1}
                  value={settings.seed}
                  onChange={(e) => setSettings((prev) => ({ ...prev, seed: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100 tabular-nums"
                />
              </label>
            </div>
          </div>
        </section>

        {/* Right Preview Window (with docked Live Action Feed) + Matrix + Workflow Inspector */}
        <section className="space-y-4 xl:col-span-7">
          {/* Preview Window Container with docked Live Action Feed */}
          <div className="flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#11151C]">
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-200">Output Preview</span>
                <span className="text-[11px] text-slate-500">
                  {settings.width}×{settings.height} · {settings.fps} fps · {activeCell.label}
                </span>
              </div>
              <span className="font-mono text-[10px] text-slate-400" title="Reconciled ComfyUI startup flags for the selected offload strategy">
                Flags: {effectiveLaunchFlags.join(' ')}
              </span>
            </div>

            <div className="flex min-h-[260px] flex-col items-center justify-center bg-[#080A0E] p-4">
              {latestCompletedJob?.finalOutputUrl ? (
                <div className="w-full space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-2 text-slate-400">
                      <span>Render output: saved</span>
                      {typeof latestCompletedJob.finalOutputBytes === 'number' && (
                        <span className="font-mono text-slate-300">
                          ({(latestCompletedJob.finalOutputBytes / (1024 * 1024)).toFixed(2)} MB)
                        </span>
                      )}
                      {typeof latestCompletedJob.durationSec === 'number' && (
                        <span className="font-mono text-slate-300">
                          · {latestCompletedJob.durationSec}s{latestCompletedJob.finalOutputDurationSource ? ` (${latestCompletedJob.finalOutputDurationSource})` : ''}
                        </span>
                      )}
                      {latestCompletedJob.outputAssetRef && (
                        <span className="rounded border border-emerald-500/30 bg-emerald-950/40 px-1.5 py-0.5 font-mono text-[10px] text-emerald-200">
                          Asset {latestCompletedJob.outputAssetRef.assetId.slice(0, 8)}…@v{latestCompletedJob.outputAssetRef.version}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={previewState === 'ready' ? 'text-emerald-300' : previewState === 'error' ? 'text-rose-300' : 'text-amber-300'}>
                        {previewState === 'ready' ? 'Preview ready' : previewState === 'error' ? 'Preview failed' : 'Checking playback…'}
                      </span>
                      <a
                        href={`${latestCompletedJob.finalOutputUrl}?download=1`}
                        download={latestCompletedJob.finalOutputFile || 'panelforge-video.mp4'}
                        className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[10px] font-medium text-slate-100 hover:bg-slate-800"
                      >
                        <Download className="h-3 w-3" />
                        <span>Download MP4</span>
                      </a>
                    </div>
                  </div>
                  <video
                    key={latestCompletedJob.id}
                    src={latestCompletedJob.finalOutputUrl}
                    controls
                    loop
                    preload="metadata"
                    onCanPlay={() => {
                      setPreviewState('ready');
                      setPreviewError(null);
                    }}
                    onError={(event) => {
                      const code = event.currentTarget.error?.code;
                      const message = code
                        ? `Browser media error ${code}: the output was saved, but this browser could not load or decode it.`
                        : 'The output was saved, but the browser could not load or decode the video.';
                      setPreviewState('error');
                      setPreviewError(message);
                    }}
                    className="max-h-[380px] w-full rounded-lg border border-slate-800 bg-black object-contain"
                  />
                  {previewError && (
                    <p role="alert" className="text-[11px] text-rose-300">{previewError} Check the saved output file or try opening it in a media player.</p>
                  )}
                </div>
              ) : (
                <div className="max-w-md space-y-2 text-center">
                  <Film className="mx-auto h-8 w-8 text-slate-600" />
                  <p className="text-xs font-medium text-slate-300">
                    {activeJob ? 'ComfyUI render in progress…' : 'No rendered clip yet'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {activeCell.description}
                  </p>
                </div>
              )}

              {/* Soundtrack / AudioDeck Handoff & Non-Destructive FFmpeg Mux */}
              <div className="mt-3 w-full rounded-lg border border-slate-800 bg-[#11151C] p-3 text-[11px] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                    <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
                    <span>Soundtrack / AudioDeck Handoff</span>
                    <InfoTooltip
                      label="Audio mux handoff"
                      description="Pin an exact-version audio or music asset (including exports/takes sent from Unified AudioDeck) and non-destructively mux it onto the rendered MP4 via FFmpeg. Both original files stay untouched and the new MP4 is registered as a derived creative asset."
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleLoadAudioAssets()}
                      disabled={loadingAudioAssets}
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                    >
                      {loadingAudioAssets ? 'Loading…' : audioAssets.length ? 'Refresh audio list' : 'Browse shared audio'}
                    </button>
                    {pinnedAudioAsset && (
                      <button
                        type="button"
                        onClick={() => {
                          setPinnedAudioAsset(null);
                          setMuxResult(null);
                          setMuxError(null);
                        }}
                        className="inline-flex items-center gap-0.5 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                        title="Clear pinned audio asset"
                      >
                        <X className="h-3 w-3" />
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {audioAssets.length > 0 && (
                  <select
                    aria-label="Select registered audio asset"
                    value={pinnedAudioAsset ? `${pinnedAudioAsset.assetId}@${pinnedAudioAsset.version}` : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        setPinnedAudioAsset(null);
                        return;
                      }
                      const [id, ver] = val.split('@');
                      const found = audioAssets.find((a) => a.assetId === id && a.version === Number(ver));
                      if (found) {
                        setPinnedAudioAsset(found);
                        setMuxResult(null);
                        setMuxError(null);
                      }
                    }}
                    className="w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-100"
                  >
                    <option value="">Choose a registered audio / music asset…</option>
                    {audioAssets.map((a) => (
                      <option key={`${a.assetId}@${a.version}`} value={`${a.assetId}@${a.version}`}>
                        {a.name} · v{a.version} ({a.mediaFamily})
                      </option>
                    ))}
                  </select>
                )}

                {pinnedAudioAsset ? (
                  <div className="space-y-2 rounded border border-cyan-500/20 bg-[#0A0C10] p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span className="font-mono text-cyan-200">
                        Pinned: {pinnedAudioAsset.name} ({pinnedAudioAsset.assetId.slice(0, 8)}…@v{pinnedAudioAsset.version})
                      </span>
                      <span className={pinnedAudioAsset.licensing?.status === 'non-commercial-only' ? 'text-amber-300' : 'text-slate-400'}>
                        Licence: {pinnedAudioAsset.licensing?.status || 'unverified'}
                      </span>
                    </div>
                    <audio
                      controls
                      preload="metadata"
                      src={`/api/creative-assets/${encodeURIComponent(pinnedAudioAsset.assetId)}/${pinnedAudioAsset.version}/content`}
                      className="h-8 w-full"
                    />
                    <div className="flex flex-wrap items-center gap-3 text-[10px] text-slate-300">
                      <label className="flex items-center gap-1.5">
                        Gain ({audioVolumeDb > 0 ? '+' : ''}{audioVolumeDb} dB)
                        <input
                          type="range"
                          min={-24}
                          max={12}
                          step={1}
                          value={audioVolumeDb}
                          onChange={(e) => setAudioVolumeDb(Number(e.target.value))}
                          className="w-20 accent-cyan-400"
                        />
                      </label>
                      <label className="flex items-center gap-1">
                        <input type="checkbox" checked={audioLoop} onChange={(e) => setAudioLoop(e.target.checked)} />
                        Loop audio
                      </label>
                      <label className="flex items-center gap-1">
                        <input type="checkbox" checked={audioTrimToVideo} onChange={(e) => setAudioTrimToVideo(e.target.checked)} />
                        Trim to video
                      </label>
                      <button
                        type="button"
                        disabled={!latestCompletedJob?.finalOutputFile || muxingAudio}
                        onClick={() => latestCompletedJob?.finalOutputFile && void handleMuxAudio(latestCompletedJob.finalOutputFile, latestCompletedJob.outputAssetRef)}
                        className="ml-auto rounded border border-cyan-500/40 bg-cyan-950/60 px-2.5 py-1 text-[10px] font-semibold text-cyan-100 hover:bg-cyan-900/60 disabled:opacity-40"
                        title={latestCompletedJob?.finalOutputFile ? 'Create a new derived MP4 combining the rendered video and pinned audio' : 'Render a video clip first to mux audio'}
                      >
                        {muxingAudio ? 'Muxing…' : 'Mux Audio into New MP4'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-[10px] text-slate-500">
                    No audio track pinned yet. Send an export or take from Unified AudioDeck, or browse shared audio assets above.
                  </p>
                )}

                {muxError && (
                  <p role="alert" className="text-[10px] text-rose-300">{muxError}</p>
                )}

                {muxResult && (
                  <div className="space-y-2 rounded border border-emerald-500/30 bg-emerald-950/20 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                      <span className="font-mono text-emerald-200">
                        Muxed copy: {muxResult.fileName} ({(muxResult.bytes / (1024 * 1024)).toFixed(2)} MB
                        {muxResult.durationSec !== null ? ` · ${muxResult.durationSec}s` : ''}) · asset {muxResult.outputAssetRef.assetId.slice(0, 8)}…@v{muxResult.outputAssetRef.version}
                      </span>
                      <a
                        href={`${muxResult.outputUrl}?download=1`}
                        download={muxResult.fileName}
                        className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-950 px-2 py-0.5 text-[10px] text-emerald-100 hover:bg-emerald-900"
                      >
                        <Download className="h-3 w-3" />
                        Download Muxed MP4
                      </a>
                    </div>
                    <video
                      src={muxResult.outputUrl}
                      controls
                      preload="metadata"
                      className="max-h-[260px] w-full rounded border border-slate-800 bg-black object-contain"
                    />
                    {muxResult.licenseWarning && (
                      <p className="text-[10px] text-amber-200">{muxResult.licenseWarning}</p>
                    )}
                  </div>
                )}
              </div>

              {displayedJob && displayedJob.segments.length > 0 && (
                <div className="mt-3 w-full rounded-lg border border-slate-800 bg-[#11151C] p-2.5 text-[10px]">
                  <div className="mb-1.5 flex items-center justify-between text-slate-400">
                    <span className="font-semibold uppercase tracking-wide">Segments ({displayedJob.segments.length})</span>
                    <span className="font-mono">{displayedJob.id}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {displayedJob.segments.map((seg) => (
                      <div key={seg.index} className="flex items-center gap-1.5 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1">
                        <span className="font-semibold text-slate-200">Seg {seg.index + 1}</span>
                        <span className={seg.status === 'completed' ? 'text-emerald-300' : seg.status === 'failed' ? 'text-rose-300' : seg.status === 'running' ? 'text-sky-300' : 'text-slate-400'}>
                          {seg.status}
                        </span>
                        {seg.outputUrl && (
                          <a href={`${seg.outputUrl}?download=1`} className="text-sky-300 underline hover:text-sky-200">
                            clip
                          </a>
                        )}
                        {seg.lastFrameUrl && (
                          <a href={seg.lastFrameUrl} target="_blank" rel="noreferrer" className="text-amber-300 underline hover:text-amber-200">
                            frame
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Docked Live Action Feed inside the preview window container (AGENTS.md rule) */}
            <div className="border-t border-slate-800 p-2">
              <LiveActivityLogPanel
                scope="videostudio"
                variant="preview-dock"
                title="Live Action Feed — Video Studio"
                emptyText="Real GPU detection, ComfyUI capability probes, preset changes, and FFmpeg chaining logs appear here."
              />
            </div>
          </div>

          {/* Interactive 5x3 Preset Matrix Overview */}
          <div className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5 text-slate-400" />
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-300">5 × 3 VRAM / Preset Matrix</h2>
              </div>
              <button
                type="button"
                onClick={() => setShowMatrix((v) => !v)}
                className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showMatrix ? 'Hide matrix' : 'Show matrix'}
              </button>
            </div>
            {showMatrix && (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[600px] border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wide text-slate-500">
                      <th className="py-1.5 pr-3">VRAM</th>
                      <th className="py-1.5 pr-3">Minimum</th>
                      <th className="py-1.5 pr-3">Medium</th>
                      <th className="py-1.5">Maximum</th>
                    </tr>
                  </thead>
                  <tbody>
                    {GPU_VRAM_TIERS.map((tier) => (
                      <tr key={tier} className="border-b border-slate-800/60">
                        <td className="py-2 pr-3 font-semibold text-slate-200 whitespace-nowrap">
                          {tier} GB {tier === DEFAULT_GPU_VRAM_TIER && <span className="text-[9px] text-red-400">(Default)</span>}
                        </td>
                        {VIDEO_PRESET_LEVELS.map((level) => {
                          const cell = VIDEO_PRESET_MATRIX[tier][level];
                          const selected = settings.vramTier === tier && settings.presetLevel === level;
                          return (
                            <td key={level} className="py-1.5 pr-2">
                              <button
                                type="button"
                                onClick={() => applyPreset(tier, level)}
                                className={`w-full rounded-lg border px-2 py-1.5 text-left transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-red-500/70 bg-red-950/40 text-slate-100'
                                    : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-slate-600'
                                }`}
                              >
                                <div className="font-mono text-[10px] font-semibold">
                                  {cell.width}×{cell.height} · {cell.fps}fps · {cell.framesRangeMin === cell.framesSliderMax ? `${cell.frames}f` : `${cell.framesRangeMin}–${cell.framesSliderMax}f`}
                                </div>
                                <div className="mt-0.5 truncate text-[10px] text-slate-400">
                                  {cell.defaultModel.replace(/\.(safetensors|gguf)$/i, '')}
                                </div>
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Live ComfyUI Workflow Adapter Inspector */}
          <div className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-300">Adapted ComfyUI Workflow JSON</h2>
                {workflowPreview && (
                  <span className="rounded border border-slate-700 bg-[#0A0C10] px-2 py-0.5 font-mono text-[10px] text-sky-300">
                    {workflowPreview.blockSwapApplied
                      ? `WanVideoWrapper · ${workflowPreview.blockSwapCount} blocks`
                      : `${workflowPreview.loaderNode} → ${workflowPreview.tiledVaeDecode ? 'VAEDecodeTiled' : 'VAEDecode'}`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {settings.offloadMode === 'partial-block-swap' && (
                  <select
                    aria-label="Workflow preview engine"
                    value={previewEngine}
                    onChange={(e) => setPreviewEngine(e.target.value as 'auto' | 'wan-video-wrapper')}
                    className="rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[10px] text-slate-200"
                  >
                    <option value="auto">Preview: Native Auto</option>
                    <option value="wan-video-wrapper">Preview: WanVideoBlockSwap</option>
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyWorkflow()}
                  disabled={!workflowPreview}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  {workflowCopied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  <span>{workflowCopied ? 'Copied' : 'Copy JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowWorkflowJson((v) => !v)}
                  className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  {showWorkflowJson ? 'Collapse' : 'Expand JSON'}
                </button>
              </div>
            </div>
            {workflowPreview?.warnings && workflowPreview.warnings.length > 0 && (
              <ul className="mt-2 space-y-1 rounded-lg border border-amber-500/40 bg-amber-950/30 p-2 text-[11px] text-amber-200">
                {workflowPreview.warnings.map((w, idx) => <li key={idx}>{w}</li>)}
              </ul>
            )}
            {showWorkflowJson && workflowPreview && (
              <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-slate-800 bg-[#080A0E] p-3 font-mono text-[10px] text-slate-300">
                {JSON.stringify(workflowPreview.workflow, null, 2)}
              </pre>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

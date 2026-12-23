import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  Film,
  Layers,
  Maximize2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Scissors,
  Sliders,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CreativeAssetPublicRecord } from '../../types/creativeAssets';
import type {
  StreamInjectBackgroundTheme,
  StreamInjectCanvasConfig,
  StreamInjectCapabilities,
  StreamInjectEvent,
  StreamInjectIntroEasing,
  StreamInjectIntroEffect,
  StreamInjectLayer,
  StreamInjectMediaMetadata,
  StreamInjectMotionPreset,
  StreamInjectPhysicsFxTag,
  StreamInjectProject,
  StreamInjectRenderJob,
  StreamInjectSimSettings,
  StreamInjectSimulationTag,
  StreamInjectUploadLayerDefaults,
  StreamInjectVfxConfig,
  StreamInjectWatermarkCorner,
} from '../../types/streamInject';
import {
  DEFAULT_STREAM_INJECT_SIM_SETTINGS,
  STREAM_INJECT_BACKGROUND_PALETTES,
  STREAM_INJECT_BACKGROUND_THEMES,
  STREAM_INJECT_FX_CATEGORIES,
  STREAM_INJECT_PHYSICS_FX_OPTIONS,
  STREAM_INJECT_SIMULATION_OPTIONS,
  STREAM_INJECT_STUDIO_PRESETS,
  STREAM_INJECT_TEXT_SWATCHES,
  applyPresetToProject,
} from '../../data/streamInjectPresets';
import { emitJobProgress } from '../../utils/globalShell';
import { InfoTooltip } from '../help/InfoTooltip';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import { StreamInjectSimCanvas } from './StreamInjectSimCanvas';
import {
  INTRO_EASING_OPTIONS,
  INTRO_EFFECT_PRESETS,
  buildIntroSpanStyle,
  computeIntroPreviewStyle,
} from '../../utils/streamInjectIntroEffects';
import { MasterPipelinePanel } from './MasterPipelinePanel';

type InspectorTab = 'studio' | 'layers' | 'captions' | 'audio' | 'render' | 'pipeline';

const NUDGE_STEPS = [1, 5, 10, 25, 50] as const;

const MOTION_PRESETS: Array<{ id: StreamInjectMotionPreset; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'spring', label: 'Spring' },
  { id: 'bounce', label: 'Bounce' },
  { id: 'drift', label: 'Drift' },
  { id: 'float', label: 'Float' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'orbit', label: 'Orbit' },
];

const WATERMARK_CORNERS: Array<{ id: StreamInjectWatermarkCorner; label: string }> = [
  { id: 'top-left', label: 'Top Left' },
  { id: 'top-right', label: 'Top Right' },
  { id: 'bottom-left', label: 'Bottom Left' },
  { id: 'bottom-right', label: 'Bottom Right' },
];

function previewMotion(preset: StreamInjectMotionPreset, timeSec: number, amplitude: number, frequencyHz: number) {
  const w = 2 * Math.PI * Math.max(0.05, frequencyHz);
  const amp = Math.max(0, amplitude);
  switch (preset) {
    case 'spring': {
      const damping = Math.exp(-Math.min(timeSec, 6) * 1.4);
      return { dx: 0, dy: -amp * 1.6 * damping * Math.cos(w * timeSec * 1.8), scale: 1 + 0.04 * damping * Math.sin(w * timeSec) };
    }
    case 'bounce': {
      const bounce = Math.abs(Math.sin(w * timeSec * 0.5));
      return {
        dx: 0,
        dy: -amp * 1.4 * bounce,
        scale: 1 + Math.min(0.08, amp / 200) * (1 - bounce),
      };
    }
    case 'drift':
      return { dx: amp * Math.sin(w * timeSec), dy: amp * 0.35 * Math.cos(w * timeSec * 0.7), scale: 1 };
    case 'float':
      return { dx: 0, dy: amp * Math.sin(w * timeSec), scale: 1 };
    case 'orbit':
      return { dx: amp * Math.cos(w * timeSec), dy: amp * Math.sin(w * timeSec), scale: 1 };
    case 'pulse':
      return { dx: 0, dy: 0, scale: 1 + Math.min(0.18, amp / 140) * (0.5 + 0.5 * Math.sin(w * timeSec)) };
    default:
      return { dx: 0, dy: 0, scale: 1 };
  }
}

function getEffectiveCanvasConfig(project: StreamInjectProject): StreamInjectCanvasConfig {
  return project.canvas ?? {
    theme: 'kinetic-dark-radial',
    centerGlowColor: '#370812',
    outerEdgeColor: project.backgroundColor || '#030005',
    overlayCyberGrid: false,
  };
}

function getEffectiveVfxConfig(project: StreamInjectProject): StreamInjectVfxConfig {
  const raw = project.vfx;
  if (!raw) return { physicsFx: [] };
  const merged = new Set<StreamInjectPhysicsFxTag>(raw.physicsFx ?? []);
  if (raw.glitchFlicker) merged.add('glitch_flicker');
  if (raw.screenShake) merged.add('screen_shake');
  if (raw.volumetricBloom) merged.add('volumetric_glow');
  if (raw.chromaticAberration) merged.add('chromatic_aberration');
  return {
    physicsFx: Array.from(merged),
    ...(raw.simulations ? { simulations: raw.simulations } : {}),
  };
}

function computeCanvasBackgroundImage(project: StreamInjectProject): string | undefined {
  const c = project.canvas;
  if (!c) return undefined;
  switch (c.theme) {
    case 'solid':
      return undefined;
    case 'spotlight':
      return `radial-gradient(ellipse 68% 62% at 50% 48%, ${c.centerGlowColor} 0%, ${c.outerEdgeColor} 88%)`;
    case 'linear-diagonal':
      return `linear-gradient(135deg, ${c.centerGlowColor} 0%, ${c.outerEdgeColor} 78%)`;
    case 'cyber-horizon':
      return `radial-gradient(ellipse 100% 60% at 50% 82%, ${c.centerGlowColor} 0%, ${c.outerEdgeColor} 75%)`;
    case 'kinetic-dark-radial':
    default:
      return `radial-gradient(circle at 50% 50%, ${c.centerGlowColor} 0%, ${c.outerEdgeColor} 82%)`;
  }
}

function buildLayerPillLabels(layers: StreamInjectLayer[]): Map<string, string> {
  const map = new Map<string, string>();
  let textCount = 0;
  let boxCount = 0;
  let circleCount = 0;
  let audioCount = 0;
  let mediaCount = 0;
  for (const layer of layers) {
    if (layer.kind === 'text') map.set(layer.id, `T${++textCount}`);
    else if (layer.kind === 'pip-window') map.set(layer.id, `Box ${++boxCount}`);
    else if (layer.kind === 'profile-circle') map.set(layer.id, `Circle ${++circleCount}`);
    else if (layer.kind === 'audio') map.set(layer.id, `A${++audioCount}`);
    else map.set(layer.id, `M${++mediaCount}`);
  }
  return map;
}

function getLayerBounds(layer: StreamInjectLayer, durationSec: number) {
  const safeDur = Math.max(1, durationSec);
  const startSec = Math.max(0, Math.min(safeDur - 0.05, layer.startSec ?? 0));
  const endSec = Math.max(Math.min(safeDur, startSec + 0.05), Math.min(safeDur, layer.endSec ?? safeDur));
  const inPointSec = Math.max(0, layer.inPointSec ?? 0);
  const audioGain = Math.max(0, Math.min(2, layer.audioGain ?? 1));
  return { startSec, endSec, inPointSec, audioGain };
}

function TimedVideoPreview({
  src,
  targetTime,
  playing,
  hasAudio,
  audioGain,
  muted,
  fitMode,
  sourceDurationSec,
}: {
  src: string;
  targetTime: number;
  playing: boolean;
  hasAudio: boolean;
  audioGain: number;
  muted: boolean;
  fitMode: 'contain' | 'cover';
  sourceDurationSec?: number;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const pastEnd = sourceDurationSec !== undefined && sourceDurationSec > 0 && targetTime > sourceDurationSec - 0.02;
  const clampedTarget = sourceDurationSec !== undefined && sourceDurationSec > 0
    ? Math.max(0, Math.min(sourceDurationSec - 0.02, targetTime))
    : Math.max(0, targetTime);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = muted || !hasAudio || audioGain <= 0.001;
    el.volume = Math.max(0, Math.min(1, audioGain));
  }, [hasAudio, audioGain, muted]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Number.isFinite(clampedTarget) && Math.abs(el.currentTime - clampedTarget) > 0.3) {
      try {
        el.currentTime = clampedTarget;
      } catch {
        // Ignore seek errors before metadata loads.
      }
    }
    if (playing && !pastEnd) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [playing, clampedTarget, pastEnd]);

  return (
    <video
      ref={ref}
      src={src}
      playsInline
      preload="metadata"
      className={`h-full w-full pointer-events-none ${fitMode === 'cover' ? 'object-cover' : 'object-contain'}`}
    />
  );
}

function TimedAudioPreview({
  src,
  targetTime,
  playing,
  audioGain,
  muted,
  loop,
  sourceDurationSec,
}: {
  src: string;
  targetTime: number;
  playing: boolean;
  audioGain: number;
  muted?: boolean;
  loop?: boolean;
  sourceDurationSec?: number;
}) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const pastEnd = !loop && sourceDurationSec !== undefined && sourceDurationSec > 0 && targetTime > sourceDurationSec - 0.02;
  const effectiveTarget = loop && sourceDurationSec && sourceDurationSec > 0
    ? targetTime % sourceDurationSec
    : Math.max(0, targetTime);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = Boolean(muted) || audioGain <= 0.001;
    el.volume = Math.max(0, Math.min(1, audioGain));
  }, [audioGain, muted]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Number.isFinite(effectiveTarget) && Math.abs(el.currentTime - effectiveTarget) > 0.35) {
      try {
        el.currentTime = Math.max(0, effectiveTarget);
      } catch {
        // Ignore seek errors before metadata loads.
      }
    }
    if (playing && !muted && !pastEnd && audioGain > 0.001) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [playing, effectiveTarget, muted, pastEnd, audioGain]);

  return <audio ref={ref} src={src} loop={loop} preload="metadata" className="hidden" />;
}

export interface StreamInjectIncomingAsset {
  asset: CreativeAssetPublicRecord;
  role: 'media' | 'primary-audio' | 'bgm-audio';
  nonce: number;
}

export interface StreamInjectWorkspaceProps {
  incomingAsset?: StreamInjectIncomingAsset | null;
  onConsumeIncomingAsset?: () => void;
}

export function StreamInjectWorkspace({ incomingAsset, onConsumeIncomingAsset }: StreamInjectWorkspaceProps = {}) {
  const [projects, setProjects] = useState<StreamInjectProject[]>([]);
  const [project, setProject] = useState<StreamInjectProject | null>(null);
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [tab, setTab] = useState<InspectorTab>('studio');
  const [presetFilter, setPresetFilter] = useState<'all' | 'physics' | 'classic'>('all');
  const [guidesOn, setGuidesOn] = useState(true);
  const [nudgeStepPx, setNudgeStepPx] = useState<number>(10);
  const [caps, setCaps] = useState<StreamInjectCapabilities | null>(null);
  const [assets, setAssets] = useState<CreativeAssetPublicRecord[]>([]);
  const [jobs, setJobs] = useState<StreamInjectRenderJob[]>([]);
  const [events, setEvents] = useState<StreamInjectEvent[]>([]);
  const [filtergraphPreview, setFiltergraphPreview] = useState<string>('');
  const [srtPreview, setSrtPreview] = useState<string>('');

  const [playing, setPlaying] = useState(true);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [busySave, setBusySave] = useState(false);
  const [busyRender, setBusyRender] = useState(false);
  const [cancellingJobId, setCancellingJobId] = useState<string | null>(null);
  const [busyUpload, setBusyUpload] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [feedOpen, setFeedOpen] = useState(true);
  const [panelOpen, setPanelOpen] = useState<Record<'transform' | 'presets' | 'canvas' | 'part1' | 'part2' | 'typography', boolean>>({
    transform: false,
    presets: false,
    canvas: false,
    part1: false,
    part2: false,
    typography: false,
  });
  const [fxCatOpen, setFxCatOpen] = useState<Record<string, boolean>>({
    optical: false,
    distortion: false,
    retro: false,
    stylize: false,
  });
  const togglePanel = useCallback((key: 'transform' | 'presets' | 'canvas' | 'part1' | 'part2' | 'typography') => {
    setPanelOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);
  const toggleFxCat = useCallback((catId: string) => {
    setFxCatOpen((prev) => ({ ...prev, [catId]: !prev[catId] }));
  }, []);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ layerId: string; offsetX: number; offsetY: number } | null>(null);

  const loadWorkspace = useCallback(async () => {
    const [projRes, capsRes, assetRes, jobsRes, evRes] = await Promise.all([
      fetch('/api/stream-inject/projects', { cache: 'no-store' }),
      fetch('/api/stream-inject/capabilities', { cache: 'no-store' }),
      fetch('/api/creative-assets', { cache: 'no-store' }),
      fetch('/api/stream-inject/jobs', { cache: 'no-store' }),
      fetch('/api/stream-inject/events?limit=60', { cache: 'no-store' }),
    ]);
    if (projRes.ok) {
      const data = (await projRes.json()) as { projects?: StreamInjectProject[] };
      const list = Array.isArray(data.projects) ? data.projects : [];
      setProjects(list);
      if (list.length > 0 && !project) {
        setProject(list[0]);
        setSelectedLayerId(list[0].layers[0]?.id ?? null);
      }
    }
    if (capsRes.ok) setCaps((await capsRes.json()) as StreamInjectCapabilities);
    if (assetRes.ok) {
      const data = (await assetRes.json()) as { assets?: CreativeAssetPublicRecord[] };
      setAssets(Array.isArray(data.assets) ? data.assets : []);
    }
    if (jobsRes.ok) {
      const data = (await jobsRes.json()) as { jobs?: StreamInjectRenderJob[] };
      setJobs(Array.isArray(data.jobs) ? data.jobs : []);
    }
    if (evRes.ok) {
      const data = (await evRes.json()) as { events?: StreamInjectEvent[] };
      setEvents(Array.isArray(data.events) ? data.events : []);
    }
  }, [project]);

  useEffect(() => {
    void loadWorkspace();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Consume one-shot exact-version hand-offs from the Unified Creative Asset Library
  const consumedNonceRef = useRef<number | null>(null);
  useEffect(() => {
    if (!incomingAsset || !project || consumedNonceRef.current === incomingAsset.nonce) return;
    consumedNonceRef.current = incomingAsset.nonce;
    const { asset, role } = incomingAsset;
    const ref = { assetId: asset.assetId, version: asset.version, name: asset.name };
    const licenceTag = asset.licensing?.status ? ` (licence: ${asset.licensing.status})` : '';
    if (role === 'media') {
      const layerId = `layer-asset-${Date.now().toString(36)}`;
      const maxZ = project.layers.reduce((m, l) => Math.max(m, l.zIndex), 10);
      const kind: StreamInjectLayer['kind'] = asset.mediaFamily === 'video' || asset.mediaFamily === 'animation' ? 'video' : 'image';
      const newLayer: StreamInjectLayer = {
        id: layerId,
        track: 'media',
        kind,
        label: asset.name.slice(0, 48),
        visible: true,
        x: 0.5,
        y: 0.5,
        width: 0.5,
        height: 0.45,
        opacity: 1,
        zIndex: maxZ + 5,
        color: '#F8FAFC',
        backgroundColor: '#111827',
        assetRef: ref,
        motion: { preset: 'none', amplitude: 8, frequencyHz: 0.8 },
        chromaKey: { enabled: false, colorHex: '#00FF00', similarity: 0.25, blend: 0.08 },
      };
      setProject((prev) => (prev ? { ...prev, layers: [...prev.layers, newLayer] } : prev));
      setSelectedLayerId(layerId);
      setTab('layers');
      setNotice(`Pinned ${asset.name} v${asset.version} as new ${kind} layer${licenceTag}. Save project to keep.`);
    } else if (role === 'primary-audio') {
      setProject((prev) => (prev ? { ...prev, audio: { ...prev.audio, primaryTrack: ref } } : prev));
      setTab('audio');
      setNotice(`Pinned ${asset.name} v${asset.version} as Primary Audio${licenceTag}. Save project to keep.`);
    } else {
      setProject((prev) => (prev ? { ...prev, audio: { ...prev.audio, bgmTrack: ref } } : prev));
      setTab('audio');
      setNotice(`Pinned ${asset.name} v${asset.version} as BGM auto-duck track${licenceTag}. Save project to keep.`);
    }
    onConsumeIncomingAsset?.();
  }, [incomingAsset, project, onConsumeIncomingAsset]);

  // Animation preview loop
  useEffect(() => {
    if (!playing || !project) return;
    let raf = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      setPlayheadSec((prev) => (prev + dt) % Math.max(1, project.durationSec));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, project?.durationSec]);

  const refreshEventsAndJobs = useCallback(async () => {
    const [jobsRes, evRes] = await Promise.all([
      fetch('/api/stream-inject/jobs', { cache: 'no-store' }),
      fetch('/api/stream-inject/events?limit=60', { cache: 'no-store' }),
    ]);
    if (jobsRes.ok) {
      const d = (await jobsRes.json()) as { jobs?: StreamInjectRenderJob[] };
      setJobs(Array.isArray(d.jobs) ? d.jobs : []);
    }
    if (evRes.ok) {
      const d = (await evRes.json()) as { events?: StreamInjectEvent[] };
      setEvents(Array.isArray(d.events) ? d.events : []);
    }
  }, []);

  const updateProject = useCallback((updater: (prev: StreamInjectProject) => StreamInjectProject) => {
    setProject((prev) => (prev ? updater(prev) : prev));
  }, []);

  const updateLayer = useCallback((layerId: string, patch: Partial<StreamInjectLayer>) => {
    updateProject((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)),
    }));
  }, [updateProject]);

  const selectedLayer = useMemo(
    () => project?.layers.find((l) => l.id === selectedLayerId) ?? null,
    [project, selectedLayerId],
  );

  const visualAssets = useMemo(
    () => assets.filter((a) => ['image', 'animation', 'video'].includes(a.mediaFamily)),
    [assets],
  );
  const audioAssets = useMemo(
    () => assets.filter((a) => ['audio', 'music'].includes(a.mediaFamily)),
    [assets],
  );

  const activeCaption = useMemo(() => {
    if (!project) return null;
    return project.captions.find((c) => playheadSec >= c.startSec && playheadSec <= c.endSec) ?? null;
  }, [playheadSec, project]);

  const saveProject = useCallback(async () => {
    if (!project) return;
    setBusySave(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/stream-inject/projects/${encodeURIComponent(project.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      const body = (await res.json().catch(() => ({}))) as { project?: StreamInjectProject; error?: string };
      if (!res.ok || !body.project) throw new Error(body.error || `HTTP ${res.status}`);
      setProject(body.project);
      setProjects((prev) => {
        const rest = prev.filter((p) => p.id !== body.project!.id);
        return [body.project!, ...rest];
      });
      setNotice(`Saved "${body.project.name}".`);
      await refreshEventsAndJobs();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setBusySave(false);
    }
  }, [project, refreshEventsAndJobs]);

  const generateFiltergraphPreview = useCallback(async () => {
    if (!project) return;
    try {
      const res = await fetch('/api/stream-inject/preview-filtergraph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      const body = (await res.json().catch(() => ({}))) as {
        filterComplex?: string;
        srtPreview?: string;
        capabilities?: StreamInjectCapabilities;
      };
      if (res.ok) {
        setFiltergraphPreview(body.filterComplex ?? '');
        setSrtPreview(body.srtPreview ?? '');
        if (body.capabilities) setCaps(body.capabilities);
      }
    } catch {
      setNotice('Could not generate filtergraph preview.');
    }
  }, [project]);

  useEffect(() => {
    if (tab === 'render' && project) void generateFiltergraphPreview();
  }, [tab, project, generateFiltergraphPreview]);

  useEffect(() => {
    if (!busyRender) return;
    const timer = window.setInterval(() => {
      void refreshEventsAndJobs();
    }, 400);
    return () => window.clearInterval(timer);
  }, [busyRender, refreshEventsAndJobs]);

  const cancelRenderJob = useCallback(async (jobId: string) => {
    setCancellingJobId(jobId);
    try {
      const res = await fetch(`/api/stream-inject/jobs/${encodeURIComponent(jobId)}/cancel`, {
        method: 'POST',
      });
      const body = (await res.json().catch(() => ({}))) as { cancelled?: boolean; error?: string };
      if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
      setNotice(body.cancelled ? 'Cancellation requested — stopping FFmpeg and cleaning up partial output…' : 'That render job is no longer running.');
      await refreshEventsAndJobs();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to cancel render job.');
    } finally {
      setCancellingJobId((curr) => (curr === jobId ? null : curr));
    }
  }, [refreshEventsAndJobs]);

  const triggerRender = useCallback(async () => {
    if (!project) return;
    setBusyRender(true);
    setNotice(null);
    emitJobProgress({ workspace: 'stream-inject', active: true, label: 'Rendering MP4' });
    try {
      const res = await fetch('/api/stream-inject/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project),
      });
      const body = (await res.json().catch(() => ({}))) as { job?: StreamInjectRenderJob; error?: string };
      if (!res.ok && !body.job) throw new Error(body.error || `HTTP ${res.status}`);
      if (body.job?.status === 'completed') {
        setNotice(`Rendered ${body.job.outputFileName} (${Math.round((body.job.outputSizeBytes ?? 0) / 1024)} KB). Registered in Assets.`);
      } else if (body.job?.status === 'cancelled') {
        setNotice('Render cancelled; partial output was removed.');
      } else {
        setNotice(body.job?.error || 'Render did not complete.');
      }
      await refreshEventsAndJobs();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Render request failed.');
    } finally {
      emitJobProgress({ workspace: 'stream-inject', active: false });
      setBusyRender(false);
    }
  }, [project, refreshEventsAndJobs]);

  const uploadMediaFile = useCallback(async (file: File) => {
    if (!project) return;
    setBusyUpload(true);
    setNotice(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('projectDurationSec', String(project.durationSec));
      const res = await fetch('/api/stream-inject/upload', {
        method: 'POST',
        body: form,
      });
      const body = (await res.json().catch(() => ({}))) as {
        asset?: CreativeAssetPublicRecord;
        metadata?: StreamInjectMediaMetadata;
        layerDefaults?: StreamInjectUploadLayerDefaults;
        error?: string;
      };
      if (!res.ok || !body.asset || !body.layerDefaults) {
        throw new Error(body.error || `Upload failed (HTTP ${res.status}).`);
      }

      const uploadedAsset = body.asset;
      const defaults = body.layerDefaults;
      setAssets((prev) => [uploadedAsset, ...prev.filter((a) => !(a.assetId === uploadedAsset.assetId && a.version === uploadedAsset.version))]);

      const layerId = `layer-upload-${Date.now().toString(36)}`;
      const maxZ = project.layers.reduce((m, l) => Math.max(m, l.zIndex), 10);
      const newLayer: StreamInjectLayer = {
        id: layerId,
        track: defaults.track,
        kind: defaults.kind,
        label: uploadedAsset.name.slice(0, 48),
        visible: true,
        x: 0.5,
        y: 0.5,
        width: defaults.kind === 'audio' ? 0.5 : 0.56,
        height: defaults.kind === 'audio' ? 0.14 : 0.52,
        opacity: 1,
        zIndex: maxZ + 5,
        color: defaults.kind === 'audio' ? '#34D399' : '#F8FAFC',
        backgroundColor: '#111827',
        startSec: defaults.startSec,
        endSec: defaults.endSec,
        inPointSec: defaults.inPointSec,
        ...(defaults.sourceDurationSec !== undefined ? { sourceDurationSec: defaults.sourceDurationSec } : {}),
        audioGain: defaults.audioGain,
        hasAudio: defaults.hasAudio,
        mediaMimeType: defaults.mediaMimeType,
        originalFileName: defaults.originalFileName,
        assetRef: { assetId: uploadedAsset.assetId, version: uploadedAsset.version, name: uploadedAsset.name },
        motion: { preset: 'none', amplitude: 8, frequencyHz: 0.8 },
        ...(defaults.kind === 'video' ? { chromaKey: { enabled: false, colorHex: '#00FF00', similarity: 0.25, blend: 0.08 } } : {}),
      };
      updateProject((prev) => ({ ...prev, layers: [...prev.layers, newLayer] }));
      setSelectedLayerId(layerId);
      setTab('layers');
      const durInfo = body.metadata?.durationSec != null ? ` · ${body.metadata.durationSec.toFixed(2)}s` : '';
      setNotice(`Uploaded "${defaults.originalFileName}" (${defaults.kind}${durInfo}) and registered in Creative Assets. Save project to keep.`);
      await refreshEventsAndJobs();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Media upload failed.');
    } finally {
      setBusyUpload(false);
    }
  }, [project, refreshEventsAndJobs, updateProject]);

  const addLayer = (kind: StreamInjectLayer['kind']) => {
    if (!project) return;
    const id = `layer-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    const maxZ = project.layers.reduce((m, l) => Math.max(m, l.zIndex), 10);
    const created: StreamInjectLayer = {
      id,
      track: kind === 'text' ? 'text' : kind === 'audio' ? 'audio' : kind === 'pip-window' || kind === 'profile-circle' ? 'pip' : 'media',
      kind,
      label:
        kind === 'text'
          ? 'Text Overlay'
          : kind === 'audio'
          ? 'Audio Layer'
          : kind === 'pip-window'
          ? 'PiP Window'
          : kind === 'profile-circle'
          ? 'Profile Ring'
          : 'Media Layer',
      visible: true,
      x: 0.5,
      y: 0.5,
      width: kind === 'profile-circle' ? 0.14 : kind === 'pip-window' ? 0.24 : kind === 'text' ? 0.5 : 0.42,
      height: kind === 'profile-circle' ? 0.24 : kind === 'pip-window' ? 0.26 : kind === 'text' ? 0.12 : 0.36,
      opacity: 1,
      zIndex: maxZ + 5,
      color: kind === 'profile-circle' ? '#EF4444' : kind === 'pip-window' ? '#38BDF8' : kind === 'audio' ? '#34D399' : '#F8FAFC',
      backgroundColor: '#111827',
      text: kind === 'text' ? 'Live Overlay Text' : undefined,
      fontSize: kind === 'text' ? 42 : undefined,
      startSec: 0,
      endSec: project.durationSec,
      inPointSec: 0,
      audioGain: 1,
      motion: { preset: kind === 'profile-circle' ? 'pulse' : 'none', amplitude: 8, frequencyHz: 0.8 },
      chromaKey: kind === 'solid' || kind === 'image' || kind === 'video' ? { enabled: false, colorHex: '#00FF00', similarity: 0.25, blend: 0.08 } : undefined,
      pulseRing: kind === 'profile-circle' ? { enabled: true, colorHex: '#EF4444', thicknessPx: 5 } : undefined,
    };
    updateProject((prev) => ({ ...prev, layers: [...prev.layers, created] }));
    setSelectedLayerId(id);
  };

  const duplicateLayer = useCallback((layerId: string) => {
    if (!project) return;
    const source = project.layers.find((l) => l.id === layerId);
    if (!source) return;
    const id = `layer-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const maxZ = project.layers.reduce((m, l) => Math.max(m, l.zIndex), 10);
    const copy: StreamInjectLayer = {
      ...source,
      id,
      label: `${source.label} Copy`.slice(0, 80),
      x: Math.min(0.92, source.x + 0.03),
      y: Math.min(0.92, source.y + 0.03),
      zIndex: maxZ + 5,
      motion: { ...source.motion },
      ...(source.chromaKey ? { chromaKey: { ...source.chromaKey } } : {}),
      ...(source.pulseRing ? { pulseRing: { ...source.pulseRing } } : {}),
      ...(source.assetRef ? { assetRef: { ...source.assetRef } } : {}),
    };
    updateProject((prev) => ({ ...prev, layers: [...prev.layers, copy] }));
    setSelectedLayerId(id);
    setNotice(`Duplicated "${source.label}".`);
  }, [project, updateProject]);

  const moveLayerOrder = useCallback((layerId: string, direction: 'up' | 'down') => {
    updateProject((prev) => {
      const sorted = prev.layers.slice().sort((a, b) => a.zIndex - b.zIndex);
      const idx = sorted.findIndex((l) => l.id === layerId);
      if (idx === -1) return prev;
      const swapIdx = direction === 'up' ? idx + 1 : idx - 1;
      if (swapIdx < 0 || swapIdx >= sorted.length) return prev;
      const swapped = sorted.slice();
      [swapped[idx], swapped[swapIdx]] = [swapped[swapIdx], swapped[idx]];
      const zMap = new Map(swapped.map((l, i) => [l.id, (i + 1) * 10]));
      return {
        ...prev,
        layers: prev.layers.map((l) => ({ ...l, zIndex: zMap.get(l.id) ?? l.zIndex })),
      };
    });
  }, [updateProject]);

  const splitLayerAtPlayhead = useCallback((layerId: string) => {
    if (!project) return;
    const source = project.layers.find((l) => l.id === layerId);
    if (!source) return;
    const win = getLayerBounds(source, project.durationSec);
    if (playheadSec <= win.startSec + 0.1 || playheadSec >= win.endSec - 0.1) {
      setNotice('Move the playhead inside the selected layer window (at least 0.1s from edges) to split.');
      return;
    }
    const splitAt = Math.round(playheadSec * 1000) / 1000;
    const secondId = `layer-${Date.now().toString(36)}-b`;
    const offsetDelta = Math.round((splitAt - win.startSec) * 1000) / 1000;
    const secondHalf: StreamInjectLayer = {
      ...source,
      id: secondId,
      label: `${source.label} (Part 2)`.slice(0, 80),
      startSec: splitAt,
      endSec: win.endSec,
      inPointSec: Math.round((win.inPointSec + offsetDelta) * 1000) / 1000,
      zIndex: Math.min(100, source.zIndex + 1),
      motion: { ...source.motion },
      ...(source.chromaKey ? { chromaKey: { ...source.chromaKey } } : {}),
      ...(source.pulseRing ? { pulseRing: { ...source.pulseRing } } : {}),
      ...(source.assetRef ? { assetRef: { ...source.assetRef } } : {}),
    };
    updateProject((prev) => ({
      ...prev,
      layers: prev.layers.flatMap((l) => (l.id === layerId ? [{ ...l, endSec: splitAt }, secondHalf] : [l])),
    }));
    setSelectedLayerId(secondId);
    setNotice(`Split "${source.label}" at ${splitAt.toFixed(2)}s.`);
  }, [playheadSec, project, updateProject]);

  const setProjectDuration = useCallback((nextRaw: number) => {
    const nextDur = Math.max(1, Math.min(300, Math.round((Number.isFinite(nextRaw) ? nextRaw : 6) * 10) / 10));
    setPlayheadSec((curr) => Math.min(curr, nextDur));
    updateProject((p) => ({
      ...p,
      durationSec: nextDur,
      layers: p.layers.map((l) => {
        if (l.startSec === undefined && l.endSec === undefined) return l;
        const startSec = Math.max(0, Math.min(nextDur - 0.05, l.startSec ?? 0));
        const endSec = Math.max(Math.min(nextDur, startSec + 0.05), Math.min(nextDur, l.endSec ?? nextDur));
        return {
          ...l,
          startSec: Math.round(startSec * 1000) / 1000,
          endSec: Math.round(endSec * 1000) / 1000,
        };
      }),
      captions: p.captions.map((c) => {
        const startSec = Math.max(0, Math.min(nextDur - 0.1, c.startSec));
        const endSec = Math.max(Math.min(nextDur, startSec + 0.1), Math.min(nextDur, c.endSec));
        return { ...c, startSec: Math.round(startSec * 100) / 100, endSec: Math.round(endSec * 100) / 100 };
      }),
      audio: {
        ...p.audio,
        ...(p.audio.primaryOffsetSec !== undefined ? { primaryOffsetSec: Math.min(nextDur, p.audio.primaryOffsetSec) } : {}),
        ...(p.audio.bgmOffsetSec !== undefined ? { bgmOffsetSec: Math.min(nextDur, p.audio.bgmOffsetSec) } : {}),
      },
    }));
  }, [updateProject]);

  const createNewProject = useCallback(() => {
    const id = `scene-${Date.now().toString(36)}`;
    const next: StreamInjectProject = {
      id,
      name: `Scene ${projects.length + 1}`,
      aspect: project?.aspect ?? '16:9',
      width: project?.aspect === '9:16' ? 1080 : 1920,
      height: project?.aspect === '9:16' ? 1920 : 1080,
      fps: 30,
      durationSec: 6,
      backgroundColor: '#0A0F18',
      layers: [],
      captions: [],
      watermark: { enabled: false, text: '', corner: 'top-right', opacity: 0.7, fontSize: 22 },
      audio: {
        primaryVolume: 1,
        bgmVolume: 0.35,
        autoDucking: { enabled: true, threshold: 0.03, ratio: 8, releaseMs: 350 },
      },
      updatedAt: new Date().toISOString(),
    };
    setProjects((prev) => [next, ...prev]);
    setProject(next);
    setSelectedLayerId(null);
    setPlayheadSec(0);
    setConfirmDeleteId(null);
    setNotice('Created new empty scene. Upload media or add layers, then click Save.');
  }, [project?.aspect, projects.length]);

  const deleteCurrentProject = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/stream-inject/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const remaining = projects.filter((p) => p.id !== id);
      setProjects(remaining);
      setConfirmDeleteId(null);
      if (remaining.length > 0) {
        setProject(remaining[0]);
        setSelectedLayerId(remaining[0].layers[0]?.id ?? null);
      } else {
        setProject(null);
        await loadWorkspace();
      }
      setNotice('Deleted scene project (source assets untouched).');
      await refreshEventsAndJobs();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Failed to delete project.');
    }
  }, [loadWorkspace, projects, refreshEventsAndJobs]);

  const scrubTimelineAtClientX = useCallback((clientX: number) => {
    if (!timelineRef.current || !project) return;
    const rect = timelineRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setPlaying(false);
    setPlayheadSec(Math.round(ratio * project.durationSec * 100) / 100);
  }, [project]);

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = (e.clientX - rect.left) / rect.width + dragRef.current.offsetX;
    const ny = (e.clientY - rect.top) / rect.height + dragRef.current.offsetY;
    updateLayer(dragRef.current.layerId, {
      x: Math.max(0.04, Math.min(0.96, nx)),
      y: Math.max(0.04, Math.min(0.96, ny)),
    });
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  const nudgeSelectedLayer = useCallback(
    (dxPx: number, dyPx: number) => {
      if (!project || !selectedLayer || selectedLayer.kind === 'audio') return;
      const nx = Math.max(0.02, Math.min(0.98, selectedLayer.x + dxPx / project.width));
      const ny = Math.max(0.02, Math.min(0.98, selectedLayer.y + dyPx / project.height));
      updateLayer(selectedLayer.id, { x: nx, y: ny });
    },
    [project, selectedLayer, updateLayer],
  );

  const alignSelectedLayer = useCallback(
    (mode: 'center-x' | 'center-y' | 'center' | 'top' | 'left' | 'right') => {
      if (!selectedLayer || selectedLayer.kind === 'audio') return;
      switch (mode) {
        case 'center-x':
          updateLayer(selectedLayer.id, { x: 0.5 });
          break;
        case 'center-y':
          updateLayer(selectedLayer.id, { y: 0.5 });
          break;
        case 'center':
          updateLayer(selectedLayer.id, { x: 0.5, y: 0.5 });
          break;
        case 'top':
          updateLayer(selectedLayer.id, { y: Math.max(0.06, selectedLayer.height / 2 + 0.04) });
          break;
        case 'left':
          updateLayer(selectedLayer.id, { x: Math.max(0.08, selectedLayer.width / 2 + 0.04) });
          break;
        case 'right':
          updateLayer(selectedLayer.id, { x: Math.min(0.92, 1 - selectedLayer.width / 2 - 0.04) });
          break;
      }
    },
    [selectedLayer, updateLayer],
  );

  // Arrow-key nudging for the selected visual layer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!selectedLayer || selectedLayer.kind === 'audio') return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        nudgeSelectedLayer(0, -nudgeStepPx);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        nudgeSelectedLayer(0, nudgeStepPx);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudgeSelectedLayer(-nudgeStepPx, 0);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudgeSelectedLayer(nudgeStepPx, 0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [nudgeSelectedLayer, nudgeStepPx, selectedLayer]);

  const updateCanvasConfig = useCallback(
    (patch: Partial<StreamInjectCanvasConfig>) => {
      updateProject((prev) => {
        const nextCanvas: StreamInjectCanvasConfig = { ...getEffectiveCanvasConfig(prev), ...patch };
        return {
          ...prev,
          canvas: nextCanvas,
          ...(patch.outerEdgeColor ? { backgroundColor: patch.outerEdgeColor } : {}),
        };
      });
    },
    [updateProject],
  );

  const updateVfxConfig = useCallback(
    (patch: Partial<StreamInjectVfxConfig>) => {
      updateProject((prev) => ({
        ...prev,
        vfx: { ...getEffectiveVfxConfig(prev), ...patch },
      }));
    },
    [updateProject],
  );

  const togglePhysicsFx = useCallback(
    (tag: StreamInjectPhysicsFxTag) => {
      updateProject((prev) => {
        const cur = getEffectiveVfxConfig(prev);
        const list = cur.physicsFx ?? [];
        const nextList = list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag];
        return { ...prev, vfx: { ...cur, physicsFx: nextList } };
      });
    },
    [updateProject],
  );

  const updateSimSettings = useCallback(
    (patch: Partial<StreamInjectSimSettings>) => {
      updateProject((prev) => {
        const cur = getEffectiveVfxConfig(prev);
        const curSim: StreamInjectSimSettings = {
          ...DEFAULT_STREAM_INJECT_SIM_SETTINGS,
          ...(cur.simulations ?? {}),
          enabled: [...(cur.simulations?.enabled ?? [])],
        };
        const nextSim: StreamInjectSimSettings = {
          ...curSim,
          ...patch,
          enabled: patch.enabled ? [...patch.enabled] : curSim.enabled,
        };
        return { ...prev, vfx: { ...cur, simulations: nextSim } };
      });
    },
    [updateProject],
  );

  const toggleSimulation = useCallback(
    (tag: StreamInjectSimulationTag) => {
      updateProject((prev) => {
        const cur = getEffectiveVfxConfig(prev);
        const curSim: StreamInjectSimSettings = {
          ...DEFAULT_STREAM_INJECT_SIM_SETTINGS,
          ...(cur.simulations ?? {}),
          enabled: [...(cur.simulations?.enabled ?? [])],
        };
        const nextEnabled = curSim.enabled.includes(tag)
          ? curSim.enabled.filter((t) => t !== tag)
          : [...curSim.enabled, tag];
        return { ...prev, vfx: { ...cur, simulations: { ...curSim, enabled: nextEnabled } } };
      });
    },
    [updateProject],
  );

  const layerPills = useMemo(
    () => buildLayerPillLabels(project?.layers ?? []),
    [project?.layers],
  );

  const filteredPresets = useMemo(() => {
    if (presetFilter === 'all') return STREAM_INJECT_STUDIO_PRESETS;
    return STREAM_INJECT_STUDIO_PRESETS.filter((p) => p.category === presetFilter);
  }, [presetFilter]);

  const textLayers = useMemo(
    () => (project?.layers ?? []).filter((l) => l.kind === 'text'),
    [project?.layers],
  );

  if (!project) {
    return (
      <div className="flex h-full items-center justify-center bg-[#0A0C10] text-xs text-slate-400">
        Loading StreamInject Studio…
      </div>
    );
  }

  const isPortrait = project.aspect === '9:16';
  const effectiveCanvas = getEffectiveCanvasConfig(project);
  const effectiveVfx = getEffectiveVfxConfig(project);
  const canvasBgImage = computeCanvasBackgroundImage(project);
  const physicsTagSet = new Set(effectiveVfx.physicsFx ?? []);
  const effectiveSims: StreamInjectSimSettings = {
    ...DEFAULT_STREAM_INJECT_SIM_SETTINGS,
    ...(effectiveVfx.simulations ?? {}),
    enabled: effectiveVfx.simulations?.enabled ?? [],
  };
  const simTagSet = new Set(effectiveSims.enabled);
  const shakeActive = physicsTagSet.has('screen_shake') && playing;
  const shakeX = shakeActive ? Math.sin(playheadSec * 47) * 3 : 0;
  const shakeY = shakeActive ? Math.cos(playheadSec * 53) * 2.2 : 0;
  const glitchFlickerOpacity =
    physicsTagSet.has('glitch_flicker') && Math.sin(playheadSec * 31) > 0.88 ? 0.78 : 1;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0A0C10] text-slate-100">
      {/* Top Toolbar */}
      <div className="shrink-0 border-b border-slate-800 bg-[#0F131A] px-5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold tracking-tight" style={{ fontFamily: 'var(--font-display)' }}>
                  StreamInject Studio
                </h2>
                <InfoTooltip
                  label="StreamInject Studio"
                  description="6-track visual broadcast compositor with keyframe-free physics motion (spring/drift/float/pulse/orbit), Dual PiP, pulsing profile ring, chroma-key, watermark, SRT captions, and BGM auto-ducking rendered via headless FFmpeg."
                />
              </div>
              <p className="text-[11px] text-slate-400">
                {project.width}×{project.height} ({project.aspect}) · {project.fps} fps · {project.durationSec}s ·{' '}
                {caps ? (caps.ffmpegAvailable ? `FFmpeg ready (${caps.encoders.libx264 ? 'libx264' : caps.encoders.mpeg4 ? 'mpeg4' : 'no MP4 encoder'})` : 'FFmpeg unavailable') : 'Probing FFmpeg…'}
              </p>
            </div>

            <input
              type="text"
              value={project.name}
              aria-label="Scene project name"
              title="Edit the scene name, then click Save to persist"
              onChange={(e) => updateProject((prev) => ({ ...prev, name: e.target.value.slice(0, 120) }))}
              className="w-40 rounded-md border border-slate-700/80 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100 focus:border-red-500 focus:outline-none"
            />
            {projects.length > 0 && (
              <select
                value={project.id}
                onChange={(e) => {
                  const found = projects.find((p) => p.id === e.target.value);
                  if (found) {
                    setProject(found);
                    setSelectedLayerId(found.layers[0]?.id ?? null);
                    setPlayheadSec(0);
                    setConfirmDeleteId(null);
                  }
                }}
                aria-label="Select StreamInject project"
                className="rounded-md border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-xs"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={createNewProject}
              title="Start a new StreamInject scene project"
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-[#141A24] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              New
            </button>
            {confirmDeleteId === project.id ? (
              <div className="flex items-center gap-1 rounded-md border border-red-500/60 bg-red-950/40 px-2 py-1 text-[11px]">
                <span className="text-red-200">Delete?</span>
                <button
                  type="button"
                  onClick={() => void deleteCurrentProject(project.id)}
                  className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
                >
                  Yes
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="rounded border border-slate-600 px-1.5 py-0.5 text-[10px] text-slate-200 cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(project.id)}
                title="Delete this scene JSON (shared source assets remain untouched)"
                className="rounded-md border border-slate-700 bg-[#141A24] p-1.5 text-slate-400 hover:border-red-500/60 hover:text-red-300 cursor-pointer"
                aria-label="Delete current scene"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-slate-700 bg-[#0A0C10] p-0.5 text-[11px]">
              {(['16:9', '9:16'] as const).map((aspect) => (
                <button
                  key={aspect}
                  type="button"
                  onClick={() =>
                    updateProject((prev) => ({
                      ...prev,
                      aspect,
                      width: aspect === '9:16' ? 1080 : 1920,
                      height: aspect === '9:16' ? 1920 : 1080,
                    }))
                  }
                  className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
                    project.aspect === aspect ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {aspect}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void saveProject()}
              disabled={busySave}
              className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#141A24] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
            >
              <Save className="h-3.5 w-3.5" />
              {busySave ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => void triggerRender()}
              disabled={busyRender || caps?.ffmpegAvailable === false}
              className="flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
            >
              <Film className="h-3.5 w-3.5" />
              {busyRender ? 'Rendering…' : 'Render MP4'}
            </button>
            {(() => {
              const runningJob = jobs.find((j) => j.status === 'running');
              if (!runningJob) return null;
              return (
                <button
                  type="button"
                  onClick={() => void cancelRenderJob(runningJob.id)}
                  disabled={cancellingJobId === runningJob.id}
                  title="Stop the active FFmpeg render and remove any partial MP4 output"
                  className="flex items-center gap-1.5 rounded-md border border-amber-500/60 bg-amber-950/50 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 disabled:opacity-50 cursor-pointer"
                >
                  {cancellingJobId === runningJob.id ? 'Cancelling…' : 'Cancel'}
                </button>
              );
            })()}
          </div>
        </div>
        {notice && (
          <p className="mt-2 rounded border border-sky-500/40 bg-sky-950/30 px-2.5 py-1 text-[11px] text-sky-200">
            {notice}
          </p>
        )}
      </div>

      {/* Main Split: Interactive Canvas + Inspector */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-auto">
        {/* Preview Stage + Docked Live Action Feed */}
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-[#07090D] lg:min-h-0">
          <div className="flex min-h-[420px] flex-1 flex-col items-center justify-start overflow-auto p-4 lg:min-h-0">
            {/* Stage Header Bar */}
            <div className="mb-2 flex w-full max-w-[780px] flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-[#0F131A] px-3 py-1.5 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="font-semibold uppercase tracking-wide text-violet-300">
                  Intro/Outro Stage
                </span>
                <span className="tabular-nums text-[10px] text-slate-400">
                  ({project.width}×{project.height})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-[10px] text-slate-300">
                  <span className="text-slate-400">Duration:</span>
                  <input
                    type="number"
                    min={1}
                    max={300}
                    step={1}
                    value={project.durationSec}
                    onChange={(e) => setProjectDuration(Number(e.target.value))}
                    aria-label="Stage duration in seconds"
                    className="w-14 rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-center text-[11px] tabular-nums text-slate-100 focus:border-violet-500 focus:outline-none"
                  />
                  <span className="text-slate-400">sec</span>
                </label>
                <div className="flex rounded border border-slate-700 bg-[#0A0C10] p-0.5 text-[10px]">
                  {(['16:9', '9:16'] as const).map((aspect) => (
                    <button
                      key={`stage-${aspect}`}
                      type="button"
                      onClick={() =>
                        updateProject((prev) => ({
                          ...prev,
                          aspect,
                          width: aspect === '9:16' ? 1080 : 1920,
                          height: aspect === '9:16' ? 1920 : 1080,
                        }))
                      }
                      className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                        project.aspect === aspect ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {aspect}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              ref={canvasRef}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerLeave={handleCanvasPointerUp}
              style={{
                backgroundColor: project.canvas ? effectiveCanvas.outerEdgeColor : project.backgroundColor,
                backgroundImage: canvasBgImage,
                aspectRatio: isPortrait ? '9 / 16' : '16 / 9',
                height: isPortrait ? 'min(100%, 460px)' : undefined,
                width: isPortrait ? undefined : 'min(100%, 780px)',
                opacity: glitchFlickerOpacity,
              }}
              className="relative overflow-hidden rounded-lg border border-slate-700 shadow-2xl select-none"
            >
              {/* Top-left canvas badge + Top-right Guides toggle */}
              <div className="pointer-events-none absolute left-2.5 top-2 z-[60] rounded bg-black/60 px-2 py-0.5 font-mono text-[9px] text-slate-300">
                {project.width}×{project.height} · {project.aspect}
              </div>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setGuidesOn((g) => !g);
                }}
                className={`absolute right-2.5 top-2 z-[60] rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                  guidesOn
                    ? 'border-violet-500/80 bg-violet-600/80 text-white'
                    : 'border-slate-600 bg-black/60 text-slate-300 hover:text-white'
                }`}
              >
                {guidesOn ? 'Guides ON' : 'Guides OFF'}
              </button>

              {/* Optional Cyber Grid Overlay */}
              {effectiveCanvas.overlayCyberGrid && (
                <div
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
                    backgroundSize: '36px 36px',
                  }}
                  className="pointer-events-none absolute inset-0 z-[1]"
                />
              )}

              {/* Safe-Area Guides & Crosshairs */}
              {guidesOn && (
                <div className="pointer-events-none absolute inset-0 z-[2]">
                  <div className="absolute inset-[6%] rounded border border-dashed border-violet-400/25" />
                  <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-violet-400/20" />
                  <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-violet-400/20" />
                </div>
              )}

              {/* Optional Volumetric Bloom Aura */}
              {physicsTagSet.has('volumetric_glow') && (
                <div
                  style={{
                    background: `radial-gradient(circle at 50% 45%, ${effectiveCanvas.centerGlowColor}88 0%, transparent 62%)`,
                  }}
                  className="pointer-events-none absolute inset-0 z-[3] mix-blend-screen opacity-75"
                />
              )}

              {/* Optional Physics FX Stage Overlays */}
              {physicsTagSet.has('shockwave') && (
                <div
                  style={{
                    width: `${20 + ((playheadSec * 45) % 85)}%`,
                    aspectRatio: '1 / 1',
                    opacity: Math.max(0, 0.55 - ((playheadSec * 45) % 85) / 140),
                  }}
                  className="pointer-events-none absolute left-1/2 top-1/2 z-[4] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-cyan-300/70"
                />
              )}
              {physicsTagSet.has('wave_line') && (
                <svg
                  viewBox="0 0 400 40"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-x-0 top-1/2 z-[4] h-10 w-full -translate-y-1/2 opacity-55"
                >
                  <path
                    d={`M 0 20 Q 50 ${20 + Math.sin(playheadSec * 4) * 14} 100 20 T 200 20 T 300 20 T 400 20`}
                    fill="none"
                    stroke="#22D3EE"
                    strokeWidth="2"
                  />
                </svg>
              )}

              {/* Optional Anamorphic Lens Flare Streak */}
              {physicsTagSet.has('anamorphic_flare') && (
                <div
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, rgba(34,211,238,0.12) 22%, rgba(255,255,255,0.55) 50%, rgba(59,130,246,0.14) 78%, transparent 100%)',
                    filter: 'blur(3px)',
                  }}
                  className="pointer-events-none absolute inset-x-0 top-[44%] z-[5] h-5 -translate-y-1/2 mix-blend-screen opacity-80"
                />
              )}

              {/* Optional God Rays */}
              {physicsTagSet.has('god_rays') && (
                <div
                  style={{
                    background:
                      'repeating-linear-gradient(125deg, rgba(255,255,255,0.14) 0px, rgba(255,255,255,0.14) 24px, transparent 24px, transparent 62px)',
                    maskImage: 'radial-gradient(ellipse at 25% 15%, black 15%, transparent 80%)',
                  }}
                  className="pointer-events-none absolute inset-0 z-[5] mix-blend-screen opacity-75"
                />
              )}

              {/* Optional Water Caustics */}
              {physicsTagSet.has('caustics') && (
                <div
                  style={{
                    backgroundImage: `radial-gradient(circle at ${30 + Math.sin(playheadSec * 2) * 10}% ${40 + Math.cos(playheadSec * 1.7) * 10}%, rgba(34,211,238,0.22) 0%, transparent 40%), radial-gradient(circle at ${70 + Math.cos(playheadSec * 1.5) * 10}% ${60 + Math.sin(playheadSec * 2.1) * 10}%, rgba(59,130,246,0.22) 0%, transparent 42%)`,
                  }}
                  className="pointer-events-none absolute inset-0 z-[5] mix-blend-screen opacity-85"
                />
              )}

              {/* Shake & Color-Filter Wrapper for Scene Layers */}
              <div
                style={{
                  transform: shakeActive ? `translate(${shakeX.toFixed(1)}px, ${shakeY.toFixed(1)}px)` : undefined,
                  filter: [
                    physicsTagSet.has('color_invert') ? 'invert(1)' : '',
                    physicsTagSet.has('halftone_dots') ? 'grayscale(1) contrast(1.45)' : '',
                    physicsTagSet.has('duotone_cyber') ? 'contrast(1.18) saturate(1.3) hue-rotate(-10deg)' : '',
                    physicsTagSet.has('posterize') ? 'contrast(1.5) saturate(1.25)' : '',
                    physicsTagSet.has('solarize') ? 'contrast(1.35) invert(0.25) saturate(1.4)' : '',
                    physicsTagSet.has('emboss_relief') ? 'grayscale(0.6) contrast(1.4)' : '',
                    physicsTagSet.has('edge_glow') ? 'contrast(1.25) drop-shadow(0 0 6px rgba(34,211,238,0.55))' : '',
                    physicsTagSet.has('dissolve_burn') ? 'drop-shadow(0 0 6px rgba(249,115,22,0.55))' : '',
                    physicsTagSet.has('motion_trails') ? 'blur(0.4px)' : '',
                  ]
                    .filter(Boolean)
                    .join(' ') || undefined,
                }}
                className="relative h-full w-full"
              >
                {/* Layers active at current playhead */}
                {project.layers
                  .filter((l) => {
                    if (!l.visible || l.kind === 'audio') return false;
                    const win = getLayerBounds(l, project.durationSec);
                    return playheadSec >= win.startSec && playheadSec <= win.endSec;
                  })
                  .sort((a, b) => a.zIndex - b.zIndex)
                  .map((layer) => {
                    const win = getLayerBounds(layer, project.durationSec);
                    const motion = previewMotion(
                      layer.motion.preset,
                      Math.max(0, playheadSec - win.startSec),
                      layer.motion.amplitude,
                      layer.motion.frequencyHz,
                    );
                    const selected = layer.id === selectedLayerId;
                    const mediaUrl = layer.assetRef
                      ? `/api/creative-assets/${encodeURIComponent(layer.assetRef.assetId)}/${layer.assetRef.version}/content`
                      : null;
                    const pulseBorder = layer.pulseRing?.enabled
                      ? `${layer.pulseRing.thicknessPx}px solid ${layer.pulseRing.colorHex}`
                      : `2px solid ${layer.color}`;
                    const pxW = Math.round(layer.width * project.width);
                    const pxH = Math.round(layer.height * project.height);
                    const pxLeft = Math.round(layer.x * project.width - pxW / 2);
                    const pxTop = Math.round(layer.y * project.height - pxH / 2);
                    const shadowParts: string[] = [];
                    if (layer.glowColor && (layer.glowBlurPx ?? 0) > 0) {
                      shadowParts.push(`0 0 ${layer.glowBlurPx}px ${layer.glowColor}`);
                      shadowParts.push(`0 0 ${Math.round((layer.glowBlurPx ?? 0) * 1.6)}px ${layer.glowColor}88`);
                    }
                    if (physicsTagSet.has('chromatic_aberration')) {
                      shadowParts.push('-2px 0 0 rgba(236,72,153,0.7)', '2px 0 0 rgba(34,211,238,0.7)');
                    }
                    const intro = computeIntroPreviewStyle(layer, Math.max(0, playheadSec - win.startSec));
                    if (intro.extraTextShadow.length > 0) {
                      shadowParts.push(...intro.extraTextShadow);
                    }
                    const baseTracking = layer.trackingPx !== undefined ? layer.trackingPx * 0.45 : 0;
                    const totalTracking = baseTracking + intro.letterSpacingDeltaPx;

                    return (
                      <div
                        key={layer.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          setSelectedLayerId(layer.id);
                          const rect = canvasRef.current?.getBoundingClientRect();
                          if (!rect) return;
                          dragRef.current = {
                            layerId: layer.id,
                            offsetX: layer.x - (e.clientX - rect.left) / rect.width,
                            offsetY: layer.y - (e.clientY - rect.top) / rect.height,
                          };
                        }}
                        style={{
                          left: `${layer.x * 100}%`,
                          top: `${layer.y * 100}%`,
                          width: `${layer.width * 100}%`,
                          height: `${layer.height * 100}%`,
                          opacity: layer.opacity * intro.opacityMultiplier,
                          zIndex: layer.zIndex,
                          transform: `translate(-50%, -50%) translate(${motion.dx}px, ${motion.dy}px) scale(${motion.scale})${intro.transformSuffix}`,
                        }}
                        className={`absolute flex cursor-move items-center justify-center ${
                          layer.kind === 'text' ? 'overflow-visible' : 'overflow-hidden'
                        } ${layer.kind === 'profile-circle' ? 'rounded-full' : 'rounded-md'} ${
                          selected ? 'ring-2 ring-amber-400' : ''
                        }`}
                      >
                        {intro.showShockwaveRing && (
                          <span
                            aria-hidden="true"
                            style={{
                              transform: `translate(-50%, -50%) scale(${intro.shockwaveScale.toFixed(3)})`,
                              opacity: intro.shockwaveOpacity,
                            }}
                            className="pointer-events-none absolute left-1/2 top-1/2 h-24 w-24 rounded-full border-2 border-cyan-300 shadow-[0_0_24px_rgba(34,211,238,0.65)]"
                          />
                        )}
                        {layer.kind === 'text' ? (
                          <span
                            style={{
                              color: layer.color,
                              fontSize: `${Math.max(10, Math.round((layer.fontSize ?? 48) * (isPortrait ? 0.25 : 0.4)))}px`,
                              letterSpacing: layer.trackingPx !== undefined || intro.letterSpacingDeltaPx !== 0 ? `${totalTracking}px` : undefined,
                              WebkitTextStroke:
                                layer.strokeColor && (layer.strokeWidthPx ?? 0) > 0
                                  ? `${Math.max(0.5, (layer.strokeWidthPx ?? 0) * 0.45)}px ${layer.strokeColor}`
                                  : undefined,
                              textShadow: shadowParts.length > 0 ? shadowParts.join(', ') : '0 2px 6px rgba(0,0,0,0.6)',
                              ...buildIntroSpanStyle(intro),
                            }}
                            className="relative whitespace-nowrap text-center font-extrabold leading-tight"
                          >
                            {layer.text || layer.label}
                            {intro.showLightSweep && (
                              <span
                                aria-hidden="true"
                                style={{
                                  left: `${intro.lightSweepPercent}%`,
                                }}
                                className="pointer-events-none absolute inset-y-0 w-10 -skew-x-12 bg-gradient-to-r from-transparent via-white/80 to-transparent mix-blend-screen"
                              />
                            )}
                          </span>
                        ) : mediaUrl && layer.kind === 'video' ? (
                          <TimedVideoPreview
                            src={mediaUrl}
                            targetTime={win.inPointSec + Math.max(0, playheadSec - win.startSec)}
                            playing={playing}
                            hasAudio={Boolean(layer.hasAudio)}
                            audioGain={win.audioGain}
                            muted={Boolean(layer.muted)}
                            fitMode={layer.fitMode ?? 'contain'}
                            sourceDurationSec={layer.sourceDurationSec}
                          />
                        ) : mediaUrl ? (
                          <img
                            src={mediaUrl}
                            alt={layer.label}
                            className={`h-full w-full pointer-events-none ${layer.fitMode === 'cover' ? 'object-cover' : 'object-contain'}`}
                          />
                        ) : (
                          <div
                            style={{
                              backgroundColor: layer.backgroundColor ?? '#111827',
                              border: pulseBorder,
                              boxShadow:
                                physicsTagSet.has('volumetric_glow') && layer.kind !== 'solid'
                                  ? `0 0 18px ${layer.color}44 inset`
                                  : undefined,
                            }}
                            className={`relative flex h-full w-full flex-col items-center justify-center p-2 text-center ${
                              layer.kind === 'profile-circle' ? 'rounded-full' : 'rounded-md'
                            }`}
                          >
                            {layer.kind === 'profile-circle' ? (
                              <User className="h-10 w-10 text-slate-300/80" />
                            ) : layer.kind === 'pip-window' ? (
                              <>
                                <span className="absolute left-2 top-1.5 text-[9px] font-bold uppercase tracking-wide text-slate-200">
                                  {layer.label}
                                </span>
                                <Play className="h-6 w-6 fill-slate-400/50 text-slate-400/50" />
                              </>
                            ) : (
                              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-200">
                                {layer.label}
                              </span>
                            )}
                            {layer.chromaKey?.enabled && (
                              <span className="mt-0.5 text-[9px] text-emerald-300">Chroma Key</span>
                            )}
                            {guidesOn && layer.kind !== 'profile-circle' && (
                              <span className="absolute bottom-1 left-2 font-mono text-[8px] text-slate-400">
                                {pxW}×{pxH} @ ({pxLeft}, {pxTop})
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>

              {/* Optional CRT Scanlines & VHS Tracking Overlay */}
              {(physicsTagSet.has('crt_scanlines') || physicsTagSet.has('vhs_tracking')) && (
                <div
                  style={{
                    backgroundImage:
                      'repeating-linear-gradient(to bottom, transparent 0px, transparent 2px, rgba(0,0,0,0.28) 2px, rgba(0,0,0,0.28) 4px)',
                  }}
                  className="pointer-events-none absolute inset-0 z-[38]"
                />
              )}
              {physicsTagSet.has('vhs_tracking') && (
                <div
                  style={{ top: `${(playheadSec * 28) % 92}%` }}
                  className="pointer-events-none absolute inset-x-0 z-[39] h-2 bg-white/15 backdrop-blur-[1px]"
                />
              )}

              {/* Optional Halftone Grid Overlay */}
              {physicsTagSet.has('halftone_dots') && (
                <div
                  style={{
                    backgroundImage:
                      'radial-gradient(rgba(0,0,0,0.35) 1px, transparent 1px)',
                    backgroundSize: '5px 5px',
                  }}
                  className="pointer-events-none absolute inset-0 z-[38]"
                />
              )}

              {/* Optional Film Grain Overlay */}
              {physicsTagSet.has('film_grain') && (
                <div
                  style={{
                    backgroundImage:
                      'repeating-radial-gradient(circle at 20% 30%, rgba(255,255,255,0.05) 0px, transparent 1px, rgba(0,0,0,0.06) 2px)',
                    backgroundSize: '12px 12px',
                  }}
                  className="pointer-events-none absolute inset-0 z-[38] opacity-70"
                />
              )}

              {/* Optional Breathing Vignette / Page Curl Corner */}
              {physicsTagSet.has('vignette_pulse') && (
                <div
                  style={{
                    background: `radial-gradient(circle at 50% 50%, transparent ${42 + Math.sin(playheadSec * 2.4) * 6}%, rgba(0,0,0,0.75) 100%)`,
                  }}
                  className="pointer-events-none absolute inset-0 z-[39]"
                />
              )}
              {physicsTagSet.has('page_curl') && (
                <div
                  style={{
                    background:
                      'linear-gradient(135deg, transparent 78%, rgba(255,255,255,0.16) 89%, rgba(0,0,0,0.65) 100%)',
                  }}
                  className="pointer-events-none absolute inset-0 z-[39]"
                />
              )}

              {/* Live True Physics & Pixel-Buffer Simulations Canvas */}
              <StreamInjectSimCanvas
                project={project}
                canvasConfig={effectiveCanvas}
                simulations={effectiveSims}
                physicsFx={effectiveVfx.physicsFx}
                playheadSec={playheadSec}
              />

              {/* Active FFmpeg VFX & Simulation Export Chips */}
              {((effectiveVfx.physicsFx ?? []).length > 0 || effectiveSims.enabled.length > 0) && (
                <div className="pointer-events-none absolute bottom-2 right-2 z-[55] flex max-w-[78%] flex-wrap justify-end gap-1">
                  {effectiveSims.enabled.map((simTag) => (
                    <span
                      key={simTag}
                      className="rounded bg-emerald-950/85 px-1.5 py-0.5 font-mono text-[8px] text-emerald-200 ring-1 ring-emerald-500/40"
                    >
                      sim:{simTag}
                    </span>
                  ))}
                  {(effectiveVfx.physicsFx ?? []).slice(0, 6).map((tag) => (
                    <span
                      key={tag}
                      className="rounded bg-black/70 px-1.5 py-0.5 font-mono text-[8px] text-cyan-200 ring-1 ring-cyan-500/30"
                    >
                      {tag}
                    </span>
                  ))}
                  {(effectiveVfx.physicsFx ?? []).length > 6 && (
                    <span className="rounded bg-black/70 px-1.5 py-0.5 font-mono text-[8px] text-slate-300">
                      +{(effectiveVfx.physicsFx ?? []).length - 6}
                    </span>
                  )}
                </div>
              )}

              {/* Watermark */}
              {project.watermark.enabled && project.watermark.text.trim() && (
                <div
                  style={{ opacity: project.watermark.opacity }}
                  className={`pointer-events-none absolute z-40 rounded bg-black/45 px-2 py-0.5 text-[11px] font-medium text-white ${
                    project.watermark.corner === 'top-left'
                      ? 'left-3 top-3'
                      : project.watermark.corner === 'top-right'
                      ? 'right-3 top-8'
                      : project.watermark.corner === 'bottom-left'
                      ? 'bottom-3 left-3'
                      : 'bottom-3 right-3'
                  }`}
                >
                  {project.watermark.text}
                </div>
              )}

              {/* Live Caption Cue */}
              {activeCaption && (
                <div className="pointer-events-none absolute bottom-4 left-1/2 z-50 max-w-[85%] -translate-x-1/2 rounded bg-black/75 px-3 py-1 text-center text-xs font-medium text-white shadow">
                  {activeCaption.text}
                </div>
              )}

              {/* Synced timed audio layers */}
              {project.layers
                .filter((l) => l.visible && l.kind === 'audio' && l.assetRef)
                .map((layer) => {
                  const win = getLayerBounds(layer, project.durationSec);
                  const active = playing && playheadSec >= win.startSec && playheadSec <= win.endSec;
                  return (
                    <TimedAudioPreview
                      key={layer.id}
                      src={`/api/creative-assets/${encodeURIComponent(layer.assetRef!.assetId)}/${layer.assetRef!.version}/content`}
                      targetTime={win.inPointSec + Math.max(0, playheadSec - win.startSec)}
                      playing={active}
                      audioGain={win.audioGain}
                      muted={Boolean(layer.muted)}
                      sourceDurationSec={layer.sourceDurationSec}
                    />
                  );
                })}

              {/* Synced global primary voice & BGM preview audio */}
              {project.audio.primaryTrack && (
                <TimedAudioPreview
                  src={`/api/creative-assets/${encodeURIComponent(project.audio.primaryTrack.assetId)}/${project.audio.primaryTrack.version}/content`}
                  targetTime={Math.max(0, playheadSec - (project.audio.primaryOffsetSec ?? 0))}
                  playing={playing && playheadSec >= (project.audio.primaryOffsetSec ?? 0)}
                  audioGain={project.audio.primaryVolume}
                  muted={Boolean(project.audio.primaryMuted)}
                />
              )}
              {project.audio.bgmTrack && (
                <TimedAudioPreview
                  src={`/api/creative-assets/${encodeURIComponent(project.audio.bgmTrack.assetId)}/${project.audio.bgmTrack.version}/content`}
                  targetTime={Math.max(0, playheadSec - (project.audio.bgmOffsetSec ?? 0))}
                  playing={playing && playheadSec >= (project.audio.bgmOffsetSec ?? 0)}
                  audioGain={project.audio.bgmVolume}
                  muted={Boolean(project.audio.bgmMuted)}
                  loop
                />
              )}
            </div>

            {/* Selected Layer Hint Bar */}
            <div className="mt-2 flex w-full max-w-[780px] items-center justify-between rounded border border-slate-800/80 bg-[#0D1118] px-3 py-1 text-[10px] text-slate-400">
              {selectedLayer ? (
                <span>
                  <span className="font-semibold text-violet-300">
                    {layerPills.get(selectedLayer.id) ?? selectedLayer.kind}:
                  </span>{' '}
                  &ldquo;{(selectedLayer.text || selectedLayer.label).slice(0, 42)}&rdquo;{' '}
                  <span className="text-slate-500">| Drag on canvas or use Arrow keys</span>
                </span>
              ) : (
                <span>Select any layer on the stage or dock below to drag, align, or nudge.</span>
              )}
              {selectedLayer && selectedLayer.kind !== 'audio' && (
                <span className="font-mono text-[9px] text-slate-500">
                  ({Math.round(selectedLayer.x * project.width)}, {Math.round(selectedLayer.y * project.height)}) px
                </span>
              )}
            </div>

            {/* Layer Transform & Position Controls Dock */}
            <div className="mt-2 w-full max-w-[780px] rounded-lg border border-slate-800 bg-[#0F131A] p-3 text-[10px]">
              <div
                role="button"
                tabIndex={0}
                onClick={() => togglePanel('transform')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    togglePanel('transform');
                  }
                }}
                aria-expanded={panelOpen.transform}
                className={`flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none ${
                  panelOpen.transform ? 'mb-2' : ''
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {panelOpen.transform ? (
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  )}
                  <div>
                    <p className="font-semibold uppercase tracking-wide text-slate-200">
                      Layer Transform &amp; Position Controls
                    </p>
                    <p className="text-[9px] text-slate-400">
                      Select any text layer, video box, or circle to interactively reposition or align
                    </p>
                  </div>
                </div>
                <div
                  className="flex flex-wrap items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {project.layers.map((l) => (
                    <button
                      key={`pill-${l.id}`}
                      type="button"
                      onClick={() => {
                        setSelectedLayerId(l.id);
                        setPanelOpen((prev) => ({ ...prev, transform: true }));
                      }}
                      className={`rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                        l.id === selectedLayerId
                          ? 'border-violet-500 bg-violet-600/30 text-violet-100'
                          : 'border-slate-700 bg-[#0A0C10] text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {layerPills.get(l.id) ?? l.label}
                    </button>
                  ))}
                </div>
              </div>

              {panelOpen.transform && (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                {/* D-Pad + Nudge Step */}
                <div className="flex items-center gap-3 rounded border border-slate-800/80 bg-[#0A0C10]/70 p-2">
                  <div className="grid grid-cols-3 gap-1">
                    <div />
                    <button
                      type="button"
                      disabled={!selectedLayer || selectedLayer.kind === 'audio'}
                      onClick={() => nudgeSelectedLayer(0, -nudgeStepPx)}
                      aria-label="Nudge layer up"
                      className="rounded border border-slate-700 bg-[#141A24] p-1 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <div />
                    <button
                      type="button"
                      disabled={!selectedLayer || selectedLayer.kind === 'audio'}
                      onClick={() => nudgeSelectedLayer(-nudgeStepPx, 0)}
                      aria-label="Nudge layer left"
                      className="rounded border border-slate-700 bg-[#141A24] p-1 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowLeft className="h-3 w-3" />
                    </button>
                    <div className="flex items-center justify-center rounded border border-violet-500/60 bg-violet-600/30 text-[8px] font-bold text-violet-200">
                      {nudgeStepPx}
                    </div>
                    <button
                      type="button"
                      disabled={!selectedLayer || selectedLayer.kind === 'audio'}
                      onClick={() => nudgeSelectedLayer(nudgeStepPx, 0)}
                      aria-label="Nudge layer right"
                      className="rounded border border-slate-700 bg-[#141A24] p-1 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <div />
                    <button
                      type="button"
                      disabled={!selectedLayer || selectedLayer.kind === 'audio'}
                      onClick={() => nudgeSelectedLayer(0, nudgeStepPx)}
                      aria-label="Nudge layer down"
                      className="rounded border border-slate-700 bg-[#141A24] p-1 text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    <div />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-center justify-between text-[9px] text-slate-400">
                      <span>Nudge Step:</span>
                      <span className="font-mono text-violet-300">{nudgeStepPx}px</span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {NUDGE_STEPS.map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => setNudgeStepPx(step)}
                          className={`rounded border py-0.5 text-[9px] font-medium cursor-pointer ${
                            nudgeStepPx === step
                              ? 'border-violet-500 bg-violet-600 text-white'
                              : 'border-slate-700 bg-[#141A24] text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {step}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Auto-Alignment */}
                <div className="rounded border border-slate-800/80 bg-[#0A0C10]/70 p-2">
                  <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                    Auto-Alignment
                  </p>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'center-x', label: 'Center X' },
                        { id: 'center-y', label: 'Center Y' },
                        { id: 'center', label: 'Center' },
                        { id: 'top', label: 'Top' },
                        { id: 'left', label: 'Left' },
                        { id: 'right', label: 'Right' },
                      ] as const
                    ).map((btn) => (
                      <button
                        key={btn.id}
                        type="button"
                        disabled={!selectedLayer || selectedLayer.kind === 'audio'}
                        onClick={() => alignSelectedLayer(btn.id)}
                        className={`rounded border px-1.5 py-1 text-[9px] font-medium disabled:opacity-40 cursor-pointer ${
                          btn.id === 'center'
                            ? 'border-violet-500/60 bg-violet-950/50 text-violet-200 hover:bg-violet-900/50'
                            : 'border-slate-700 bg-[#141A24] text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Layer Actions */}
                <div className="rounded border border-slate-800/80 bg-[#0A0C10]/70 p-2">
                  <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-wide text-slate-400">
                    Layer Actions
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      disabled={!selectedLayer}
                      onClick={() => selectedLayer && moveLayerOrder(selectedLayer.id, 'up')}
                      className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-[#141A24] px-2 py-1 text-[9px] text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="h-2.5 w-2.5" />
                      Move Up
                    </button>
                    <button
                      type="button"
                      disabled={!selectedLayer}
                      onClick={() => selectedLayer && moveLayerOrder(selectedLayer.id, 'down')}
                      className="flex items-center justify-center gap-1 rounded border border-slate-700 bg-[#141A24] px-2 py-1 text-[9px] text-slate-200 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="h-2.5 w-2.5" />
                      Move Down
                    </button>
                    <button
                      type="button"
                      disabled={!selectedLayer}
                      onClick={() => selectedLayer && duplicateLayer(selectedLayer.id)}
                      className="flex items-center justify-center gap-1 rounded border border-emerald-700/60 bg-emerald-950/30 px-2 py-1 text-[9px] text-emerald-200 hover:bg-emerald-900/40 disabled:opacity-40 cursor-pointer"
                    >
                      <Copy className="h-2.5 w-2.5" />
                      Clone
                    </button>
                    <button
                      type="button"
                      disabled={!selectedLayer}
                      onClick={() => {
                        if (!selectedLayer) return;
                        const removeId = selectedLayer.id;
                        updateProject((prev) => ({
                          ...prev,
                          layers: prev.layers.filter((l) => l.id !== removeId),
                        }));
                        setSelectedLayerId(null);
                      }}
                      className="flex items-center justify-center gap-1 rounded border border-red-700/60 bg-red-950/30 px-2 py-1 text-[9px] text-red-200 hover:bg-red-900/40 disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="h-2.5 w-2.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </div>
              )}
            </div>

            {/* Playback Controls */}
            <div className="mt-2 flex w-full max-w-[780px] items-center gap-2 rounded-lg border border-slate-800 bg-[#0F131A] px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setPlayheadSec(0);
                }}
                title="Reset playhead to 0s"
                className="rounded border border-slate-700 bg-[#141A24] p-1.5 text-slate-300 hover:bg-slate-800 cursor-pointer"
                aria-label="Reset playhead to start"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="rounded border border-violet-500/70 bg-violet-600/80 p-1.5 text-white hover:bg-violet-500 cursor-pointer"
                aria-label={playing ? 'Pause motion preview' : 'Play motion preview'}
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              </button>
              <input
                type="range"
                min={0}
                max={project.durationSec}
                step={0.05}
                value={Math.min(project.durationSec, playheadSec)}
                onChange={(e) => {
                  setPlaying(false);
                  setPlayheadSec(Number(e.target.value));
                }}
                className="flex-1 accent-violet-500"
              />
              <span className="w-20 text-right tabular-nums text-[11px] text-slate-300">
                {playheadSec.toFixed(1)}s / {project.durationSec}s
              </span>
            </div>

            {/* Interactive Timed Layer Timeline */}
            <div className="mt-2 w-full max-w-[780px] rounded-lg border border-slate-800 bg-[#0F131A] px-3 py-2 text-[10px]">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold uppercase tracking-wide">Timeline</span>
                  <InfoTooltip
                    label="Interactive Timeline"
                    description="Click the ruler or bar lanes to scrub the playhead. Select a layer to snap its In/Out bounds to the playhead, split it into two timed clips, or fit its end time to the probed source duration."
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {selectedLayer && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          const win = getLayerBounds(selectedLayer, project.durationSec);
                          const nextStart = Math.max(0, Math.min(win.endSec - 0.05, playheadSec));
                          updateLayer(selectedLayer.id, { startSec: Math.round(nextStart * 1000) / 1000 });
                        }}
                        className="rounded border border-slate-700 bg-[#141A24] px-1.5 py-0.5 text-[9px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                        title="Set selected layer Start to current playhead"
                      >
                        In = {playheadSec.toFixed(1)}s
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const win = getLayerBounds(selectedLayer, project.durationSec);
                          const nextEnd = Math.max(Math.min(project.durationSec, win.startSec + 0.05), Math.min(project.durationSec, playheadSec));
                          updateLayer(selectedLayer.id, { endSec: Math.round(nextEnd * 1000) / 1000 });
                        }}
                        className="rounded border border-slate-700 bg-[#141A24] px-1.5 py-0.5 text-[9px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                        title="Set selected layer End to current playhead"
                      >
                        Out = {playheadSec.toFixed(1)}s
                      </button>
                      <button
                        type="button"
                        onClick={() => splitLayerAtPlayhead(selectedLayer.id)}
                        className="inline-flex items-center gap-0.5 rounded border border-slate-700 bg-[#141A24] px-1.5 py-0.5 text-[9px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                        title="Split selected layer into two timed segments at the playhead"
                      >
                        <Scissors className="h-2.5 w-2.5" />
                        Split
                      </button>
                      {selectedLayer.sourceDurationSec !== undefined && (
                        <button
                          type="button"
                          onClick={() => {
                            const win = getLayerBounds(selectedLayer, project.durationSec);
                            const remaining = Math.max(0.05, selectedLayer.sourceDurationSec! - win.inPointSec);
                            const fittedEnd = Math.min(project.durationSec, win.startSec + remaining);
                            updateLayer(selectedLayer.id, { endSec: Math.round(fittedEnd * 1000) / 1000 });
                          }}
                          className="rounded border border-sky-500/50 bg-sky-950/40 px-1.5 py-0.5 text-[9px] text-sky-200 hover:bg-sky-900/50 cursor-pointer"
                          title="Snap layer End to match remaining source duration after In-point"
                        >
                          Fit Src
                        </button>
                      )}
                    </>
                  )}
                  <span className="tabular-nums pl-1">0s → {project.durationSec}s</span>
                </div>
              </div>
              <div
                ref={timelineRef}
                onClick={(e) => scrubTimelineAtClientX(e.clientX)}
                className="relative space-y-1 cursor-crosshair"
              >
                {project.layers.length === 0 ? (
                  <p className="rounded bg-[#090C11] px-2 py-2 text-center text-[10px] text-slate-500">
                    No layers yet — upload media or add a layer from the inspector.
                  </p>
                ) : (
                  project.layers.map((layer) => {
                    const win = getLayerBounds(layer, project.durationSec);
                    const leftPct = (win.startSec / Math.max(1, project.durationSec)) * 100;
                    const widthPct = Math.max(2, ((win.endSec - win.startSec) / Math.max(1, project.durationSec)) * 100);
                    const activeNow = layer.visible && playheadSec >= win.startSec && playheadSec <= win.endSec;
                    const barColor =
                      layer.kind === 'audio'
                        ? layer.muted ? 'bg-slate-600/70' : 'bg-emerald-500/70'
                        : layer.kind === 'video'
                        ? 'bg-sky-500/70'
                        : layer.kind === 'image'
                        ? 'bg-violet-500/70'
                        : layer.kind === 'text'
                        ? 'bg-amber-500/70'
                        : 'bg-slate-500/70';
                    return (
                      <div
                        key={layer.id}
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedLayerId(layer.id);
                          scrubTimelineAtClientX(e.clientX);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedLayerId(layer.id);
                          }
                        }}
                        className={`relative flex h-5 w-full items-center rounded bg-[#090C11] text-left cursor-pointer ${
                          selectedLayerId === layer.id ? 'ring-1 ring-red-500/70' : ''
                        } ${!layer.visible ? 'opacity-40' : ''}`}
                        title={`${layer.label}: ${win.startSec.toFixed(2)}s – ${win.endSec.toFixed(2)}s${layer.muted ? ' (muted)' : ''}`}
                      >
                        <div
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                          className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center overflow-hidden ${barColor} ${
                            activeNow ? 'ring-1 ring-white/60' : ''
                          }`}
                        >
                          <span className="truncate text-[9px] font-medium text-white drop-shadow">
                            {layer.label} ({win.startSec.toFixed(1)}–{win.endSec.toFixed(1)}s{layer.muted ? ' · muted' : ''})
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
                <div
                  style={{ left: `${Math.min(100, (playheadSec / Math.max(1, project.durationSec)) * 100)}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-px bg-red-500"
                />
              </div>
            </div>
          </div>

          {/* Docked Live Action Feed inside Preview Container */}
          <div className="shrink-0 border-t border-slate-800 bg-[#0D1117]">
            <div className="flex items-center justify-between px-4 py-1.5">
              <button
                type="button"
                onClick={() => setFeedOpen((o) => !o)}
                className="flex items-center gap-2 text-[11px] font-semibold text-slate-300 cursor-pointer"
              >
                {feedOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                <span>Live Action Feed — StreamInject ({events.length})</span>
              </button>
              <button
                type="button"
                onClick={async () => {
                  await fetch('/api/stream-inject/events/clear', { method: 'POST' });
                  setEvents([]);
                }}
                className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
                Clear
              </button>
            </div>
            {feedOpen && (
              <div className="max-h-24 overflow-y-auto border-t border-slate-800/80 px-4 py-1.5 font-mono text-[10px]">
                {events.length === 0 ? (
                  <p className="text-slate-500">No StreamInject events yet.</p>
                ) : (
                  <ul className="space-y-0.5">
                    {events.map((ev) => (
                      <li key={ev.id} className="flex flex-wrap gap-2">
                        <span className="text-slate-500">{new Date(ev.timestamp).toLocaleTimeString()}</span>
                        <span
                          className={
                            ev.severity === 'error'
                              ? 'text-red-300'
                              : ev.severity === 'warn'
                              ? 'text-amber-300'
                              : ev.severity === 'success'
                              ? 'text-emerald-300'
                              : 'text-sky-300'
                          }
                        >
                          [{ev.stage}]
                        </span>
                        <span className="text-slate-200">{ev.message}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="flex w-full shrink-0 flex-col border-t border-slate-800 bg-[#0E1219] lg:w-[min(45vw,44rem)] lg:border-l lg:border-t-0">
          <div className="grid grid-cols-6 border-b border-slate-800 bg-[#121721] text-[11px]">
            {(
              [
                { id: 'studio', label: 'Studio', icon: Sliders },
                { id: 'layers', label: 'Layers', icon: Layers },
                { id: 'captions', label: 'Brand', icon: Subtitles },
                { id: 'audio', label: 'Audio', icon: Volume2 },
                { id: 'render', label: 'Render', icon: Sparkles },
                { id: 'pipeline', label: 'Assemble', icon: Film },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex flex-col items-center gap-0.5 py-2 font-medium cursor-pointer ${
                    tab === t.id ? 'border-b-2 border-violet-500 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 text-xs">
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*,video/*,audio/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.mp4,.mov,.webm,.mkv,.m4v,.wav,.mp3,.ogg,.m4a,.flac,.aac,.opus"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void uploadMediaFile(file);
              }}
            />

            {tab === 'studio' && (
              <div className="space-y-3">
                {/* Studio Quick Presets */}
                <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => togglePanel('presets')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePanel('presets');
                      }
                    }}
                    aria-expanded={panelOpen.presets}
                    className={`flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none ${
                      panelOpen.presets ? 'mb-2.5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {panelOpen.presets ? (
                        <ChevronDown className="h-3.5 w-3.5 text-violet-300" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-violet-300" />
                      )}
                      <h3 className="text-[11px] font-bold uppercase tracking-wide text-violet-300">
                        Studio Quick Presets ({STREAM_INJECT_STUDIO_PRESETS.length})
                      </h3>
                    </div>
                    {panelOpen.presets && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 rounded border border-slate-700/80 bg-[#0A0C10] p-0.5 text-[10px]"
                    >
                      {(
                        [
                          { id: 'all', label: `All (${STREAM_INJECT_STUDIO_PRESETS.length})` },
                          {
                            id: 'physics',
                            label: `Physics FX (${STREAM_INJECT_STUDIO_PRESETS.filter((p) => p.category === 'physics').length})`,
                          },
                          {
                            id: 'classic',
                            label: `Classic (${STREAM_INJECT_STUDIO_PRESETS.filter((p) => p.category === 'classic').length})`,
                          },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setPresetFilter(f.id)}
                          className={`rounded px-2 py-0.5 font-medium cursor-pointer ${
                            presetFilter === f.id
                              ? 'bg-violet-600 text-white'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    )}
                  </div>
                  {panelOpen.presets && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {filteredPresets.map((preset) => {
                      const active = project.presetId === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            const nextProject = applyPresetToProject(project, preset);
                            setProject(nextProject);
                            setSelectedLayerId(nextProject.layers[0]?.id ?? null);
                            setPlayheadSec(0);
                            setNotice(`Applied preset "${preset.title}". Save project to persist.`);
                          }}
                          className={`flex flex-col rounded-md border p-2.5 text-left transition cursor-pointer ${
                            active
                              ? 'border-violet-500 bg-violet-950/30'
                              : 'border-slate-800 bg-[#0B0F16] hover:border-violet-500/60 hover:bg-[#101622]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[11px] font-semibold leading-snug text-slate-100">
                              {preset.title}
                            </span>
                            <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-sky-300">
                              {preset.aspect}
                            </span>
                          </div>
                          {(preset.badge || preset.fxTags.length > 0) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {preset.badge && (
                                <span className="rounded bg-cyan-950/80 px-1.5 py-0.5 text-[9px] font-semibold text-cyan-300">
                                  {preset.badge}
                                </span>
                              )}
                              {preset.fxTags.map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-[8px] text-slate-300"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                          <p className="mt-1.5 text-[10px] leading-relaxed text-slate-400">
                            {preset.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  )}
                </section>

                {/* Canvas & Duration Settings */}
                <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => togglePanel('canvas')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePanel('canvas');
                      }
                    }}
                    aria-expanded={panelOpen.canvas}
                    className={`flex items-center justify-between gap-2 cursor-pointer select-none ${
                      panelOpen.canvas ? 'mb-2.5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {panelOpen.canvas ? (
                        <ChevronDown className="h-3.5 w-3.5 text-amber-300" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-amber-300" />
                      )}
                      <h3 className="text-[11px] font-bold uppercase tracking-wide text-amber-300">
                        Canvas &amp; Duration Settings
                      </h3>
                    </div>
                    <span className="text-[10px] text-slate-400">
                      {project.aspect} · {project.durationSec}s
                    </span>
                  </div>
                  {panelOpen.canvas && (
                  <>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <label className="text-[10px] text-slate-400">
                      Intro/Outro Duration (s)
                      <div className="mt-0.5 flex items-center gap-1.5 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1">
                        <input
                          type="number"
                          min={1}
                          max={300}
                          step={1}
                          value={project.durationSec}
                          onChange={(e) => setProjectDuration(Number(e.target.value))}
                          className="w-full bg-transparent text-xs text-slate-100 focus:outline-none"
                        />
                        <span className="text-[9px] text-slate-500">sec</span>
                      </div>
                    </label>

                    <label className="text-[10px] text-slate-400">
                      Aspect &amp; Resolution
                      <select
                        value={project.aspect}
                        onChange={(e) => {
                          const aspect = e.target.value as '16:9' | '9:16';
                          updateProject((prev) => ({
                            ...prev,
                            aspect,
                            width: aspect === '9:16' ? 1080 : 1920,
                            height: aspect === '9:16' ? 1920 : 1080,
                          }));
                        }}
                        className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100"
                      >
                        <option value="16:9">16:9 (1920×1080 Landscape)</option>
                        <option value="9:16">9:16 (1080×1920 Portrait)</option>
                      </select>
                    </label>

                    <label className="text-[10px] text-slate-400">
                      Background Theme
                      <select
                        value={effectiveCanvas.theme}
                        onChange={(e) =>
                          updateCanvasConfig({ theme: e.target.value as StreamInjectBackgroundTheme })
                        }
                        className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs text-slate-100"
                      >
                        {STREAM_INJECT_BACKGROUND_THEMES.map((theme) => (
                          <option key={theme.id} value={theme.id}>
                            {theme.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                    <label className="text-[10px] text-slate-400">
                      Center Glow Color
                      <div className="mt-0.5 flex items-center gap-1.5 rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-1">
                        <input
                          type="color"
                          value={effectiveCanvas.centerGlowColor}
                          onChange={(e) => updateCanvasConfig({ centerGlowColor: e.target.value })}
                          className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
                        />
                        <input
                          type="text"
                          value={effectiveCanvas.centerGlowColor}
                          onChange={(e) => {
                            if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                              updateCanvasConfig({ centerGlowColor: e.target.value });
                            }
                          }}
                          className="w-full bg-transparent font-mono text-[11px] text-slate-100 focus:outline-none"
                        />
                      </div>
                    </label>

                    <label className="text-[10px] text-slate-400">
                      Outer Edge / Vignette Color
                      <div className="mt-0.5 flex items-center gap-1.5 rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-1">
                        <input
                          type="color"
                          value={effectiveCanvas.outerEdgeColor}
                          onChange={(e) => updateCanvasConfig({ outerEdgeColor: e.target.value })}
                          className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
                        />
                        <input
                          type="text"
                          value={effectiveCanvas.outerEdgeColor}
                          onChange={(e) => {
                            if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                              updateCanvasConfig({ outerEdgeColor: e.target.value });
                            }
                          }}
                          className="w-full bg-transparent font-mono text-[11px] text-slate-100 focus:outline-none"
                        />
                      </div>
                    </label>

                    <label className="flex items-center gap-2 rounded border border-slate-700 bg-[#0A0C10] px-2.5 py-1.5 text-[11px] text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={effectiveCanvas.overlayCyberGrid}
                        onChange={(e) => updateCanvasConfig({ overlayCyberGrid: e.target.checked })}
                        className="accent-violet-500"
                      />
                      Overlay Cyber Grid
                    </label>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">
                      Background Palettes:
                    </span>
                    {STREAM_INJECT_BACKGROUND_PALETTES.map((pal) => (
                      <button
                        key={pal.id}
                        type="button"
                        onClick={() =>
                          updateCanvasConfig({
                            centerGlowColor: pal.centerGlowColor,
                            outerEdgeColor: pal.outerEdgeColor,
                          })
                        }
                        className="flex items-center gap-1.5 rounded border border-slate-800 bg-[#0A0C10] px-2 py-0.5 text-[10px] text-slate-300 hover:border-violet-500/60 hover:text-white cursor-pointer"
                      >
                        <span
                          style={{ backgroundColor: pal.centerGlowColor }}
                          className="h-2.5 w-2.5 rounded-full border border-white/20"
                        />
                        {pal.label}
                      </button>
                    ))}
                  </div>
                  </>
                  )}
                </section>

                {/* Part 1: Kinetic VFX Matrix */}
                <section className="rounded-lg border border-sky-900/60 bg-[#121721] p-3">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => togglePanel('part1')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePanel('part1');
                      }
                    }}
                    aria-expanded={panelOpen.part1}
                    className={`flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none ${
                      panelOpen.part1 ? 'mb-2.5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => togglePanel('part1')}
                        className="flex items-center gap-1.5 cursor-pointer"
                      >
                        {panelOpen.part1 ? (
                          <ChevronDown className="h-3.5 w-3.5 text-sky-300" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-sky-300" />
                        )}
                        <h3 className="text-[11px] font-bold uppercase tracking-wide text-sky-300">
                          Part 1: Kinetic VFX Matrix ({STREAM_INJECT_PHYSICS_FX_OPTIONS.length})
                        </h3>
                      </button>
                      <InfoTooltip
                        label="Kinetic VFX Matrix"
                        description="All 55 unique FX share one unified Part 2-style card grid across 4 collapsible categories. Badges show each effect's execution engine: FFmpeg, Pixel Buffer, or 2-Pass Codec."
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[10px]" onClick={(e) => e.stopPropagation()}>
                      <span className="text-slate-400">
                        {(effectiveVfx.physicsFx ?? []).length} active
                      </span>
                      {(effectiveVfx.physicsFx ?? []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => updateVfxConfig({ physicsFx: [] })}
                          className="rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-red-500/60 hover:text-red-200 cursor-pointer"
                        >
                          Clear FX
                        </button>
                      )}
                    </div>
                  </div>

                  {panelOpen.part1 && (
                    <div className="space-y-2">
                      {STREAM_INJECT_FX_CATEGORIES.map((cat) => {
                        const items = STREAM_INJECT_PHYSICS_FX_OPTIONS.filter((fx) => fx.category === cat.id);
                        const activeInCat = items.filter((fx) => physicsTagSet.has(fx.id)).length;
                        const catOpen = Boolean(fxCatOpen[cat.id]);
                        return (
                          <div
                            key={cat.id}
                            className="rounded-md border border-slate-800/90 bg-[#0A0C10]/60 p-2"
                          >
                            <button
                              type="button"
                              onClick={() => toggleFxCat(cat.id)}
                              aria-expanded={catOpen}
                              className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-200">
                                {catOpen ? (
                                  <ChevronDown className="h-3 w-3 text-sky-400" />
                                ) : (
                                  <ChevronRight className="h-3 w-3 text-sky-400" />
                                )}
                                {cat.label} ({items.length})
                              </span>
                              <span className="font-mono text-[9px] text-slate-400">
                                {activeInCat > 0 ? (
                                  <span className="text-cyan-300">{activeInCat} active</span>
                                ) : (
                                  '0 active'
                                )}
                              </span>
                            </button>

                            {catOpen && (
                              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {items.map((fx) => {
                                  const active = physicsTagSet.has(fx.id);
                                  const badgeText =
                                    fx.engine === 'pixel-buffer'
                                      ? 'Pixel Buffer'
                                      : fx.engine === '2-pass'
                                      ? '2-Pass Codec'
                                      : fx.heavy
                                      ? 'FFmpeg · Heavy'
                                      : 'FFmpeg';
                                  return (
                                    <button
                                      key={fx.id}
                                      type="button"
                                      onClick={() => togglePhysicsFx(fx.id)}
                                      title={`${fx.description} — ${badgeText}: ${fx.ffmpegFilter}`}
                                      className={`flex flex-col rounded-md border p-2 text-left transition cursor-pointer ${
                                        active
                                          ? 'border-cyan-500/80 bg-cyan-950/40 text-cyan-100'
                                          : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-cyan-500/40'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="text-[11px] font-semibold">{fx.label}</span>
                                        <span
                                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[8px] ${
                                            active
                                              ? 'bg-cyan-900/70 text-cyan-200'
                                              : fx.engine === 'pixel-buffer'
                                              ? 'bg-cyan-950/70 text-cyan-300'
                                              : fx.engine === '2-pass'
                                              ? 'bg-violet-950/70 text-violet-300'
                                              : fx.heavy
                                              ? 'bg-amber-950/70 text-amber-300'
                                              : 'bg-slate-800/90 text-slate-400'
                                          }`}
                                        >
                                          {badgeText}
                                        </span>
                                      </div>
                                      <p className="mt-1 text-[9px] leading-snug text-slate-400">
                                        {fx.description}
                                      </p>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Part 2: True Physics & Pixel-Buffer Simulations */}
                <section className="rounded-lg border border-emerald-900/60 bg-[#121721] p-3">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => togglePanel('part2')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePanel('part2');
                      }
                    }}
                    aria-expanded={panelOpen.part2}
                    className={`flex flex-wrap items-center justify-between gap-2 cursor-pointer select-none ${
                      panelOpen.part2 ? 'mb-2.5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => togglePanel('part2')}
                        className="flex items-center gap-1.5 cursor-pointer"
                      >
                        {panelOpen.part2 ? (
                          <ChevronDown className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 text-emerald-300" />
                        )}
                        <h3 className="text-[11px] font-bold uppercase tracking-wide text-emerald-300">
                          Part 2: Physics &amp; Pixel-Buffer Simulations ({STREAM_INJECT_SIMULATION_OPTIONS.length})
                        </h3>
                      </button>
                      <InfoTooltip
                        label="True Physics & Pixel-Buffer Simulations"
                        description="All 10 deterministic zero-dependency simulations run identically in the live stage preview and headless FFmpeg export. Overlay sims pipe RGBA frames into FFmpeg; Pixel Sorting runs inside the 2-pass RGBA buffer pass alongside pixel-buffer FX while keeping audio intact."
                      />
                    </div>
                    <div className="flex items-center gap-2 text-[10px]" onClick={(e) => e.stopPropagation()}>
                      <span className="text-slate-400">
                        {effectiveSims.enabled.length} active
                      </span>
                      {effectiveSims.enabled.length > 0 && (
                        <button
                          type="button"
                          onClick={() => updateSimSettings({ enabled: [] })}
                          className="rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-red-500/60 hover:text-red-200 cursor-pointer"
                        >
                          Clear Sims
                        </button>
                      )}
                    </div>
                  </div>

                  {panelOpen.part2 && (
                  <>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {STREAM_INJECT_SIMULATION_OPTIONS.map((sim) => {
                      const active = simTagSet.has(sim.id);
                      return (
                        <button
                          key={sim.id}
                          type="button"
                          onClick={() => toggleSimulation(sim.id)}
                          title={sim.description}
                          className={`flex flex-col rounded-md border p-2 text-left transition cursor-pointer ${
                            active
                              ? 'border-emerald-500/80 bg-emerald-950/40 text-emerald-100'
                              : 'border-slate-800 bg-[#0A0C10] text-slate-300 hover:border-emerald-500/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold">{sim.label}</span>
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono text-[8px] ${
                                active
                                  ? 'bg-emerald-900/70 text-emerald-200'
                                  : 'bg-slate-800/90 text-slate-400'
                              }`}
                            >
                              {sim.badge}
                            </span>
                          </div>
                          <p className="mt-1 text-[9px] leading-snug text-slate-400">
                            {sim.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  {effectiveSims.enabled.length > 0 && (
                    <div className="mt-3 space-y-2.5 rounded-md border border-slate-800/90 bg-[#0A0C10]/80 p-2.5">
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <label className="text-[10px] text-slate-400">
                          <div className="flex justify-between">
                            <span>Intensity</span>
                            <span className="font-mono text-emerald-300">{effectiveSims.intensity.toFixed(2)}×</span>
                          </div>
                          <input
                            type="range"
                            min={0.2}
                            max={2}
                            step={0.05}
                            value={effectiveSims.intensity}
                            onChange={(e) => updateSimSettings({ intensity: Number(e.target.value) })}
                            className="mt-0.5 w-full accent-emerald-400"
                          />
                        </label>
                        <label className="text-[10px] text-slate-400">
                          <div className="flex justify-between">
                            <span>Speed</span>
                            <span className="font-mono text-emerald-300">{effectiveSims.speed.toFixed(2)}×</span>
                          </div>
                          <input
                            type="range"
                            min={0.25}
                            max={2.5}
                            step={0.05}
                            value={effectiveSims.speed}
                            onChange={(e) => updateSimSettings({ speed: Number(e.target.value) })}
                            className="mt-0.5 w-full accent-emerald-400"
                          />
                        </label>
                        <label className="text-[10px] text-slate-400">
                          Accent Color
                          <div className="mt-0.5 flex items-center gap-1.5 rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5">
                            <input
                              type="color"
                              value={effectiveSims.colorHex}
                              onChange={(e) => updateSimSettings({ colorHex: e.target.value })}
                              className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
                            />
                            <input
                              type="text"
                              value={effectiveSims.colorHex}
                              onChange={(e) => {
                                if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                                  updateSimSettings({ colorHex: e.target.value });
                                }
                              }}
                              className="w-full bg-transparent font-mono text-[10px] text-slate-100 focus:outline-none"
                            />
                          </div>
                        </label>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {simTagSet.has('water_buoyancy') && (
                          <label className="text-[10px] text-slate-400">
                            <div className="flex justify-between">
                              <span>Water Level (from bottom)</span>
                              <span className="font-mono text-cyan-300">{Math.round(effectiveSims.waterLevel * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.15}
                              max={0.65}
                              step={0.01}
                              value={effectiveSims.waterLevel}
                              onChange={(e) => updateSimSettings({ waterLevel: Number(e.target.value) })}
                              className="mt-0.5 w-full accent-cyan-400"
                            />
                          </label>
                        )}
                        {simTagSet.has('verlet_cloth') && (
                          <label className="text-[10px] text-slate-400">
                            Cloth &amp; Rope Layout
                            <select
                              value={effectiveSims.clothPinMode}
                              onChange={(e) =>
                                updateSimSettings({
                                  clothPinMode: e.target.value as StreamInjectSimSettings['clothPinMode'],
                                })
                              }
                              className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-2 py-1 text-[11px] text-slate-100"
                            >
                              <option value="both">Banner + Swinging Ropes</option>
                              <option value="banner">Hanging Banner Only</option>
                              <option value="ropes">Swinging Ropes Only</option>
                            </select>
                          </label>
                        )}
                        {simTagSet.has('metaballs') && (
                          <label className="text-[10px] text-slate-400">
                            <div className="flex justify-between">
                              <span>Metaball Count</span>
                              <span className="font-mono text-pink-300">{effectiveSims.metaballCount}</span>
                            </div>
                            <input
                              type="range"
                              min={3}
                              max={10}
                              step={1}
                              value={effectiveSims.metaballCount}
                              onChange={(e) => updateSimSettings({ metaballCount: Number(e.target.value) })}
                              className="mt-0.5 w-full accent-pink-400"
                            />
                          </label>
                        )}
                        {simTagSet.has('pixel_sorting') && (
                          <div className="grid grid-cols-2 gap-2">
                            <label className="text-[10px] text-slate-400">
                              Sort Axis
                              <select
                                value={effectiveSims.pixelSortDirection}
                                onChange={(e) =>
                                  updateSimSettings({
                                    pixelSortDirection: e.target.value as 'vertical' | 'horizontal',
                                  })
                                }
                                className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-2 py-1 text-[11px] text-slate-100"
                              >
                                <option value="vertical">Vertical Drip</option>
                                <option value="horizontal">Horizontal Melt</option>
                              </select>
                            </label>
                            <label className="text-[10px] text-slate-400">
                              <div className="flex justify-between">
                                <span>Threshold</span>
                                <span className="font-mono text-amber-300">
                                  {Math.round(effectiveSims.pixelSortThreshold * 100)}%
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0.15}
                                max={0.9}
                                step={0.01}
                                value={effectiveSims.pixelSortThreshold}
                                onChange={(e) => updateSimSettings({ pixelSortThreshold: Number(e.target.value) })}
                                className="mt-0.5 w-full accent-amber-400"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0F131A]/80 px-2.5 py-2">
                        <label className="flex items-center gap-2 text-[10px] text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={effectiveSims.audioReactive !== false}
                            onChange={(e) => updateSimSettings({ audioReactive: e.target.checked })}
                            className="accent-emerald-400"
                          />
                          <span className="font-semibold">Audio-Reactive FFT Bridge</span>
                        </label>
                        {effectiveSims.audioReactive !== false && (
                          <label className="flex items-center gap-2 text-[10px] text-slate-400">
                            <span>Gain</span>
                            <input
                              type="range"
                              min={0.2}
                              max={2.5}
                              step={0.05}
                              value={effectiveSims.audioReactiveGain ?? 1}
                              onChange={(e) => updateSimSettings({ audioReactiveGain: Number(e.target.value) })}
                              className="w-24 accent-emerald-400"
                            />
                            <span className="w-9 text-right font-mono text-emerald-300">
                              {(effectiveSims.audioReactiveGain ?? 1).toFixed(2)}×
                            </span>
                          </label>
                        )}
                      </div>
                      <p className="text-[9px] text-slate-500">
                        {project.audio.primaryTrack || project.audio.bgmTrack
                          ? `Audio source linked (${project.audio.primaryTrack ? 'Primary' : 'BGM'}). Export extracts 44.1 kHz mono PCM via FFmpeg and computes per-frame FFT sub-bass/bass/mid/treble bands to modulate waves, wind, vortices, ripples, and pixel-sorting thresholds.`
                          : 'No primary or BGM audio track linked yet — simulations run deterministically without audio modulation until an audio track is attached.'}
                      </p>
                      <p className="text-[9px] text-slate-500">
                        Export runs deterministic RGBA frames (640px edge) piped into FFmpeg; Pixel Sorting and cyan-dot Pixel-Buffer FX share a single 2-pass RGBA buffer loop while keeping audio intact.
                      </p>
                    </div>
                  )}
                  </>
                  )}
                </section>

                {/* Kinetic Typography Layers */}
                <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => togglePanel('typography')}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePanel('typography');
                      }
                    }}
                    aria-expanded={panelOpen.typography}
                    className={`flex items-center justify-between gap-2 cursor-pointer select-none ${
                      panelOpen.typography ? 'mb-2.5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {panelOpen.typography ? (
                        <ChevronDown className="h-3.5 w-3.5 text-pink-300" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 text-pink-300" />
                      )}
                      <h3 className="text-[11px] font-bold uppercase tracking-wide text-pink-300">
                        Kinetic Typography Layers ({textLayers.length})
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        addLayer('text');
                        setPanelOpen((prev) => ({ ...prev, typography: true }));
                      }}
                      className="flex items-center gap-1 rounded border border-pink-500/60 bg-pink-950/40 px-2.5 py-1 text-[10px] font-semibold text-pink-200 hover:bg-pink-900/50 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" />
                      Add Layer
                    </button>
                  </div>

                  {panelOpen.typography && (
                  <>
                  {textLayers.length === 0 ? (
                    <p className="rounded border border-slate-800 bg-[#0A0C10] px-3 py-4 text-center text-[11px] text-slate-500">
                      No text layers yet. Click + Add Layer to add kinetic typography.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {textLayers.map((layer, idx) => {
                        const posX = Math.round(layer.x * project.width);
                        const posY = Math.round(layer.y * project.height);
                        const hasStroke = Boolean(layer.strokeColor && (layer.strokeWidthPx ?? 0) > 0);
                        const hasGlow = Boolean(layer.glowColor && (layer.glowBlurPx ?? 0) > 0);
                        return (
                          <div
                            key={layer.id}
                            onClick={() => setSelectedLayerId(layer.id)}
                            className={`rounded-md border p-2.5 ${
                              layer.id === selectedLayerId
                                ? 'border-violet-500/80 bg-[#0C1018]'
                                : 'border-slate-800 bg-[#0A0C10]'
                            }`}
                          >
                            <div className="mb-2 flex items-center gap-2">
                              <span className="rounded bg-violet-950/80 px-1.5 py-0.5 font-mono text-[9px] font-bold text-violet-300">
                                {layerPills.get(layer.id) ?? `T${idx + 1}`}
                              </span>
                              <input
                                type="text"
                                value={layer.text ?? ''}
                                onChange={(e) => updateLayer(layer.id, { text: e.target.value })}
                                className="min-w-0 flex-1 rounded border border-slate-700 bg-[#0F131A] px-2 py-1 text-xs font-medium text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateProject((prev) => ({
                                    ...prev,
                                    layers: prev.layers.filter((l) => l.id !== layer.id),
                                  }));
                                  if (selectedLayerId === layer.id) setSelectedLayerId(null);
                                }}
                                aria-label="Remove text layer"
                                className="rounded p-1 text-slate-500 hover:bg-red-950/40 hover:text-red-300 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              <label className="text-[10px] text-slate-400">
                                Pos X
                                <input
                                  type="number"
                                  value={posX}
                                  onChange={(e) =>
                                    updateLayer(layer.id, {
                                      x: Math.max(0.02, Math.min(0.98, Number(e.target.value) / project.width)),
                                    })
                                  }
                                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-2 py-1 text-xs tabular-nums text-slate-100"
                                />
                              </label>
                              <label className="text-[10px] text-slate-400">
                                Pos Y
                                <input
                                  type="number"
                                  value={posY}
                                  onChange={(e) =>
                                    updateLayer(layer.id, {
                                      y: Math.max(0.02, Math.min(0.98, Number(e.target.value) / project.height)),
                                    })
                                  }
                                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-2 py-1 text-xs tabular-nums text-slate-100"
                                />
                              </label>
                              <label className="text-[10px] text-slate-400">
                                Font Size
                                <input
                                  type="number"
                                  min={12}
                                  max={160}
                                  value={layer.fontSize ?? 48}
                                  onChange={(e) =>
                                    updateLayer(layer.id, {
                                      fontSize: Math.max(12, Math.min(160, Number(e.target.value) || 48)),
                                    })
                                  }
                                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-2 py-1 text-xs tabular-nums text-slate-100"
                                />
                              </label>
                              <label className="text-[10px] text-slate-400">
                                Animation
                                <select
                                  value={layer.motion.preset}
                                  onChange={(e) =>
                                    updateLayer(layer.id, {
                                      motion: {
                                        ...layer.motion,
                                        preset: e.target.value as StreamInjectMotionPreset,
                                      },
                                    })
                                  }
                                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-2 py-1 text-xs text-slate-100"
                                >
                                  {MOTION_PRESETS.map((m) => (
                                    <option key={m.id} value={m.id}>
                                      {m.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            </div>

                            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <label className="text-[10px] text-slate-400">
                                Text Color
                                <div className="mt-0.5 flex items-center gap-1.5 rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5">
                                  <input
                                    type="color"
                                    value={layer.color}
                                    onChange={(e) => updateLayer(layer.id, { color: e.target.value })}
                                    className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent"
                                  />
                                  <input
                                    type="text"
                                    value={layer.color}
                                    onChange={(e) => {
                                      if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                                        updateLayer(layer.id, { color: e.target.value });
                                      }
                                    }}
                                    className="w-full bg-transparent font-mono text-[10px] text-slate-100 focus:outline-none"
                                  />
                                </div>
                              </label>
                              <div className="text-[10px] text-slate-400">
                                <span>Outline Stroke</span>
                                <div className="mt-0.5 flex items-center gap-1.5 rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5">
                                  <input
                                    type="checkbox"
                                    checked={hasStroke}
                                    onChange={(e) =>
                                      updateLayer(
                                        layer.id,
                                        e.target.checked
                                          ? { strokeColor: layer.strokeColor ?? '#22D3EE', strokeWidthPx: Math.max(1, layer.strokeWidthPx ?? 2) }
                                          : { strokeColor: undefined, strokeWidthPx: 0 },
                                      )
                                    }
                                    className="accent-violet-500"
                                  />
                                  {hasStroke ? (
                                    <input
                                      type="color"
                                      value={layer.strokeColor ?? '#22D3EE'}
                                      onChange={(e) => updateLayer(layer.id, { strokeColor: e.target.value })}
                                      className="h-5 flex-1 cursor-pointer rounded border-0 bg-transparent"
                                    />
                                  ) : (
                                    <span className="text-[10px] text-slate-500">None</span>
                                  )}
                                </div>
                              </div>
                              <div className="text-[10px] text-slate-400">
                                <span>Glow / Aura</span>
                                <div className="mt-0.5 flex items-center gap-1.5 rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5">
                                  <input
                                    type="checkbox"
                                    checked={hasGlow}
                                    onChange={(e) =>
                                      updateLayer(
                                        layer.id,
                                        e.target.checked
                                          ? { glowColor: layer.glowColor ?? '#22D3EE', glowBlurPx: Math.max(6, layer.glowBlurPx ?? 14) }
                                          : { glowColor: undefined, glowBlurPx: 0 },
                                      )
                                    }
                                    className="accent-violet-500"
                                  />
                                  {hasGlow ? (
                                    <input
                                      type="color"
                                      value={layer.glowColor ?? '#22D3EE'}
                                      onChange={(e) => updateLayer(layer.id, { glowColor: e.target.value })}
                                      className="h-5 flex-1 cursor-pointer rounded border-0 bg-transparent"
                                    />
                                  ) : (
                                    <span className="text-[10px] text-slate-500">None</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <label className="text-[10px] text-slate-400">
                                <div className="flex justify-between">
                                  <span>Stroke Width:</span>
                                  <span className="font-mono text-sky-300">{layer.strokeWidthPx ?? 0}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={12}
                                  value={layer.strokeWidthPx ?? 0}
                                  onChange={(e) => {
                                    const width = Number(e.target.value);
                                    updateLayer(layer.id, {
                                      strokeWidthPx: width,
                                      ...(width > 0 && !layer.strokeColor ? { strokeColor: '#22D3EE' } : {}),
                                    });
                                  }}
                                  className="mt-0.5 w-full accent-sky-400"
                                />
                              </label>
                              <label className="text-[10px] text-slate-400">
                                <div className="flex justify-between">
                                  <span>Glow Blur:</span>
                                  <span className="font-mono text-pink-300">{layer.glowBlurPx ?? 0}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={0}
                                  max={40}
                                  value={layer.glowBlurPx ?? 0}
                                  onChange={(e) => {
                                    const blur = Number(e.target.value);
                                    updateLayer(layer.id, {
                                      glowBlurPx: blur,
                                      ...(blur > 0 && !layer.glowColor ? { glowColor: '#22D3EE' } : {}),
                                    });
                                  }}
                                  className="mt-0.5 w-full accent-pink-400"
                                />
                              </label>
                              <label className="text-[10px] text-slate-400">
                                <div className="flex justify-between">
                                  <span>Tracking:</span>
                                  <span className="font-mono text-violet-300">{layer.trackingPx ?? 0}px</span>
                                </div>
                                <input
                                  type="range"
                                  min={-4}
                                  max={24}
                                  value={layer.trackingPx ?? 0}
                                  onChange={(e) => updateLayer(layer.id, { trackingPx: Number(e.target.value) })}
                                  className="mt-0.5 w-full accent-violet-400"
                                />
                              </label>
                            </div>

                            <div className="mt-2.5 grid grid-cols-2 gap-2 rounded border border-slate-800/80 bg-[#0A0E14]/70 p-2 sm:grid-cols-4">
                              <label className="text-[10px] text-slate-400 sm:col-span-2">
                                <span>Cinematic Intro Preset</span>
                                <select
                                  value={layer.introEffect ?? 'none'}
                                  onChange={(e) => {
                                    const next = e.target.value as StreamInjectIntroEffect;
                                    updateLayer(layer.id, {
                                      introEffect: next,
                                      ...(layer.introDurationMs === undefined ? { introDurationMs: 750 } : {}),
                                      ...(layer.introIntensity === undefined ? { introIntensity: 1.0 } : {}),
                                      ...(layer.introEasing === undefined ? { introEasing: 'easeOutExpo' } : {}),
                                    });
                                  }}
                                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1.5 py-1 text-[10px] text-slate-100"
                                >
                                  {INTRO_EFFECT_PRESETS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="text-[10px] text-slate-400">
                                <span>Easing</span>
                                <select
                                  value={layer.introEasing ?? 'easeOutExpo'}
                                  onChange={(e) =>
                                    updateLayer(layer.id, { introEasing: e.target.value as StreamInjectIntroEasing })
                                  }
                                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1.5 py-1 text-[10px] text-slate-100"
                                >
                                  {INTRO_EASING_OPTIONS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="text-[10px] text-slate-400">
                                <div className="flex justify-between">
                                  <span>Duration</span>
                                  <span className="font-mono text-cyan-300">{layer.introDurationMs ?? 750}ms</span>
                                </div>
                                <input
                                  type="number"
                                  min={100}
                                  max={5000}
                                  step={50}
                                  value={layer.introDurationMs ?? 750}
                                  onChange={(e) =>
                                    updateLayer(layer.id, {
                                      introDurationMs: Math.max(100, Math.min(5000, Number(e.target.value) || 750)),
                                    })
                                  }
                                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5 font-mono text-[10px] text-slate-100"
                                />
                              </label>
                              <label className="text-[10px] text-slate-400 sm:col-span-4">
                                <div className="flex justify-between">
                                  <span>Intro Intensity</span>
                                  <span className="font-mono text-amber-300">
                                    {(layer.introIntensity ?? 1.0).toFixed(2)}×
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={0.1}
                                  max={2.0}
                                  step={0.05}
                                  value={layer.introIntensity ?? 1.0}
                                  onChange={(e) => updateLayer(layer.id, { introIntensity: Number(e.target.value) })}
                                  className="mt-0.5 w-full accent-amber-400"
                                />
                              </label>
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-1.5">
                              <span className="text-[9px] text-slate-500">Swatches:</span>
                              {STREAM_INJECT_TEXT_SWATCHES.map((sw) => (
                                <button
                                  key={sw.label}
                                  type="button"
                                  onClick={() => updateLayer(layer.id, { color: sw.hex })}
                                  className="flex items-center gap-1 rounded border border-slate-800 bg-[#0F131A] px-1.5 py-0.5 text-[9px] text-slate-300 hover:border-slate-600 cursor-pointer"
                                >
                                  <span
                                    style={{ backgroundColor: sw.hex }}
                                    className="h-2 w-2 rounded-full border border-white/20"
                                  />
                                  {sw.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  </>
                  )}
                </section>
              </div>
            )}

            {tab === 'layers' && (
              <div
                className={`grid grid-cols-1 gap-3 xl:grid-cols-2 ${dropActive ? 'rounded-lg ring-2 ring-sky-400/80' : ''}`}
                onDragOver={(e) => {
                  if (e.dataTransfer.types.includes('Files')) {
                    e.preventDefault();
                    setDropActive(true);
                  }
                }}
                onDragLeave={() => setDropActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDropActive(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void uploadMediaFile(file);
                }}
              >
                <div className="flex flex-wrap items-center gap-1.5 xl:col-span-2">
                  <button
                    type="button"
                    disabled={busyUpload}
                    onClick={() => uploadInputRef.current?.click()}
                    title="Upload image, video, or audio (up to 160 MB). You can also drag and drop a file onto this panel."
                    className="flex items-center gap-1 rounded border border-sky-500/60 bg-sky-950/40 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-3 w-3" />
                    {busyUpload ? 'Uploading…' : 'Upload Media'}
                  </button>
                  <button type="button" onClick={() => addLayer('image')} className="flex items-center gap-1 rounded border border-slate-700 bg-[#141A24] px-2 py-1 text-[11px] hover:bg-slate-800 cursor-pointer"><Plus className="h-3 w-3" />Media</button>
                  <button type="button" onClick={() => addLayer('pip-window')} className="flex items-center gap-1 rounded border border-slate-700 bg-[#141A24] px-2 py-1 text-[11px] hover:bg-slate-800 cursor-pointer"><Plus className="h-3 w-3" />PiP</button>
                  <button type="button" onClick={() => addLayer('profile-circle')} className="flex items-center gap-1 rounded border border-slate-700 bg-[#141A24] px-2 py-1 text-[11px] hover:bg-slate-800 cursor-pointer"><Plus className="h-3 w-3" />Profile</button>
                  <button type="button" onClick={() => addLayer('text')} className="flex items-center gap-1 rounded border border-slate-700 bg-[#141A24] px-2 py-1 text-[11px] hover:bg-slate-800 cursor-pointer"><Plus className="h-3 w-3" />Text</button>
                  <button type="button" onClick={() => addLayer('audio')} className="flex items-center gap-1 rounded border border-slate-700 bg-[#141A24] px-2 py-1 text-[11px] hover:bg-slate-800 cursor-pointer"><Plus className="h-3 w-3" />Audio</button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span>Layer Stack (top = front)</span>
                    <span className="text-[9px] text-slate-500">Drop file to upload</span>
                  </div>
                  {project.layers
                    .slice()
                    .sort((a, b) => b.zIndex - a.zIndex)
                    .map((layer) => {
                      const win = getLayerBounds(layer, project.durationSec);
                      const showMute = layer.kind === 'audio' || (layer.kind === 'video' && Boolean(layer.hasAudio));
                      return (
                        <div
                          key={layer.id}
                          onClick={() => setSelectedLayerId(layer.id)}
                          className={`flex items-center justify-between rounded border px-2 py-1.5 cursor-pointer ${
                            layer.id === selectedLayerId ? 'border-red-500/60 bg-red-950/20' : 'border-slate-800 bg-[#121721]'
                          }`}
                        >
                          <div className="min-w-0 pr-1">
                            <p className="truncate font-medium">{layer.label}</p>
                            <p className="text-[10px] text-slate-500">
                              z{layer.zIndex} · {layer.kind} · {win.startSec.toFixed(1)}–{win.endSec.toFixed(1)}s
                              {layer.muted ? ' · muted' : ''}
                              {layer.kind !== 'audio' && layer.motion.preset !== 'none' ? ` · ${layer.motion.preset}` : ''}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveLayerOrder(layer.id, 'up');
                              }}
                              title="Bring layer forward (higher z-index)"
                              className="p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                moveLayerOrder(layer.id, 'down');
                              }}
                              title="Send layer backward (lower z-index)"
                              className="p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                            {showMute && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateLayer(layer.id, { muted: !layer.muted });
                                }}
                                title={layer.muted ? 'Unmute layer audio' : 'Mute layer audio'}
                                className={`p-0.5 cursor-pointer ${layer.muted ? 'text-amber-300' : 'text-emerald-300 hover:text-emerald-200'}`}
                              >
                                {layer.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateLayer(layer.id);
                              }}
                              title="Duplicate layer"
                              className="p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateLayer(layer.id, { visible: !layer.visible });
                              }}
                              title={layer.visible ? 'Hide layer' : 'Show layer'}
                              className="p-0.5 text-slate-400 hover:text-slate-100 cursor-pointer"
                            >
                              {layer.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateProject((prev) => ({ ...prev, layers: prev.layers.filter((l) => l.id !== layer.id) }));
                                if (selectedLayerId === layer.id) setSelectedLayerId(null);
                              }}
                              title="Remove layer"
                              className="p-0.5 text-slate-500 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>

                {selectedLayer && (
                  <div className="space-y-2.5 rounded-lg border border-slate-800 bg-[#121721] p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-slate-300">Selected: {selectedLayer.label}</p>
                      <span className="shrink-0 text-[9px] text-slate-500">z{selectedLayer.zIndex}</span>
                    </div>
                    {selectedLayer.originalFileName && (
                      <p className="truncate rounded bg-[#0A0C10]/80 px-2 py-1 text-[9px] text-slate-400" title={selectedLayer.originalFileName}>
                        File: {selectedLayer.originalFileName}
                        {selectedLayer.mediaMimeType ? ` · ${selectedLayer.mediaMimeType}` : ''}
                      </p>
                    )}
                    <label className="block text-[10px] text-slate-400">
                      Label
                      <input
                        type="text"
                        value={selectedLayer.label}
                        onChange={(e) => updateLayer(selectedLayer.id, { label: e.target.value })}
                        className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                      />
                    </label>
                    {selectedLayer.kind === 'text' ? (
                      <>
                        <label className="block text-[10px] text-slate-400">
                          Text
                          <input
                            type="text"
                            value={selectedLayer.text ?? ''}
                            onChange={(e) => updateLayer(selectedLayer.id, { text: e.target.value })}
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                          />
                        </label>
                        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
                          <label className="block text-[10px] text-slate-400">
                            Font size ({selectedLayer.fontSize ?? 48}px)
                            <input
                              type="range"
                              min={16}
                              max={120}
                              value={selectedLayer.fontSize ?? 48}
                              onChange={(e) => updateLayer(selectedLayer.id, { fontSize: Number(e.target.value) })}
                              className="w-full accent-red-500"
                            />
                          </label>
                          <label className="block text-[10px] text-slate-400">
                            Color
                            <input
                              type="color"
                              value={selectedLayer.color}
                              onChange={(e) => updateLayer(selectedLayer.id, { color: e.target.value })}
                              className="mt-0.5 block h-6 w-10 cursor-pointer rounded border border-slate-700 bg-[#0A0C10]"
                            />
                          </label>
                        </div>
                      </>
                    ) : selectedLayer.kind === 'audio' ? (
                      <label className="block text-[10px] text-slate-400">
                        Bind shared audio asset
                        <select
                          value={selectedLayer.assetRef ? `${selectedLayer.assetRef.assetId}@${selectedLayer.assetRef.version}` : ''}
                          onChange={(e) => {
                            if (!e.target.value) updateLayer(selectedLayer.id, { assetRef: undefined, hasAudio: false });
                            else {
                              const [assetId, v] = e.target.value.split('@');
                              const found = audioAssets.find((a) => a.assetId === assetId && a.version === Number(v));
                              const srcDur = found?.technical?.durationMs ? Math.round(Number(found.technical.durationMs)) / 1000 : undefined;
                              updateLayer(selectedLayer.id, {
                                assetRef: { assetId, version: Number(v), name: found?.name },
                                hasAudio: true,
                                ...(srcDur ? { sourceDurationSec: srcDur } : {}),
                              });
                            }
                          }}
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                        >
                          <option value="">No audio asset selected</option>
                          {audioAssets.map((a) => (
                            <option key={`${a.assetId}@${a.version}`} value={`${a.assetId}@${a.version}`}>
                              {a.name} (v{a.version} · {a.mediaFamily})
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <label className="block text-[10px] text-slate-400">
                        Bind shared visual asset (optional)
                        <select
                          value={selectedLayer.assetRef ? `${selectedLayer.assetRef.assetId}@${selectedLayer.assetRef.version}` : ''}
                          onChange={(e) => {
                            if (!e.target.value) updateLayer(selectedLayer.id, { assetRef: undefined });
                            else {
                              const [assetId, v] = e.target.value.split('@');
                              const found = visualAssets.find((a) => a.assetId === assetId && a.version === Number(v));
                              const srcDur = found?.technical?.durationMs ? Math.round(Number(found.technical.durationMs)) / 1000 : undefined;
                              updateLayer(selectedLayer.id, {
                                assetRef: { assetId, version: Number(v), name: found?.name },
                                kind: found?.mediaFamily === 'video' ? 'video' : selectedLayer.kind === 'solid' ? 'image' : selectedLayer.kind,
                                ...(srcDur ? { sourceDurationSec: srcDur } : {}),
                                ...(typeof found?.technical?.hasAudio === 'boolean' ? { hasAudio: found.technical.hasAudio } : {}),
                              });
                            }
                          }}
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                        >
                          <option value="">Placeholder slot (no asset)</option>
                          {visualAssets.map((a) => (
                            <option key={`${a.assetId}@${a.version}`} value={`${a.assetId}@${a.version}`}>
                              {a.name} (v{a.version} · {a.mediaFamily})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {/* Composition / Transform Controls */}
                    {selectedLayer.kind !== 'audio' && (
                      <div className="space-y-2 rounded border border-slate-800/90 bg-[#0A0C10]/60 p-2">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="font-semibold uppercase tracking-wide text-slate-300">Composition</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateLayer(selectedLayer.id, { x: 0.5, y: 0.5 })}
                              className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 cursor-pointer"
                              title="Center layer on canvas"
                            >
                              Center
                            </button>
                            <button
                              type="button"
                              onClick={() => updateLayer(selectedLayer.id, { x: 0.5, y: 0.5, width: 1, height: 1 })}
                              className="inline-flex items-center gap-0.5 rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 cursor-pointer"
                              title="Expand layer to fill the entire canvas"
                            >
                              <Maximize2 className="h-2.5 w-2.5" />
                              Fill
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="text-[10px] text-slate-400">
                            X ({Math.round(selectedLayer.x * 100)}%)
                            <input
                              type="range"
                              min={0.02}
                              max={0.98}
                              step={0.01}
                              value={selectedLayer.x}
                              onChange={(e) => updateLayer(selectedLayer.id, { x: Number(e.target.value) })}
                              className="mt-1 w-full accent-red-500"
                            />
                          </label>
                          <label className="text-[10px] text-slate-400">
                            Y ({Math.round(selectedLayer.y * 100)}%)
                            <input
                              type="range"
                              min={0.02}
                              max={0.98}
                              step={0.01}
                              value={selectedLayer.y}
                              onChange={(e) => updateLayer(selectedLayer.id, { y: Number(e.target.value) })}
                              className="mt-1 w-full accent-red-500"
                            />
                          </label>
                          <label className="text-[10px] text-slate-400">
                            Width ({Math.round(selectedLayer.width * 100)}%)
                            <input
                              type="range"
                              min={0.05}
                              max={1}
                              step={0.01}
                              value={selectedLayer.width}
                              onChange={(e) => updateLayer(selectedLayer.id, { width: Number(e.target.value) })}
                              className="mt-1 w-full accent-red-500"
                            />
                          </label>
                          <label className="text-[10px] text-slate-400">
                            Height ({Math.round(selectedLayer.height * 100)}%)
                            <input
                              type="range"
                              min={0.05}
                              max={1}
                              step={0.01}
                              value={selectedLayer.height}
                              onChange={(e) => updateLayer(selectedLayer.id, { height: Number(e.target.value) })}
                              className="mt-1 w-full accent-red-500"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-2 gap-2 items-end">
                          <label className="text-[10px] text-slate-400">
                            Opacity ({Math.round(selectedLayer.opacity * 100)}%)
                            <input
                              type="range"
                              min={0.05}
                              max={1}
                              step={0.01}
                              value={selectedLayer.opacity}
                              onChange={(e) => updateLayer(selectedLayer.id, { opacity: Number(e.target.value) })}
                              className="mt-1 w-full accent-red-500"
                            />
                          </label>
                          {(selectedLayer.kind === 'image' || selectedLayer.kind === 'video' || selectedLayer.kind === 'pip-window' || selectedLayer.kind === 'profile-circle') ? (
                            <label className="text-[10px] text-slate-400">
                              Media fit
                              <select
                                value={selectedLayer.fitMode ?? 'contain'}
                                onChange={(e) => updateLayer(selectedLayer.id, { fitMode: e.target.value as 'contain' | 'cover' })}
                                className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                              >
                                <option value="contain">Contain (no crop)</option>
                                <option value="cover">Cover (fill &amp; crop)</option>
                              </select>
                            </label>
                          ) : (
                            <label className="text-[10px] text-slate-400">
                              Slot color
                              <input
                                type="color"
                                value={selectedLayer.backgroundColor ?? selectedLayer.color}
                                onChange={(e) => updateLayer(selectedLayer.id, { backgroundColor: e.target.value })}
                                className="mt-0.5 block h-6 w-full cursor-pointer rounded border border-slate-700 bg-[#0A0C10]"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Timing & Audio Controls */}
                    <div className="space-y-2 rounded border border-slate-800/90 bg-[#0A0C10]/60 p-2">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold uppercase tracking-wide text-slate-300">Timing &amp; Audio</span>
                        {selectedLayer.sourceDurationSec !== undefined && (
                          <span className="text-slate-400">Source: {selectedLayer.sourceDurationSec.toFixed(2)}s</span>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[10px] text-slate-400">
                          Start (s)
                          <input
                            type="number"
                            min={0}
                            max={Math.max(0, project.durationSec - 0.05)}
                            step={0.1}
                            value={getLayerBounds(selectedLayer, project.durationSec).startSec}
                            onChange={(e) => {
                              const nextStart = Math.max(0, Math.min(project.durationSec - 0.05, Number(e.target.value) || 0));
                              const currentEnd = getLayerBounds(selectedLayer, project.durationSec).endSec;
                              updateLayer(selectedLayer.id, {
                                startSec: Math.round(nextStart * 1000) / 1000,
                                endSec: Math.round(Math.max(currentEnd, Math.min(project.durationSec, nextStart + 0.05)) * 1000) / 1000,
                              });
                            }}
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                          />
                        </label>
                        <label className="text-[10px] text-slate-400">
                          End (s)
                          <input
                            type="number"
                            min={0.05}
                            max={project.durationSec}
                            step={0.1}
                            value={getLayerBounds(selectedLayer, project.durationSec).endSec}
                            onChange={(e) => {
                              const start = getLayerBounds(selectedLayer, project.durationSec).startSec;
                              const nextEnd = Math.max(Math.min(project.durationSec, start + 0.05), Math.min(project.durationSec, Number(e.target.value) || project.durationSec));
                              updateLayer(selectedLayer.id, {
                                endSec: Math.round(nextEnd * 1000) / 1000,
                              });
                            }}
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                          />
                        </label>
                      </div>
                      {(selectedLayer.kind === 'video' || selectedLayer.kind === 'audio') && (() => {
                        const win = getLayerBounds(selectedLayer, project.durationSec);
                        const remainingSrc =
                          selectedLayer.sourceDurationSec !== undefined
                            ? Math.max(0, selectedLayer.sourceDurationSec - win.inPointSec)
                            : undefined;
                        const activeDur = win.endSec - win.startSec;
                        const exceedsSrc = remainingSrc !== undefined && activeDur > remainingSrc + 0.05;
                        return (
                          <>
                            <div className="flex items-end gap-2">
                              <label className="flex-1 text-[10px] text-slate-400">
                                Source in-point (s)
                                <input
                                  type="number"
                                  min={0}
                                  max={selectedLayer.sourceDurationSec ? Math.max(0, selectedLayer.sourceDurationSec - 0.05) : 3600}
                                  step={0.1}
                                  value={win.inPointSec}
                                  onChange={(e) => {
                                    const maxIn = selectedLayer.sourceDurationSec ? Math.max(0, selectedLayer.sourceDurationSec - 0.05) : 3600;
                                    const nextIn = Math.max(0, Math.min(maxIn, Number(e.target.value) || 0));
                                    updateLayer(selectedLayer.id, { inPointSec: Math.round(nextIn * 1000) / 1000 });
                                  }}
                                  className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => updateLayer(selectedLayer.id, { muted: !selectedLayer.muted })}
                                className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium cursor-pointer ${
                                  selectedLayer.muted
                                    ? 'border-amber-500/60 bg-amber-950/40 text-amber-200'
                                    : 'border-slate-700 bg-[#141A24] text-slate-200 hover:bg-slate-800'
                                }`}
                                title="Mute or unmute this layer's audio without changing its gain slider"
                              >
                                {selectedLayer.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                                {selectedLayer.muted ? 'Muted' : 'Mute'}
                              </button>
                            </div>
                            {exceedsSrc && remainingSrc !== undefined && (
                              <p className="text-[10px] text-amber-300">
                                Window ({activeDur.toFixed(2)}s) exceeds remaining source ({remainingSrc.toFixed(2)}s). Use <strong>Fit Src</strong> above to trim.
                              </p>
                            )}
                            <label className="block text-[10px] text-slate-400">
                              Layer audio gain ({Math.round(win.audioGain * 100)}%){win.audioGain > 1 ? ' — boost >100% applied on export' : ''}
                              <input
                                type="range"
                                min={0}
                                max={2}
                                step={0.05}
                                value={win.audioGain}
                                onChange={(e) => updateLayer(selectedLayer.id, { audioGain: Number(e.target.value) })}
                                className="mt-1 w-full accent-emerald-500"
                              />
                            </label>
                            {selectedLayer.kind === 'video' && (
                              <p className="text-[10px] text-slate-400">
                                {selectedLayer.hasAudio ? 'Audio track detected — mixed during export.' : 'No audio track detected (silent video).'}
                              </p>
                            )}
                          </>
                        );
                      })()}
                    </div>

                    {selectedLayer.kind !== 'audio' && (
                      <div className="space-y-2 rounded border border-slate-800/90 bg-[#0A0C10]/60 p-2">
                        <label className="block text-[10px] text-slate-400">
                          Physics motion
                          <select
                            value={selectedLayer.motion.preset}
                            onChange={(e) =>
                              updateLayer(selectedLayer.id, {
                                motion: { ...selectedLayer.motion, preset: e.target.value as StreamInjectMotionPreset },
                              })
                            }
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                          >
                            {MOTION_PRESETS.map((m) => (
                              <option key={m.id} value={m.id}>{m.label}</option>
                            ))}
                          </select>
                        </label>
                        {selectedLayer.motion.preset !== 'none' && (
                          <div className="grid grid-cols-2 gap-2">
                            <label className="text-[10px] text-slate-400">
                              Amplitude ({selectedLayer.motion.amplitude}px)
                              <input
                                type="range"
                                min={0}
                                max={40}
                                value={selectedLayer.motion.amplitude}
                                onChange={(e) =>
                                  updateLayer(selectedLayer.id, {
                                    motion: { ...selectedLayer.motion, amplitude: Number(e.target.value) },
                                  })
                                }
                                className="mt-1 w-full accent-red-500"
                              />
                            </label>
                            <label className="text-[10px] text-slate-400">
                              Speed ({selectedLayer.motion.frequencyHz.toFixed(1)} Hz)
                              <input
                                type="range"
                                min={0.1}
                                max={4}
                                step={0.1}
                                value={selectedLayer.motion.frequencyHz}
                                onChange={(e) =>
                                  updateLayer(selectedLayer.id, {
                                    motion: { ...selectedLayer.motion, frequencyHz: Number(e.target.value) },
                                  })
                                }
                                className="mt-1 w-full accent-red-500"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    )}

                    {selectedLayer.chromaKey && (
                      <div className="space-y-1.5 rounded border border-slate-800/90 bg-[#0A0C10]/60 p-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[11px] text-slate-300">
                            <input
                              type="checkbox"
                              checked={selectedLayer.chromaKey.enabled}
                              onChange={(e) =>
                                updateLayer(selectedLayer.id, {
                                  chromaKey: { ...selectedLayer.chromaKey!, enabled: e.target.checked },
                                })
                              }
                            />
                            Chroma-key removal
                          </label>
                          <input
                            type="color"
                            value={selectedLayer.chromaKey.colorHex}
                            aria-label="Chroma key color"
                            onChange={(e) =>
                              updateLayer(selectedLayer.id, {
                                chromaKey: { ...selectedLayer.chromaKey!, colorHex: e.target.value },
                              })
                            }
                            className="h-5 w-8 cursor-pointer rounded border border-slate-700 bg-[#0A0C10]"
                          />
                        </div>
                        {selectedLayer.chromaKey.enabled && (
                          <div className="grid grid-cols-2 gap-2">
                            <label className="text-[10px] text-slate-400">
                              Similarity ({selectedLayer.chromaKey.similarity.toFixed(2)})
                              <input
                                type="range"
                                min={0.05}
                                max={0.8}
                                step={0.01}
                                value={selectedLayer.chromaKey.similarity}
                                onChange={(e) =>
                                  updateLayer(selectedLayer.id, {
                                    chromaKey: { ...selectedLayer.chromaKey!, similarity: Number(e.target.value) },
                                  })
                                }
                                className="mt-1 w-full accent-emerald-500"
                              />
                            </label>
                            <label className="text-[10px] text-slate-400">
                              Blend ({selectedLayer.chromaKey.blend.toFixed(2)})
                              <input
                                type="range"
                                min={0}
                                max={0.4}
                                step={0.01}
                                value={selectedLayer.chromaKey.blend}
                                onChange={(e) =>
                                  updateLayer(selectedLayer.id, {
                                    chromaKey: { ...selectedLayer.chromaKey!, blend: Number(e.target.value) },
                                  })
                                }
                                className="mt-1 w-full accent-emerald-500"
                              />
                            </label>
                          </div>
                        )}
                      </div>
                    )}
                    {selectedLayer.pulseRing && (
                      <div className="space-y-1.5 rounded border border-slate-800/90 bg-[#0A0C10]/60 p-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex items-center gap-2 text-[11px] text-slate-300">
                            <input
                              type="checkbox"
                              checked={selectedLayer.pulseRing.enabled}
                              onChange={(e) =>
                                updateLayer(selectedLayer.id, {
                                  pulseRing: { ...selectedLayer.pulseRing!, enabled: e.target.checked },
                                })
                              }
                            />
                            Pulsing profile ring
                          </label>
                          <input
                            type="color"
                            value={selectedLayer.pulseRing.colorHex}
                            aria-label="Pulse ring color"
                            onChange={(e) =>
                              updateLayer(selectedLayer.id, {
                                pulseRing: { ...selectedLayer.pulseRing!, colorHex: e.target.value },
                              })
                            }
                            className="h-5 w-8 cursor-pointer rounded border border-slate-700 bg-[#0A0C10]"
                          />
                        </div>
                        {selectedLayer.pulseRing.enabled && (
                          <label className="block text-[10px] text-slate-400">
                            Ring thickness ({selectedLayer.pulseRing.thicknessPx}px)
                            <input
                              type="range"
                              min={1}
                              max={20}
                              value={selectedLayer.pulseRing.thicknessPx}
                              onChange={(e) =>
                                updateLayer(selectedLayer.id, {
                                  pulseRing: { ...selectedLayer.pulseRing!, thicknessPx: Number(e.target.value) },
                                })
                              }
                              className="mt-1 w-full accent-red-500"
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'captions' && (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <label className="flex items-center gap-2 font-semibold text-slate-200">
                    <input
                      type="checkbox"
                      checked={project.watermark.enabled}
                      onChange={(e) => updateProject((p) => ({ ...p, watermark: { ...p.watermark, enabled: e.target.checked } }))}
                    />
                    Watermark branding
                  </label>
                  <input
                    type="text"
                    value={project.watermark.text}
                    onChange={(e) => updateProject((p) => ({ ...p, watermark: { ...p.watermark, text: e.target.value } }))}
                    placeholder="Brand / channel name"
                    className="w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                  />
                  <select
                    value={project.watermark.corner}
                    onChange={(e) => updateProject((p) => ({ ...p, watermark: { ...p.watermark, corner: e.target.value as StreamInjectWatermarkCorner } }))}
                    className="w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                  >
                    {WATERMARK_CORNERS.map((c) => (
                      <option key={c.id} value={c.id}>{c.label}</option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="text-[10px] text-slate-400">
                      Opacity ({Math.round(project.watermark.opacity * 100)}%)
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.05}
                        value={project.watermark.opacity}
                        onChange={(e) => updateProject((p) => ({ ...p, watermark: { ...p.watermark, opacity: Number(e.target.value) } }))}
                        className="mt-1 w-full accent-red-500"
                      />
                    </label>
                    <label className="text-[10px] text-slate-400">
                      Size ({project.watermark.fontSize}px)
                      <input
                        type="range"
                        min={12}
                        max={72}
                        value={project.watermark.fontSize}
                        onChange={(e) => updateProject((p) => ({ ...p, watermark: { ...p.watermark, fontSize: Number(e.target.value) } }))}
                        className="mt-1 w-full accent-red-500"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-200">SRT Captions ({project.captions.length})</p>
                    <button
                      type="button"
                      onClick={() =>
                        updateProject((p) => {
                          const startSec = Math.max(0, Math.min(p.durationSec - 0.5, Math.round(playheadSec * 10) / 10));
                          const endSec = Math.min(p.durationSec, Math.round((startSec + 2) * 10) / 10);
                          return {
                            ...p,
                            captions: [
                              ...p.captions,
                              {
                                id: `cue-${Date.now()}`,
                                startSec,
                                endSec: Math.max(startSec + 0.1, endSec),
                                text: 'New caption cue',
                              },
                            ],
                          };
                        })
                      }
                      className="rounded border border-slate-700 px-2 py-0.5 text-[10px] hover:bg-slate-800 cursor-pointer"
                    >
                      + Cue at playhead
                    </button>
                  </div>
                  {project.captions.map((cue) => (
                    <div key={cue.id} className="space-y-1 rounded border border-slate-800 bg-[#0A0C10] p-2">
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <input
                          type="number"
                          min={0}
                          max={Math.max(0, project.durationSec - 0.1)}
                          step={0.1}
                          value={cue.startSec}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              captions: p.captions.map((c) => {
                                if (c.id !== cue.id) return c;
                                const nextStart = Math.max(0, Math.min(p.durationSec - 0.1, Number(e.target.value) || 0));
                                return { ...c, startSec: nextStart, endSec: Math.max(c.endSec, Math.min(p.durationSec, nextStart + 0.1)) };
                              }),
                            }))
                          }
                          className="w-16 rounded border border-slate-700 bg-[#121721] px-1.5 py-0.5"
                        />
                        <span>→</span>
                        <input
                          type="number"
                          min={0.1}
                          max={project.durationSec}
                          step={0.1}
                          value={cue.endSec}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              captions: p.captions.map((c) => {
                                if (c.id !== cue.id) return c;
                                const nextEnd = Math.max(Math.min(p.durationSec, c.startSec + 0.1), Math.min(p.durationSec, Number(e.target.value) || c.startSec + 0.1));
                                return { ...c, endSec: nextEnd };
                              }),
                            }))
                          }
                          className="w-16 rounded border border-slate-700 bg-[#121721] px-1.5 py-0.5"
                        />
                        <button
                          type="button"
                          onClick={() => updateProject((p) => ({ ...p, captions: p.captions.filter((c) => c.id !== cue.id) }))}
                          className="ml-auto text-slate-500 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={cue.text}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            captions: p.captions.map((c) => (c.id === cue.id ? { ...c, text: e.target.value } : c)),
                          }))
                        }
                        className="w-full rounded border border-slate-700 bg-[#121721] px-2 py-1 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'audio' && (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                <div className="flex items-center justify-between gap-2 xl:col-span-2">
                  <p className="text-[11px] text-slate-400">Upload audio directly to add a timed audio layer, or pick global voice / BGM tracks below.</p>
                  <button
                    type="button"
                    disabled={busyUpload}
                    onClick={() => uploadInputRef.current?.click()}
                    className="flex shrink-0 items-center gap-1 rounded border border-sky-500/60 bg-sky-950/40 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/50 disabled:opacity-50 cursor-pointer"
                  >
                    <Upload className="h-3 w-3" />
                    {busyUpload ? 'Uploading…' : 'Upload Audio'}
                  </button>
                </div>
                <div className="space-y-3 rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <div className="space-y-1.5 rounded border border-slate-800/90 bg-[#0A0C10]/60 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">Primary Voice / Narration</span>
                      <button
                        type="button"
                        onClick={() => updateProject((p) => ({ ...p, audio: { ...p.audio, primaryMuted: !p.audio.primaryMuted } }))}
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] cursor-pointer ${
                          project.audio.primaryMuted
                            ? 'border-amber-500/60 bg-amber-950/40 text-amber-200'
                            : 'border-slate-700 bg-[#141A24] text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {project.audio.primaryMuted ? <VolumeX className="h-2.5 w-2.5" /> : <Volume2 className="h-2.5 w-2.5" />}
                        {project.audio.primaryMuted ? 'Muted' : 'Mute'}
                      </button>
                    </div>
                    <select
                      value={project.audio.primaryTrack ? `${project.audio.primaryTrack.assetId}@${project.audio.primaryTrack.version}` : ''}
                      onChange={(e) => {
                        if (!e.target.value) updateProject((p) => ({ ...p, audio: { ...p.audio, primaryTrack: undefined } }));
                        else {
                          const [assetId, v] = e.target.value.split('@');
                          updateProject((p) => ({ ...p, audio: { ...p.audio, primaryTrack: { assetId, version: Number(v) } } }));
                        }
                      }}
                      className="w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                    >
                      <option value="">None (video-only)</option>
                      {audioAssets.map((a) => (
                        <option key={`${a.assetId}@${a.version}`} value={`${a.assetId}@${a.version}`}>
                          {a.name} (v{a.version})
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-[1fr_4.5rem] items-end gap-2">
                      <label className="text-[10px] text-slate-400">
                        Gain ({Math.round(project.audio.primaryVolume * 100)}%){project.audio.primaryVolume > 1 ? ' · >100% export' : ''}
                        <input
                          type="range"
                          min={0}
                          max={2}
                          step={0.05}
                          value={project.audio.primaryVolume}
                          onChange={(e) => updateProject((p) => ({ ...p, audio: { ...p.audio, primaryVolume: Number(e.target.value) } }))}
                          className="mt-1 w-full accent-emerald-500"
                        />
                      </label>
                      <label className="text-[10px] text-slate-400">
                        Sync (s)
                        <input
                          type="number"
                          min={0}
                          max={project.durationSec}
                          step={0.1}
                          value={project.audio.primaryOffsetSec ?? 0}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              audio: { ...p.audio, primaryOffsetSec: Math.max(0, Math.min(p.durationSec, Number(e.target.value) || 0)) },
                            }))
                          }
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px]"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded border border-slate-800/90 bg-[#0A0C10]/60 p-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">Background Music (BGM)</span>
                      <button
                        type="button"
                        onClick={() => updateProject((p) => ({ ...p, audio: { ...p.audio, bgmMuted: !p.audio.bgmMuted } }))}
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] cursor-pointer ${
                          project.audio.bgmMuted
                            ? 'border-amber-500/60 bg-amber-950/40 text-amber-200'
                            : 'border-slate-700 bg-[#141A24] text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {project.audio.bgmMuted ? <VolumeX className="h-2.5 w-2.5" /> : <Volume2 className="h-2.5 w-2.5" />}
                        {project.audio.bgmMuted ? 'Muted' : 'Mute'}
                      </button>
                    </div>
                    <select
                      value={project.audio.bgmTrack ? `${project.audio.bgmTrack.assetId}@${project.audio.bgmTrack.version}` : ''}
                      onChange={(e) => {
                        if (!e.target.value) updateProject((p) => ({ ...p, audio: { ...p.audio, bgmTrack: undefined } }));
                        else {
                          const [assetId, v] = e.target.value.split('@');
                          updateProject((p) => ({ ...p, audio: { ...p.audio, bgmTrack: { assetId, version: Number(v) } } }));
                        }
                      }}
                      className="w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                    >
                      <option value="">None</option>
                      {audioAssets.map((a) => (
                        <option key={`${a.assetId}@${a.version}`} value={`${a.assetId}@${a.version}`}>
                          {a.name} (v{a.version})
                        </option>
                      ))}
                    </select>
                    <div className="grid grid-cols-[1fr_4.5rem] items-end gap-2">
                      <label className="text-[10px] text-slate-400">
                        Gain ({Math.round(project.audio.bgmVolume * 100)}%){project.audio.bgmVolume > 1 ? ' · >100% export' : ''}
                        <input
                          type="range"
                          min={0}
                          max={2}
                          step={0.05}
                          value={project.audio.bgmVolume}
                          onChange={(e) => updateProject((p) => ({ ...p, audio: { ...p.audio, bgmVolume: Number(e.target.value) } }))}
                          className="mt-1 w-full accent-emerald-500"
                        />
                      </label>
                      <label className="text-[10px] text-slate-400">
                        Sync (s)
                        <input
                          type="number"
                          min={0}
                          max={project.durationSec}
                          step={0.1}
                          value={project.audio.bgmOffsetSec ?? 0}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              audio: { ...p.audio, bgmOffsetSec: Math.max(0, Math.min(p.durationSec, Number(e.target.value) || 0)) },
                            }))
                          }
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px]"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 font-semibold text-slate-200">
                      <input
                        type="checkbox"
                        checked={project.audio.autoDucking.enabled}
                        onChange={(e) =>
                          updateProject((p) => ({
                            ...p,
                            audio: { ...p.audio, autoDucking: { ...p.audio.autoDucking, enabled: e.target.checked } },
                          }))
                        }
                      />
                      Auto-duck BGM under voice
                    </label>
                    <InfoTooltip
                      label="BGM Auto-Ducking"
                      description="Uses FFmpeg sidechaincompress during MP4 export to automatically lower background music whenever the primary narration track crosses the threshold. Live browser preview caps individual track volume at 100%."
                    />
                  </div>
                  <label className="block text-[10px] text-slate-400">
                    Threshold ({project.audio.autoDucking.threshold.toFixed(3)})
                    <input
                      type="range"
                      min={0.005}
                      max={0.25}
                      step={0.005}
                      value={project.audio.autoDucking.threshold}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          audio: { ...p.audio, autoDucking: { ...p.audio.autoDucking, threshold: Number(e.target.value) } },
                        }))
                      }
                      className="w-full accent-red-500"
                    />
                  </label>
                  <label className="block text-[10px] text-slate-400">
                    Ratio ({project.audio.autoDucking.ratio}:1)
                    <input
                      type="range"
                      min={2}
                      max={16}
                      value={project.audio.autoDucking.ratio}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          audio: { ...p.audio, autoDucking: { ...p.audio.autoDucking, ratio: Number(e.target.value) } },
                        }))
                      }
                      className="w-full accent-red-500"
                    />
                  </label>
                  <label className="block text-[10px] text-slate-400">
                    Release ({project.audio.autoDucking.releaseMs} ms)
                    <input
                      type="range"
                      min={80}
                      max={1200}
                      step={20}
                      value={project.audio.autoDucking.releaseMs}
                      onChange={(e) =>
                        updateProject((p) => ({
                          ...p,
                          audio: { ...p.audio, autoDucking: { ...p.audio.autoDucking, releaseMs: Number(e.target.value) } },
                        }))
                      }
                      className="w-full accent-red-500"
                    />
                  </label>
                  <p className="text-[10px] text-slate-500">
                    Sync offsets delay track playback with FFmpeg <code className="text-slate-400">adelay</code> and apply in live preview.
                  </p>
                </div>
              </div>
            )}

            {tab === 'render' && (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                <div className="rounded-lg border border-slate-800 bg-[#121721] p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-200">Scene Output</p>
                    <button
                      type="button"
                      onClick={() => void generateFiltergraphPreview()}
                      className="flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] hover:bg-slate-800 cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Refresh
                    </button>
                  </div>
                  <ModelLicenseNotice
                    compact
                    models={[
                      { name: 'FFmpeg / libx264', role: 'Compositing engine' },
                      ...project.layers
                        .filter((l) => l.assetRef?.name)
                        .slice(0, 3)
                        .map((l) => ({ name: l.assetRef!.name!, role: `Layer (${l.kind})` })),
                    ]}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <label className="text-[10px] text-slate-400">
                      Duration (sec)
                      <input
                        type="number"
                        min={1}
                        max={300}
                        step={0.5}
                        value={project.durationSec}
                        onChange={(e) => setProjectDuration(Number(e.target.value))}
                        className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                      />
                    </label>
                    <label className="text-[10px] text-slate-400">
                      FPS
                      <select
                        value={project.fps}
                        onChange={(e) => updateProject((p) => ({ ...p, fps: Number(e.target.value) }))}
                        className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                      >
                        {[24, 30, 60].map((f) => <option key={f} value={f}>{f} fps</option>)}
                      </select>
                    </label>
                    <label className="text-[10px] text-slate-400">
                      Background
                      <input
                        type="color"
                        value={project.backgroundColor}
                        onChange={(e) => updateProject((p) => ({ ...p, backgroundColor: e.target.value }))}
                        className="mt-0.5 block h-[26px] w-full cursor-pointer rounded border border-slate-700 bg-[#0A0C10]"
                      />
                    </label>
                  </div>
                  {caps && caps.notes.length > 0 && (
                    <ul className="space-y-0.5 text-[10px] text-amber-300">
                      {caps.notes.map((n, i) => <li key={i}>• {n}</li>)}
                    </ul>
                  )}
                  <details className="text-[10px] text-slate-400">
                    <summary className="cursor-pointer font-medium text-slate-300">Generated FFmpeg filtergraph</summary>
                    <pre className="mt-1.5 max-h-36 overflow-auto rounded border border-slate-800 bg-[#080A0E] p-2 font-mono text-[9px] text-emerald-200 whitespace-pre-wrap break-all">
                      {filtergraphPreview || 'No preview yet.'}
                    </pre>
                  </details>
                  {srtPreview && (
                    <details className="text-[10px] text-slate-400">
                      <summary className="cursor-pointer font-medium text-slate-300">Generated SRT cues</summary>
                      <pre className="mt-1.5 max-h-28 overflow-auto rounded border border-slate-800 bg-[#080A0E] p-2 font-mono text-[9px] text-sky-200">
                        {srtPreview}
                      </pre>
                    </details>
                  )}
                </div>

                <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <p className="font-semibold text-slate-200">Recent Renders ({jobs.length})</p>
                  {jobs.length === 0 ? (
                    <p className="text-[11px] text-slate-500">No MP4 renders yet. Click <strong>Render MP4</strong> above to run headless FFmpeg.</p>
                  ) : (
                    jobs.map((job) => (
                      <div key={job.id} className="space-y-1 rounded border border-slate-800 bg-[#0A0C10] p-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium">{job.projectName}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            {job.status === 'running' && (
                              <button
                                type="button"
                                onClick={() => void cancelRenderJob(job.id)}
                                disabled={cancellingJobId === job.id}
                                className="rounded border border-amber-500/60 bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-900/40 disabled:opacity-50 cursor-pointer"
                              >
                                {cancellingJobId === job.id ? 'Cancelling…' : 'Cancel'}
                              </button>
                            )}
                            <span className={job.status === 'completed' ? 'text-emerald-300' : job.status === 'failed' ? 'text-red-300' : job.status === 'cancelled' ? 'text-amber-300' : 'text-sky-300'}>
                              {job.status}
                            </span>
                          </div>
                        </div>
                        {job.status === 'completed' && (
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>{Math.round((job.outputSizeBytes ?? 0) / 1024)} KB · {job.durationMs} ms · {job.encoderUsed}</span>
                            <a
                              href={`/api/stream-inject/renders/${encodeURIComponent(job.id)}/download`}
                              download={job.outputFileName}
                              className="inline-flex items-center gap-1 text-sky-300 underline"
                            >
                              <Download className="h-3 w-3" />
                              MP4
                            </a>
                          </div>
                        )}
                        {job.registeredAsset && (
                          <p className="text-[9px] text-slate-500">Registered asset: {job.registeredAsset.assetId.slice(0, 8)} v{job.registeredAsset.version}</p>
                        )}
                        {job.error && <p className="text-[10px] text-red-300">{job.error}</p>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {tab === 'pipeline' && <MasterPipelinePanel currentScene={project} />}
          </div>
        </aside>
      </div>
    </div>
  );
}

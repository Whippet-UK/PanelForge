import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  Film,
  Layers,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import type { CreativeAssetPublicRecord } from '../../types/creativeAssets';
import type {
  StreamInjectCapabilities,
  StreamInjectEvent,
  StreamInjectLayer,
  StreamInjectMediaMetadata,
  StreamInjectMotionPreset,
  StreamInjectProject,
  StreamInjectRenderJob,
  StreamInjectUploadLayerDefaults,
  StreamInjectWatermarkCorner,
} from '../../types/streamInject';
import { emitJobProgress } from '../../utils/globalShell';
import { InfoTooltip } from '../help/InfoTooltip';

type InspectorTab = 'layers' | 'captions' | 'audio' | 'render';

const MOTION_PRESETS: Array<{ id: StreamInjectMotionPreset; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'spring', label: 'Spring' },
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
}: {
  src: string;
  targetTime: number;
  playing: boolean;
  hasAudio: boolean;
  audioGain: number;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.muted = !hasAudio || audioGain <= 0.001;
    el.volume = Math.max(0, Math.min(1, audioGain));
  }, [hasAudio, audioGain]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Number.isFinite(targetTime) && Math.abs(el.currentTime - targetTime) > 0.3) {
      try {
        el.currentTime = Math.max(0, targetTime);
      } catch {
        // Ignore seek errors before metadata loads.
      }
    }
    if (playing) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [playing, targetTime]);

  return (
    <video
      ref={ref}
      src={src}
      playsInline
      preload="metadata"
      className="h-full w-full object-cover pointer-events-none"
    />
  );
}

function TimedAudioPreview({
  src,
  targetTime,
  playing,
  audioGain,
}: {
  src: string;
  targetTime: number;
  playing: boolean;
  audioGain: number;
}) {
  const ref = useRef<HTMLAudioElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.volume = Math.max(0, Math.min(1, audioGain));
  }, [audioGain]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (Number.isFinite(targetTime) && Math.abs(el.currentTime - targetTime) > 0.35) {
      try {
        el.currentTime = Math.max(0, targetTime);
      } catch {
        // Ignore seek errors before metadata loads.
      }
    }
    if (playing && audioGain > 0.001) {
      void el.play().catch(() => undefined);
    } else {
      el.pause();
    }
  }, [playing, targetTime, audioGain]);

  return <audio ref={ref} src={src} preload="metadata" className="hidden" />;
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
  const [tab, setTab] = useState<InspectorTab>('layers');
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
  const [notice, setNotice] = useState<string | null>(null);
  const [feedOpen, setFeedOpen] = useState(true);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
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

  if (!project) {
    return (
      <div className="flex h-full items-center justify-center bg-[#0A0C10] text-xs text-slate-400">
        Loading StreamInject Studio…
      </div>
    );
  }

  const isPortrait = project.aspect === '9:16';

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

            {projects.length > 1 && (
              <select
                value={project.id}
                onChange={(e) => {
                  const found = projects.find((p) => p.id === e.target.value);
                  if (found) {
                    setProject(found);
                    setSelectedLayerId(found.layers[0]?.id ?? null);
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
          <div className="flex min-h-[420px] flex-1 flex-col items-center justify-center overflow-auto p-4 lg:min-h-0">
            <div
              ref={canvasRef}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerLeave={handleCanvasPointerUp}
              style={{
                backgroundColor: project.backgroundColor,
                aspectRatio: isPortrait ? '9 / 16' : '16 / 9',
                height: isPortrait ? 'min(100%, 460px)' : undefined,
                width: isPortrait ? undefined : 'min(100%, 780px)',
              }}
              className="relative overflow-hidden rounded-lg border border-slate-700 shadow-2xl select-none"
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
                        opacity: layer.opacity,
                        zIndex: layer.zIndex,
                        transform: `translate(-50%, -50%) translate(${motion.dx}px, ${motion.dy}px) scale(${motion.scale})`,
                      }}
                      className={`absolute flex cursor-move items-center justify-center overflow-hidden ${
                        layer.kind === 'profile-circle' ? 'rounded-full' : 'rounded-md'
                      } ${selected ? 'ring-2 ring-amber-400' : ''}`}
                    >
                      {layer.kind === 'text' ? (
                        <span
                          style={{
                            color: layer.color,
                            fontSize: `${Math.max(10, Math.round((layer.fontSize ?? 48) * (isPortrait ? 0.25 : 0.4)))}px`,
                          }}
                          className="text-center font-bold leading-tight drop-shadow"
                        >
                          {layer.text || layer.label}
                        </span>
                      ) : mediaUrl && layer.kind === 'video' ? (
                        <TimedVideoPreview
                          src={mediaUrl}
                          targetTime={win.inPointSec + Math.max(0, playheadSec - win.startSec)}
                          playing={playing}
                          hasAudio={Boolean(layer.hasAudio)}
                          audioGain={win.audioGain}
                        />
                      ) : mediaUrl ? (
                        <img src={mediaUrl} alt={layer.label} className="h-full w-full object-cover pointer-events-none" />
                      ) : (
                        <div
                          style={{
                            backgroundColor: layer.backgroundColor ?? '#111827',
                            border: pulseBorder,
                          }}
                          className={`flex h-full w-full flex-col items-center justify-center p-2 text-center ${
                            layer.kind === 'profile-circle' ? 'rounded-full' : 'rounded-md'
                          }`}
                        >
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-200">
                            {layer.label}
                          </span>
                          {layer.chromaKey?.enabled && (
                            <span className="mt-0.5 text-[9px] text-emerald-300">Chroma Key</span>
                          )}
                          {layer.motion.preset !== 'none' && (
                            <span className="mt-0.5 text-[9px] text-sky-300">{layer.motion.preset}</span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

              {/* Watermark */}
              {project.watermark.enabled && project.watermark.text.trim() && (
                <div
                  style={{ opacity: project.watermark.opacity }}
                  className={`pointer-events-none absolute z-40 rounded bg-black/45 px-2 py-0.5 text-[11px] font-medium text-white ${
                    project.watermark.corner === 'top-left'
                      ? 'left-3 top-3'
                      : project.watermark.corner === 'top-right'
                      ? 'right-3 top-3'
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
                    />
                  );
                })}
            </div>

            {/* Playback Controls */}
            <div className="mt-3 flex w-full max-w-[780px] items-center gap-3 rounded-lg border border-slate-800 bg-[#0F131A] px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => setPlaying((p) => !p)}
                className="rounded border border-slate-700 bg-[#141A24] p-1.5 text-slate-200 hover:bg-slate-800 cursor-pointer"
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
                className="flex-1 accent-red-500"
              />
              <span className="w-20 text-right tabular-nums text-[11px] text-slate-300">
                {playheadSec.toFixed(1)}s / {project.durationSec}s
              </span>
            </div>

            {/* Compact Timed Layer Timeline */}
            <div className="mt-2 w-full max-w-[780px] rounded-lg border border-slate-800 bg-[#0F131A] px-3 py-2 text-[10px]">
              <div className="mb-1.5 flex items-center justify-between text-slate-400">
                <span className="font-semibold uppercase tracking-wide">Timeline (Active Windows)</span>
                <span className="tabular-nums">0s → {project.durationSec}s</span>
              </div>
              <div className="relative space-y-1">
                {project.layers.map((layer) => {
                  const win = getLayerBounds(layer, project.durationSec);
                  const leftPct = (win.startSec / Math.max(1, project.durationSec)) * 100;
                  const widthPct = Math.max(2, ((win.endSec - win.startSec) / Math.max(1, project.durationSec)) * 100);
                  const activeNow = layer.visible && playheadSec >= win.startSec && playheadSec <= win.endSec;
                  const barColor =
                    layer.kind === 'audio'
                      ? 'bg-emerald-500/70'
                      : layer.kind === 'video'
                      ? 'bg-sky-500/70'
                      : layer.kind === 'image'
                      ? 'bg-violet-500/70'
                      : layer.kind === 'text'
                      ? 'bg-amber-500/70'
                      : 'bg-slate-500/70';
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      onClick={() => setSelectedLayerId(layer.id)}
                      className={`relative flex h-5 w-full items-center rounded bg-[#090C11] text-left cursor-pointer ${
                        selectedLayerId === layer.id ? 'ring-1 ring-red-500/70' : ''
                      } ${!layer.visible ? 'opacity-40' : ''}`}
                      title={`${layer.label}: ${win.startSec.toFixed(2)}s – ${win.endSec.toFixed(2)}s`}
                    >
                      <div
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        className={`absolute top-0.5 bottom-0.5 rounded px-1.5 flex items-center overflow-hidden ${barColor} ${
                          activeNow ? 'ring-1 ring-white/60' : ''
                        }`}
                      >
                        <span className="truncate text-[9px] font-medium text-white drop-shadow">
                          {layer.label} ({win.startSec.toFixed(1)}–{win.endSec.toFixed(1)}s)
                        </span>
                      </div>
                    </button>
                  );
                })}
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
        <aside className="flex w-full shrink-0 flex-col border-t border-slate-800 bg-[#0E1219] lg:w-[min(42vw,40rem)] lg:border-l lg:border-t-0">
          <div className="grid grid-cols-4 border-b border-slate-800 bg-[#121721] text-[11px]">
            {(
              [
                { id: 'layers', label: 'Layers', icon: Layers },
                { id: 'captions', label: 'Brand', icon: Subtitles },
                { id: 'audio', label: 'Audio', icon: Volume2 },
                { id: 'render', label: 'Render', icon: Sparkles },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`flex flex-col items-center gap-0.5 py-2 font-medium cursor-pointer ${
                    tab === t.id ? 'border-b-2 border-red-500 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 p-3.5 text-xs">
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
            {tab === 'layers' && (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                <div className="flex flex-wrap items-center gap-1.5 xl:col-span-2">
                  <button
                    type="button"
                    disabled={busyUpload}
                    onClick={() => uploadInputRef.current?.click()}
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
                  {project.layers.map((layer) => {
                    const win = getLayerBounds(layer, project.durationSec);
                    return (
                    <div
                      key={layer.id}
                      onClick={() => setSelectedLayerId(layer.id)}
                      className={`flex items-center justify-between rounded border px-2.5 py-1.5 cursor-pointer ${
                        layer.id === selectedLayerId ? 'border-red-500/60 bg-red-950/20' : 'border-slate-800 bg-[#121721]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{layer.label}</p>
                        <p className="text-[10px] text-slate-500">
                          {layer.track} · {layer.kind} · {win.startSec.toFixed(1)}–{win.endSec.toFixed(1)}s
                          {layer.kind !== 'audio' && layer.motion.preset !== 'none' ? ` · ${layer.motion.preset}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateLayer(layer.id, { visible: !layer.visible });
                          }}
                          className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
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
                          className="p-1 text-slate-500 hover:text-red-300 cursor-pointer"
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
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-300">Selected: {selectedLayer.label}</p>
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

                    {/* Timing & Audio Controls */}
                    <div className="space-y-2 rounded border border-slate-800/90 bg-[#0A0C10]/60 p-2">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="font-semibold uppercase tracking-wide text-slate-300">Timing</span>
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
                      {(selectedLayer.kind === 'video' || selectedLayer.kind === 'audio') && (
                        <>
                          <label className="block text-[10px] text-slate-400">
                            Source in-point (s)
                            <input
                              type="number"
                              min={0}
                              max={selectedLayer.sourceDurationSec ? Math.max(0, selectedLayer.sourceDurationSec - 0.05) : 3600}
                              step={0.1}
                              value={getLayerBounds(selectedLayer, project.durationSec).inPointSec}
                              onChange={(e) => {
                                const maxIn = selectedLayer.sourceDurationSec ? Math.max(0, selectedLayer.sourceDurationSec - 0.05) : 3600;
                                const nextIn = Math.max(0, Math.min(maxIn, Number(e.target.value) || 0));
                                updateLayer(selectedLayer.id, { inPointSec: Math.round(nextIn * 1000) / 1000 });
                              }}
                              className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                            />
                          </label>
                          <label className="block text-[10px] text-slate-400">
                            Layer audio gain ({Math.round(getLayerBounds(selectedLayer, project.durationSec).audioGain * 100)}%)
                            <input
                              type="range"
                              min={0}
                              max={2}
                              step={0.05}
                              value={getLayerBounds(selectedLayer, project.durationSec).audioGain}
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
                      )}
                    </div>

                    {selectedLayer.kind !== 'audio' && (
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-[10px] text-slate-400">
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
                      </div>
                    )}

                    {selectedLayer.chromaKey && (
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
                        Enable chroma-key removal ({selectedLayer.chromaKey.colorHex})
                      </label>
                    )}
                    {selectedLayer.pulseRing && (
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
                        Enable pulsing profile ring
                      </label>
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
                </div>

                <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-slate-200">SRT Captions ({project.captions.length})</p>
                    <button
                      type="button"
                      onClick={() =>
                        updateProject((p) => ({
                          ...p,
                          captions: [
                            ...p.captions,
                            {
                              id: `cue-${Date.now()}`,
                              startSec: Math.min(p.durationSec - 1, p.captions.length * 2),
                              endSec: Math.min(p.durationSec, p.captions.length * 2 + 2),
                              text: 'New caption cue',
                            },
                          ],
                        }))
                      }
                      className="rounded border border-slate-700 px-2 py-0.5 text-[10px] hover:bg-slate-800 cursor-pointer"
                    >
                      + Cue
                    </button>
                  </div>
                  {project.captions.map((cue) => (
                    <div key={cue.id} className="space-y-1 rounded border border-slate-800 bg-[#0A0C10] p-2">
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <input
                          type="number"
                          min={0}
                          max={project.durationSec}
                          step={0.5}
                          value={cue.startSec}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              captions: p.captions.map((c) => (c.id === cue.id ? { ...c, startSec: Number(e.target.value) } : c)),
                            }))
                          }
                          className="w-16 rounded border border-slate-700 bg-[#121721] px-1.5 py-0.5"
                        />
                        <span>→</span>
                        <input
                          type="number"
                          min={0.1}
                          max={project.durationSec}
                          step={0.5}
                          value={cue.endSec}
                          onChange={(e) =>
                            updateProject((p) => ({
                              ...p,
                              captions: p.captions.map((c) => (c.id === cue.id ? { ...c, endSec: Number(e.target.value) } : c)),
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
                <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
                  <label className="block text-[10px] text-slate-400">
                    Primary voice / narration track
                    <select
                      value={project.audio.primaryTrack ? `${project.audio.primaryTrack.assetId}@${project.audio.primaryTrack.version}` : ''}
                      onChange={(e) => {
                        if (!e.target.value) updateProject((p) => ({ ...p, audio: { ...p.audio, primaryTrack: undefined } }));
                        else {
                          const [assetId, v] = e.target.value.split('@');
                          updateProject((p) => ({ ...p, audio: { ...p.audio, primaryTrack: { assetId, version: Number(v) } } }));
                        }
                      }}
                      className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                    >
                      <option value="">None (video-only)</option>
                      {audioAssets.map((a) => (
                        <option key={`${a.assetId}@${a.version}`} value={`${a.assetId}@${a.version}`}>
                          {a.name} (v{a.version})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-[10px] text-slate-400">
                    Background music (BGM) track
                    <select
                      value={project.audio.bgmTrack ? `${project.audio.bgmTrack.assetId}@${project.audio.bgmTrack.version}` : ''}
                      onChange={(e) => {
                        if (!e.target.value) updateProject((p) => ({ ...p, audio: { ...p.audio, bgmTrack: undefined } }));
                        else {
                          const [assetId, v] = e.target.value.split('@');
                          updateProject((p) => ({ ...p, audio: { ...p.audio, bgmTrack: { assetId, version: Number(v) } } }));
                        }
                      }}
                      className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-xs"
                    >
                      <option value="">None</option>
                      {audioAssets.map((a) => (
                        <option key={`${a.assetId}@${a.version}`} value={`${a.assetId}@${a.version}`}>
                          {a.name} (v{a.version})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-800 bg-[#121721] p-3">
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
                    Auto-duck BGM under voice (sidechaincompress)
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
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] text-slate-400">
                      Duration (sec)
                      <input
                        type="number"
                        min={1}
                        max={120}
                        value={project.durationSec}
                        onChange={(e) => updateProject((p) => ({ ...p, durationSec: Math.max(1, Math.min(120, Number(e.target.value) || 6)) }))}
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
          </div>
        </aside>
      </div>
    </div>
  );
}

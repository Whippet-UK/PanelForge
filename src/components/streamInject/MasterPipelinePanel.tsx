import { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Download,
  Film,
  FolderOpen,
  Layers,
  Music,
  Play,
  Plus,
  RefreshCw,
  Subtitles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { StreamInjectProject } from '../../types/streamInject';
import type {
  MasterAssemblyJob,
  MasterAudioTrack,
  MasterOverlay,
  MasterOverlayAnchor,
  MasterPlaybackMode,
  MasterProject,
  MasterSegment,
  MasterSubtitle,
  MasterTransitionType,
  ProbedMasterMedia,
  ShowPackageTemplate,
} from '../../types/streamInjectMaster';

const TRANSITION_OPTIONS: Array<{ id: MasterTransitionType; label: string }> = [
  { id: 'cut', label: 'Hard Cut' },
  { id: 'crossfade', label: 'Crossfade' },
  { id: 'dip_to_black', label: 'Dip to Black' },
  { id: 'dip_to_white', label: 'Dip to White' },
  { id: 'wipe_left', label: 'Wipe Left' },
  { id: 'wipe_right', label: 'Wipe Right' },
];

const PLAYBACK_MODE_OPTIONS: Array<{ id: MasterPlaybackMode; label: string }> = [
  { id: 'once', label: 'Play Once' },
  { id: 'loop', label: 'Loop' },
  { id: 'freeze_last', label: 'Freeze Last Frame' },
];

const ANCHOR_OPTIONS: Array<{ id: MasterOverlayAnchor; label: string }> = [
  { id: 'segment_start', label: 'Segment Start' },
  { id: 'segment_end', label: 'Segment End' },
];

interface DirListingEntry {
  name: string;
  path: string;
  family?: string;
  ext?: string;
}

export interface MasterPipelinePanelProps {
  currentScene: StreamInjectProject;
}

function makeEmptyProject(): MasterProject {
  return {
    schemaVersion: 1,
    id: 'master-default',
    name: 'Show Package',
    projectSettings: {
      width: 1920,
      height: 1080,
      fps: 30,
      loudnessTargetLufs: -14,
    },
    segments: [],
    overlays: [],
    subtitles: [],
    audioTracks: [],
    updatedAt: new Date().toISOString(),
  };
}

function estimateSegmentDur(seg: MasterSegment): number | null {
  if (seg.type === 'procedural') return seg.proceduralConfig?.durationSec ?? 4;
  const start = seg.videoConfig?.trimStartSec ?? 0;
  const end = seg.videoConfig?.trimEndSec ?? seg.videoConfig?.sourceDurationSec;
  if (end !== undefined && end > start) return end - start;
  return null;
}

export function MasterPipelinePanel({ currentScene }: MasterPipelinePanelProps) {
  const [master, setMaster] = useState<MasterProject>(makeEmptyProject);
  const [jobs, setJobs] = useState<MasterAssemblyJob[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [assembling, setAssembling] = useState(false);
  const [probeCache, setProbeCache] = useState<Record<string, ProbedMasterMedia>>({});
  const [previewPath, setPreviewPath] = useState<string | null>(null);

  // Collapsible sections (default collapsed to match Studio rhythm)
  const [openSec, setOpenSec] = useState({
    settings: false,
    segments: true,
    overlays: false,
    audioSubs: false,
    templates: false,
    jobs: false,
  });

  // Headless-safe directory browser modal state
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserTarget, setBrowserTarget] = useState<'segment' | 'overlay' | 'audio' | 'subtitle'>('segment');
  const [browserDir, setBrowserDir] = useState('');
  const [browserDirs, setBrowserDirs] = useState<DirListingEntry[]>([]);
  const [browserFiles, setBrowserFiles] = useState<DirListingEntry[]>([]);

  const [templateJson, setTemplateJson] = useState('');

  const toggleSec = (k: keyof typeof openSec) => {
    setOpenSec((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const refreshData = useCallback(async () => {
    try {
      const [projRes, jobsRes] = await Promise.all([
        fetch('/api/master-project/default', { cache: 'no-store' }),
        fetch('/api/master-project/assemblies', { cache: 'no-store' }),
      ]);
      if (projRes.ok) {
        const d = (await projRes.json()) as { project?: MasterProject };
        if (d.project) setMaster(d.project);
      }
      if (jobsRes.ok) {
        const d = (await jobsRes.json()) as { jobs?: MasterAssemblyJob[] };
        if (Array.isArray(d.jobs)) setJobs(d.jobs);
      }
    } catch {
      // Ignore transient poll errors.
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const probeAndCache = useCallback(async (filePath: string): Promise<ProbedMasterMedia | null> => {
    if (!filePath.trim()) return null;
    try {
      const res = await fetch('/api/media/probe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: filePath }),
      });
      if (!res.ok) return null;
      const d = (await res.json()) as { media?: ProbedMasterMedia };
      if (d.media) {
        setProbeCache((prev) => ({ ...prev, [d.media!.path]: d.media! }));
        return d.media;
      }
    } catch {
      // Ignore probe error.
    }
    return null;
  }, []);

  const addPickedPath = useCallback(
    async (filePath: string, target: 'segment' | 'overlay' | 'audio' | 'subtitle', probed?: ProbedMasterMedia | null) => {
      const info = probed ?? (await probeAndCache(filePath));
      const baseName = filePath.replace(/\\/g, '/').split('/').pop() || 'Media';
      const idSuffix = Date.now().toString(36).slice(-5);

      if (target === 'segment') {
        const seg: MasterSegment = {
          id: `vid-${idSuffix}`,
          label: baseName.slice(0, 60),
          type: 'video_file',
          transitionOut: { type: 'cut', durationSec: 0 },
          videoConfig: {
            path: filePath,
            trimStartSec: 0,
            ...(info?.durationSec ? { sourceDurationSec: info.durationSec, trimEndSec: info.durationSec } : {}),
            volume: 1,
          },
        };
        setMaster((prev) => ({ ...prev, segments: [...prev.segments, seg] }));
        setOpenSec((prev) => ({ ...prev, segments: true }));
      } else if (target === 'overlay') {
        const ov: MasterOverlay = {
          id: `ov-${idSuffix}`,
          label: baseName.slice(0, 60),
          targetSegmentId: 'global',
          anchorTo: 'segment_start',
          offsetSec: 0,
          path: filePath,
          x: 0.5,
          y: 0.5,
          width: 0.32,
          height: 0.32,
          opacity: 1,
          volume: 0,
          fadeInSec: 0.25,
          fadeOutSec: 0.25,
          playbackMode: 'once',
          despill: { enabled: false, keyColorHex: '#00FF00', similarity: 0.25, blend: 0.08, despillStrength: 0.5 },
        };
        setMaster((prev) => ({ ...prev, overlays: [...prev.overlays, ov] }));
        setOpenSec((prev) => ({ ...prev, overlays: true }));
      } else if (target === 'audio') {
        const trk: MasterAudioTrack = {
          id: `aud-${idSuffix}`,
          label: baseName.slice(0, 60),
          targetSegmentId: 'global',
          path: filePath,
          startSec: 0,
          volume: 0.45,
          fadeInSec: 0.5,
          fadeOutSec: 1.0,
          autoDuck: true,
        };
        setMaster((prev) => ({ ...prev, audioTracks: [...prev.audioTracks, trk] }));
        setOpenSec((prev) => ({ ...prev, audioSubs: true }));
      } else {
        const sub: MasterSubtitle = {
          id: `sub-${idSuffix}`,
          targetSegmentId: 'global',
          path: filePath,
          enabled: true,
        };
        setMaster((prev) => ({ ...prev, subtitles: [...prev.subtitles, sub] }));
        setOpenSec((prev) => ({ ...prev, audioSubs: true }));
      }
      setStatusMsg(`Linked ${baseName} (zero-copy reference).`);
      setErrorMsg(null);
    },
    [probeAndCache],
  );

  const loadDirectory = useCallback(async (dirPath?: string) => {
    try {
      const res = await fetch('/api/system/list-dir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dirPath ? { dir: dirPath } : {}),
      });
      const d = (await res.json()) as {
        dir?: string;
        dirs?: DirListingEntry[];
        files?: DirListingEntry[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(d.error || 'Unable to browse directory.');
        return;
      }
      setBrowserDir(d.dir || '');
      setBrowserDirs(d.dirs || []);
      setBrowserFiles(d.files || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to browse directory.');
    }
  }, []);

  const openZeroCopyPicker = useCallback(
    async (target: 'segment' | 'overlay' | 'audio' | 'subtitle', multiple = false) => {
      setErrorMsg(null);
      const family = target === 'segment' ? 'video' : target === 'audio' ? 'audio' : target === 'subtitle' ? 'subtitle' : 'media';
      try {
        const res = await fetch('/api/system/pick-file', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ multiple, family }),
        });
        if (res.ok) {
          const d = (await res.json()) as { paths?: string[]; files?: ProbedMasterMedia[] };
          const files = d.files ?? [];
          for (const info of files) {
            setProbeCache((prev) => ({ ...prev, [info.path]: info }));
            await addPickedPath(info.path, target, info);
          }
          if (files.length === 0 && d.paths?.length) {
            for (const p of d.paths) await addPickedPath(p, target);
          }
          return;
        }
      } catch {
        // Fall through to in-app directory browser.
      }
      setBrowserTarget(target);
      setBrowserOpen(true);
      await loadDirectory(browserDir || undefined);
    },
    [addPickedPath, browserDir, loadDirectory],
  );

  const addCurrentSceneAsSegment = () => {
    const idSuffix = Date.now().toString(36).slice(-5);
    const seg: MasterSegment = {
      id: `proc-${idSuffix}`,
      label: `${currentScene.name} (${currentScene.durationSec}s)`,
      type: 'procedural',
      transitionOut: { type: 'crossfade', durationSec: 0.5 },
      proceduralConfig: { ...currentScene },
    };
    setMaster((prev) => ({ ...prev, segments: [...prev.segments, seg] }));
    setOpenSec((prev) => ({ ...prev, segments: true }));
    setStatusMsg(`Added procedural scene "${currentScene.name}" to pipeline.`);
  };

  const moveSegment = (index: number, delta: -1 | 1) => {
    setMaster((prev) => {
      const next = [...prev.segments];
      const swap = index + delta;
      if (swap < 0 || swap >= next.length) return prev;
      [next[index], next[swap]] = [next[swap], next[index]];
      return { ...prev, segments: next };
    });
  };

  const handleExtractTemplate = async () => {
    setErrorMsg(null);
    const res = await fetch('/api/master-project/template/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(master),
    });
    const d = (await res.json()) as { template?: ShowPackageTemplate; error?: string };
    if (!res.ok || !d.template) {
      setErrorMsg(d.error || 'Could not extract Show Package template.');
      return;
    }
    setTemplateJson(JSON.stringify(d.template, null, 2));
    setOpenSec((prev) => ({ ...prev, templates: true }));
    setStatusMsg(`Extracted template with ${d.template.videoSlots.length} video slot(s).`);
  };

  const handleLoadProjectJson = async () => {
    setErrorMsg(null);
    try {
      const parsed = JSON.parse(templateJson) as unknown;
      const res = await fetch('/api/project/load', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const d = (await res.json()) as { project?: MasterProject; error?: string };
      if (!res.ok || !d.project) {
        setErrorMsg(d.error || 'Failed to load MasterProject JSON.');
        return;
      }
      setMaster(d.project);
      setStatusMsg(`Loaded MasterProject "${d.project.name}".`);
    } catch {
      setErrorMsg('Invalid JSON payload.');
    }
  };

  const handleAssemble = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (master.segments.length === 0) {
      setErrorMsg('Add at least one procedural or video segment before assembling.');
      return;
    }
    setAssembling(true);
    setOpenSec((prev) => ({ ...prev, jobs: true }));
    try {
      const res = await fetch('/api/master-project/assemble', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(master),
      });
      const d = (await res.json()) as { job?: MasterAssemblyJob; error?: string };
      if (d.job) {
        setJobs((prev) => [d.job!, ...prev.filter((j) => j.id !== d.job!.id)]);
      }
      if (!res.ok) {
        setErrorMsg(d.error || d.job?.error || 'Master assembly failed.');
      } else {
        setStatusMsg(`Assembly completed: ${d.job?.outputFileName ?? 'MP4 ready'}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run master assembly.');
    } finally {
      setAssembling(false);
    }
  };

  const handleCancelAssembly = async (jobId: string) => {
    await fetch(`/api/master-project/assemblies/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
    await refreshData();
  };

  const renderSectionHeader = (
    key: keyof typeof openSec,
    title: string,
    subtitle: string,
    badge?: string,
  ) => (
    <div
      role="button"
      tabIndex={0}
      onClick={() => toggleSec(key)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggleSec(key);
        }
      }}
      aria-expanded={openSec[key]}
      className={`flex cursor-pointer items-center justify-between gap-2 ${openSec[key] ? 'mb-2.5' : ''}`}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        {openSec[key] ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
        )}
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-200">{title}</p>
          <p className="text-[10px] text-slate-400 truncate">{subtitle}</p>
        </div>
      </div>
      {badge && (
        <span className="shrink-0 rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[9px] text-violet-200">
          {badge}
        </span>
      )}
    </div>
  );

  const segmentIdOptions = [
    { id: 'global', label: 'Global Timeline' },
    ...master.segments.map((s, idx) => ({ id: s.id, label: `#${idx + 1} ${s.label}` })),
  ];

  return (
    <div className="space-y-3 text-xs">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#121721] p-2.5">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-cyan-300">Master Pipeline Stitcher</p>
          <p className="text-[10px] text-slate-400">
            Zero-copy multi-clip assembly with HTTP 206 previews, xfade transitions, anchored overlays & LUFS loudness norm.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void refreshData()}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[10px] text-slate-200 hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Sync
          </button>
          <button
            type="button"
            disabled={assembling}
            onClick={() => void handleAssemble()}
            className="inline-flex items-center gap-1.5 rounded bg-violet-600 px-3 py-1 text-[11px] font-semibold text-white hover:bg-violet-500 disabled:opacity-50 cursor-pointer"
          >
            <Wand2 className="h-3.5 w-3.5" />
            {assembling ? 'Assembling…' : 'Assemble MP4'}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1.5 text-[10px] text-emerald-200">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded border border-red-500/40 bg-red-950/30 px-2.5 py-1.5 text-[10px] text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Zero-Copy HTTP 206 Video Preview */}
      {previewPath && (
        <div className="rounded-lg border border-cyan-500/40 bg-[#080B10] p-2">
          <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px]">
            <span className="truncate font-mono text-cyan-300">
              HTTP 206 Stream: {previewPath.replace(/\\/g, '/').split('/').pop()}
            </span>
            <button
              type="button"
              onClick={() => setPreviewPath(null)}
              className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
          <video
            key={previewPath}
            src={`/api/media/stream?path=${encodeURIComponent(previewPath)}`}
            controls
            className="max-h-48 w-full rounded bg-black"
          />
          {probeCache[previewPath] && !probeCache[previewPath].browserCompatible && (
            <p className="mt-1 text-[10px] text-amber-300">
              ⚠ {probeCache[previewPath].compatibilityNote || 'Format may require a proxy for smooth browser playback.'}
            </p>
          )}
        </div>
      )}

      {/* Local Directory Browser Fallback (for headless / web environments) */}
      {browserOpen && (
        <div className="rounded-lg border border-sky-500/40 bg-[#0A0E16] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase text-sky-300">
              Browse Local Files ({browserTarget})
            </span>
            <button
              type="button"
              onClick={() => setBrowserOpen(false)}
              className="rounded border border-slate-700 px-1.5 py-0.5 text-[9px] text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={browserDir}
              onChange={(e) => setBrowserDir(e.target.value)}
              className="flex-1 rounded border border-slate-700 bg-[#0F131A] px-2 py-1 font-mono text-[10px] text-slate-100"
            />
            <button
              type="button"
              onClick={() => void loadDirectory(browserDir)}
              className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-200 cursor-pointer"
            >
              Go
            </button>
            <button
              type="button"
              onClick={() => {
                const parent = browserDir.replace(/[\\/][^\\/]+[\\/]?$/, '') || '/';
                void loadDirectory(parent);
              }}
              className="rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 cursor-pointer"
            >
              Up
            </button>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1">
            {browserDirs.map((d) => (
              <button
                key={d.path}
                type="button"
                onClick={() => void loadDirectory(d.path)}
                className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-[10px] text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                <FolderOpen className="h-3 w-3 text-amber-400" />
                <span className="truncate">{d.name}</span>
              </button>
            ))}
            {browserFiles.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => {
                  void addPickedPath(f.path, browserTarget);
                  setBrowserOpen(false);
                }}
                className="flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-[10px] text-emerald-200 hover:bg-slate-800 cursor-pointer"
              >
                <span className="truncate">{f.name}</span>
                <span className="font-mono text-[9px] text-slate-400">{f.family}</span>
              </button>
            ))}
            {browserDirs.length === 0 && browserFiles.length === 0 && (
              <p className="py-2 text-center text-[10px] text-slate-500">No supported media or subtitle files in this folder.</p>
            )}
          </div>
        </div>
      )}

      {/* 1. Master Output Settings */}
      <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
        {renderSectionHeader(
          'settings',
          'Project Settings & Loudness',
          'Output frame size, frame rate, and target loudness (LUFS).',
          `${master.projectSettings.width}×${master.projectSettings.height} · ${master.projectSettings.fps}fps`,
        )}
        {openSec.settings && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <label className="text-[10px] text-slate-400 sm:col-span-2">
              Project Name
              <input
                type="text"
                value={master.name}
                onChange={(e) => setMaster((p) => ({ ...p, name: e.target.value }))}
                className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-100"
              />
            </label>
            <label className="text-[10px] text-slate-400">
              Width
              <input
                type="number"
                step={2}
                min={320}
                max={3840}
                value={master.projectSettings.width}
                onChange={(e) =>
                  setMaster((p) => ({
                    ...p,
                    projectSettings: { ...p.projectSettings, width: Number(e.target.value) || 1920 },
                  }))
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 font-mono text-[11px] text-slate-100"
              />
            </label>
            <label className="text-[10px] text-slate-400">
              Height
              <input
                type="number"
                step={2}
                min={240}
                max={3840}
                value={master.projectSettings.height}
                onChange={(e) =>
                  setMaster((p) => ({
                    ...p,
                    projectSettings: { ...p.projectSettings, height: Number(e.target.value) || 1080 },
                  }))
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 font-mono text-[11px] text-slate-100"
              />
            </label>
            <label className="text-[10px] text-slate-400 sm:col-span-2">
              FPS
              <select
                value={master.projectSettings.fps}
                onChange={(e) =>
                  setMaster((p) => ({
                    ...p,
                    projectSettings: { ...p.projectSettings, fps: Number(e.target.value) },
                  }))
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-100"
              >
                {[24, 30, 60].map((f) => (
                  <option key={f} value={f}>
                    {f} fps
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[10px] text-slate-400 sm:col-span-2">
              Target Loudness (LUFS)
              <input
                type="number"
                min={-28}
                max={-8}
                step={0.5}
                value={master.projectSettings.loudnessTargetLufs}
                onChange={(e) =>
                  setMaster((p) => ({
                    ...p,
                    projectSettings: { ...p.projectSettings, loudnessTargetLufs: Number(e.target.value) || -14 },
                  }))
                }
                className="mt-0.5 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 font-mono text-[11px] text-slate-100"
              />
            </label>
          </div>
        )}
      </section>

      {/* 2. Segments Sequence */}
      <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
        {renderSectionHeader(
          'segments',
          'Timeline Segments',
          'Stitch procedural scenes and zero-copy disk video clips with transitions.',
          `${master.segments.length}`,
        )}
        {openSec.segments && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={addCurrentSceneAsSegment}
                className="inline-flex items-center gap-1 rounded border border-violet-500/50 bg-violet-950/30 px-2 py-1 text-[10px] text-violet-200 hover:bg-violet-900/40 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                Add Current Scene
              </button>
              <button
                type="button"
                onClick={() => void openZeroCopyPicker('segment', true)}
                className="inline-flex items-center gap-1 rounded border border-cyan-500/50 bg-cyan-950/30 px-2 py-1 text-[10px] text-cyan-200 hover:bg-cyan-900/40 cursor-pointer"
              >
                <Film className="h-3 w-3" />
                Add Video Clip (Zero-Copy)
              </button>
            </div>

            {master.segments.length === 0 ? (
              <p className="rounded border border-dashed border-slate-800 p-3 text-center text-[10px] text-slate-500">
                No segments yet. Add your current procedural scene or pick video clips from disk.
              </p>
            ) : (
              master.segments.map((seg, idx) => {
                const dur = estimateSegmentDur(seg);
                const nextDur = idx < master.segments.length - 1 ? estimateSegmentDur(master.segments[idx + 1]) : null;
                const shorter = dur !== null && nextDur !== null ? Math.min(dur, nextDur) : dur ?? nextDur;
                const maxTrans = shorter !== null ? Math.max(0.1, Math.round(shorter * 0.4 * 100) / 100) : 10;
                const info = seg.videoConfig?.path ? probeCache[seg.videoConfig.path] : undefined;

                return (
                  <div key={seg.id} className="space-y-1.5 rounded border border-slate-800 bg-[#0A0C10] p-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[9px] text-slate-300">
                          #{idx + 1}
                        </span>
                        <span className="truncate font-semibold text-slate-100">{seg.label}</span>
                        <span className="rounded bg-violet-500/15 px-1.5 py-0.5 font-mono text-[9px] text-violet-300">
                          {seg.type === 'procedural' ? 'Procedural' : 'Video'}
                        </span>
                        {info && !info.browserCompatible && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] text-amber-300">
                            Proxy suggested
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {seg.type === 'video_file' && seg.videoConfig?.path && (
                          <button
                            type="button"
                            onClick={() => setPreviewPath(seg.videoConfig!.path)}
                            title="Preview via HTTP 206 byte-range stream"
                            className="rounded border border-slate-700 p-1 text-cyan-300 hover:bg-slate-800 cursor-pointer"
                          >
                            <Play className="h-3 w-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => moveSegment(idx, -1)}
                          disabled={idx === 0}
                          className="rounded border border-slate-700 p-1 text-slate-300 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSegment(idx, 1)}
                          disabled={idx === master.segments.length - 1}
                          className="rounded border border-slate-700 p-1 text-slate-300 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMaster((p) => ({ ...p, segments: p.segments.filter((s) => s.id !== seg.id) }))
                          }
                          className="rounded border border-red-900/60 p-1 text-red-300 hover:bg-red-950/50 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {seg.type === 'video_file' && seg.videoConfig && (
                      <div className="grid grid-cols-3 gap-1.5 text-[10px]">
                        <label className="text-slate-400">
                          Trim In (s)
                          <input
                            type="number"
                            min={0}
                            step={0.1}
                            value={seg.videoConfig.trimStartSec}
                            onChange={(e) => {
                              const val = Math.max(0, Number(e.target.value) || 0);
                              setMaster((p) => ({
                                ...p,
                                segments: p.segments.map((s) =>
                                  s.id === seg.id && s.videoConfig
                                    ? { ...s, videoConfig: { ...s.videoConfig, trimStartSec: val } }
                                    : s,
                                ),
                              }));
                            }}
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5 font-mono text-slate-100"
                          />
                        </label>
                        <label className="text-slate-400">
                          Trim Out (s)
                          <input
                            type="number"
                            min={0}
                            step={0.1}
                            value={seg.videoConfig.trimEndSec ?? ''}
                            placeholder="End"
                            onChange={(e) => {
                              const val = e.target.value === '' ? undefined : Math.max(0, Number(e.target.value));
                              setMaster((p) => ({
                                ...p,
                                segments: p.segments.map((s) =>
                                  s.id === seg.id && s.videoConfig
                                    ? { ...s, videoConfig: { ...s.videoConfig, trimEndSec: val } }
                                    : s,
                                ),
                              }));
                            }}
                            className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5 font-mono text-slate-100"
                          />
                        </label>
                        <label className="text-slate-400">
                          Volume ({seg.videoConfig.volume.toFixed(1)}×)
                          <input
                            type="range"
                            min={0}
                            max={2}
                            step={0.05}
                            value={seg.videoConfig.volume}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setMaster((p) => ({
                                ...p,
                                segments: p.segments.map((s) =>
                                  s.id === seg.id && s.videoConfig
                                    ? { ...s, videoConfig: { ...s.videoConfig, volume: val } }
                                    : s,
                                ),
                              }));
                            }}
                            className="mt-1 w-full accent-cyan-400"
                          />
                        </label>
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800/70 pt-1.5 text-[10px]">
                      <label className="text-slate-400">
                        Transition Out
                        <select
                          value={seg.transitionOut.type}
                          onChange={(e) => {
                            const nextType = e.target.value as MasterTransitionType;
                            setMaster((p) => ({
                              ...p,
                              segments: p.segments.map((s) =>
                                s.id === seg.id
                                  ? {
                                      ...s,
                                      transitionOut: {
                                        type: nextType,
                                        durationSec:
                                          nextType === 'cut' ? 0 : Math.min(maxTrans, s.transitionOut.durationSec || 0.5),
                                      },
                                    }
                                  : s,
                              ),
                            }));
                          }}
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5 text-slate-100"
                        >
                          {TRANSITION_OPTIONS.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-slate-400">
                        Duration (max {maxTrans}s)
                        <input
                          type="number"
                          min={0}
                          max={maxTrans}
                          step={0.1}
                          disabled={seg.transitionOut.type === 'cut'}
                          value={seg.transitionOut.durationSec}
                          onChange={(e) => {
                            const val = Math.max(0, Math.min(maxTrans, Number(e.target.value) || 0));
                            setMaster((p) => ({
                              ...p,
                              segments: p.segments.map((s) =>
                                s.id === seg.id
                                  ? { ...s, transitionOut: { ...s.transitionOut, durationSec: val } }
                                  : s,
                              ),
                            }));
                          }}
                          className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1.5 py-0.5 font-mono text-slate-100 disabled:opacity-40"
                        />
                      </label>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* 3. Anchored Media Overlays (with despill / fade / playback mode) */}
      <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
        {renderSectionHeader(
          'overlays',
          'Anchored Overlays & Despill',
          'Pin stingers, watermarks, or green-screen overlays to segment start/end.',
          `${master.overlays.length}`,
        )}
        {openSec.overlays && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void openZeroCopyPicker('overlay', false)}
              className="inline-flex items-center gap-1 rounded border border-sky-500/50 bg-sky-950/30 px-2 py-1 text-[10px] text-sky-200 hover:bg-sky-900/40 cursor-pointer"
            >
              <Layers className="h-3 w-3" />
              Add Overlay File
            </button>
            {master.overlays.map((ov) => (
              <div key={ov.id} className="space-y-1.5 rounded border border-slate-800 bg-[#0A0C10] p-2 text-[10px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold text-slate-100">{ov.label}</span>
                  <button
                    type="button"
                    onClick={() => setMaster((p) => ({ ...p, overlays: p.overlays.filter((x) => x.id !== ov.id) }))}
                    className="rounded border border-red-900/60 p-1 text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                  <label className="text-slate-400">
                    Target
                    <select
                      value={ov.targetSegmentId}
                      onChange={(e) =>
                        setMaster((p) => ({
                          ...p,
                          overlays: p.overlays.map((x) => (x.id === ov.id ? { ...x, targetSegmentId: e.target.value } : x)),
                        }))
                      }
                      className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1 py-0.5 text-slate-100"
                    >
                      {segmentIdOptions.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-slate-400">
                    Anchor
                    <select
                      value={ov.anchorTo}
                      onChange={(e) =>
                        setMaster((p) => ({
                          ...p,
                          overlays: p.overlays.map((x) =>
                            x.id === ov.id ? { ...x, anchorTo: e.target.value as MasterOverlayAnchor } : x,
                          ),
                        }))
                      }
                      className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1 py-0.5 text-slate-100"
                    >
                      {ANCHOR_OPTIONS.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-slate-400">
                    Offset (s)
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      value={ov.offsetSec}
                      onChange={(e) =>
                        setMaster((p) => ({
                          ...p,
                          overlays: p.overlays.map((x) =>
                            x.id === ov.id ? { ...x, offsetSec: Math.max(0, Number(e.target.value) || 0) } : x,
                          ),
                        }))
                      }
                      className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1 py-0.5 font-mono text-slate-100"
                    />
                  </label>
                  <label className="text-slate-400">
                    Playback
                    <select
                      value={ov.playbackMode ?? 'once'}
                      onChange={(e) =>
                        setMaster((p) => ({
                          ...p,
                          overlays: p.overlays.map((x) =>
                            x.id === ov.id ? { ...x, playbackMode: e.target.value as MasterPlaybackMode } : x,
                          ),
                        }))
                      }
                      className="mt-0.5 w-full rounded border border-slate-700 bg-[#0F131A] px-1 py-0.5 text-slate-100"
                    >
                      {PLAYBACK_MODE_OPTIONS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <label className="flex items-center gap-1.5 text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean(ov.despill?.enabled)}
                      onChange={(e) =>
                        setMaster((p) => ({
                          ...p,
                          overlays: p.overlays.map((x) =>
                            x.id === ov.id
                              ? {
                                  ...x,
                                  despill: {
                                    enabled: e.target.checked,
                                    keyColorHex: x.despill?.keyColorHex ?? '#00FF00',
                                    similarity: x.despill?.similarity ?? 0.25,
                                    blend: x.despill?.blend ?? 0.08,
                                    despillStrength: x.despill?.despillStrength ?? 0.5,
                                  },
                                }
                              : x,
                          ),
                        }))
                      }
                      className="accent-emerald-400"
                    />
                    Chroma-Key + Despill
                  </label>
                  <label className="flex items-center gap-1 text-slate-400">
                    Fade In
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={ov.fadeInSec ?? 0}
                      onChange={(e) =>
                        setMaster((p) => ({
                          ...p,
                          overlays: p.overlays.map((x) =>
                            x.id === ov.id ? { ...x, fadeInSec: Math.max(0, Number(e.target.value) || 0) } : x,
                          ),
                        }))
                      }
                      className="w-14 rounded border border-slate-700 bg-[#0F131A] px-1 py-0.5 font-mono text-slate-100"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-slate-400">
                    Fade Out
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step={0.1}
                      value={ov.fadeOutSec ?? 0}
                      onChange={(e) =>
                        setMaster((p) => ({
                          ...p,
                          overlays: p.overlays.map((x) =>
                            x.id === ov.id ? { ...x, fadeOutSec: Math.max(0, Number(e.target.value) || 0) } : x,
                          ),
                        }))
                      }
                      className="w-14 rounded border border-slate-700 bg-[#0F131A] px-1 py-0.5 font-mono text-slate-100"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Audio Tracks & Subtitles */}
      <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
        {renderSectionHeader(
          'audioSubs',
          'Audio Tracks & Subtitles',
          'Add background music with auto-ducking and burn-in SRT/VTT/ASS captions.',
          `${master.audioTracks.length + master.subtitles.length}`,
        )}
        {openSec.audioSubs && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void openZeroCopyPicker('audio', false)}
                className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-950/30 px-2 py-1 text-[10px] text-emerald-200 cursor-pointer"
              >
                <Music className="h-3 w-3" />
                Add Audio Track
              </button>
              <button
                type="button"
                onClick={() => void openZeroCopyPicker('subtitle', false)}
                className="inline-flex items-center gap-1 rounded border border-amber-500/50 bg-amber-950/30 px-2 py-1 text-[10px] text-amber-200 cursor-pointer"
              >
                <Subtitles className="h-3 w-3" />
                Add Subtitle File
              </button>
            </div>
            {master.audioTracks.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0A0C10] p-2 text-[10px]">
                <span className="truncate font-semibold text-emerald-200">{a.label || a.path.split('/').pop()}</span>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 text-slate-300">
                    <input
                      type="checkbox"
                      checked={a.autoDuck}
                      onChange={(e) =>
                        setMaster((p) => ({
                          ...p,
                          audioTracks: p.audioTracks.map((x) =>
                            x.id === a.id ? { ...x, autoDuck: e.target.checked } : x,
                          ),
                        }))
                      }
                      className="accent-emerald-400"
                    />
                    Auto-duck
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.05}
                    value={a.volume}
                    onChange={(e) =>
                      setMaster((p) => ({
                        ...p,
                        audioTracks: p.audioTracks.map((x) =>
                          x.id === a.id ? { ...x, volume: Number(e.target.value) } : x,
                        ),
                      }))
                    }
                    className="w-16 accent-emerald-400"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setMaster((p) => ({ ...p, audioTracks: p.audioTracks.filter((x) => x.id !== a.id) }))
                    }
                    className="text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
            {master.subtitles.map((sub) => (
              <div key={sub.id} className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#0A0C10] p-2 text-[10px]">
                <span className="truncate text-amber-200">{sub.path.replace(/\\/g, '/').split('/').pop()}</span>
                <button
                  type="button"
                  onClick={() => setMaster((p) => ({ ...p, subtitles: p.subtitles.filter((x) => x.id !== sub.id) }))}
                  className="text-red-300 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 5. Show Package Templates / Automation JSON */}
      <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
        {renderSectionHeader(
          'templates',
          'Show Package Templates & JSON',
          'Extract reusable empty-slot templates or load a MasterProject JSON manifest.',
        )}
        {openSec.templates && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => void handleExtractTemplate()}
                className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-100 cursor-pointer"
              >
                Extract Template
              </button>
              <button
                type="button"
                onClick={() => setTemplateJson(JSON.stringify(master, null, 2))}
                className="rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] text-slate-100 cursor-pointer"
              >
                Export Current JSON
              </button>
              <button
                type="button"
                onClick={() => void handleLoadProjectJson()}
                className="rounded border border-violet-500/50 bg-violet-950/40 px-2 py-1 text-[10px] text-violet-200 cursor-pointer"
              >
                Load JSON
              </button>
            </div>
            <textarea
              rows={6}
              value={templateJson}
              onChange={(e) => setTemplateJson(e.target.value)}
              placeholder="Paste MasterProject JSON here or click Extract Template…"
              className="w-full rounded border border-slate-700 bg-[#080B10] p-2 font-mono text-[9px] text-sky-200"
            />
          </div>
        )}
      </section>

      {/* 6. Assembly Jobs & Live Activity Log */}
      <section className="rounded-lg border border-slate-800 bg-[#121721] p-3">
        {renderSectionHeader(
          'jobs',
          'Assembly Jobs & Activity Log',
          'Live progress and downloadable outputs from assembler.py.',
          `${jobs.length}`,
        )}
        {openSec.jobs && (
          <div className="space-y-2">
            {jobs.length === 0 ? (
              <p className="text-[10px] text-slate-500">No master assembly runs yet.</p>
            ) : (
              jobs.map((job) => (
                <div key={job.id} className="space-y-1.5 rounded border border-slate-800 bg-[#0A0C10] p-2 text-[10px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-slate-100">{job.projectName}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      {job.status === 'running' && (
                        <button
                          type="button"
                          onClick={() => void handleCancelAssembly(job.id)}
                          className="rounded border border-amber-500/50 px-1.5 py-0.5 text-[9px] text-amber-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                      <span
                        className={
                          job.status === 'completed'
                            ? 'text-emerald-300'
                            : job.status === 'failed'
                              ? 'text-red-300'
                              : 'text-sky-300'
                        }
                      >
                        {job.status} ({Math.round(job.progress * 100)}%)
                      </span>
                    </div>
                  </div>
                  {job.status === 'completed' && (
                    <div className="flex items-center justify-between text-slate-400">
                      <span>
                        {Math.round((job.outputSizeBytes ?? 0) / 1024)} KB · {job.durationMs} ms
                      </span>
                      <a
                        href={`/api/master-project/assemblies/${encodeURIComponent(job.id)}/download`}
                        download={job.outputFileName}
                        className="inline-flex items-center gap-1 text-cyan-300 underline"
                      >
                        <Download className="h-3 w-3" />
                        MP4
                      </a>
                    </div>
                  )}
                  {job.events.length > 0 && (
                    <details className="text-[9px] text-slate-400">
                      <summary className="cursor-pointer text-slate-300">Activity log ({job.events.length})</summary>
                      <div className="mt-1 max-h-28 overflow-y-auto space-y-0.5 rounded bg-[#05070A] p-1.5 font-mono">
                        {job.events.map((ev, i) => (
                          <div
                            key={i}
                            className={
                              ev.severity === 'error'
                                ? 'text-red-300'
                                : ev.severity === 'warn'
                                  ? 'text-amber-300'
                                  : ev.severity === 'success'
                                    ? 'text-emerald-300'
                                    : 'text-slate-300'
                            }
                          >
                            [{ev.stage}] {ev.message}
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </div>
  );
}

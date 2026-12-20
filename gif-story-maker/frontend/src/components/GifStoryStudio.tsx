import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  Film,
  Flame,
  FolderPlus,
  History,
  Image as ImageIcon,
  Loader2,
  Lock,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  SkipBack,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { createGifStoryApi } from '../api';
import { useGifStoryLive, type LiveLog, type LiveLogLevel, type LiveLogSource } from '../useGifStoryLive';
import type {
  AspectRatioPreset,
  BackendHealth,
  CaptionStyle,
  ComfySystemStats,
  ComfyUiCatalog,
  ComfyUiGenerationSettings,
  CompressionPreviewResult,
  ExportFormat,
  LoopMode,
  MotionPreset,
  ProjectSummary,
  StoryChapter,
  StoryPanel,
  StoryProject,
  TransitionType,
} from '../types';
import { AdvancedRenderDrawer } from './AdvancedRenderDrawer';
import { GifMakerQuickLayout } from './GifMakerQuickLayout';
import { buildGifMakerStylePrompt } from './GifMakerStyleSelector';
import {
  COMFY_SETTINGS_STORAGE_KEY,
  ComfyModelsModal,
  formatComfySummary,
  loadStoredComfySettings,
} from './ComfyModelsModal';
import { MonitorLiveFeed } from './MonitorLiveFeed';
import { RenderQueuePanel } from './RenderQueuePanel';

interface GifStoryStudioProps {
  apiBase?: string;
}

const ASPECT_MAP: Record<AspectRatioPreset, { width: number; height: number; label: string }> = {
  '16:9': { width: 1280, height: 720, label: '16:9 Widescreen' },
  '9:16': { width: 720, height: 1280, label: '9:16 Vertical' },
  '1:1': { width: 960, height: 960, label: '1:1 Square' },
};

const MOTION_PRESETS: Array<{ id: MotionPreset; label: string }> = [
  { id: 'none', label: 'Static' },
  { id: 'slow_zoom_in', label: 'Slow Zoom In' },
  { id: 'pan_left', label: 'Pan Left' },
  { id: 'pan_right', label: 'Pan Right' },
  { id: 'handheld_shake', label: 'Handheld Shake' },
  { id: 'parallax', label: 'Parallax' },
];

const CAPTION_STYLES: Array<{ id: CaptionStyle; label: string }> = [
  { id: 'typewriter', label: 'Typewriter' },
  { id: 'pop_in', label: 'Pop-In' },
  { id: 'slide_up', label: 'Slide Up' },
  { id: 'glitch', label: 'Glitch' },
];

function getLiveStages(videoEngine: ComfyUiGenerationSettings['video_engine']): Array<{ key: string; label: string }> {
  if (videoEngine === 'none') {
    return [{ key: 'still', label: 'Still' }];
  }
  if (videoEngine === 'wan_t2v') {
    return [
      { key: 'animate', label: 'Wan T2V' },
      { key: 'encode', label: 'MP4' },
    ];
  }
  return [
    { key: 'still', label: 'Still' },
    { key: 'animate', label: videoEngine === 'wan_i2v' ? 'Wan I2V' : 'LTX Animate' },
    { key: 'encode', label: 'MP4' },
  ];
}

function fmtLiveElapsed(ms: number): string {
  const s = Math.max(0, ms) / 1000;
  return s < 60 ? `${s.toFixed(1)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
}

function cleanChapterTitle(title: string): string {
  return title.replace(/Â·/g, '·');
}

function formatTimecode(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.floor((clamped % 1) * 100);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export const GifStoryStudio: React.FC<GifStoryStudioProps> = ({ apiBase = '/api' }) => {
  const api = useMemo(() => createGifStoryApi(apiBase), [apiBase]);
  const live = useGifStoryLive(apiBase);

  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [project, setProject] = useState<StoryProject | null>(null);
  const [selectedPanelId, setSelectedPanelId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
  const [statusError, setStatusError] = useState<string | null>(null);

  // Playback & NLE state
  const [playing, setPlaying] = useState(false);
  const [shuttleRate, setShuttleRate] = useState(1);
  const [playheadSec, setPlayheadSec] = useState(0);
  const [onionSkinEnabled, setOnionSkinEnabled] = useState(true);
  const [onionOpacity, setOnionOpacity] = useState(0.32);

  // Dual creation & AI continuity state
  const [storyPrompt, setStoryPrompt] = useState('');
  const [batchScript, setBatchScript] = useState('');
  const [showBatchGenerator, setShowBatchGenerator] = useState(false);
  const [splitScenesOnUpload, setSplitScenesOnUpload] = useState(true);
  const [sceneThreshold, setSceneThreshold] = useState(0.28);
  const [busyAi, setBusyAi] = useState(false);
  const [busyUpload, setBusyUpload] = useState(false);
  const [dragOverCanvas, setDragOverCanvas] = useState(false);
  const [draggedPanelId, setDraggedPanelId] = useState<string | null>(null);

  // Compression comparison & jobs
  const [compressionPreview, setCompressionPreview] = useState<CompressionPreviewResult | null>(null);
  const [compressionBusy, setCompressionBusy] = useState(false);

  // ComfyUI Models & Generation Settings
  const [comfySettings, setComfySettings] = useState<ComfyUiGenerationSettings>(() => loadStoredComfySettings());
  const [showModelsModal, setShowModelsModal] = useState(false);
  const [quickSourceMode, setQuickSourceMode] = useState<'asset' | 'wan'>('asset');
  const [comfyCatalog, setComfyCatalog] = useState<ComfyUiCatalog | null>(null);
  const [comfyCatalogLoading, setComfyCatalogLoading] = useState(false);
  const [comfyStats, setComfyStats] = useState<ComfySystemStats | null>(null);
  const [purgeBusy, setPurgeBusy] = useState(false);
  const prevComfyOnlineRef = useRef<boolean>(false);

  // Local studio activity logs merged into in-preview LiveActionFeed
  const [localLogs, setLocalLogs] = useState<LiveLog[]>([]);
  const localLogSeqRef = useRef<number>(900000);
  const pushLocalLog = useCallback((source: LiveLogSource, level: LiveLogLevel, text: string) => {
    localLogSeqRef.current += 1;
    const entry: LiveLog = {
      seq: localLogSeqRef.current,
      t: Date.now(),
      source,
      level,
      text,
    };
    setLocalLogs((prev) => [...prev.slice(-299), entry]);
  }, []);

  // Mux Audio modal state
  const [showMuxModal, setShowMuxModal] = useState(false);
  const [muxVideoUrl, setMuxVideoUrl] = useState('');
  const [muxAudioFile, setMuxAudioFile] = useState<File | null>(null);
  const [muxVolume, setMuxVolume] = useState(1.0);
  const [muxOffsetSec, setMuxOffsetSec] = useState(0);
  const [muxFadeInSec, setMuxFadeInSec] = useState(0);
  const [muxFadeOutSec, setMuxFadeOutSec] = useState(0);
  const [muxLoopAudio, setMuxLoopAudio] = useState(false);
  const [muxBusy, setMuxBusy] = useState(false);
  const [muxError, setMuxError] = useState<string | null>(null);
  const [muxResultUrl, setMuxResultUrl] = useState<string | null>(null);

  const updateComfySettings = useCallback((next: ComfyUiGenerationSettings) => {
    setComfySettings(next);
    try {
      window.localStorage.setItem(COMFY_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const refreshComfyCatalog = useCallback(async () => {
    setComfyCatalogLoading(true);
    try {
      const data = await api.getComfyModels();
      setComfyCatalog(data);
    } catch {
      // keep existing catalog snapshot on transient errors
    } finally {
      setComfyCatalogLoading(false);
    }
  }, [api]);

  const refreshComfyStats = useCallback(async () => {
    try {
      const stats = await api.getComfyStats();
      setComfyStats(stats);
    } catch {
      // ignore transient stats error
    }
  }, [api]);

  const handleFreeVram = useCallback(async () => {
    setPurgeBusy(true);
    pushLocalLog('service', 'info', 'Purging ComfyUI VRAM and unloading cached weights...');
    try {
      const res = await api.freeComfyVram();
      pushLocalLog('service', res.purged ? 'success' : 'warn', res.message || (res.purged ? 'ComfyUI VRAM purged.' : 'ComfyUI offline — nothing to purge.'));
      void refreshComfyStats();
    } catch (err) {
      pushLocalLog('service', 'error', err instanceof Error ? err.message : 'VRAM purge failed');
    } finally {
      setPurgeBusy(false);
    }
  }, [api, pushLocalLog, refreshComfyStats]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const quickFileInputRef = useRef<HTMLInputElement>(null);
  const refImageInputRef = useRef<HTMLInputElement>(null);
  const monitorStageRef = useRef<HTMLDivElement | null>(null);
  const memeDraggingRef = useRef<{ panelId: string; moved: boolean } | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pingPongDirRef = useRef<1 | -1>(1);
  const saveTimerRef = useRef<number | null>(null);
  const projectRef = useRef<StoryProject | null>(null);
  projectRef.current = project;

  const [liveNow, setLiveNow] = useState(Date.now());
  const liveRun = live.state?.run;
  const isGeneratingLive = Boolean(liveRun?.active || busyAi);
  const liveStages = useMemo(() => getLiveStages(comfySettings.video_engine), [comfySettings.video_engine]);
  const mergedLiveLogs = useMemo(() => {
    if (localLogs.length === 0) return live.logs;
    if (live.logs.length === 0) return localLogs;
    return [...live.logs, ...localLogs].sort((a, b) => a.t - b.t);
  }, [live.logs, localLogs]);

  useEffect(() => {
    if (!liveRun?.active) return;
    setLiveNow(Date.now());
    const timer = window.setInterval(() => setLiveNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [liveRun?.active]);

  useEffect(() => {
    void refreshComfyCatalog();
    void refreshComfyStats();
  }, [refreshComfyCatalog, refreshComfyStats]);

  // Keep "AI: ComfyUI Ready" and live VRAM/GPU stats in sync
  useEffect(() => {
    const timer = window.setInterval(() => {
      api
        .getHealth()
        .then((h) => {
          setHealth(h);
          const nowOnline = Boolean(h.ai?.comfyui_online);
          if (nowOnline && !prevComfyOnlineRef.current) {
            void refreshComfyCatalog();
          }
          prevComfyOnlineRef.current = nowOnline;
        })
        .catch(() => {});
      void refreshComfyStats();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [api, refreshComfyCatalog, refreshComfyStats]);

  // Initial load: health + projects
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [h, listRes] = await Promise.all([api.getHealth(), api.listProjects()]);
        if (!active) return;
        setHealth(h);
        setProjects(listRes.projects);
        const target = listRes.active || (listRes.projects[0] ? await api.getProject(listRes.projects[0].id) : null);
        if (target && active) {
          setProject(target);
          setSelectedPanelId(target.panels[0]?.id ?? null);
        }
      } catch (err) {
        if (!active) return;
        setStatusError(err instanceof Error ? err.message : 'Unable to reach GIF Maker backend.');
      }
    })();
    return () => {
      active = false;
    };
  }, [api]);

  const flushSave = useCallback(
    async (targetProj: StoryProject): Promise<boolean> => {
      setSaveState('saving');
      try {
        const saved = await api.saveProject(targetProj.id, targetProj);
        setSaveState('saved');
        setProjects((prev) =>
          prev.map((item) =>
            item.id === saved.id
              ? {
                  ...item,
                  title: saved.title,
                  panel_count: saved.panels.length,
                  total_duration_sec: saved.panels.reduce(
                    (sum, p) => sum + p.duration_sec / Math.max(0.1, p.speed),
                    0,
                  ),
                  updated_at: saved.updated_at,
                }
              : item,
          ),
        );
        return true;
      } catch {
        setSaveState('error');
        return false;
      }
    },
    [api],
  );

  const mutateProject = useCallback(
    (updater: (prev: StoryProject) => StoryProject) => {
      setProject((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
        setSaveState('saving');
        saveTimerRef.current = window.setTimeout(() => {
          saveTimerRef.current = null;
          void flushSave(next);
        }, 650);
        return next;
      });
    },
    [flushSave],
  );

  const updateProjectFields = useCallback(
    (patch: Partial<StoryProject>) => {
      mutateProject((prev) => ({ ...prev, ...patch }));
    },
    [mutateProject],
  );

  const updatePanelFields = useCallback(
    (panelId: string, patch: Partial<StoryPanel>) => {
      mutateProject((prev) => ({
        ...prev,
        panels: prev.panels.map((p) => (p.id === panelId ? { ...p, ...patch } : p)),
      }));
    },
    [mutateProject],
  );

  // Timeline timing math (supports up to 3,600s)
  const timelineMeta = useMemo(() => {
    const panels = project?.panels ?? [];
    const globalSpeed = project?.speed ?? 1.0;
    let cursor = 0;
    const segments = panels.map((panel, index) => {
      const effectiveDur = Math.max(0.2, panel.duration_sec / Math.max(0.1, panel.speed * globalSpeed));
      const start = cursor;
      const end = cursor + effectiveDur;
      cursor = end;
      return { panel, index, start, end, effectiveDur };
    });
    return { segments, totalDurationSec: cursor };
  }, [project?.panels, project?.speed]);

  const activeSegment = useMemo(() => {
    const segs = timelineMeta.segments;
    if (segs.length === 0) return null;
    const idx = segs.findIndex(
      (s, i) => playheadSec >= s.start && (playheadSec < s.end || i === segs.length - 1),
    );
    return (idx >= 0 ? segs[idx] : segs[0]) ?? null;
  }, [timelineMeta.segments, playheadSec]);

  const selectedPanel = useMemo(() => {
    if (!project) return null;
    return project.panels.find((p) => p.id === selectedPanelId) ?? activeSegment?.panel ?? project.panels[0] ?? null;
  }, [project, selectedPanelId, activeSegment]);

  // Reset Ping-Pong direction when switching loop modes or changing shuttle speed
  useEffect(() => {
    if (project?.loop_mode !== 'ping_pong') {
      pingPongDirRef.current = 1;
    }
  }, [project?.loop_mode, shuttleRate]);

  // Playback loop (supports Space, J/K/L forward/reverse shuttle, Ping-Pong / Infinite / Play Once)
  useEffect(() => {
    if (!playing || isGeneratingLive || timelineMeta.totalDurationSec <= 0) return;
    let last = performance.now();
    let rafId = 0;
    const step = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setPlayheadSec((prev) => {
        const total = timelineMeta.totalDurationSec;
        const dir = project?.loop_mode === 'ping_pong' ? pingPongDirRef.current : 1;
        let next = prev + dt * shuttleRate * dir;
        if (project?.loop_mode === 'ping_pong') {
          if (next >= total) {
            pingPongDirRef.current = -1;
            next = Math.max(0, total - (next - total));
          } else if (next <= 0) {
            pingPongDirRef.current = 1;
            next = Math.min(total, -next);
          }
          return next;
        }
        if (next >= total) {
          if (project?.loop_mode === 'once') {
            setPlaying(false);
            return total;
          }
          next = next % total;
        } else if (next < 0) {
          next = total + (next % total);
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, isGeneratingLive, shuttleRate, timelineMeta.totalDurationSec, project?.loop_mode]);

  // Poll active background render jobs
  useEffect(() => {
    if (!project) return;
    const activeJobs = project.render_jobs.filter((j) =>
      j.status === 'queued' || j.status === 'rendering' || j.status === 'paused',
    );
    if (activeJobs.length === 0) return;
    const timer = window.setInterval(async () => {
      try {
        const refreshed = await Promise.all(activeJobs.map((j) => api.getJob(j.id)));
        setProject((prev) => {
          if (!prev) return prev;
          const map = new Map(refreshed.map((j) => [j.id, j]));
          return {
            ...prev,
            render_jobs: prev.render_jobs.map((j) => map.get(j.id) ?? j),
          };
        });
      } catch {
        // ignore transient poll error
      }
    }, 850);
    return () => window.clearInterval(timer);
  }, [api, project?.render_jobs]);

  const makePanelObject = useCallback(
    (partial: Partial<StoryPanel>, chapterId: string | null, index: number): StoryPanel => ({
      id: partial.id || `pnl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      chapter_id: chapterId,
      sort_order: index,
      title: partial.title || `Panel ${index + 1}`,
      prompt: partial.prompt || '',
      media_type: partial.media_type || 'image',
      source_path: partial.source_path || '',
      source_url: partial.source_url || '',
      proxy_url: partial.proxy_url || '',
      first_frame_url: partial.first_frame_url || '',
      last_frame_url: partial.last_frame_url || '',
      duration_sec: partial.duration_sec ?? 3.0,
      start_offset_sec: partial.start_offset_sec ?? 0.0,
      speed: partial.speed ?? 1.0,
      motion_preset: (partial.motion_preset as MotionPreset) || 'none',
      caption_text: partial.caption_text || '',
      caption_style: (partial.caption_style as CaptionStyle) || 'pop_in',
      seed: partial.seed ?? project?.seed ?? 424242,
      seed_mode: partial.seed_mode ?? 'random',
      use_previous_frame: partial.use_previous_frame ?? true,
      ref_image_url: partial.ref_image_url ?? (project?.lock_character ? project.ref_image_url : ''),
      fps_override: partial.fps_override ?? null,
      transition_type: (partial.transition_type as TransitionType) || project?.transition_default || 'cut',
      transition_sec: partial.transition_sec ?? 0.35,
      reversed: Boolean(partial.reversed),
      ai_provider: partial.ai_provider || '',
      trim_start_frame: partial.trim_start_frame ?? 0,
      trim_end_frame: partial.trim_end_frame ?? 0,
      meme_text: partial.meme_text ?? '',
      meme_size: partial.meme_size ?? 36,
      meme_stroke: partial.meme_stroke ?? 3,
      meme_x_pct: partial.meme_x_pct ?? 50,
      meme_y_pct: partial.meme_y_pct ?? 88,
      rife_multiplier: partial.rife_multiplier ?? 1,
    }),
    [project?.lock_character, project?.ref_image_url, project?.seed, project?.transition_default],
  );

  // Panel Actions: Duplicate, Duplicate & Reverse, Split at Playhead, Delete, Continue Story
  const handleDuplicatePanel = useCallback(
    (panel: StoryPanel, reverseCopy = false) => {
      mutateProject((prev) => {
        const idx = prev.panels.findIndex((p) => p.id === panel.id);
        const clone: StoryPanel = {
          ...panel,
          id: `pnl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          title: reverseCopy ? `${panel.title} (Reversed)` : `${panel.title} (Copy)`,
          reversed: reverseCopy ? !panel.reversed : panel.reversed,
        };
        const nextPanels = [...prev.panels];
        nextPanels.splice(idx + 1, 0, clone);
        setSelectedPanelId(clone.id);
        return { ...prev, panels: nextPanels };
      });
    },
    [mutateProject],
  );

  const handleSplitAtPlayhead = useCallback(() => {
    const seg = activeSegment;
    if (!seg || seg.effectiveDur < 0.8) return;
    const localSec = Math.max(0.3, Math.min(seg.effectiveDur - 0.3, playheadSec - seg.start));
    const ratio = localSec / seg.effectiveDur;
    const firstDur = Number((seg.panel.duration_sec * ratio).toFixed(2));
    const secondDur = Number((seg.panel.duration_sec - firstDur).toFixed(2));
    if (firstDur < 0.2 || secondDur < 0.2) return;

    mutateProject((prev) => {
      const idx = prev.panels.findIndex((p) => p.id === seg.panel.id);
      if (idx < 0) return prev;
      const leftPanel: StoryPanel = { ...seg.panel, duration_sec: firstDur };
      const rightPanel: StoryPanel = {
        ...seg.panel,
        id: `pnl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        title: `${seg.panel.title} (Pt 2)`,
        duration_sec: secondDur,
        start_offset_sec: seg.panel.media_type === 'image' ? seg.panel.start_offset_sec : seg.panel.start_offset_sec + firstDur,
      };
      const nextPanels = [...prev.panels];
      nextPanels.splice(idx, 1, leftPanel, rightPanel);
      setSelectedPanelId(rightPanel.id);
      return { ...prev, panels: nextPanels };
    });
  }, [activeSegment, mutateProject, playheadSec]);

  const handleDeletePanel = useCallback(
    (panelId: string) => {
      mutateProject((prev) => {
        const nextPanels = prev.panels.filter((p) => p.id !== panelId);
        if (selectedPanelId === panelId) {
          setSelectedPanelId(nextPanels[0]?.id ?? null);
        }
        return { ...prev, panels: nextPanels };
      });
    },
    [mutateProject, selectedPanelId],
  );

  // Keyboard shortcuts: Space (play/pause), J/K/L shuttle, C (split), Ctrl/Cmd+D (duplicate)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPlaying(false);
        setShuttleRate(1);
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setPlaying(true);
        setShuttleRate((r) => (r < 1 ? 1 : Math.min(4, r * 2)));
      } else if (e.key.toLowerCase() === 'j') {
        e.preventDefault();
        setPlaying(true);
        setShuttleRate((r) => (r > 0 ? -1 : Math.max(-4, r * 2)));
      } else if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (selectedPanel) handleDuplicatePanel(selectedPanel, false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDuplicatePanel, handleSplitAtPlayhead, selectedPanel]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    if (!project || files.length === 0) return;
    setBusyUpload(true);
    setStatusError(null);
    pushLocalLog('engine', 'info', `Uploading ${files.length} media file(s)...`);
    try {
      const targetChapterId = project.chapters[0]?.id ?? null;
      const newPanels: StoryPanel[] = [];
      for (const file of Array.from(files)) {
        const res = await api.uploadMedia(file, {
          projectId: project.id,
          splitScenes: splitScenesOnUpload,
          sceneThreshold,
        });
        for (const p of res.panels) {
          newPanels.push(makePanelObject(p, targetChapterId, project.panels.length + newPanels.length));
        }
      }
      mutateProject((prev) => ({
        ...prev,
        panels: [...prev.panels, ...newPanels],
      }));
      if (newPanels[0]) setSelectedPanelId(newPanels[0].id);
      pushLocalLog('engine', 'success', `Added ${newPanels.length} storyboard panel(s) from upload.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Media upload failed';
      setStatusError(msg);
      pushLocalLog('engine', 'error', msg);
    } finally {
      setBusyUpload(false);
    }
  };

  const handleGenerateFromPrompt = async (anchorPanel?: StoryPanel) => {
    if (!project) return;
    const promptText = (anchorPanel ? storyPrompt || `Continue from: ${anchorPanel.prompt}` : storyPrompt).trim();
    if (!promptText) return;
    setBusyAi(true);
    setStatusError(null);
    pushLocalLog(
      'engine',
      'info',
      `${anchorPanel ? 'Continuing from panel' : 'Generating panel'}: "${promptText}"`,
    );
    try {
      const idx = anchorPanel ? project.panels.findIndex((p) => p.id === anchorPanel.id) + 1 : project.panels.length;
      const seedToUse = project.lock_seed ? project.seed : Math.floor(Math.random() * 999999);
      const res = await api.continuePanel({
        prompt: promptText,
        prev_prompt: anchorPanel?.prompt ?? '',
        prev_frame_url: anchorPanel?.last_frame_url || anchorPanel?.source_url || '',
        ref_image_url: project.lock_character ? project.ref_image_url : '',
        seed: seedToUse,
        panel_index: idx,
        width: project.width,
        height: project.height,
        comfy_settings: { ...comfySettings, style_prompt: buildGifMakerStylePrompt(project.settings_json?.style_ids || []) },
      });
      const prevPanels = project.panels;
      const globalSpeed = project.speed || 1.0;
      const newStartSec = prevPanels
        .slice(0, idx)
        .reduce((sum, p) => sum + Math.max(0.2, p.duration_sec / Math.max(0.1, p.speed * globalSpeed)), 0);
      const created = makePanelObject(res, anchorPanel?.chapter_id ?? project.chapters[0]?.id ?? null, idx);
      mutateProject((prev) => {
        const nextPanels = [...prev.panels];
        nextPanels.splice(idx, 0, created);
        return { ...prev, panels: nextPanels };
      });
      setSelectedPanelId(created.id);
      setPlayheadSec(newStartSec);
      setShuttleRate(1);
      if (created.media_type === 'video') {
        setPlaying(true);
      }
      if (!anchorPanel) setStoryPrompt('');
      pushLocalLog('engine', 'success', `Panel ready (${created.media_type}, ${created.ai_provider || 'local'}).`);
      const animationError = (res as { animation_error?: string }).animation_error;
      if (animationError) {
        const prefix = created.ai_provider?.includes('procedural')
          ? 'ComfyUI generation failed (procedural fallback shown): '
          : 'Panel created as a still image - animation skipped: ';
        const warnMsg = prefix + animationError;
        setStatusError(warnMsg);
        pushLocalLog('engine', 'warn', warnMsg);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI generation failed';
      setStatusError(msg);
      pushLocalLog('engine', 'error', msg);
    } finally {
      setBusyAi(false);
    }
  };

  const handleGenerateSelectedScene = async () => {
    const current = projectRef.current;
    const scene = current?.panels.find(panel => panel.id === selectedPanelId) || null;
    if (!current || !scene) return;
    const promptText = scene.prompt.trim() || storyPrompt.trim();
    if (!promptText) {
      setStatusError('Enter a prompt for the selected scene before generating it.');
      return;
    }
    setBusyAi(true);
    setStatusError(null);
    pushLocalLog('engine', 'info', `Generating selected scene: ${scene.title}`);
    try {
      const index = current.panels.findIndex(panel => panel.id === scene.id);
      const seedUsed = current.lock_seed ? current.seed : scene.seed_mode === 'fixed' ? scene.seed : Math.floor(Math.random() * 999999);
      const result = await api.continuePanel({
        prompt: promptText,
        prev_prompt: scene.prompt,
        prev_frame_url: scene.use_previous_frame === false ? '' : scene.first_frame_url || scene.source_url || scene.last_frame_url || '',
        ref_image_url: (current.lock_character || comfySettings.keep_character) ? current.ref_image_url : '',
        seed: seedUsed,
        panel_index: index,
        width: current.width,
        height: current.height,
        comfy_settings: { ...comfySettings, style_prompt: buildGifMakerStylePrompt(current.settings_json?.style_ids || []) },
      });
      const generated = makePanelObject({ ...result, seed: (result as Partial<StoryPanel>).seed ?? seedUsed }, scene.chapter_id, scene.sort_order);
      const updated: StoryPanel = {
        ...scene,
        prompt: promptText,
        media_type: generated.media_type,
        source_path: generated.source_path,
        source_url: generated.source_url,
        proxy_url: generated.proxy_url,
        first_frame_url: generated.first_frame_url,
        last_frame_url: generated.last_frame_url,
        ai_provider: generated.ai_provider,
        seed: generated.seed ?? seedUsed,
      };
      const nextPanels = current.panels.map(panel => panel.id === scene.id ? updated : panel);
      const nextProject = { ...current, panels: nextPanels };
      setProject(nextProject);
      const saved = await flushSave(nextProject);
      if (!saved) throw new Error('The generated scene could not be saved to the local project.');
      pushLocalLog('engine', 'success', `Scene ready (${updated.media_type}, ${updated.ai_provider || 'local'}).`);
      const animationError = (result as { animation_error?: string }).animation_error;
      if (animationError) {
        setStatusError(animationError);
        pushLocalLog('engine', 'warn', animationError);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Scene generation failed.';
      setStatusError(message);
      pushLocalLog('engine', 'error', message);
    } finally {
      setBusyAi(false);
    }
  };

  const handleGenerateSceneSequence = async () => {
    const baseProject = projectRef.current;
    if (!baseProject) return;
    const scenesToGenerate = baseProject.panels.filter(panel => panel.prompt.trim());
    if (!scenesToGenerate.length) {
      setStatusError('Add a prompt to at least one scene before generating the sequence.');
      return;
    }
    setBusyAi(true);
    setStatusError(null);
    let nextPanels = [...baseProject.panels];
    let completed = 0;
    let previousPanel: StoryPanel | null = null;
    pushLocalLog('engine', 'info', `Sequential generation started for ${scenesToGenerate.length} prompted scene(s).`);
    try {
      for (let index = 0; index < scenesToGenerate.length; index += 1) {
        const scene = scenesToGenerate[index];
        pushLocalLog('engine', 'info', `Generating scene ${index + 1}/${scenesToGenerate.length}: ${scene.title}`);
        const seedUsed = baseProject.lock_seed ? baseProject.seed : scene.seed_mode === 'fixed' ? scene.seed : Math.floor(Math.random() * 999999);
        const result = await api.continuePanel({
          prompt: scene.prompt.trim(),
          prev_prompt: previousPanel?.prompt || '',
          prev_frame_url: scene.use_previous_frame === false ? '' : previousPanel?.last_frame_url || previousPanel?.source_url || scene.first_frame_url || scene.source_url || '',
          ref_image_url: (baseProject.lock_character || comfySettings.keep_character) ? baseProject.ref_image_url : '',
          seed: seedUsed,
          panel_index: index,
          width: baseProject.width,
          height: baseProject.height,
          comfy_settings: { ...comfySettings, style_prompt: buildGifMakerStylePrompt(baseProject.settings_json?.style_ids || []) },
        });
        const generated = makePanelObject({ ...result, seed: (result as Partial<StoryPanel>).seed ?? seedUsed }, scene.chapter_id, scene.sort_order);
        const updated: StoryPanel = {
          ...scene,
          media_type: generated.media_type,
          source_path: generated.source_path,
          source_url: generated.source_url,
          proxy_url: generated.proxy_url,
          first_frame_url: generated.first_frame_url,
          last_frame_url: generated.last_frame_url,
          ai_provider: generated.ai_provider,
          seed: generated.seed || seedUsed,
        };
        nextPanels = nextPanels.map(panel => panel.id === scene.id ? updated : panel);
        previousPanel = updated;
        completed += 1;
        setProject(current => current ? { ...current, panels: nextPanels } : current);
        setSelectedPanelId(scene.id);
        pushLocalLog('engine', 'success', `Scene ${index + 1}/${scenesToGenerate.length} generated (${updated.media_type}, ${updated.ai_provider || 'local'}).`);
        const animationError = (result as { animation_error?: string }).animation_error;
        if (animationError) pushLocalLog('engine', 'warn', `Scene ${scene.title}: ${animationError}`);
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Sequential scene generation failed.';
      setStatusError(`Sequence stopped after ${completed}/${scenesToGenerate.length} scene(s): ${message}`);
      pushLocalLog('engine', 'error', message);
    } finally {
      if (completed > 0) {
        const savedProject = { ...baseProject, panels: nextPanels };
        const saved = await flushSave(savedProject);
        if (!saved) setStatusError('Some generated scenes could not be saved to the local project.');
      }
      setBusyAi(false);
    }
  };

  const handleAddScene = () => {
    const current = projectRef.current;
    if (!current) return;
    const panel = makePanelObject({
      title: `Scene ${current.panels.length + 1}`,
      prompt: '',
      duration_sec: 5,
      media_type: 'image',
    }, current.chapters[0]?.id ?? null, current.panels.length);
    mutateProject(previous => ({ ...previous, panels: [...previous.panels, panel] }));
    setSelectedPanelId(panel.id);
    pushLocalLog('engine', 'info', `Added ${panel.title}.`);
  };

  const handleQuickExport = async (mode: 'single' | 'sequential', panelId: string | null) => {
    const current = projectRef.current;
    if (!current || !current.panels.length) return;
    const selectedExists = Boolean(panelId && current.panels.some(panel => panel.id === panelId));
    if (mode === 'single' && !selectedExists) {
      setStatusError('Select a scene before processing a single-clip GIF.');
      return;
    }
    const exportIds = mode === 'single' && panelId ? [panelId] : current.panels.map(panel => panel.id);
    const settings = { ...(current.settings_json || {}), generation_mode: mode, export_panel_ids: exportIds };
    const exportProject = { ...current, settings_json: settings };
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    try {
      const saved = await flushSave(exportProject);
      if (!saved) throw new Error('GIF Maker project settings could not be saved; export was not started.');
      const job = await api.startExport(current.id, {
        format: 'gif', width: current.width, height: current.height, target_size_mb: null,
      });
      setProject(previous => previous ? { ...previous, settings_json: settings, render_jobs: [job, ...previous.render_jobs] } : previous);
      pushLocalLog('engine', 'info', `Queued local GIF export for ${exportIds.length} scene(s) at ${current.global_fps} FPS.`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Local GIF export could not be queued.';
      setStatusError(message);
      pushLocalLog('engine', 'error', message);
    }
  };

  const handleBatchScript = async () => {
    if (!project || !batchScript.trim()) return;
    setBusyAi(true);
    setStatusError(null);
    pushLocalLog('engine', 'info', 'Running batch script-to-storyboard generation...');
    try {
      const res = await api.batchStoryboard({
        script: batchScript,
        seed: project.seed,
        width: project.width,
        height: project.height,
        generate_frames: true,
        comfy_settings: comfySettings,
      });
      const globalSpeed = project.speed || 1.0;
      const newStartSec = project.panels.reduce(
        (sum, p) => sum + Math.max(0.2, p.duration_sec / Math.max(0.1, p.speed * globalSpeed)),
        0,
      );
      const chapId = project.chapters[0]?.id ?? null;
      const created = res.panels.map((p, idx) => makePanelObject(p, chapId, project.panels.length + idx));
      mutateProject((prev) => ({
        ...prev,
        panels: [...prev.panels, ...created],
      }));
      if (created[0]) {
        setSelectedPanelId(created[0].id);
        setPlayheadSec(newStartSec);
        setShuttleRate(1);
        if (created[0].media_type === 'video') setPlaying(true);
      }
      pushLocalLog('engine', 'success', `Batch storyboard created ${created.length} panel(s).`);
      const batchAnimError = res.panels.map((p) => (p as { animation_error?: string }).animation_error).find(Boolean);
      if (batchAnimError) {
        const warnMsg = 'Some panels are still images - animation skipped: ' + batchAnimError;
        setStatusError(warnMsg);
        pushLocalLog('engine', 'warn', warnMsg);
      }
      setShowBatchGenerator(false);
      setBatchScript('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Batch storyboard generation failed';
      setStatusError(msg);
      pushLocalLog('engine', 'error', msg);
    } finally {
      setBusyAi(false);
    }
  };

  const handleSaveSnapshot = async () => {
    if (!project) return;
    await flushSave(project);
    const label = `Snapshot (${project.panels.length} panels · ${new Date().toLocaleTimeString()})`;
    const snap = await api.createSnapshot(project.id, label);
    setProject((prev) => (prev ? { ...prev, snapshots: [snap, ...prev.snapshots] } : prev));
    pushLocalLog('engine', 'success', `Saved ${label}`);
  };

  const handleRestoreSnapshot = async (snapshotId: string) => {
    if (!project || !snapshotId) return;
    const restored = await api.restoreSnapshot(project.id, snapshotId);
    setProject(restored);
    setSelectedPanelId(restored.panels[0]?.id ?? null);
    pushLocalLog('engine', 'info', `Restored snapshot ${snapshotId}`);
  };

  const handleStartExport = async (format: ExportFormat, targetMb: number | null) => {
    if (!project) return;
    await flushSave(project);
    const job = await api.startExport(project.id, {
      format,
      width: project.width,
      height: project.height,
      target_size_mb: targetMb,
    });
    setProject((prev) => (prev ? { ...prev, render_jobs: [job, ...prev.render_jobs] } : prev));
    pushLocalLog(
      'engine',
      'info',
      `Queued .${format.toUpperCase()} export (${project.width}x${project.height}${targetMb ? ` · target ${targetMb} MB` : ''})`,
    );
  };

  const handleRefreshCompression = async () => {
    const srcPanel = selectedPanel;
    if (!project || !srcPanel) return;
    const sourceUrl = srcPanel.first_frame_url || srcPanel.source_url;
    if (!sourceUrl) return;
    setCompressionBusy(true);
    try {
      const cmp = await api.getCompressionPreview({
        source_url: sourceUrl,
        panel_id: srcPanel.id,
        width: Math.min(640, project.width),
        height: Math.min(640, project.height),
        colors: project.palette_size,
        dither: project.dither_mode,
        palette_mode: project.palette_mode,
        lossy_level: project.lossy_level,
      });
      setCompressionPreview(cmp);
    } finally {
      setCompressionBusy(false);
    }
  };

  const handleAddChapter = () => {
    if (!project) return;
    const nextChap: StoryChapter = {
      id: `chap-${Date.now().toString(36)}`,
      title: `Act ${project.chapters.length + 1}`,
      sort_order: project.chapters.length,
      collapsed: false,
      batch_fps: null,
      batch_filter: '',
    };
    mutateProject((prev) => ({ ...prev, chapters: [...prev.chapters, nextChap] }));
  };

  const isViewingFinalPanel =
    Boolean(project && project.panels.length >= 2) &&
    (selectedPanel?.id === project?.panels[project.panels.length - 1]?.id ||
      activeSegment?.panel.id === project?.panels[project.panels.length - 1]?.id);
  const firstPanelFrameUrl = project?.panels[0]?.first_frame_url || project?.panels[0]?.proxy_url || '';

  const monitorPanel = activeSegment?.panel ?? selectedPanel;
  const monitorMotionClass = useMemo(() => {
    if (!monitorPanel) return '';
    switch (monitorPanel.motion_preset) {
      case 'slow_zoom_in':
        return 'scale-110 transition-transform duration-[4000ms] ease-linear';
      case 'pan_left':
        return '-translate-x-4 scale-110 transition-transform duration-[4000ms] ease-linear';
      case 'pan_right':
        return 'translate-x-4 scale-110 transition-transform duration-[4000ms] ease-linear';
      case 'handheld_shake':
        return 'scale-105 animate-pulse';
      case 'parallax':
        return 'scale-110';
      default:
        return '';
    }
  }, [monitorPanel]);

  const computeVideoOffsetSec = useCallback(
    (videoEl: HTMLVideoElement, panel: StoryPanel): number => {
      const seg = activeSegment && activeSegment.panel.id === panel.id ? activeSegment : null;
      const segProgressSec = seg ? Math.max(0, playheadSec - seg.start) : 0;
      const panelRate = Math.max(0.1, (panel.speed ?? 1) * (project?.speed ?? 1));
      const localElapsed = segProgressSec * panelRate;
      const clipDur =
        Number.isFinite(videoEl.duration) && videoEl.duration > 0.05
          ? videoEl.duration
          : Math.max(0.2, panel.duration_sec);
      const rawOffset = Math.max(0, panel.start_offset_sec || 0);
      return panel.reversed
        ? Math.max(0, clipDur - ((rawOffset + localElapsed) % clipDur))
        : (rawOffset + localElapsed) % clipDur;
    },
    [activeSegment, playheadSec, project?.speed],
  );

  // Drive HTML5 <video> play/pause/rate when playing state or monitorPanel changes
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !monitorPanel || monitorPanel.media_type !== 'video' || !monitorPanel.source_url) return;
    const effectiveDir = shuttleRate * (project?.loop_mode === 'ping_pong' ? pingPongDirRef.current : 1);
    const forwardPlay = playing && !isGeneratingLive && effectiveDir > 0 && !monitorPanel.reversed;
    const panelRate = Math.max(0.1, (monitorPanel.speed ?? 1) * (project?.speed ?? 1));
    if (forwardPlay) {
      videoEl.playbackRate = Math.max(0.25, Math.min(4, Math.abs(shuttleRate) * panelRate));
      const target = computeVideoOffsetSec(videoEl, monitorPanel);
      if (Math.abs(videoEl.currentTime - target) > 0.35) {
        try {
          videoEl.currentTime = target;
        } catch {
          // ignore if metadata not loaded yet
        }
      }
      if (videoEl.paused) {
        void videoEl.play().catch(() => {});
      }
    } else {
      if (!videoEl.paused) videoEl.pause();
    }
  }, [playing, isGeneratingLive, shuttleRate, monitorPanel, project?.speed, project?.loop_mode, computeVideoOffsetSec]);

  // Keep <video> frame synced when paused, scrubbing, reversing, or ping-pong bouncing back
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl || !monitorPanel || monitorPanel.media_type !== 'video' || !monitorPanel.source_url) return;
    const effectiveDir = shuttleRate * (project?.loop_mode === 'ping_pong' ? pingPongDirRef.current : 1);
    const forwardPlay = playing && !isGeneratingLive && effectiveDir > 0 && !monitorPanel.reversed;
    if (forwardPlay) return;
    const target = computeVideoOffsetSec(videoEl, monitorPanel);
    if (Math.abs(videoEl.currentTime - target) > 0.03) {
      try {
        videoEl.currentTime = target;
      } catch {
        // ignore if metadata not loaded yet
      }
    }
  }, [playheadSec, playing, isGeneratingLive, shuttleRate, monitorPanel, project?.loop_mode, computeVideoOffsetSec]);

  if (!project) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0B0D12] text-slate-300 p-6">
        <div className="space-y-3 text-center">
          <p className="text-sm font-medium">
            {statusError ? `Backend error: ${statusError}` : 'Loading GIF Maker Studio...'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex h-full min-h-0 w-full flex-col bg-[#0B0D12] text-slate-100 overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOverCanvas(true);
      }}
      onDragLeave={() => setDragOverCanvas(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOverCanvas(false);
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          void handleUploadFiles(e.dataTransfer.files);
        }
      }}
    >
      {/* Studio Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 bg-[#10141D] px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-sm font-bold tracking-tight text-slate-100 whitespace-nowrap" style={{ fontFamily: 'var(--font-display)' }}>
            GIF Maker
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <input
            type="text"
            value={project.title}
            onChange={(e) => updateProjectFields({ title: e.target.value })}
            aria-label="Project title"
            className="w-44 sm:w-56 rounded border border-transparent hover:border-slate-700 focus:border-amber-500 bg-transparent px-2 py-1 text-xs font-medium text-slate-100 outline-none"
          />
          <select
            value={project.id}
            onChange={async (e) => {
              const p = await api.getProject(e.target.value);
              setProject(p);
              setSelectedPanelId(p.panels[0]?.id ?? null);
            }}
            aria-label="Switch project"
            className="rounded border border-slate-800 bg-[#0B0D12] px-2 py-1 text-xs text-slate-300"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={async () => {
              const p = await api.createProject(`Story ${projects.length + 1}`);
              setProject(p);
              setProjects((prev) => [{ id: p.id, title: p.title, panel_count: 0, total_duration_sec: 0, updated_at: p.updated_at }, ...prev]);
              setSelectedPanelId(null);
            }}
            className="rounded border border-slate-700 bg-[#151A25] px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            New Story
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="text-slate-400 whitespace-nowrap">
            AI: {health?.ai.comfyui_online ? 'ComfyUI Ready' : 'Procedural Fallback (ComfyUI Offline)'}
          </span>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <span className="text-slate-400 tabular-nums whitespace-nowrap">
            {saveState === 'saving' ? 'Saving to SQLite...' : saveState === 'error' ? 'Save failed' : 'Auto-saved locally'}
          </span>

          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-[#151A25] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <History className="w-3.5 h-3.5 text-amber-400" />
            <span>Save Snapshot</span>
          </button>

          {project.snapshots.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) void handleRestoreSnapshot(e.target.value);
                e.target.value = '';
              }}
              aria-label="Restore saved snapshot"
              className="max-w-44 rounded border border-slate-800 bg-[#0B0D12] px-2 py-1.5 text-xs text-slate-300"
            >
              <option value="" disabled>
                Restore ({project.snapshots.length})
              </option>
              {project.snapshots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <GifMakerQuickLayout
        project={project}
        selectedPanel={selectedPanel}
        comfySettings={comfySettings}
        comfyCatalog={comfyCatalog}
        busyAi={busyAi}
        busyUpload={busyUpload}
        sourceMode={quickSourceMode}
        onSourceModeChange={setQuickSourceMode}
        onSelectPanel={setSelectedPanelId}
        onUpdateProject={updateProjectFields}
        onUpdatePanel={updatePanelFields}
        onUpdateComfySettings={patch => updateComfySettings({ ...comfySettings, ...patch })}
        onUpload={() => quickFileInputRef.current?.click()}
        onOpenModels={() => {
          setShowModelsModal(true);
          void refreshComfyCatalog();
          void refreshComfyStats();
        }}
        onGenerateSelected={() => void handleGenerateSelectedScene()}
        onGenerateSequence={() => void handleGenerateSceneSequence()}
        onAddScene={handleAddScene}
        onDuplicateScene={() => { if (selectedPanel) handleDuplicatePanel(selectedPanel, false); }}
        onDeleteScene={() => { if (selectedPanel) handleDeletePanel(selectedPanel.id); }}
        onStartExport={handleQuickExport}
      />
      <input
        ref={quickFileInputRef}
        type="file"
        multiple
        accept="video/mp4,video/quicktime,video/webm,image/png,image/jpeg,image/webp,image/gif,.mp4,.mov,.webm,.png,.jpg,.jpeg,.webp,.gif"
        className="hidden"
        onChange={event => {
          if (event.target.files) void handleUploadFiles(event.target.files);
          event.target.value = '';
        }}
      />

      <details className="mx-3 mb-3 rounded-lg border border-slate-800 bg-[#0B0F17]">
        <summary className="cursor-pointer px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200">
          Advanced generation tools · Script-to-Storyboard · VRAM · Quick exports
        </summary>
      {/* Creation Entry Bar: Prompt + Batch Script + Upload + Character/Seed Locks */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-800/80 bg-[#0E121A] px-4 py-2 shrink-0">
        <div className="flex flex-1 min-w-64 items-center gap-2">
          <input
            type="text"
            value={storyPrompt}
            onChange={(e) => setStoryPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !busyAi) void handleGenerateFromPrompt();
            }}
            placeholder="Describe opening scene or next story beat..."
            className="flex-1 rounded-md border border-slate-700 bg-[#0B0D12] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 outline-none"
          />
          <button
            type="button"
            disabled={busyAi || !storyPrompt.trim()}
            onClick={() => void handleGenerateFromPrompt()}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-slate-950 whitespace-nowrap shrink-0"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>{busyAi ? 'Generating...' : 'Generate Panel'}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowBatchGenerator((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#151A25] px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Script-to-Storyboard</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowModelsModal(true);
              void refreshComfyCatalog();
              void refreshComfyStats();
            }}
            title="Configure ComfyUI checkpoints, UNET/GGUF, CLIP text encoders, VAE, LoRA, samplers, RIFE, I2V continuity, and LTX/Wan video engine"
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#151A25] px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-500/50 hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-cyan-400" />
            <span>Models: {formatComfySummary(comfySettings)}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              updateComfySettings({
                ...comfySettings,
                i2v_use_final_frame: !comfySettings.i2v_use_final_frame,
              })
            }
            title="Chain sequential Story I2V animations directly from the previous panel's final frame"
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[11px] whitespace-nowrap shrink-0 ${
              comfySettings.i2v_use_final_frame
                ? 'border-cyan-500/55 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 bg-[#151A25] text-slate-400 hover:text-slate-200'
            }`}
          >
            <span>Final Frame I2V</span>
          </button>

          <select
            value={comfySettings.video_rife_multiplier}
            onChange={(e) =>
              updateComfySettings({
                ...comfySettings,
                video_rife_multiplier: Number(e.target.value) as 1 | 2 | 4,
              })
            }
            title="RIFE optical flow frame interpolation multiplier"
            aria-label="RIFE interpolation multiplier"
            className="rounded-md border border-slate-700 bg-[#151A25] px-2 py-1.5 text-[11px] font-mono text-slate-200"
          >
            <option value={1}>RIFE Off</option>
            <option value={2}>RIFE 2x</option>
            <option value={4}>RIFE 4x</option>
          </select>

          <button
            type="button"
            disabled={purgeBusy}
            onClick={() => void handleFreeVram()}
            title="Unload ComfyUI models and purge GPU VRAM"
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#151A25] px-2 py-1.5 text-[11px] text-slate-200 hover:border-rose-500/50 hover:text-rose-200 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Flame className="w-3.5 h-3.5 text-rose-400" />
            <span>{purgeBusy ? 'Purging…' : 'VRAM Purge'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            disabled={busyUpload}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#151A25] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{busyUpload ? 'Processing...' : 'Upload Media'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,video/*,.gif"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={splitScenesOnUpload}
              onChange={(e) => setSplitScenesOnUpload(e.target.checked)}
              className="accent-amber-500"
            />
            <span>Split Video Scenes</span>
          </label>
          {splitScenesOnUpload && (
            <input
              type="number"
              min={0.05}
              max={0.9}
              step={0.05}
              value={sceneThreshold}
              onChange={(e) => setSceneThreshold(Number(e.target.value) || 0.28)}
              title="FFmpeg scene change detection sensitivity"
              className="w-14 rounded border border-slate-700 bg-[#0B0D12] px-1.5 py-1 font-mono tabular-nums text-[11px] text-slate-200"
            />
          )}

          {/* Character & Seed Consistency Lock */}
          <div className="flex items-center gap-1.5 border-l border-slate-800 pl-2">
            <button
              type="button"
              onClick={() => updateProjectFields({ lock_seed: !project.lock_seed })}
              title="Lock AI generation seed across panels"
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] whitespace-nowrap ${
                project.lock_seed
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-slate-700 bg-[#151A25] text-slate-400'
              }`}
            >
              {project.lock_seed ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              <span>Seed</span>
            </button>
            <input
              type="number"
              value={project.seed}
              onChange={(e) => updateProjectFields({ seed: Number(e.target.value) || 0 })}
              aria-label="Global consistency seed"
              className="w-20 rounded border border-slate-700 bg-[#0B0D12] px-2 py-1 font-mono tabular-nums text-[11px] text-slate-200"
            />
            <button
              type="button"
              onClick={() => {
                if (!project.lock_character && !project.ref_image_url) {
                  refImageInputRef.current?.click();
                } else {
                  updateProjectFields({ lock_character: !project.lock_character });
                }
              }}
              title="Pin character/style reference image across panels"
              className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] whitespace-nowrap ${
                project.lock_character
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-slate-700 bg-[#151A25] text-slate-300'
              }`}
            >
              <ImageIcon className="w-3 h-3" />
              <span>{project.lock_character ? 'Style Locked' : 'Pin Ref'}</span>
            </button>
            <input
              ref={refImageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const res = await api.uploadMedia(file, { projectId: project.id, splitScenes: false });
                const url = res.panels[0]?.source_url || '';
                if (url) updateProjectFields({ ref_image_url: url, lock_character: true });
                e.target.value = '';
              }}
            />
          </div>

          {/* Quick One-Click Export & Audio Stitcher Bar */}
          <div className="flex items-center gap-1 border-l border-slate-800 pl-2">
            {(['gif', 'mp4', 'apng'] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={project.panels.length === 0}
                onClick={() => void handleStartExport(fmt, null)}
                title={`Quick export timeline as .${fmt.toUpperCase()}`}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] font-semibold uppercase text-slate-200 hover:border-amber-500/50 hover:text-amber-200 disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="w-3 h-3 text-amber-400" />
                <span>{fmt}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                const completedOutput =
                  project.render_jobs.find(
                    (j) => j.status === 'completed' && j.output_url && (j.format === 'mp4' || j.format === 'webm' || j.format === 'gif'),
                  )?.output_url ||
                  monitorPanel?.source_url ||
                  '';
                setMuxVideoUrl(completedOutput);
                setMuxError(null);
                setMuxResultUrl(null);
                setShowMuxModal(true);
              }}
              title="Stitch an audio track (.mp3/.wav) onto an MP4 or GIF render"
              className="inline-flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20 whitespace-nowrap"
            >
              <Music className="w-3 h-3" />
              <span>Mux Audio</span>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Multi-line Batch Script-to-Storyboard Panel */}
      {showBatchGenerator && (
        <div className="border-b border-slate-800 bg-[#121722] px-4 py-3 space-y-2 shrink-0">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-slate-200">
              Batch Storyboard Generator (Splits into 4–10 Editable Storyboard Panels)
            </h3>
            <button
              type="button"
              onClick={() => setShowBatchGenerator(false)}
              className="text-xs text-slate-400 hover:text-slate-200"
            >
              Close
            </button>
          </div>
          <textarea
            rows={3}
            value={batchScript}
            onChange={(e) => setBatchScript(e.target.value)}
            placeholder={"Paste a plot summary or one scene per line...\nWide shot of neon train station in rain\nHero steps onto platform holding glowing lantern\nClose-up of mechanical pocket watch ticking\nTrain doors close and reflect opening frame"}
            className="w-full rounded-md border border-slate-700 bg-[#0B0D12] p-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-500 outline-none"
          />
          <div className="flex justify-end">
            <button
              type="button"
              disabled={busyAi || !batchScript.trim()}
              onClick={handleBatchScript}
              className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-slate-950"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{busyAi ? 'Building Panels...' : 'Generate 4–10 Storyboard Panels'}</span>
            </button>
          </div>
        </div>
      )}
      </details>

      {statusError && (
        <div className="mx-4 mt-2 rounded border border-red-500/40 bg-red-950/30 px-3 py-1.5 text-xs text-red-200 shrink-0">
          {statusError}
        </div>
      )}

      <details className="mx-3 mb-3 rounded-lg border border-slate-800 bg-[#0B0F17]">
        <summary className="cursor-pointer px-3 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 hover:text-slate-200">
          Advanced storyboard preview · Timeline · Live Action Feed
        </summary>
      {/* Main Workspace: full storyboard editor, preview monitor and timeline */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-auto">
        <aside className="w-full shrink-0 border-b border-slate-800/90 bg-[#10141D] p-4 space-y-4 lg:w-[min(35vw,36rem)] lg:border-b-0 lg:border-r">
<section className="space-y-3 rounded-lg border border-slate-800 bg-[#0C1017] p-3">
            <div><h3 className="text-xs font-semibold text-slate-100">Generation Controls</h3><p className="mt-1 text-[10px] text-slate-500">Choose how the selected scene is generated. These controls update the same saved ComfyUI settings used by the full Models panel.</p></div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block text-[10px] text-slate-400">Generation Mode
                <select className="mt-1 w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-xs text-slate-100" value={comfySettings.video_engine} onChange={e => { const nextEngine = e.target.value as ComfyUiGenerationSettings['video_engine']; const patch: Partial<ComfyUiGenerationSettings> = { video_engine: nextEngine }; if (nextEngine === 'wan_i2v' || nextEngine === 'wan_t2v') { if (comfySettings.video_clip_type === 'ltxv') patch.video_clip_type = 'wan'; if (comfySettings.video_shift === 0) patch.video_shift = 8; } else if (nextEngine === 'ltxv' || nextEngine === 'auto') { if (comfySettings.video_clip_type === 'wan') patch.video_clip_type = 'ltxv'; } updateComfySettings({ ...comfySettings, ...patch }); }}>
                  <option value="auto">Auto · LTX-Video I2V</option><option value="ltxv">LTX-Video · Image-to-Video</option><option value="wan_i2v">Wan · Image-to-Video</option><option value="wan_t2v">Wan · Text-to-Video</option><option value="none">Still image only</option>
                </select>
              </label>
              <label className="block text-[10px] text-slate-400">Scene Select
                <select className="mt-1 w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-xs text-slate-100" value={selectedPanel?.chapter_id ?? project.chapters.find(chapter => project.panels.some(panel => panel.chapter_id === chapter.id))?.id ?? ''} onChange={e => { const panel = project.panels.find(item => item.chapter_id === e.target.value); setSelectedPanelId(panel?.id ?? null); }}>
                  {project.chapters.filter(chapter => project.panels.some(panel => panel.chapter_id === chapter.id)).map(chapter => <option key={chapter.id} value={chapter.id}>{cleanChapterTitle(chapter.title)}</option>)}
                </select>
              </label>
            </div>
          </section>
          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
            <div><h3 className="text-xs font-semibold text-slate-200">Scene / Panel Inspector</h3><p className="mt-1 text-[10px] text-slate-500">Edit the selected storyboard panel. Related settings pair horizontally; prompts and text editors use the full available width.</p></div>
            {selectedPanel && (
              <span className="text-[11px] font-mono tabular-nums text-slate-400">
                Seed {selectedPanel.seed}
              </span>
            )}
          </div>

          {selectedPanel ? (
            <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-slate-400">Title</span>
                <input
                  type="text"
                  value={selectedPanel.title}
                  onChange={(e) => updatePanelFields(selectedPanel.id, { title: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 text-slate-100"
                />
              </label>

              <label className="block space-y-1 sm:col-span-2">
                <span className="text-slate-400">Story Prompt</span>
                <textarea
                  rows={2}
                  value={selectedPanel.prompt}
                  onChange={(e) => updatePanelFields(selectedPanel.id, { prompt: e.target.value })}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 text-slate-100"
                />
              </label>

              <button
                type="button"
                disabled={busyAi}
                onClick={() => void handleGenerateFromPrompt(selectedPanel)}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-1.5 text-xs font-semibold text-slate-950"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Continue Story From This Panel</span>
              </button>

              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-slate-400">
                  <span>Panel Duration</span>
                  <span className="font-mono tabular-nums text-slate-200">{selectedPanel.duration_sec.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={120}
                  step={0.5}
                  value={Math.min(120, selectedPanel.duration_sec)}
                  onChange={(e) => updatePanelFields(selectedPanel.id, { duration_sec: Number(e.target.value) })}
                  className="w-full accent-amber-500"
                />
                <input
                  type="number"
                  min={0.2}
                  max={3600}
                  step={0.5}
                  value={selectedPanel.duration_sec}
                  onChange={(e) =>
                    updatePanelFields(selectedPanel.id, {
                      duration_sec: Math.max(0.2, Math.min(3600, Number(e.target.value) || 1)),
                    })
                  }
                  aria-label="Exact duration in seconds up to 3600"
                  className="w-full rounded border border-slate-800 bg-[#0B0D12] px-2 py-1 font-mono tabular-nums text-[11px] text-slate-300"
                />
              </div>

              <div className="space-y-1.5 pt-1">
                <span className="text-slate-400 flex items-center gap-1">
                  <Camera className="w-3.5 h-3.5 text-amber-400" />
                  <span>Auto-Motion Preset</span>
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {MOTION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updatePanelFields(selectedPanel.id, { motion_preset: preset.id })}
                      className={`rounded border px-2 py-1 text-[11px] text-left transition-colors ${
                        selectedPanel.motion_preset === preset.id
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                          : 'border-slate-800 bg-[#0B0D12] text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-3">
                <span className="text-slate-300 font-medium block">Animated Kinetic Caption</span>
                <input
                  type="text"
                  value={selectedPanel.caption_text}
                  onChange={(e) => updatePanelFields(selectedPanel.id, { caption_text: e.target.value })}
                  placeholder="Optional auto-contrast subtitle..."
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 text-slate-100"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  {CAPTION_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => updatePanelFields(selectedPanel.id, { caption_style: st.id })}
                      className={`rounded border px-2 py-1 text-[11px] transition-colors ${
                        selectedPanel.caption_style === st.id
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                          : 'border-slate-800 bg-[#0B0D12] text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-3">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-slate-300 font-medium">
                    <Type className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Draggable Meme Text Overlay</span>
                  </span>
                  {selectedPanel.meme_text?.trim() && (
                    <button
                      type="button"
                      onClick={() => updatePanelFields(selectedPanel.id, { meme_text: '', meme_x_pct: 50, meme_y_pct: 88 })}
                      className="text-[10px] text-slate-400 hover:text-slate-200"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={selectedPanel.meme_text ?? ''}
                  onChange={(e) => updatePanelFields(selectedPanel.id, { meme_text: e.target.value })}
                  placeholder="Top/Bottom Meme text (drag on preview)..."
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 text-slate-100"
                />
                <div className="grid grid-cols-4 gap-1.5">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Size</span>
                    <input
                      type="number"
                      min={14}
                      max={96}
                      value={selectedPanel.meme_size ?? 36}
                      onChange={(e) => updatePanelFields(selectedPanel.id, { meme_size: Math.max(14, Math.min(96, Number(e.target.value) || 36)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-1.5 py-1 font-mono tabular-nums text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Stroke</span>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      value={selectedPanel.meme_stroke ?? 3}
                      onChange={(e) => updatePanelFields(selectedPanel.id, { meme_stroke: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-1.5 py-1 font-mono tabular-nums text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">X %</span>
                    <input
                      type="number"
                      min={5}
                      max={95}
                      value={selectedPanel.meme_x_pct ?? 50}
                      onChange={(e) => updatePanelFields(selectedPanel.id, { meme_x_pct: Math.max(5, Math.min(95, Number(e.target.value) || 50)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-1.5 py-1 font-mono tabular-nums text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Y %</span>
                    <input
                      type="number"
                      min={5}
                      max={95}
                      value={selectedPanel.meme_y_pct ?? 88}
                      onChange={(e) => updatePanelFields(selectedPanel.id, { meme_y_pct: Math.max(5, Math.min(95, Number(e.target.value) || 88)) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-1.5 py-1 font-mono tabular-nums text-[11px] text-slate-100"
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-800 pt-3">
                <span className="text-slate-300 font-medium block">Frame-Accurate Trim &amp; Panel RIFE</span>
                <div className="grid grid-cols-3 gap-1.5">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Start Frame</span>
                    <input
                      type="number"
                      min={0}
                      value={selectedPanel.trim_start_frame ?? 0}
                      onChange={(e) => updatePanelFields(selectedPanel.id, { trim_start_frame: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-1.5 py-1 font-mono tabular-nums text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">End Frame</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="0 = All"
                      value={selectedPanel.trim_end_frame ?? 0}
                      onChange={(e) => updatePanelFields(selectedPanel.id, { trim_end_frame: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-1.5 py-1 font-mono tabular-nums text-[11px] text-slate-100"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">RIFE VFI</span>
                    <select
                      value={selectedPanel.rife_multiplier ?? 1}
                      onChange={(e) => updatePanelFields(selectedPanel.id, { rife_multiplier: Number(e.target.value) || 1 })}
                      className="w-full rounded border border-slate-700 bg-[#0B0D12] px-1.5 py-1 font-mono text-[11px] text-slate-100"
                    >
                      <option value={1}>1x Off</option>
                      <option value={2}>2x</option>
                      <option value={4}>4x</option>
                    </select>
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3">
                <label className="space-y-1">
                  <span className="text-slate-400">Chapter</span>
                  <select
                    value={selectedPanel.chapter_id ?? ''}
                    onChange={(e) => updatePanelFields(selectedPanel.id, { chapter_id: e.target.value || null })}
                    className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1 text-slate-200"
                  >
                    {project.chapters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {cleanChapterTitle(c.title)}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-400">Transition</span>
                  <select
                    value={selectedPanel.transition_type}
                    onChange={(e) => updatePanelFields(selectedPanel.id, { transition_type: e.target.value as TransitionType })}
                    className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1 text-slate-200"
                  >
                    <option value="cut">Cut</option>
                    <option value="crossfade">Crossfade</option>
                    <option value="ease_loop">Ease Loop</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleDuplicatePanel(selectedPanel, true)}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded border border-slate-700 bg-[#151A25] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800"
                >
                  <RotateCcw className="w-3 h-3 text-amber-400" />
                  <span>Duplicate & Reverse</span>
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Select or add a panel to configure motion, captions, and timing.</p>
          )}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden lg:min-h-0">
          {/* Program Monitor (Preview + Draggable Meme Overlay + Transport + Docked Jinky LiveActionFeed) */}
          <div
            className={`relative flex-1 min-h-52 flex flex-col bg-[#080A0E] overflow-hidden ${
              dragOverCanvas ? 'ring-2 ring-inset ring-amber-500/70' : ''
            }`}
          >
            <div className="relative flex-1 min-h-0 flex flex-col items-center justify-center p-3 overflow-hidden">
              {/* Simple Always-Visible Aspect / Speed / Loop Presets */}
              <div className="absolute left-4 top-3 z-10 flex flex-wrap items-center gap-1.5">
                {(['16:9', '9:16', '1:1'] as AspectRatioPreset[]).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => updateProjectFields({ aspect_ratio: ratio, ...ASPECT_MAP[ratio] })}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                      project.aspect_ratio === ratio
                        ? 'bg-amber-500 text-slate-950'
                        : 'bg-[#141822]/90 text-slate-300 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {ratio}
                  </button>
                ))}

                <select
                  value={project.speed}
                  onChange={(e) => updateProjectFields({ speed: Number(e.target.value) })}
                  aria-label="Global playback speed"
                  className="rounded border border-slate-800 bg-[#141822]/90 px-2 py-1 text-[11px] text-slate-200"
                >
                  <option value={0.5}>0.5x Speed</option>
                  <option value={1}>1.0x Normal</option>
                  <option value={1.5}>1.5x Speed</option>
                  <option value={2}>2.0x Fast</option>
                </select>

                <select
                  value={project.loop_mode}
                  onChange={(e) => updateProjectFields({ loop_mode: e.target.value as LoopMode })}
                  aria-label="Loop playback mode"
                  className="rounded border border-slate-800 bg-[#141822]/90 px-2 py-1 text-[11px] text-slate-200"
                >
                  <option value="infinite">Infinite Loop</option>
                  <option value="ping_pong">Ping-Pong / Boomerang</option>
                  <option value="once">Play Once</option>
                </select>
              </div>

              {/* Media Badge & Onion Skinning Overlay Controls */}
              <div className="absolute right-4 top-3 z-10 flex flex-wrap items-center justify-end gap-2">
                {!isGeneratingLive && monitorPanel && (monitorPanel.source_url || monitorPanel.proxy_url) && (
                  <div
                    title={monitorPanel.ai_provider ? `Provider: ${monitorPanel.ai_provider}` : undefined}
                    className="flex items-center gap-2 rounded border border-slate-800 bg-[#141822]/90 px-2.5 py-1 text-[11px] text-slate-200"
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        monitorPanel.media_type === 'video'
                          ? playing
                            ? 'bg-emerald-400 animate-pulse'
                            : 'bg-cyan-400'
                          : 'bg-amber-400'
                      }`}
                    />
                    <span className="font-medium">
                      {monitorPanel.media_type === 'video'
                        ? monitorPanel.ai_provider.includes('wan-i2v')
                          ? 'Wan I2V MP4'
                          : monitorPanel.ai_provider.includes('wan-t2v')
                            ? 'Wan T2V MP4'
                            : monitorPanel.ai_provider.includes('ltx')
                              ? 'LTX-Video MP4'
                              : 'Video MP4'
                        : monitorPanel.media_type === 'gif'
                          ? 'GIF Clip'
                          : 'Still Image'}
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono tabular-nums text-slate-300">
                      {monitorPanel.duration_sec.toFixed(2)}s
                    </span>
                    <span className="text-slate-500">·</span>
                    <span className={playing ? 'text-emerald-300' : 'text-slate-400'}>
                      {playing ? 'Playing' : 'Paused'}
                    </span>
                  </div>
                )}

                {firstPanelFrameUrl && isViewingFinalPanel && !isGeneratingLive && (
                  <div className="flex items-center gap-2 rounded border border-slate-800 bg-[#141822]/90 px-2.5 py-1 text-[11px] text-slate-200">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={onionSkinEnabled}
                        onChange={(e) => setOnionSkinEnabled(e.target.checked)}
                        className="accent-amber-500"
                      />
                      <Eye className="w-3.5 h-3.5 text-amber-400" />
                      <span>Onion Skin (Frame 1)</span>
                    </label>
                    {onionSkinEnabled && (
                      <input
                        type="range"
                        min={0.1}
                        max={0.7}
                        step={0.05}
                        value={onionOpacity}
                        onChange={(e) => setOnionOpacity(Number(e.target.value))}
                        className="w-16 accent-amber-500"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* Monitor Frame Stage (Live Generation + Final Animated Playback + Draggable Meme Text) */}
              {isGeneratingLive || (monitorPanel && (monitorPanel.source_url || monitorPanel.proxy_url)) ? (
                <div
                  ref={monitorStageRef}
                  onPointerMove={(e) => {
                    const drag = memeDraggingRef.current;
                    const stageEl = monitorStageRef.current;
                    if (!drag || !stageEl) return;
                    drag.moved = true;
                    const rect = stageEl.getBoundingClientRect();
                    if (rect.width <= 0 || rect.height <= 0) return;
                    const xPct = Math.round(Math.max(5, Math.min(95, ((e.clientX - rect.left) / rect.width) * 100)));
                    const yPct = Math.round(Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100)));
                    updatePanelFields(drag.panelId, { meme_x_pct: xPct, meme_y_pct: yPct });
                  }}
                  onPointerUp={() => {
                    if (memeDraggingRef.current) {
                      window.setTimeout(() => {
                        memeDraggingRef.current = null;
                      }, 0);
                    }
                  }}
                  onClick={() => {
                    if (memeDraggingRef.current?.moved) return;
                    if (!isGeneratingLive && monitorPanel) {
                      setShuttleRate(1);
                      setPlaying((p) => !p);
                    }
                  }}
                  className={`relative max-h-full max-w-full overflow-hidden rounded-md border border-slate-800 bg-black shadow-xl ${
                    !isGeneratingLive && monitorPanel ? 'cursor-pointer' : ''
                  }`}
                  style={{
                    aspectRatio: `${project.width} / ${project.height}`,
                    height: project.aspect_ratio === '9:16' ? '82%' : '78%',
                  }}
                >
                  {isGeneratingLive ? (
                    <>
                      {liveRun?.active && live.preview ? (
                        <img
                          src={live.preview}
                          alt="Live generation preview"
                          className="h-full w-full object-cover"
                        />
                      ) : monitorPanel && (monitorPanel.first_frame_url || monitorPanel.source_url || monitorPanel.proxy_url) ? (
                        <img
                          src={monitorPanel.first_frame_url || monitorPanel.proxy_url || monitorPanel.source_url}
                          alt={monitorPanel.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover opacity-35"
                        />
                      ) : null}

                      {!(liveRun?.active && live.preview) && (
                        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 px-4 text-center">
                          <Loader2 className="h-7 w-7 animate-spin text-cyan-400" />
                          <span className="text-xs font-medium text-slate-200">
                            {liveRun?.stageLabel || 'Starting ComfyUI generation…'}
                          </span>
                          {liveRun?.nodeLabel && (
                            <span className="text-[11px] text-slate-400">
                              {liveRun.nodeLabel}
                              {liveRun.steps > 0 ? ` (${liveRun.step}/${liveRun.steps})` : ''}
                            </span>
                          )}
                        </div>
                      )}

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="absolute inset-x-0 bottom-0 z-20 border-t border-slate-800/90 bg-slate-950/88 px-3 py-1.5 backdrop-blur-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="truncate font-medium text-slate-100">
                            {liveRun?.stageLabel || 'Generating panel'}
                            {liveRun?.nodeLabel ? ` · ${liveRun.nodeLabel}` : ''}
                            {liveRun && liveRun.steps > 0 ? ` · step ${liveRun.step}/${liveRun.steps}` : ''}
                            {liveRun?.iterPerSec && liveRun.iterPerSec > 0 ? (
                              <span className="ml-1.5 font-mono text-cyan-300 tabular-nums">
                                ·{' '}
                                {liveRun.iterPerSec >= 1
                                  ? `${liveRun.iterPerSec.toFixed(2)} it/s`
                                  : `${(liveRun.secPerIter ?? 1 / liveRun.iterPerSec).toFixed(1)} s/it (${liveRun.iterPerSec.toFixed(2)} it/s)`}
                                {liveRun.stepEtaSec && liveRun.stepEtaSec > 0
                                  ? ` · ETA ${
                                      liveRun.stepEtaSec >= 60
                                        ? `${Math.floor(liveRun.stepEtaSec / 60)}m ${Math.round(liveRun.stepEtaSec % 60)}s`
                                        : `${Math.round(liveRun.stepEtaSec)}s`
                                    }`
                                  : ''}
                              </span>
                            ) : null}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {liveRun?.startedAt && (
                              <span className="font-mono tabular-nums text-slate-400">
                                {fmtLiveElapsed(liveNow - liveRun.startedAt)}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void (liveRun?.cancelling ? api.resetLiveRun() : api.interruptGeneration())
                              }
                              title={liveRun?.cancelling ? 'Force-clear a stuck cancellation state' : 'Cancel generation'}
                              className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-100 hover:bg-amber-500/25"
                            >
                              <Ban className="h-3 w-3" />
                              <span>{liveRun?.cancelling ? 'Force Reset' : 'Cancel'}</span>
                            </button>
                          </div>
                        </div>
                        <div className="mt-1 h-1 w-full overflow-hidden rounded bg-slate-800">
                          <div
                            className="h-full rounded bg-cyan-400 transition-[width] duration-150"
                            style={{
                              width: `${
                                liveRun && liveRun.steps > 0
                                  ? Math.min(100, Math.round((liveRun.step / liveRun.steps) * 100))
                                  : liveRun?.stages?.encode === 'active'
                                    ? 92
                                    : liveRun?.stages?.animate === 'active'
                                      ? 55
                                      : 20
                              }%`,
                            }}
                          />
                        </div>
                      </div>
                    </>
                  ) : monitorPanel && monitorPanel.media_type === 'video' && monitorPanel.source_url ? (
                    <video
                      ref={videoRef}
                      key={`${monitorPanel.id}:${monitorPanel.source_url}`}
                      src={monitorPanel.source_url}
                      poster={monitorPanel.first_frame_url || monitorPanel.proxy_url || undefined}
                      muted
                      playsInline
                      preload="auto"
                      loop={project.loop_mode === 'infinite' && timelineMeta.segments.length === 1 && !monitorPanel.reversed}
                      onLoadedMetadata={(e) => {
                        const el = e.currentTarget;
                        const offset = computeVideoOffsetSec(el, monitorPanel);
                        try {
                          el.currentTime = offset;
                        } catch {
                          // ignore seek error on initial load
                        }
                        const effectiveDir = shuttleRate * (project.loop_mode === 'ping_pong' ? pingPongDirRef.current : 1);
                        if (playing && effectiveDir > 0 && !monitorPanel.reversed) {
                          el.playbackRate = Math.max(0.25, Math.min(4, Math.abs(shuttleRate) * (monitorPanel.speed ?? 1) * (project.speed ?? 1)));
                          void el.play().catch(() => {});
                        }
                      }}
                      className={`h-full w-full object-cover ${playing ? monitorMotionClass : ''}`}
                    />
                  ) : monitorPanel ? (
                    <img
                      src={monitorPanel.first_frame_url || monitorPanel.source_url || monitorPanel.proxy_url}
                      alt={monitorPanel.title}
                      referrerPolicy="no-referrer"
                      className={`h-full w-full object-cover ${playing ? monitorMotionClass : ''}`}
                    />
                  ) : null}

                  {/* Seamless Loop Onion Skin Ghost Overlay */}
                  {!isGeneratingLive && onionSkinEnabled && isViewingFinalPanel && firstPanelFrameUrl && (
                    <img
                      src={firstPanelFrameUrl}
                      alt="Onion skin Frame 1 overlay"
                      referrerPolicy="no-referrer"
                      style={{ opacity: onionOpacity }}
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover mix-blend-screen"
                    />
                  )}

                  {/* Kinetic Caption Auto-Contrast Overlay */}
                  {!isGeneratingLive && monitorPanel?.caption_text.trim() && (
                    <div className="pointer-events-none absolute inset-x-4 bottom-4 text-center">
                      <span
                        className={`inline-block px-3 py-1 text-base sm:text-xl font-bold text-white ${
                          monitorPanel.caption_style === 'glitch' ? 'tracking-wider' : ''
                        }`}
                        style={{
                          textShadow: '0 2px 6px rgba(0,0,0,0.95), -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000',
                        }}
                      >
                        {monitorPanel.caption_text}
                      </span>
                    </div>
                  )}

                  {/* Draggable Meme Text Overlay */}
                  {!isGeneratingLive && monitorPanel?.meme_text?.trim() && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        e.currentTarget.setPointerCapture(e.pointerId);
                        memeDraggingRef.current = { panelId: monitorPanel.id, moved: false };
                      }}
                      title="Drag to position Meme text overlay on canvas"
                      style={{
                        left: `${monitorPanel.meme_x_pct ?? 50}%`,
                        top: `${monitorPanel.meme_y_pct ?? 88}%`,
                        transform: 'translate(-50%, -50%)',
                        fontSize: `${Math.max(12, Math.round((monitorPanel.meme_size ?? 36) * 0.65))}px`,
                        WebkitTextStroke: `${Math.max(0, (monitorPanel.meme_stroke ?? 3) * 0.65)}px #000`,
                        textShadow: '0 2px 6px rgba(0,0,0,0.95)',
                      }}
                      className="absolute z-10 max-w-[90%] cursor-grab active:cursor-grabbing select-none text-center font-black uppercase leading-tight tracking-wide text-white"
                    >
                      {monitorPanel.meme_text}
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 text-center max-w-md rounded-lg border border-dashed border-slate-800 bg-[#0D1017] p-8">
                  <Film className="w-8 h-8 text-amber-500/80" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-slate-200">Drop Video, GIF, or Images Anywhere</h3>
                    <p className="text-xs text-slate-400">
                      Upload local clips to auto-split scenes, or type an opening prompt above to build your story panel by panel.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 hover:bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Select Local Media</span>
                  </button>
                </div>
              )}

              {/* Transport & Proxy Scrubber Bar */}
              <div className="mt-2.5 flex w-full max-w-4xl items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setPlayheadSec(0)}
                  title="Jump to start"
                  className="rounded border border-slate-800 bg-[#141822] p-1.5 text-slate-300 hover:text-white"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShuttleRate(1);
                    setPlaying((p) => !p);
                  }}
                  title="Play / Pause (Space)"
                  className="rounded bg-amber-500 hover:bg-amber-400 p-1.5 text-slate-950"
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleSplitAtPlayhead}
                  title="Split active panel at playhead (C)"
                  className="inline-flex items-center gap-1 rounded border border-slate-800 bg-[#141822] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                >
                  <Scissors className="w-3 h-3" />
                  <span>Split (C)</span>
                </button>

                <input
                  type="range"
                  min={0}
                  max={Math.max(0.1, timelineMeta.totalDurationSec)}
                  step={0.05}
                  value={Math.min(playheadSec, timelineMeta.totalDurationSec)}
                  onChange={(e) => {
                    setPlaying(false);
                    setPlayheadSec(Number(e.target.value));
                  }}
                  aria-label="Timeline playhead scrubber"
                  className="flex-1 accent-amber-500 cursor-pointer"
                />

                <span className="font-mono tabular-nums text-[11px] text-slate-300 whitespace-nowrap">
                  {formatTimecode(playheadSec)} / {formatTimecode(timelineMeta.totalDurationSec)}
                </span>
                {shuttleRate !== 1 && (
                  <span className="font-mono tabular-nums text-[11px] text-amber-300">{shuttleRate}x</span>
                )}
              </div>
            </div>


          </div>

          {/* Storyboard Chapters & Timeline Strip */}
          <div className="h-64 shrink-0 border-t border-slate-800/90 bg-[#0D1017] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-1.5 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-slate-200">Storyboard Timeline</span>
                <span className="text-slate-500 font-mono tabular-nums">
                  {project.panels.length} panels · Max 3,600s (1h) · Space Play · J/K/L Shuttle · C Split · Ctrl+D Duplicate
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddChapter}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                >
                  <FolderPlus className="w-3 h-3" />
                  <span>Add Chapter</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const blank = makePanelObject({ title: `Panel ${project.panels.length + 1}` }, project.chapters[0]?.id ?? null, project.panels.length);
                    mutateProject((prev) => ({ ...prev, panels: [...prev.panels, blank] }));
                    setSelectedPanelId(blank.id);
                  }}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800"
                >
                  <Plus className="w-3 h-3" />
                  <span>Blank Panel</span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-2 space-y-2.5">
              {(project.chapters.length > 0 ? project.chapters : [{ id: '__all', title: 'Storyboard', sort_order: 0, collapsed: false, batch_fps: null, batch_filter: '' }]).map((chap) => {
                const chapPanels = project.panels.filter((p) =>
                  chap.id === '__all' ? true : p.chapter_id === chap.id || (!p.chapter_id && chap.sort_order === 0),
                );
                return (
                  <div key={chap.id} className="space-y-1.5">
                    {chap.id !== '__all' && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 pb-1 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            mutateProject((prev) => ({
                              ...prev,
                              chapters: prev.chapters.map((c) => (c.id === chap.id ? { ...c, collapsed: !c.collapsed } : c)),
                            }))
                          }
                          className="inline-flex items-center gap-1.5 font-medium text-slate-300 hover:text-white"
                        >
                          {chap.collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          <span>{cleanChapterTitle(chap.title)}</span>
                          <span className="text-[11px] text-slate-500 tabular-nums">({chapPanels.length})</span>
                        </button>
                        <div className="flex items-center gap-2 text-[11px]">
                          <input
                            type="number"
                            min={1}
                            max={60}
                            placeholder="Batch FPS"
                            value={chap.batch_fps ?? ''}
                            onChange={(e) => {
                              const v = e.target.value.trim();
                              mutateProject((prev) => ({
                                ...prev,
                                chapters: prev.chapters.map((c) => (c.id === chap.id ? { ...c, batch_fps: v ? Number(v) : null } : c)),
                              }));
                            }}
                            className="w-20 rounded border border-slate-800 bg-[#0B0D12] px-1.5 py-0.5 font-mono tabular-nums text-slate-300"
                          />
                          <input
                            type="text"
                            placeholder="FFmpeg filter (e.g. hue=s=0)"
                            value={chap.batch_filter}
                            onChange={(e) =>
                              mutateProject((prev) => ({
                                ...prev,
                                chapters: prev.chapters.map((c) => (c.id === chap.id ? { ...c, batch_filter: e.target.value } : c)),
                              }))
                            }
                            className="w-40 rounded border border-slate-800 bg-[#0B0D12] px-1.5 py-0.5 font-mono text-slate-300"
                          />
                        </div>
                      </div>
                    )}

                    {!chap.collapsed && (
                      <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
                        {chapPanels.map((panel) => {
                          const selected = panel.id === selectedPanel?.id;
                          const seg = timelineMeta.segments.find((s) => s.panel.id === panel.id);
                          return (
                            <div
                              key={panel.id}
                              draggable
                              onDragStart={() => setDraggedPanelId(panel.id)}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (!draggedPanelId || draggedPanelId === panel.id) return;
                                mutateProject((prev) => {
                                  const from = prev.panels.findIndex((p) => p.id === draggedPanelId);
                                  const to = prev.panels.findIndex((p) => p.id === panel.id);
                                  if (from < 0 || to < 0) return prev;
                                  const copy = [...prev.panels];
                                  const [moved] = copy.splice(from, 1);
                                  moved.chapter_id = chap.id === '__all' ? moved.chapter_id : chap.id;
                                  copy.splice(to, 0, moved);
                                  return { ...prev, panels: copy };
                                });
                                setDraggedPanelId(null);
                              }}
                              onClick={() => {
                                setSelectedPanelId(panel.id);
                                if (seg) setPlayheadSec(seg.start);
                              }}
                              className={`group flex w-48 shrink-0 cursor-pointer flex-col rounded-md border p-2 transition-colors ${
                                selected
                                  ? 'border-amber-500 bg-[#171D2B]'
                                  : 'border-slate-800 bg-[#121620] hover:border-slate-700'
                              }`}
                            >
                              <div className="relative h-20 w-full overflow-hidden rounded bg-[#07090D]">
                                {panel.proxy_url || panel.first_frame_url || panel.source_url ? (
                                  <img
                                    src={panel.proxy_url || panel.first_frame_url || panel.source_url}
                                    alt={panel.title}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full items-center justify-center text-[11px] text-slate-600">
                                    Empty Frame
                                  </div>
                                )}
                                <span
                                  className={`absolute left-1.5 top-1 rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${
                                    panel.media_type === 'video'
                                      ? 'bg-cyan-500/85 text-slate-950'
                                      : panel.media_type === 'gif'
                                        ? 'bg-emerald-500/85 text-slate-950'
                                        : 'bg-slate-900/85 text-slate-300'
                                  }`}
                                >
                                  {panel.media_type === 'video'
                                    ? panel.ai_provider.includes('wan-i2v')
                                      ? 'WAN I2V'
                                      : panel.ai_provider.includes('wan-t2v')
                                        ? 'WAN T2V'
                                        : panel.ai_provider.includes('ltx')
                                          ? 'LTX MP4'
                                          : 'MP4'
                                    : panel.media_type === 'gif'
                                      ? 'GIF'
                                      : 'STILL'}
                                </span>
                                <span className="absolute right-1.5 bottom-1 rounded bg-black/80 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-200">
                                  {panel.duration_sec.toFixed(1)}s{panel.reversed ? ' REV' : ''}
                                </span>
                              </div>

                              <div className="mt-1.5 flex items-center justify-between gap-1">
                                <span className="truncate text-xs font-medium text-slate-200">{panel.title}</span>
                              </div>

                              <div className="mt-1.5 flex items-center justify-between gap-1">
                                <button
                                  type="button"
                                  disabled={busyAi}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleGenerateFromPrompt(panel);
                                  }}
                                  title="Continue Story from this panel's prompt & final frame"
                                  className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/25"
                                >
                                  <Wand2 className="w-2.5 h-2.5" />
                                  <span>Continue</span>
                                </button>
                                <div className="flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDuplicatePanel(panel, true);
                                    }}
                                    title="Duplicate & Reverse"
                                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-amber-300"
                                  >
                                    <Repeat className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDuplicatePanel(panel, false);
                                    }}
                                    title="Duplicate (Ctrl+D)"
                                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                                  >
                                    <Copy className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleDeletePanel(panel.id);
                                    }}
                                    title="Delete panel"
                                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-red-400"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                        {chapPanels.length === 0 && (
                          <div className="flex h-24 w-56 items-center justify-center rounded border border-dashed border-slate-800 text-[11px] text-slate-500">
                            Drag panels here to group in {chap.title}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right AI Processing Tray */}
        
        <aside className="w-full shrink-0 border-t border-slate-800 bg-[#10141D] xl:w-[min(24vw,24rem)] xl:border-l xl:border-t-0">
          <div className="border-b border-slate-800 bg-[#121722] p-3"><h3 className="text-xs font-semibold text-slate-100">AI Processing Tray</h3><p className="mt-1 text-[10px] text-slate-500">{health?.ai.comfyui_online ? 'ComfyUI connected' : 'ComfyUI offline'} · {isGeneratingLive ? 'Generation active' : 'No active generation'}. Live workflow, telemetry and render jobs appear below.</p></div>
          <div className="space-y-3 p-3">
            <MonitorLiveFeed logs={mergedLiveLogs} liveState={live.state} liveStages={liveStages} workflow={live.workflow} stats={comfyStats} onInterrupt={() => void api.interruptGeneration()} onForceReset={() => void api.resetLiveRun()} onClear={() => { live.clearLogs(); setLocalLogs([]); }} defaultCollapsed={false} />
            <RenderQueuePanel
        jobs={project.render_jobs}
        onPause={async (jobId) => {
          const res = await api.pauseJob(jobId);
          setProject((prev) =>
            prev ? { ...prev, render_jobs: prev.render_jobs.map((j) => (j.id === jobId ? res.job : j)) } : prev,
          );
        }}
        onResume={async (jobId) => {
          const res = await api.resumeJob(jobId);
          setProject((prev) =>
            prev ? { ...prev, render_jobs: prev.render_jobs.map((j) => (j.id === jobId ? res.job : j)) } : prev,
          );
        }}
        onCancel={async (jobId) => {
          const res = await api.cancelJob(jobId);
          setProject((prev) =>
            prev ? { ...prev, render_jobs: prev.render_jobs.map((j) => (j.id === jobId ? res.job : j)) } : prev,
          );
        }}
      />
          </div>
        </aside>
      </div>
      </details>
      <AdvancedRenderDrawer
        project={project}
        selectedPanel={selectedPanel}
        totalDurationSec={timelineMeta.totalDurationSec}
        compressionPreview={compressionPreview}
        compressionBusy={compressionBusy}
        onRefreshCompression={() => void handleRefreshCompression()}
        onUpdateProject={updateProjectFields}
        onUpdatePanel={updatePanelFields}
        onCalculateTarget={api.calculateTargetSize}
        onStartExport={(fmt, targetMb) => void handleStartExport(fmt, targetMb)}
      />

      {/* ComfyUI Models, Encoders, VAE & Video Engine Settings Modal */}
      <ComfyModelsModal
        open={showModelsModal}
        onClose={() => setShowModelsModal(false)}
        settings={comfySettings}
        onChange={updateComfySettings}
        catalog={comfyCatalog}
        stats={comfyStats}
        loading={comfyCatalogLoading}
        onRefresh={() => {
          void refreshComfyCatalog();
          void refreshComfyStats();
        }}
      />

      {/* Audio Track Stitcher (Mux Audio) Modal */}
      {showMuxModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setShowMuxModal(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-slate-800 bg-[#0F131C] p-5 text-xs text-slate-100 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <Music className="h-4 w-4 text-cyan-400" />
                <h3 className="text-sm font-semibold">Audio Track Stitcher (Mux to MP4)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowMuxModal(false)}
                aria-label="Close Mux Audio modal"
                className="rounded border border-slate-800 p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-slate-400">Source Video / GIF URL</span>
              <input
                type="text"
                value={muxVideoUrl}
                onChange={(e) => setMuxVideoUrl(e.target.value)}
                placeholder="/api/gif-story/storage/exports/..."
                className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2.5 py-1.5 font-mono text-[11px] text-slate-100"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-slate-400">Audio Track (.mp3, .wav, .ogg, .m4a)</span>
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => setMuxAudioFile(e.target.files?.[0] ?? null)}
                className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1.5 text-[11px] text-slate-200 file:mr-2 file:rounded file:border-0 file:bg-slate-800 file:px-2 file:py-1 file:text-slate-200"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-slate-400">Volume ({muxVolume.toFixed(1)}x)</span>
                <input
                  type="range"
                  min={0.1}
                  max={2}
                  step={0.1}
                  value={muxVolume}
                  onChange={(e) => setMuxVolume(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Audio Offset (s)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={muxOffsetSec}
                  onChange={(e) => setMuxOffsetSec(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1 font-mono tabular-nums text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Fade In (s)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={muxFadeInSec}
                  onChange={(e) => setMuxFadeInSec(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1 font-mono tabular-nums text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Fade Out (s)</span>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={muxFadeOutSec}
                  onChange={(e) => setMuxFadeOutSec(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded border border-slate-700 bg-[#0B0D12] px-2 py-1 font-mono tabular-nums text-slate-100"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={muxLoopAudio}
                onChange={(e) => setMuxLoopAudio(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Loop audio to match full video length</span>
            </label>

            {muxError && (
              <div className="rounded border border-red-500/40 bg-red-950/30 px-2.5 py-1.5 text-red-200">
                {muxError}
              </div>
            )}

            {muxResultUrl && (
              <div className="flex items-center justify-between rounded border border-emerald-500/40 bg-emerald-950/30 px-3 py-2 text-emerald-200">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Check className="h-3.5 w-3.5" />
                  <span>Muxed MP4 ready</span>
                </span>
                <a
                  href={muxResultUrl}
                  download
                  className="inline-flex items-center gap-1 rounded bg-emerald-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Download className="h-3 w-3" />
                  <span>Download</span>
                </a>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                onClick={() => setShowMuxModal(false)}
                className="rounded border border-slate-700 bg-[#151A25] px-3 py-1.5 text-slate-300 hover:bg-slate-800"
              >
                Close
              </button>
              <button
                type="button"
                disabled={muxBusy || !muxVideoUrl.trim() || !muxAudioFile}
                onClick={async () => {
                  if (!muxAudioFile || !muxVideoUrl.trim()) return;
                  setMuxBusy(true);
                  setMuxError(null);
                  setMuxResultUrl(null);
                  pushLocalLog('engine', 'info', `Muxing audio "${muxAudioFile.name}" onto video...`);
                  try {
                    const form = new FormData();
                    form.append('video_url', muxVideoUrl.trim());
                    form.append('audio', muxAudioFile);
                    form.append('volume', String(muxVolume));
                    form.append('offset_sec', String(muxOffsetSec));
                    form.append('fade_in_sec', String(muxFadeInSec));
                    form.append('fade_out_sec', String(muxFadeOutSec));
                    form.append('loop_audio', String(muxLoopAudio));
                    const res = await api.stitchAudio(form);
                    setMuxResultUrl(res.output_url);
                    pushLocalLog('engine', 'success', `Muxed MP4 ready (${(res.output_bytes / (1024 * 1024)).toFixed(2)} MB).`);
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : 'Audio stitch failed';
                    setMuxError(msg);
                    pushLocalLog('engine', 'error', msg);
                  } finally {
                    setMuxBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded bg-cyan-500 px-3 py-1.5 font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
              >
                {muxBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Music className="h-3.5 w-3.5" />}
                <span>{muxBusy ? 'Muxing…' : 'Stitch Audio'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

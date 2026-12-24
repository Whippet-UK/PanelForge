import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Brush,
  Check,
  Download,
  ExternalLink,
  Eye,
  Flame,
  ImagePlus,
  Layers,
  Loader2,
  Power,
  RefreshCw,
  Shapes,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Wrench,
} from 'lucide-react';
import {
  DEFAULT_IMAGE_STUDIO_CONFIG,
  IMAGE_INTENT_PROFILES,
  IMAGE_PERFORMANCE_PRESETS,
  IMAGE_STUDIO_STYLES,
  buildVisualStylePrompt,
  detectOptimalImageModelPatch,
} from '../../data/imageStudioStyles';
import type {
  GeneratedImageAsset,
  ImageStudioCatalog,
  ImageStudioConfigState,
  ImageStudioLiveLog,
  ImageStudioLiveState,
  ReferenceSlotConfig,
  VramTelemetrySample,
} from '../../types/imageStudio';
import {
  pushWorkspaceActivity,
  setWorkspaceActiveRun,
} from '../../utils/liveActivityLog';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { ImageInpaintCanvas } from './ImageInpaintCanvas';
import { ImageInputDeck } from './ImageInputDeck';
import { ImageSettingsTabs } from './ImageSettingsTabs';
import { InfoTooltip } from '../help/InfoTooltip';
import { composeVisualPrompt } from '../../data/visualStyles';
import { Mesh3dPreviewCanvas, type Mesh3dPreviewTriangle } from './Mesh3dPreviewCanvas';

interface ImageStudioWorkspaceProps {
  onAddLayerToDesigner?: (dataUrl: string, name: string) => void;
  onSetPanelBackground?: (dataUrl: string) => void;
}

const HISTORY_STORAGE_KEY = 'jinkymark.imageStudio.history.v1';
const CONFIG_STORAGE_KEY = 'jinkymark.imageStudio.config.v1';
const PROMPT_STORAGE_KEY = 'jinkymark.imageStudio.prompt.v1';
const ACTIVE_ASSET_STORAGE_KEY = 'jinkymark.imageStudio.activeAsset.v1';
const MAX_HISTORY_ITEMS = 48;
const MAX_VRAM_SAMPLES = 30;

interface SavedCreativeImageAsset {
  assetId: string;
  version: number;
  name: string;
  originalFileName: string;
  sourceStudio: string;
  width?: number;
  height?: number;
  sizeBytes: number;
  registeredAt: string;
  contentUrl: string;
}

function buildCreativeAssetContentUrl(assetId: string, version: number): string {
  return `/api/creative-assets/${encodeURIComponent(assetId)}/${encodeURIComponent(String(version))}/content`;
}

async function resolveImageDataUrl(src: string): Promise<string> {
  if (!src) throw new Error('No image selected.');
  if (src.startsWith('data:image/')) return src;
  const resp = await fetch(src);
  if (!resp.ok) {
    throw new Error(`Could not load saved image asset (HTTP ${resp.status}).`);
  }
  const blob = await resp.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Saved asset did not decode to an image data URL.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read saved asset bytes.'));
    reader.readAsDataURL(blob);
  });
}

const INITIAL_REFERENCES: ReferenceSlotConfig[] = [
  { id: 1, enabled: false, mode: 'ImagePrompt', imageDataUrl: null, label: 'Slot 1', weight: 0.7, stopAt: 0.85 },
  { id: 2, enabled: false, mode: 'PyraCanny', imageDataUrl: null, label: 'Slot 2', weight: 0.65, stopAt: 0.8 },
  { id: 3, enabled: false, mode: 'CPDS', imageDataUrl: null, label: 'Slot 3', weight: 0.6, stopAt: 0.8 },
  { id: 4, enabled: false, mode: 'FaceSwap', imageDataUrl: null, label: 'Slot 4', weight: 0.85, stopAt: 1.0 },
];

const INITIAL_LIVE_STATE: ImageStudioLiveState = {
  comfyOnline: false,
  comfyWs: false,
  comfyUrl: 'http://127.0.0.1:8188',
  run: {
    active: false,
    cancelling: false,
    promptId: null,
    stageLabel: 'Idle',
    nodeLabel: '',
    step: 0,
    steps: 0,
    iterPerSec: null,
    secPerIter: null,
    stepEtaSec: null,
    startedAt: null,
    finishedAt: null,
    error: null,
    oomDetected: false,
    oomDetail: null,
  },
  vram: {
    gpuName: null,
    vramTotalMb: null,
    vramUsedMb: null,
    vramFreeMb: null,
    gpuTempC: null,
  },
};

function loadInitialConfig(): ImageStudioConfigState {
  try {
    const raw = window.localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_IMAGE_STUDIO_CONFIG;
    const parsed = JSON.parse(raw) as Partial<ImageStudioConfigState>;
    return {
      ...DEFAULT_IMAGE_STUDIO_CONFIG,
      ...parsed,
      selectedStyleIds: Array.isArray(parsed.selectedStyleIds) ? parsed.selectedStyleIds : [],
      loraSlots: Array.isArray(parsed.loraSlots) ? parsed.loraSlots : DEFAULT_IMAGE_STUDIO_CONFIG.loraSlots,
    };
  } catch {
    return DEFAULT_IMAGE_STUDIO_CONFIG;
  }
}

function loadInitialHistory(): GeneratedImageAsset[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, MAX_HISTORY_ITEMS) : [];
  } catch {
    return [];
  }
}

function loadInitialPrompt(): string {
  try {
    return window.localStorage.getItem(PROMPT_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

function loadInitialActiveAssetId(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_ASSET_STORAGE_KEY) || loadInitialHistory()[0]?.id || null;
  } catch {
    return loadInitialHistory()[0]?.id ?? null;
  }
}

export const ImageStudioWorkspace: React.FC<ImageStudioWorkspaceProps> = ({
  onAddLayerToDesigner,
  onSetPanelBackground,
}) => {
  const [config, setConfig] = useState<ImageStudioConfigState>(loadInitialConfig);
  const [prompt, setPrompt] = useState<string>(loadInitialPrompt);
  const [references, setReferences] = useState<ReferenceSlotConfig[]>(INITIAL_REFERENCES);
  const [inpaintBaseImage, setInpaintBaseImage] = useState<string | null>(null);
  const [inpaintMask, setInpaintMask] = useState<string | null>(null);
  const [inpaintCoveragePct, setInpaintCoveragePct] = useState(0);

  const [viewportMode, setViewportMode] = useState<'render' | 'inpaint'>('render');
  const [controlDeckTab, setControlDeckTab] = useState<'settings' | 'inputs'>('settings');
  const [vramChartOpen, setVramChartOpen] = useState(false);

  const [catalog, setCatalog] = useState<ImageStudioCatalog | null>(null);
  const [live, setLive] = useState<ImageStudioLiveState>(INITIAL_LIVE_STATE);
  const [previewFrameUrl, setPreviewFrameUrl] = useState<string | null>(null);
  const [vramHistory, setVramHistory] = useState<VramTelemetrySample[]>([]);

  const [history, setHistory] = useState<GeneratedImageAsset[]>(loadInitialHistory);
  const [savedAssets, setSavedAssets] = useState<SavedCreativeImageAsset[]>([]);
  const [savedAssetsLoading, setSavedAssetsLoading] = useState(false);
  const [savedAssetsError, setSavedAssetsError] = useState<string | null>(null);
  const [assetStripTab, setAssetStripTab] = useState<'assets' | 'history'>('assets');
  const [activeAssetId, setActiveAssetId] = useState<string | null>(loadInitialActiveAssetId);
  const [activeSavedAsset, setActiveSavedAsset] = useState<GeneratedImageAsset | null>(null);

  const [serviceBusy, setServiceBusy] = useState<'starting' | 'stopping' | 'purging' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [stagedFlash, setStagedFlash] = useState<string | null>(null);
  const [svgPanelOpen, setSvgPanelOpen] = useState(false);
  const [svgColors, setSvgColors] = useState<number>(8);
  const [svgMode, setSvgMode] = useState<'smooth' | 'crisp'>('smooth');
  const [svgBusy, setSvgBusy] = useState(false);
  const [svgSummary, setSvgSummary] = useState<{ filename: string; dataUrl: string; colorCount: number; pathCount: number; nodeCount: number; svgBytes: number; elapsedMs: number } | null>(null);
  const [svgError, setSvgError] = useState<string | null>(null);
  const [blenderPanelOpen, setBlenderPanelOpen] = useState(false);
  const [blenderStatus, setBlenderStatus] = useState<{ checked: boolean; available: boolean; reason: string; executablePath?: string }>({ checked: false, available: false, reason: '' });
  const [blenderMode, setBlenderMode] = useState<'reference_plane' | 'textured_slab' | 'sculpt_reference'>('reference_plane');
  const [blenderHeight, setBlenderHeight] = useState<number>(1.8);
  const [blenderDepth, setBlenderDepth] = useState<number>(0.14);
  const [blenderAlpha, setBlenderAlpha] = useState<boolean>(true);
  const [blenderOpenAfter, setBlenderOpenAfter] = useState<boolean>(true);
  const [blenderBusy, setBlenderBusy] = useState(false);
  const [blenderError, setBlenderError] = useState<string | null>(null);
  const [blenderResult, setBlenderResult] = useState<{
    jobId: string;
    stem: string;
    blenderExecuted: boolean;
    openedInBlender: boolean;
    elapsedMs: number;
    pngFilename: string;
    pngUrl: string;
    glbFilename?: string;
    glbUrl?: string;
    glbBytes?: number;
    blendFilename?: string;
    blendUrl?: string;
    blendBytes?: number;
    note: string;
  } | null>(null);
  const [meshPanelOpen, setMeshPanelOpen] = useState(false);
  const [meshEngine, setMeshEngine] = useState<'builtin' | 'triposr'>('builtin');
  const [meshMode, setMeshMode] = useState<'inflated_character' | 'extruded_cutout' | 'height_relief'>('inflated_character');
  const [meshResolution, setMeshResolution] = useState<number>(72);
  const [meshMcResolution, setMeshMcResolution] = useState<number>(256);
  const [meshFgRatio, setMeshFgRatio] = useState<number>(0.85);
  const [meshHeight, setMeshHeight] = useState<number>(1.8);
  const [meshThickness, setMeshThickness] = useState<number>(0.36);
  const [meshRemoveBg, setMeshRemoveBg] = useState<boolean>(true);
  const [meshBgTol, setMeshBgTol] = useState<number>(34);
  const [meshDoubleSided, setMeshDoubleSided] = useState<boolean>(true);
  const [meshBusy, setMeshBusy] = useState(false);
  const [meshError, setMeshError] = useState<string | null>(null);
  const [triposrActionBusy, setTriposrActionBusy] = useState(false);
  const [triposrStatus, setTriposrStatus] = useState<{
    url: string;
    installScript: string;
    runtimeDir?: string;
    repoDir?: string;
    modelDir?: string;
    installed: boolean;
    venvReady?: boolean;
    torchReady?: boolean;
    repoReady?: boolean;
    weightsReady?: boolean;
    missing?: string[];
    online: boolean;
    ready: boolean;
    modelLoaded: boolean;
    cudaAvailable: boolean;
    device: string;
    marchingCubesBackend: string;
    vramAllocatedMb: number;
    managedProcessRunning: boolean;
    error: string | null;
  } | null>(null);
  const [meshBlenderBusy, setMeshBlenderBusy] = useState(false);
  const [meshBlenderNote, setMeshBlenderNote] = useState<{ text: string; ok: boolean; blendUrl?: string; blendFilename?: string } | null>(null);
  const [meshResult, setMeshResult] = useState<{
    jobId: string;
    stem: string;
    engine?: string;
    mode: string;
    elapsedMs: number;
    vertexCount: number;
    triangleCount: number;
    widthMeters: number;
    heightMeters: number;
    depthMeters: number;
    bgRemovedPct: number;
    glbFilename: string;
    glbUrl: string;
    glbBytes: number;
    objFilename: string;
    objUrl: string;
    objBytes: number;
    previewTriangles: Mesh3dPreviewTriangle[];
    note: string;
  } | null>(null);

  const lastLogSeqRef = useRef(0);
  const mountedInitialAutoSelectRef = useRef(false);

  const savedAsGeneratedAssets = useMemo<GeneratedImageAsset[]>(
    () =>
      savedAssets.map((a) => ({
        id: `asset:${a.assetId}@${a.version}`,
        dataUrl: a.contentUrl,
        assetId: a.assetId,
        assetVersion: a.version,
        prompt: a.name,
        negativePrompt: '',
        seed: 0,
        width: a.width ?? 0,
        height: a.height ?? 0,
        steps: 0,
        cfg: 0,
        sampler: '',
        scheduler: '',
        modelName: a.sourceStudio || 'asset',
        elapsedSec: 0,
        iterPerSec: null,
        vramPeakMb: null,
        createdAt: Date.parse(a.registeredAt) || Date.now(),
      })),
    [savedAssets],
  );

  const activeAsset = useMemo(
    () =>
      (activeSavedAsset && activeSavedAsset.id === activeAssetId ? activeSavedAsset : null) ??
      history.find((item) => item.id === activeAssetId) ??
      savedAsGeneratedAssets.find((item) => item.id === activeAssetId) ??
      history[0] ??
      savedAsGeneratedAssets[0] ??
      null,
    [activeSavedAsset, history, savedAsGeneratedAssets, activeAssetId],
  );

  const refreshSavedAssets = useCallback(async () => {
    setSavedAssetsLoading(true);
    setSavedAssetsError(null);
    try {
      const resp = await fetch('/api/creative-assets?mediaFamily=image');
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(typeof data?.error === 'string' ? data.error : `Could not load saved assets (HTTP ${resp.status}).`);
      }
      const list = Array.isArray(data?.assets) ? data.assets : [];
      const mapped: SavedCreativeImageAsset[] = list
        .filter((item: any) => item && typeof item.assetId === 'string' && Number.isFinite(Number(item.version)))
        .map((item: any) => ({
          assetId: String(item.assetId),
          version: Number(item.version),
          name: String(item.name || item.originalFileName || item.assetId),
          originalFileName: String(item.originalFileName || ''),
          sourceStudio: String(item.source?.studio || ''),
          width: Number(item.technical?.width) || undefined,
          height: Number(item.technical?.height) || undefined,
          sizeBytes: Number(item.sizeBytes) || 0,
          registeredAt: String(item.registeredAt || ''),
          contentUrl: buildCreativeAssetContentUrl(String(item.assetId), Number(item.version)),
        }));
      setSavedAssets(mapped);
    } catch (err) {
      setSavedAssetsError(err instanceof Error ? err.message : 'Could not load saved image assets.');
    } finally {
      setSavedAssetsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSavedAssets();
  }, [refreshSavedAssets]);

  // Persist config safely
  useEffect(() => {
    try {
      window.localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore quota
    }
  }, [config]);

  // Persist last prompt across browser reloads & restarts until changed
  useEffect(() => {
    try {
      window.localStorage.setItem(PROMPT_STORAGE_KEY, prompt);
    } catch {
      // ignore quota
    }
  }, [prompt]);

  // Persist active image selection across reloads
  useEffect(() => {
    try {
      if (activeAssetId) {
        window.localStorage.setItem(ACTIVE_ASSET_STORAGE_KEY, activeAssetId);
      } else {
        window.localStorage.removeItem(ACTIVE_ASSET_STORAGE_KEY);
      }
    } catch {
      // ignore quota
    }
  }, [activeAssetId]);

  // Persist render history safely: swap large base64 blobs for permanent Creative Asset URLs
  // so localStorage never hits its ~5 MB quota and drops your images.
  useEffect(() => {
    let items = history.slice(0, MAX_HISTORY_ITEMS).map((item) => {
      if (item.assetId && item.assetVersion && item.dataUrl.startsWith('data:image/')) {
        return { ...item, dataUrl: buildCreativeAssetContentUrl(item.assetId, item.assetVersion) };
      }
      return item;
    });
    while (items.length >= 0) {
      try {
        window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(items));
        break;
      } catch {
        if (items.length === 0) break;
        items = items.slice(0, items.length - 1);
      }
    }
  }, [history]);

  const patchConfig = useCallback((patch: Partial<ImageStudioConfigState>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const appendVramPoint = useCallback((label: string, vram: ImageStudioLiveState['vram']) => {
    if (vram.vramUsedMb === null) return;
    setVramHistory((prev) => {
      const next = [
        ...prev,
        {
          id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestampMs: Date.now(),
          label,
          vramUsedMb: vram.vramUsedMb,
          vramTotalMb: vram.vramTotalMb,
          gpuTempC: vram.gpuTempC,
        },
      ];
      return next.slice(-MAX_VRAM_SAMPLES);
    });
  }, []);

  const logEvent = useCallback(
    (title: string, detail?: string, tone: 'normal' | 'success' | 'warn' | 'error' = 'normal') => {
      pushWorkspaceActivity({
        scope: 'imagestudio',
        title,
        detail,
        tone,
        source: 'image-studio',
      });
    },
    [],
  );

  const fetchCatalog = useCallback(async () => {
    try {
      const resp = await fetch('/api/image-studio/catalog');
      if (!resp.ok) throw new Error(`Catalog HTTP ${resp.status}`);
      const data = (await resp.json()) as ImageStudioCatalog;
      setCatalog(data);

      if (!mountedInitialAutoSelectRef.current) {
        mountedInitialAutoSelectRef.current = true;
        setConfig((prev) => {
          const next = { ...prev };
          let chosenName = prev.checkpoint;
          let chosenLane = prev.modelLane;
          if (!prev.checkpoint && data.checkpoints.length > 0) {
            next.checkpoint = data.checkpoints[0];
            chosenName = data.checkpoints[0];
          }
          const laneModels =
            prev.modelLane === 'gguf' ? data.ggufUnets : prev.modelLane === 'unet' ? data.unets : [];
          if (prev.modelLane !== 'checkpoint' && (!prev.unet || !laneModels.includes(prev.unet))) {
            next.unet = laneModels[0] ?? '';
            if (next.unet) {
              chosenName = next.unet;
              chosenLane = prev.modelLane;
            }
          }
          if (prev.autoTuneModel && chosenName) {
            Object.assign(
              next,
              detectOptimalImageModelPatch({
                modelName: chosenName,
                lane: chosenLane,
                samplers: data.samplers,
                schedulers: data.schedulers,
                clips: [...data.clips, ...data.ggufClips],
                vaes: data.vaes,
              }),
            );
          }
          return next;
        });
      }
    } catch (err) {
      logEvent(
        'Catalog refresh failed',
        err instanceof Error ? err.message : 'Could not reach backend',
        'warn',
      );
    }
  }, [logEvent]);

  const pollVram = useCallback(async () => {
    try {
      const resp = await fetch('/api/image-studio/vram');
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        ok: boolean;
        comfyOnline: boolean;
        vram: ImageStudioLiveState['vram'];
      };
      setLive((prev) => ({
        ...prev,
        comfyOnline: data.comfyOnline,
        vram: data.vram,
      }));
      if (data.vram.vramUsedMb !== null) {
        appendVramPoint('Poll', data.vram);
      }
    } catch {
      // ignore transient network
    }
  }, [appendVramPoint]);

  useEffect(() => {
    void fetchCatalog();
    void pollVram();
  }, [fetchCatalog, pollVram]);

  // Connect live SSE stream (/api/image-studio/stream)
  useEffect(() => {
    const es = new EventSource('/api/image-studio/stream');

    const mapBackendLog = (entry: ImageStudioLiveLog) => {
      if (entry.seq <= lastLogSeqRef.current) return;
      lastLogSeqRef.current = entry.seq;
      const tone =
        entry.level === 'error'
          ? 'error'
          : entry.level === 'warn'
            ? 'warn'
            : entry.level === 'success'
              ? 'success'
              : 'normal';
      pushWorkspaceActivity({
        scope: 'imagestudio',
        title: `[${entry.source.toUpperCase()}] ${entry.text}`,
        tone,
        source: `comfy:${entry.source}`,
      });
    };

    es.addEventListener('snapshot', (ev) => {
      try {
        const snap = JSON.parse((ev as MessageEvent).data) as {
          state: ImageStudioLiveState;
          logs: ImageStudioLiveLog[];
          previewDataUrl: string | null;
        };
        if (snap.state) setLive(snap.state);
        if (snap.previewDataUrl) setPreviewFrameUrl(snap.previewDataUrl);
        if (Array.isArray(snap.logs)) snap.logs.forEach(mapBackendLog);
      } catch {
        // ignore
      }
    });

    es.addEventListener('state', (ev) => {
      try {
        const st = JSON.parse((ev as MessageEvent).data) as ImageStudioLiveState;
        setLive(st);
        const speedPart =
          st.run.iterPerSec && st.run.iterPerSec > 0
            ? ` · ${st.run.iterPerSec >= 1 ? `${st.run.iterPerSec.toFixed(2)} it/s` : `${(st.run.secPerIter ?? 1 / st.run.iterPerSec).toFixed(1)} s/it`}`
            : '';
        setWorkspaceActiveRun('imagestudio', {
          active: st.run.active,
          stepLabel: st.run.active
            ? `${st.run.stageLabel}${st.run.steps > 0 ? ` (${st.run.step}/${st.run.steps})` : ''}${speedPart}`
            : st.run.stageLabel,
          startedAt: st.run.startedAt,
        });
      } catch {
        // ignore
      }
    });

    es.addEventListener('log', (ev) => {
      try {
        const entry = JSON.parse((ev as MessageEvent).data) as ImageStudioLiveLog;
        mapBackendLog(entry);
      } catch {
        // ignore
      }
    });

    es.addEventListener('preview', (ev) => {
      try {
        const dataUrl = JSON.parse((ev as MessageEvent).data) as string | null;
        setPreviewFrameUrl(dataUrl);
      } catch {
        // ignore
      }
    });

    return () => {
      es.close();
      setWorkspaceActiveRun('imagestudio', { active: false, stepLabel: 'Idle', startedAt: null });
    };
  }, []);

  // Periodic truthful VRAM sample while ComfyUI is online
  useEffect(() => {
    const id = window.setInterval(() => {
      if (live.comfyOnline) void pollVram();
    }, 6000);
    return () => window.clearInterval(id);
  }, [live.comfyOnline, pollVram]);

  const handleStartComfyUI = async () => {
    setServiceBusy('starting');
    logEvent('Starting local ComfyUI service...', 'Launching ComfyUI on port 8188');
    try {
      const resp = await fetch('/api/gif-story/services/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok || json.online === false) {
        logEvent('ComfyUI startup notice', json.message || json.error || `HTTP ${resp.status}`, 'warn');
      } else {
        logEvent('ComfyUI online', json.message || 'Connected on 127.0.0.1:8188', 'success');
      }
      await fetchCatalog();
      await pollVram();
    } catch (err) {
      logEvent('Failed to start ComfyUI', err instanceof Error ? err.message : 'Network error', 'error');
    } finally {
      setServiceBusy(null);
    }
  };

  const handleStopComfyUI = async () => {
    if (live.run.active) {
      logEvent('Cancel the active render before stopping ComfyUI.', undefined, 'warn');
      return;
    }
    setServiceBusy('stopping');
    logEvent('Stopping local ComfyUI service...');
    try {
      const resp = await fetch('/api/gif-story/services/stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const json = await resp.json().catch(() => ({}));
      logEvent('ComfyUI stopped', json.message || 'ComfyUI shut down cleanly', 'normal');
      await fetchCatalog();
      await pollVram();
    } catch (err) {
      logEvent('Failed to stop ComfyUI', err instanceof Error ? err.message : 'Network error', 'error');
    } finally {
      setServiceBusy(null);
    }
  };

  const handlePurgeVram = async () => {
    setServiceBusy('purging');
    try {
      const resp = await fetch('/api/image-studio/purge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json.error || `HTTP ${resp.status}`);
      if (json.vram) {
        setLive((prev) => ({ ...prev, vram: json.vram }));
        appendVramPoint('Purge', json.vram);
      }
      logEvent('ComfyUI VRAM purged', 'Unloaded cached checkpoints & freed scratch memory', 'success');
    } catch (err) {
      logEvent('VRAM Purge failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setServiceBusy(null);
    }
  };

  const handleAckOom = async () => {
    try {
      await fetch('/api/image-studio/oom/ack', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      await handlePurgeVram();
    } catch {
      // ignore
    }
  };

  const handleCancelRun = async () => {
    try {
      await fetch('/api/image-studio/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      logEvent('Interrupt requested', 'Stopping ComfyUI sampler', 'warn');
    } catch (err) {
      logEvent('Cancel failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleGenerate = async () => {
    const trimmedPrompt = prompt.trim();
    if (!trimmedPrompt) {
      logEvent('Enter a prompt before generating.', undefined, 'warn');
      return;
    }

    // Compose positive & negative prompts with active Intent Profile and selected styles
    const intent = IMAGE_INTENT_PROFILES.find((p) => p.id === config.intentProfile) ?? IMAGE_INTENT_PROFILES[0];
    const selectedStyles = IMAGE_STUDIO_STYLES.filter((s) => config.selectedStyleIds.includes(s.id));

    const styleInstruction = buildVisualStylePrompt(config.selectedStyleIds);
    // Put an explicitly selected visual treatment first so long scene descriptions
    // are less likely to bury the user's chosen rendering style.
    const composedPrompt = composeVisualPrompt(trimmedPrompt, styleInstruction, intent.promptSuffix);

    const negativeParts: string[] = [];
    if (config.negativePrompt.trim()) negativeParts.push(config.negativePrompt.trim());
    for (const st of selectedStyles) {
      if (st.negative) negativeParts.push(st.negative);
    }
    if (intent.negativeAdd) negativeParts.push(intent.negativeAdd);
    const composedNegative = negativeParts.join(', ');

    const effectiveSeed = config.randomSeed
      ? Math.floor(Math.random() * 4_294_967_295)
      : Math.max(0, Math.floor(config.seed));

    if (config.randomSeed) {
      patchConfig({ seed: effectiveSeed });
    }

    const enabledRefs = references.filter((r) => r.enabled && r.imageDataUrl);
    const enabledLoras = config.loraSlots.filter((l) => l.enabled && l.name);

    setSubmitting(true);
    setPreviewFrameUrl(null);
    setViewportMode('render');
    logEvent(
      'Submitting Image Studio workflow',
      `${config.width}×${config.height} · ${config.steps} steps · ${config.sampler}/${config.scheduler}`,
    );

    try {
      const resp = await fetch('/api/image-studio/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: composedPrompt,
          negativePrompt: composedNegative,
          width: config.width,
          height: config.height,
          imageNumber: config.imageNumber,
          batchSize: config.imageNumber,
          seed: effectiveSeed,
          steps: config.steps,
          cfg: config.cfg,
          sampler: config.sampler,
          scheduler: config.scheduler,
          denoise: config.denoise,
          sharpening: config.sharpening,
          fluxGuidance: config.fluxGuidance,
          prePurgeVram: config.prePurgeVram,
          modelLane: config.modelLane,
          checkpoint: config.checkpoint,
          unet: config.unet,
          weightDtype: config.weightDtype,
          clip1: config.clip1,
          clip2: config.clip2,
          dualClipType: config.dualClipType,
          vae: config.vae,
          loraSlots: enabledLoras.map((l) => ({ enabled: true, name: l.name, weight: l.weight })),
          references: enabledRefs.map((r) => ({
            enabled: true,
            mode: r.mode,
            imageDataUrl: r.imageDataUrl,
            weight: r.weight,
            stopAt: r.stopAt,
          })),
          varyUpscaleMode: config.varyUpscaleMode,
          enhancementOrder: config.enhancementOrder,
          inpaintMethod: config.inpaintMethod,
          inpaintImageDataUrl: inpaintBaseImage,
          inpaintMaskDataUrl: inpaintMask,
        }),
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || `Generation failed (HTTP ${resp.status})`);
      }

      if (data.vram) appendVramPoint('Done', data.vram);

      const created: GeneratedImageAsset[] = (data.images ?? []).map(
        (img: { dataUrl: string; filename: string; assetId?: string; assetVersion?: number }, idx: number) => ({
          id: `img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          dataUrl: img.dataUrl,
          ...(img.assetId ? { assetId: img.assetId, assetVersion: img.assetVersion } : {}),
          prompt: trimmedPrompt,
          negativePrompt: config.negativePrompt,
          seed: Number(data.meta?.seed ?? effectiveSeed),
          width: Number(data.meta?.width ?? config.width),
          height: Number(data.meta?.height ?? config.height),
          steps: Number(data.meta?.steps ?? config.steps),
          cfg: Number(data.meta?.cfg ?? config.cfg),
          sampler: String(data.meta?.sampler ?? config.sampler),
          scheduler: String(data.meta?.scheduler ?? config.scheduler),
          modelName: String(data.meta?.modelName ?? ''),
          elapsedSec: Number(data.meta?.elapsedSec ?? 0),
          iterPerSec: data.meta?.iterPerSec ?? null,
          vramPeakMb: data.meta?.vramPeakMb ?? null,
          createdAt: Date.now(),
        }),
      );

      if (created.length > 0) {
        setHistory((prev) => [...created, ...prev].slice(0, MAX_HISTORY_ITEMS));
        setActiveSavedAsset(null);
        setActiveAssetId(created[0].id);
        setPreviewFrameUrl(null);
        void refreshSavedAssets();
      }
    } catch (err) {
      logEvent('Generation error', err instanceof Error ? err.message : 'Failed', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteSavedAsset = async (asset: SavedCreativeImageAsset) => {
    setSavedAssetsError(null);
    try {
      const resp = await fetch('/api/creative-assets/delete-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [{ assetId: asset.assetId, version: asset.version }] }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(typeof data?.error === 'string' ? data.error : `Could not delete asset (HTTP ${resp.status}).`);
      }
      setSavedAssets((prev) => prev.filter((item) => !(item.assetId === asset.assetId && item.version === asset.version)));
      setHistory((prev) => prev.filter((item) => !(item.assetId === asset.assetId && item.assetVersion === asset.version)));
      if (activeAssetId === `asset:${asset.assetId}@${asset.version}`) {
        setActiveAssetId(null);
        setActiveSavedAsset(null);
      }
      logEvent('Deleted saved asset', `${asset.name} (v${asset.version})`, 'normal');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not delete saved asset.';
      setSavedAssetsError(msg);
      logEvent('Asset delete blocked', msg, 'warn');
    }
  };

  const handleDownloadActive = () => {
    if (!activeAsset) return;
    const link = document.createElement('a');
    link.href = activeAsset.dataUrl;
    link.download = `jinkymark-image-${activeAsset.seed || activeAsset.assetId || Date.now()}.png`;
    link.click();
  };

  const handleVectorizeActive = async () => {
    if (!activeAsset || svgBusy) return;
    setSvgBusy(true);
    setSvgError(null);
    logEvent('Vectorizing image to SVG', `${svgColors} colors · ${svgMode} mode`);
    try {
      const imageDataUrl = await resolveImageDataUrl(activeAsset.dataUrl);
      const resp = await fetch('/api/image-studio/vectorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          colors: svgColors,
          mode: svgMode,
          maxSize: 256,
          minArea: 2,
          simplifyTolerance: svgMode === 'crisp' ? 0.25 : 0.75,
          name: `jinkymark-image-${activeAsset.seed || activeAsset.assetId || 'asset'}`,
        }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok || typeof payload?.dataUrl !== 'string') {
        throw new Error(typeof payload?.error === 'string' ? payload.error : `Vectorization failed (HTTP ${resp.status}).`);
      }
      const stats = payload.stats || {};
      const filename = typeof payload.filename === 'string' ? payload.filename : `jinkymark-image-${activeAsset.seed}.svg`;
      setSvgSummary({
        filename,
        dataUrl: payload.dataUrl,
        colorCount: Number(stats.colorCount) || svgColors,
        pathCount: Number(stats.pathCount) || 0,
        nodeCount: Number(stats.nodeCount) || 0,
        svgBytes: Number(stats.svgBytes) || 0,
        elapsedMs: Number(stats.elapsedMs) || 0,
      });
      const link = document.createElement('a');
      link.href = payload.dataUrl;
      link.download = filename;
      link.click();
      logEvent(
        'SVG export ready',
        `${stats.colorCount ?? svgColors} colors · ${stats.pathCount ?? 0} paths · ${stats.nodeCount ?? 0} nodes (${((Number(stats.svgBytes) || 0) / 1024).toFixed(1)} KB)`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SVG vectorization failed.';
      setSvgError(msg);
      logEvent('SVG export failed', msg, 'error');
    } finally {
      setSvgBusy(false);
    }
  };

  const checkBlenderStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/image-studio/blender/status');
      const data = await resp.json().catch(() => ({}));
      setBlenderStatus({
        checked: true,
        available: Boolean(data?.available),
        reason: typeof data?.reason === 'string' ? data.reason : 'Could not inspect Blender availability.',
        executablePath: typeof data?.executablePath === 'string' ? data.executablePath : undefined,
      });
    } catch {
      setBlenderStatus({
        checked: true,
        available: false,
        reason: 'Could not reach backend Blender status endpoint.',
      });
    }
  }, []);

  const handleToggleBlenderPanel = () => {
    setBlenderPanelOpen((open) => {
      const next = !open;
      if (next) {
        setSvgPanelOpen(false);
        setMeshPanelOpen(false);
        setBlenderError(null);
        void checkBlenderStatus();
      }
      return next;
    });
  };

  const refreshMesh3dStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/image-studio/mesh3d/status');
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.triposr) {
        setTriposrStatus(data.triposr);
      }
    } catch {
      // keep previous state on transient network error
    }
  }, []);

  const handleToggleMeshPanel = () => {
    setMeshPanelOpen((open) => {
      const next = !open;
      if (next) {
        setSvgPanelOpen(false);
        setBlenderPanelOpen(false);
        setMeshError(null);
        void refreshMesh3dStatus();
      }
      return next;
    });
  };

  const handleTriposrAction = async (action: 'start' | 'stop' | 'unload' | 'download-weights') => {
    if (triposrActionBusy) return;
    setTriposrActionBusy(true);
    setMeshError(null);
    logEvent(
      action === 'download-weights' ? 'Downloading TripoSR weights (~1.7 GB)' : `TripoSR ${action}`,
      triposrStatus?.modelDir || 'http://127.0.0.1:8195',
    );
    try {
      const resp = await fetch(`/api/image-studio/mesh3d/triposr/${action}`, { method: 'POST' });
      const payload = await resp.json().catch(() => ({}));
      if (payload?.status?.triposr) {
        setTriposrStatus(payload.status.triposr);
      } else {
        await refreshMesh3dStatus();
      }
      if (!resp.ok || !payload?.ok) {
        const msg = typeof payload?.error === 'string' ? payload.error : `TripoSR ${action} failed (HTTP ${resp.status}).`;
        setMeshError(msg);
        logEvent(`TripoSR ${action} notice`, msg, 'warn');
      } else {
        logEvent(`TripoSR ${action}`, payload.note || 'Done', 'success');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : `Could not ${action} TripoSR.`;
      setMeshError(msg);
      logEvent(`TripoSR ${action} failed`, msg, 'error');
    } finally {
      setTriposrActionBusy(false);
    }
  };

  const handleGenerateMesh3d = async () => {
    if (!activeAsset || meshBusy) return;
    setMeshBusy(true);
    setMeshError(null);
    logEvent(
      meshEngine === 'triposr' ? 'Generating 360° mesh (TripoSR AI)' : 'Generating 3D mesh (.glb)',
      meshEngine === 'triposr'
        ? `MC res ${meshMcResolution} · fgRatio ${meshFgRatio} · bgRemove=${meshRemoveBg}`
        : `${meshMode} · grid ${meshResolution} · bgRemove=${meshRemoveBg}`,
    );
    try {
      const imageDataUrl = await resolveImageDataUrl(activeAsset.dataUrl);
      const assetSlug = activeAsset.seed || (activeAsset.assetId ? activeAsset.assetId.slice(0, 12) : Date.now());
      const resp = await fetch('/api/image-studio/mesh3d/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          name: meshEngine === 'triposr' ? `triposr_mesh_${assetSlug}` : `jinkymark_mesh_${assetSlug}`,
          engine: meshEngine,
          mode: meshMode,
          resolution: meshResolution,
          mcResolution: meshMcResolution,
          foregroundRatio: meshFgRatio,
          heightMeters: meshHeight,
          thickness: meshThickness,
          removeBackground: meshRemoveBg,
          bgTolerance: meshBgTol,
          doubleSided: meshDoubleSided,
          reliefStrength: 0.14,
          smoothPasses: 2,
        }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : `3D mesh generation failed (HTTP ${resp.status}).`);
      }
      setMeshResult(payload);
      setMeshBlenderNote(null);
      if (meshEngine === 'triposr') {
        void refreshMesh3dStatus();
      }
      logEvent(
        '3D mesh ready (.glb)',
        `${payload.triangleCount.toLocaleString()} tris · ${(payload.glbBytes / 1024).toFixed(1)} KB (${payload.elapsedMs}ms)`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '3D mesh generation failed.';
      setMeshError(msg);
      logEvent('Image to 3D failed', msg, 'error');
    } finally {
      setMeshBusy(false);
    }
  };

  const handleSendMeshToBlender = async () => {
    if (!meshResult || meshBlenderBusy) return;
    setMeshBlenderBusy(true);
    setMeshBlenderNote(null);
    logEvent('Sending 3D mesh to Blender', `${meshResult.glbFilename} (Material Preview + 3-point lighting)`);
    try {
      const resp = await fetch(`/api/image-studio/mesh3d/jobs/${encodeURIComponent(meshResult.jobId)}/send-to-blender`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ glbFilename: meshResult.glbFilename }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : `Could not send mesh to Blender (HTTP ${resp.status}).`);
      }
      setMeshBlenderNote({
        text: payload.note || 'Sent 3D mesh to Blender.',
        ok: Boolean(payload.opened),
        blendUrl: typeof payload.blendUrl === 'string' ? payload.blendUrl : undefined,
        blendFilename: typeof payload.blendFilename === 'string' ? payload.blendFilename : undefined,
      });
      logEvent(payload.opened ? 'Opened 3D mesh in Blender' : 'Blender status notice', payload.note || '', payload.opened ? 'success' : 'warn');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send 3D mesh to Blender.';
      setMeshBlenderNote({ text: msg, ok: false });
      logEvent('Send Mesh to Blender failed', msg, 'error');
    } finally {
      setMeshBlenderBusy(false);
    }
  };

  const handleSendToBlender = async () => {
    if (!activeAsset || blenderBusy) return;
    setBlenderBusy(true);
    setBlenderError(null);
    setBlenderResult(null);
    const modeLabel =
      blenderMode === 'sculpt_reference'
        ? 'sculpting reference setup'
        : blenderMode === 'textured_slab'
          ? 'textured 3D slab'
          : 'vertical billboard/reference plane';
    logEvent('Sending image to Blender', `${modeLabel} · ${blenderHeight.toFixed(1)}m height`);
    try {
      const imageDataUrl = await resolveImageDataUrl(activeAsset.dataUrl);
      const assetSlug = activeAsset.seed || (activeAsset.assetId ? activeAsset.assetId.slice(0, 12) : Date.now());
      const resp = await fetch('/api/image-studio/blender/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl,
          name: `jinkymark_image_${assetSlug}`,
          mode: blenderMode,
          alphaCutout: blenderAlpha,
          heightMeters: blenderHeight,
          depthMeters: blenderDepth,
          saveBlend: true,
          openInBlender: blenderStatus.available && blenderOpenAfter,
        }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : `Send to Blender failed (HTTP ${resp.status}).`);
      }
      setBlenderResult(payload);
      if (payload.blenderExecuted) {
        logEvent(
          'Blender export ready',
          `${payload.glbFilename ?? payload.pngFilename}${payload.blendFilename ? ` + ${payload.blendFilename}` : ''} (${payload.elapsedMs}ms)`,
          'success',
        );
      } else {
        logEvent('Blender not found locally', payload.note || 'Image staged without .glb export.', 'warn');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Send to Blender failed.';
      setBlenderError(msg);
      logEvent('Send to Blender failed', msg, 'error');
    } finally {
      setBlenderBusy(false);
    }
  };

  const handleOpenInBlender = async (jobId: string, filename: string) => {
    try {
      const resp = await fetch(`/api/image-studio/blender/jobs/${encodeURIComponent(jobId)}/open`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename }),
      });
      const payload = await resp.json().catch(() => ({}));
      if (!resp.ok || !payload?.ok) {
        throw new Error(typeof payload?.error === 'string' ? payload.error : 'Could not launch Blender.');
      }
      logEvent('Opened in Blender', filename, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not launch Blender.';
      setBlenderError(msg);
      logEvent('Open in Blender failed', msg, 'error');
    }
  };

  const handleStageToReference = async (src: string, slotIndex = 0) => {
    try {
      const dataUrl = await resolveImageDataUrl(src);
      setReferences((prev) =>
        prev.map((slot, idx) =>
          idx === slotIndex
            ? {
                ...slot,
                enabled: true,
                imageDataUrl: dataUrl,
                label: `Staged ${slotIndex + 1}`,
              }
            : slot,
        ),
      );
      setControlDeckTab('inputs');
      setStagedFlash(`Staged into Reference Slot ${slotIndex + 1}`);
      window.setTimeout(() => setStagedFlash(null), 1800);
      logEvent(`Staged render into Reference Slot ${slotIndex + 1}`);
    } catch (err) {
      logEvent('Reference staging failed', err instanceof Error ? err.message : 'Could not load image.', 'error');
    }
  };

  const handleSendToInpaint = async (src: string) => {
    try {
      const dataUrl = await resolveImageDataUrl(src);
      setInpaintBaseImage(dataUrl);
      setViewportMode('inpaint');
      logEvent('Loaded image into Inpaint Canvas');
    } catch (err) {
      logEvent('Inpaint load failed', err instanceof Error ? err.message : 'Could not load image.', 'error');
    }
  };

  const handleUpdateReference = useCallback((index: number, patch: Partial<ReferenceSlotConfig>) => {
    setReferences((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }, []);

  const handleApplyDescribedPrompt = useCallback(
    (newPrompt: string, negativeHint: string, suggestedPreset?: 'quality' | 'speed' | 'extreme_speed') => {
      setPrompt(newPrompt);
      const patch: Partial<ImageStudioConfigState> = {};
      if (negativeHint) patch.negativePrompt = negativeHint;
      if (suggestedPreset) {
        const presetMeta = IMAGE_PERFORMANCE_PRESETS.find((p) => p.id === suggestedPreset);
        if (presetMeta) {
          patch.performancePreset = presetMeta.id;
          patch.steps = presetMeta.steps;
          patch.cfg = presetMeta.cfg;
        }
      }
      if (Object.keys(patch).length > 0) patchConfig(patch);
      logEvent('Applied Qwen/Vision prompt', `${newPrompt.slice(0, 72)}...`, 'success');
    },
    [logEvent, patchConfig],
  );

  // Derived SVG polyline for real VRAM History Graph
  const vramSvg = useMemo(() => {
    if (vramHistory.length < 2) return null;
    const width = 460;
    const height = 84;
    const maxMb = Math.max(
      ...vramHistory.map((p) => p.vramTotalMb ?? 8192),
      ...vramHistory.map((p) => p.vramUsedMb ?? 0),
      1024,
    );
    const coords = vramHistory.map((pt, i) => {
      const x = (i / Math.max(1, vramHistory.length - 1)) * (width - 12) + 6;
      const ratio = Math.max(0, Math.min(1, (pt.vramUsedMb ?? 0) / maxMb));
      const y = height - 8 - ratio * (height - 16);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    return { width, height, maxMb, points: coords.join(' ') };
  }, [vramHistory]);

  const progressPct =
    live.run.active && live.run.steps > 0
      ? Math.min(100, Math.max(0, Math.round((live.run.step / live.run.steps) * 100)))
      : 0;

  const speedLabel = useMemo(() => {
    const it = live.run.iterPerSec;
    if (!it || it <= 0) return null;
    return it >= 1
      ? `${it.toFixed(2)} it/s`
      : `${(live.run.secPerIter ?? 1 / it).toFixed(1)} s/it (${it.toFixed(2)} it/s)`;
  }, [live.run.iterPerSec, live.run.secPerIter]);

  const etaLabel = useMemo(() => {
    const sec = live.run.stepEtaSec;
    if (!sec || sec <= 0) return null;
    const m = Math.floor(sec / 60);
    const s = Math.round(sec % 60);
    return m > 0 ? `${m}m ${s}s ETA` : `${s}s ETA`;
  }, [live.run.stepEtaSec]);

  const activeIntentLabel =
    IMAGE_INTENT_PROFILES.find((i) => i.id === config.intentProfile)?.label ?? 'Photoreal';
  const activePresetLabel =
    IMAGE_PERFORMANCE_PRESETS.find((p) => p.id === config.performancePreset)?.label ?? 'Quality';
  const activeRefCount = references.filter((r) => r.enabled && r.imageDataUrl).length;

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#0A0C10] text-slate-100 overflow-hidden">
      {/* Top Studio Bar: ComfyUI Status + Truthful RTX 3070 Ti VRAM Telemetry + Actions */}
      <div className="shrink-0 border-b border-slate-800 bg-[#0D1017] px-5 py-2 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-slate-100">
            <Sparkles className="w-4 h-4 text-red-400" />
            <span>Image Studio</span>
            <InfoTooltip label="Image Studio" description="Connects to your local ComfyUI instance for image generation, inpainting, reference guidance, and style presets. VRAM readings are shown only when live telemetry is available." />
          </div>
          <span className="text-slate-700">|</span>
          <span className="flex items-center gap-1.5 text-[11px] text-slate-300">
            <span
              className={`w-2 h-2 rounded-full ${
                live.comfyOnline ? 'bg-emerald-400' : 'bg-slate-600'
              }`}
            />
            <span>{live.comfyOnline ? 'ComfyUI Online' : 'ComfyUI Offline'}</span>
          </span>
          {live.comfyOnline && (
            <>
              <span className="text-slate-700">·</span>
              <span className="text-[11px] text-slate-400">
                WS {live.comfyWs ? 'Live' : 'Connecting'}
              </span>
            </>
          )}
          <span className="text-slate-700">|</span>
          <span className="text-[11px] text-slate-300 tabular-nums">
            {live.vram.vramUsedMb !== null
              ? `VRAM ${live.vram.vramUsedMb} / ${live.vram.vramTotalMb ?? 8192} MB${
                  live.vram.gpuTempC !== null ? ` · ${live.vram.gpuTempC}°C` : ''
                }`
              : 'VRAM: Unavailable (ComfyUI offline)'}
          </span>
          {stagedFlash && (
            <span className="flex items-center gap-1 text-[11px] text-emerald-300">
              <Check className="w-3 h-3" />
              <span>{stagedFlash}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {!live.comfyOnline ? (
            <button
              type="button"
              disabled={serviceBusy === 'starting'}
              onClick={handleStartComfyUI}
              className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-600/15 px-3 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-600/25 disabled:opacity-50 cursor-pointer"
            >
              {serviceBusy === 'starting' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Power className="w-3.5 h-3.5" />
              )}
              <span>{serviceBusy === 'starting' ? 'Starting ComfyUI...' : 'Start ComfyUI'}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={serviceBusy === 'stopping' || live.run.active}
              onClick={handleStopComfyUI}
              title={live.run.active ? 'Cancel active generation before stopping ComfyUI' : 'Stop local ComfyUI'}
              className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#11151C] px-2.5 py-1.5 text-xs text-slate-300 hover:border-red-500/50 hover:text-red-200 disabled:opacity-40 cursor-pointer"
            >
              <Square className="w-3 h-3" />
              <span>Stop ComfyUI</span>
            </button>
          )}

          <button
            type="button"
            disabled={!live.comfyOnline || serviceBusy === 'purging'}
            onClick={handlePurgeVram}
            title="Free cached ComfyUI models & VRAM"
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#11151C] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
          >
            <Flame className="w-3.5 h-3.5 text-amber-400" />
            <span>Purge VRAM</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void fetchCatalog();
              void pollVram();
            }}
            title="Refresh ComfyUI checkpoints, LoRAs, UNETs, and GGUFs"
            className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#11151C] px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Models</span>
          </button>
        </div>
      </div>

      {/* Prompt Studio Bar */}
      <div className="shrink-0 border-b border-slate-800 bg-[#11151C] px-5 py-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="flex-1 space-y-1">
            <textarea
              rows={2}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !live.run.active && !submitting) {
                  e.preventDefault();
                  void handleGenerate();
                }
              }}
              placeholder="Describe the image to generate (Ctrl+Enter to render)..."
              className="w-full rounded-md border border-slate-700 bg-[#0A0C10] px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none resize-none"
            />
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400 tabular-nums">
              <span>{activeIntentLabel}</span>
              <span>·</span>
              <span>{activePresetLabel}</span>
              <span>·</span>
              <span>{config.width}×{config.height}</span>
              <span>·</span>
              <span>{config.selectedStyleIds.length} style(s)</span>
              <span>·</span>
              <span>{activeRefCount} reference slot(s)</span>
              {inpaintBaseImage && inpaintMask && (
                <>
                  <span>·</span>
                  <span className="text-red-300">Inpaint mask {inpaintCoveragePct}% active</span>
                </>
              )}
            </div>
          </div>

          <div className="flex lg:flex-col justify-end gap-2 shrink-0">
            {live.run.active || submitting ? (
              <button
                type="button"
                onClick={handleCancelRun}
                className="flex items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-500 px-5 py-2.5 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>{live.run.cancelling ? 'Cancelling...' : 'Cancel Render'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!prompt.trim()}
                onClick={() => void handleGenerate()}
                className="flex items-center justify-center gap-2 rounded-lg bg-red-600 hover:bg-red-500 px-6 py-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-45 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate Image</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Split Studio Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 lg:p-5">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT / MAIN COLUMN (7/12): Dominant Preview Viewport + Action Bar + Docked Logs & VRAM Graph + History Strip */}
          <div className="xl:col-span-7 flex flex-col gap-3 min-w-0">
            <div className="rounded-lg border border-slate-800 bg-[#11151C] overflow-hidden flex flex-col">
              {/* Preview Header Mode Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0D1017] px-3 py-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setViewportMode('render')}
                    className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      viewportMode === 'render'
                        ? 'bg-red-600/15 text-red-200 border border-red-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Render Viewport</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewportMode('inpaint')}
                    className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                      viewportMode === 'inpaint'
                        ? 'bg-red-600/15 text-red-200 border border-red-500/40'
                        : 'text-slate-400 hover:text-slate-200 border border-transparent'
                    }`}
                  >
                    <Brush className="w-3.5 h-3.5" />
                    <span>Inpaint Canvas</span>
                    {inpaintCoveragePct > 0 && (
                      <span className="text-[10px] text-red-300 tabular-nums">({inpaintCoveragePct}%)</span>
                    )}
                  </button>
                </div>

                {activeAsset && viewportMode === 'render' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDownloadActive}
                      className="flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSvgPanelOpen((open) => {
                          const next = !open;
                          if (next) {
                            setBlenderPanelOpen(false);
                            setMeshPanelOpen(false);
                          }
                          return next;
                        });
                        setSvgError(null);
                      }}
                      title="Trace this raster image into safe static SVG vector paths (4–16 colors, Smooth or Crisp mode)."
                      aria-expanded={svgPanelOpen}
                      className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] cursor-pointer ${
                        svgPanelOpen
                          ? 'border-red-500/60 bg-red-600/15 text-red-200'
                          : 'border-slate-700 bg-[#0A0C10] text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <Shapes className="w-3 h-3" />
                      <span>SVG</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleMeshPanel}
                      title="Convert this image directly into a real watertight textured 3D .glb/.obj mesh locally (no Blender or cloud required)."
                      aria-expanded={meshPanelOpen}
                      className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] cursor-pointer ${
                        meshPanelOpen
                          ? 'border-cyan-500/60 bg-cyan-600/15 text-cyan-200'
                          : 'border-slate-700 bg-[#0A0C10] text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <Box className="w-3 h-3 text-cyan-400" />
                      <span>Image to 3D</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleBlenderPanel}
                      title="Send this image to local Blender as a .glb billboard/reference plane, textured 3D slab, or sculpting reference .blend file."
                      aria-expanded={blenderPanelOpen}
                      className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] cursor-pointer ${
                        blenderPanelOpen
                          ? 'border-amber-500/60 bg-amber-600/15 text-amber-200'
                          : 'border-slate-700 bg-[#0A0C10] text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      <Box className="w-3 h-3 text-amber-400" />
                      <span>Image to Blender</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSendToInpaint(activeAsset.dataUrl)}
                      className="flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <Brush className="w-3 h-3" />
                      <span>Inpaint</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStageToReference(activeAsset.dataUrl, 0)}
                      className="flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-800 cursor-pointer"
                    >
                      <ImagePlus className="w-3 h-3" />
                      <span>Ref Slot 1</span>
                    </button>
                    {onAddLayerToDesigner && (
                      <button
                        type="button"
                        onClick={() => {
                          void resolveImageDataUrl(activeAsset.dataUrl)
                            .then((dataUrl) => onAddLayerToDesigner(dataUrl, `Image Studio ${activeAsset.seed || activeAsset.prompt || 'Asset'}`))
                            .catch((err) => logEvent('Designer layer failed', err instanceof Error ? err.message : 'Could not load image.', 'error'));
                        }}
                        className="flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-200 hover:border-red-500/50 cursor-pointer"
                      >
                        <Layers className="w-3 h-3 text-red-400" />
                        <span>Designer Layer</span>
                      </button>
                    )}
                    {onSetPanelBackground && (
                      <button
                        type="button"
                        onClick={() => {
                          void resolveImageDataUrl(activeAsset.dataUrl)
                            .then((dataUrl) => onSetPanelBackground(dataUrl))
                            .catch((err) => logEvent('Set Panel BG failed', err instanceof Error ? err.message : 'Could not load image.', 'error'));
                        }}
                        className="rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[11px] text-slate-200 hover:border-red-500/50 cursor-pointer"
                      >
                        Set Panel BG
                      </button>
                    )}
                  </div>
                )}
              </div>

              {activeAsset && viewportMode === 'render' && svgPanelOpen && (
                <div className="border-b border-slate-800 bg-[#0D1017] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2 text-slate-300">
                    <span className="font-medium text-slate-200">SVG Vectorize</span>
                    <label className="flex items-center gap-1">
                      <span className="text-slate-400">Colors</span>
                      <select
                        aria-label="SVG palette color count"
                        value={svgColors}
                        onChange={(e) => setSvgColors(Number(e.target.value))}
                        className="rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px] text-slate-200"
                      >
                        <option value={4}>4</option>
                        <option value={8}>8</option>
                        <option value={12}>12</option>
                        <option value={16}>16</option>
                      </select>
                    </label>
                    <label className="flex items-center gap-1">
                      <span className="text-slate-400">Mode</span>
                      <select
                        aria-label="SVG contour tracing mode"
                        value={svgMode}
                        onChange={(e) => setSvgMode(e.target.value === 'crisp' ? 'crisp' : 'smooth')}
                        className="rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px] text-slate-200"
                      >
                        <option value="smooth">Smooth curves</option>
                        <option value="crisp">Crisp edges</option>
                      </select>
                    </label>
                    <button
                      type="button"
                      disabled={svgBusy}
                      onClick={() => void handleVectorizeActive()}
                      className="flex items-center gap-1 rounded bg-red-600 hover:bg-red-500 disabled:opacity-60 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                    >
                      {svgBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                      <span>{svgBusy ? 'Tracing…' : 'Trace & Download SVG'}</span>
                    </button>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    {svgError && <span className="text-red-300">{svgError}</span>}
                    {!svgError && svgSummary && (
                      <span className="text-emerald-300 tabular-nums">
                        {svgSummary.colorCount}c · {svgSummary.pathCount} paths · {svgSummary.nodeCount} nodes · {(svgSummary.svgBytes / 1024).toFixed(1)} KB ({svgSummary.elapsedMs}ms)
                      </span>
                    )}
                    {!svgError && !svgSummary && (
                      <span className="text-slate-400">Deterministic flat-color tracer; strips scripts &amp; external links.</span>
                    )}
                  </div>
                </div>
              )}

              {activeAsset && viewportMode === 'render' && blenderPanelOpen && (
                <div className="border-b border-slate-800 bg-[#0D1017] px-3 py-2.5 space-y-2 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-slate-300">
                      <span className="font-medium text-amber-200">Send to Blender</span>
                      <label className="flex items-center gap-1">
                        <span className="text-slate-400">Mode</span>
                        <select
                          aria-label="Blender import mode"
                          value={blenderMode}
                          onChange={(e) =>
                            setBlenderMode(
                              e.target.value as 'reference_plane' | 'textured_slab' | 'sculpt_reference',
                            )
                          }
                          className="rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px] text-slate-200"
                        >
                          <option value="reference_plane">Reference / Billboard (.glb + .blend)</option>
                          <option value="textured_slab">Textured 3D Slab (.glb + .blend)</option>
                          <option value="sculpt_reference">Sculpt Reference Workspace (.blend + .glb)</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1">
                        <span className="text-slate-400">Height</span>
                        <input
                          type="number"
                          min={0.2}
                          max={10}
                          step={0.1}
                          aria-label="Blender object height in meters"
                          value={blenderHeight}
                          onChange={(e) => setBlenderHeight(Math.max(0.2, Math.min(10, Number(e.target.value) || 1.8)))}
                          className="w-14 rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px] text-slate-200 tabular-nums"
                        />
                        <span className="text-slate-500">m</span>
                      </label>
                      {blenderMode === 'textured_slab' && (
                        <label className="flex items-center gap-1">
                          <span className="text-slate-400">Depth</span>
                          <input
                            type="number"
                            min={0.02}
                            max={2}
                            step={0.02}
                            aria-label="Blender slab depth in meters"
                            value={blenderDepth}
                            onChange={(e) => setBlenderDepth(Math.max(0.02, Math.min(2, Number(e.target.value) || 0.14)))}
                            className="w-14 rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px] text-slate-200 tabular-nums"
                          />
                          <span className="text-slate-500">m</span>
                        </label>
                      )}
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={blenderAlpha}
                          onChange={(e) => setBlenderAlpha(e.target.checked)}
                          className="accent-amber-500"
                        />
                        <span className="text-slate-300">Alpha cutout</span>
                      </label>
                      {blenderStatus.available && (
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={blenderOpenAfter}
                            onChange={(e) => setBlenderOpenAfter(e.target.checked)}
                            className="accent-amber-500"
                          />
                          <span className="text-slate-300">Open Blender</span>
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={blenderBusy}
                        onClick={() => void handleSendToBlender()}
                        className="flex items-center gap-1 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-60 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                      >
                        {blenderBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Box className="w-3 h-3" />}
                        <span>{blenderBusy ? 'Exporting…' : blenderStatus.available ? 'Export & Send' : 'Stage for Blender'}</span>
                      </button>
                    </div>
                    <span className={`text-[10px] ${blenderStatus.available ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {!blenderStatus.checked
                        ? 'Checking local Blender…'
                        : blenderStatus.available
                          ? 'Local Blender ready'
                          : 'Blender not detected on this host'}
                    </span>
                  </div>

                  <p className="text-[10px] text-slate-400">
                    Exports a real aspect-locked <strong>.glb</strong> (for Godot 4.8) and packed <strong>.blend</strong> file (ready to sculpt/model over). Plain 2D images do not auto-sculpt into full 3D characters inside Blender alone—use <em>Sculpt Reference</em> or an Image-to-3D mesh generator first for full humanoid characters.
                  </p>

                  {blenderError && <p className="text-[11px] text-red-300">{blenderError}</p>}

                  {blenderResult && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-700/80 bg-[#0A0C10] px-2.5 py-1.5">
                      <span className={`text-[11px] ${blenderResult.blenderExecuted ? 'text-emerald-300' : 'text-amber-200'}`}>
                        {blenderResult.note}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {blenderResult.glbUrl && blenderResult.glbFilename && (
                          <a
                            href={blenderResult.glbUrl}
                            download={blenderResult.glbFilename}
                            className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-600/15 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-600/25"
                          >
                            <Download className="w-3 h-3" />
                            <span>
                              .glb{blenderResult.glbBytes ? ` (${(blenderResult.glbBytes / 1024).toFixed(1)} KB)` : ''}
                            </span>
                          </a>
                        )}
                        {blenderResult.blendUrl && blenderResult.blendFilename && (
                          <>
                            <a
                              href={blenderResult.blendUrl}
                              download={blenderResult.blendFilename}
                              className="flex items-center gap-1 rounded border border-slate-600 bg-slate-800/70 px-2 py-0.5 text-[11px] text-slate-200 hover:bg-slate-700"
                            >
                              <Download className="w-3 h-3" />
                              <span>.blend</span>
                            </a>
                            {blenderStatus.available && (
                              <button
                                type="button"
                                onClick={() => void handleOpenInBlender(blenderResult.jobId, blenderResult.blendFilename!)}
                                className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-600/15 px-2 py-0.5 text-[11px] text-amber-200 hover:bg-amber-600/25 cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Open in Blender</span>
                              </button>
                            )}
                          </>
                        )}
                        <a
                          href={blenderResult.pngUrl}
                          download={blenderResult.pngFilename}
                          className="flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800"
                        >
                          <Download className="w-3 h-3" />
                          <span>Source PNG</span>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeAsset && viewportMode === 'render' && meshPanelOpen && (
                <div className="border-b border-slate-800 bg-[#0D1017] px-3 py-2.5 space-y-2.5 text-[11px]">
                  {/* Engine selector + truthful TripoSR status strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-slate-800/80">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-cyan-200 mr-1">Image to 3D Engine</span>
                      <button
                        type="button"
                        onClick={() => { setMeshEngine('builtin'); setMeshError(null); }}
                        className={`rounded px-2 py-0.5 text-[11px] border cursor-pointer ${
                          meshEngine === 'builtin'
                            ? 'border-cyan-500/60 bg-cyan-600/20 text-cyan-100'
                            : 'border-slate-700 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Built-in Fast (2.5D)
                      </button>
                      <button
                        type="button"
                        onClick={() => { setMeshEngine('triposr'); setMeshError(null); void refreshMesh3dStatus(); }}
                        className={`rounded px-2 py-0.5 text-[11px] border cursor-pointer flex items-center gap-1 ${
                          meshEngine === 'triposr'
                            ? 'border-purple-500/60 bg-purple-600/20 text-purple-100'
                            : 'border-slate-700 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>TripoSR AI (360°)</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {triposrStatus && (
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] border ${
                            triposrStatus.online && triposrStatus.ready
                              ? 'border-emerald-500/40 bg-emerald-600/15 text-emerald-200'
                              : triposrStatus.online
                                ? 'border-amber-500/40 bg-amber-600/15 text-amber-200'
                                : triposrStatus.installed
                                  ? 'border-sky-500/40 bg-sky-600/15 text-sky-200'
                                  : 'border-slate-700 bg-slate-800/70 text-slate-300'
                          }`}
                        >
                          {triposrStatus.online && triposrStatus.ready
                            ? `TripoSR Online · ${triposrStatus.device}`
                            : triposrStatus.online
                              ? `TripoSR Online (Missing: ${triposrStatus.missing && triposrStatus.missing.length > 0 ? triposrStatus.missing.join(', ') : 'check setup'})`
                              : triposrStatus.installed
                                ? 'TripoSR Installed (Stopped)'
                                : 'TripoSR Not Installed'}
                        </span>
                      )}
                      {triposrStatus && !triposrStatus.online && triposrStatus.installed && (
                        <button
                          type="button"
                          disabled={triposrActionBusy}
                          onClick={() => void handleTriposrAction('start')}
                          className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-600/20 hover:bg-emerald-600/30 disabled:opacity-60 px-2 py-0.5 text-[10px] text-emerald-200 cursor-pointer"
                        >
                          {triposrActionBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Power className="w-3 h-3" />}
                          <span>Start TripoSR</span>
                        </button>
                      )}
                      {triposrStatus?.online && triposrStatus.modelLoaded && (
                        <button
                          type="button"
                          disabled={triposrActionBusy}
                          onClick={() => void handleTriposrAction('unload')}
                          title="Free GPU VRAM used by TripoSR so ComfyUI can run cleanly on an 8 GB GPU."
                          className="rounded border border-amber-500/40 bg-amber-600/15 hover:bg-amber-600/25 disabled:opacity-60 px-2 py-0.5 text-[10px] text-amber-200 cursor-pointer"
                        >
                          Free VRAM{triposrStatus.vramAllocatedMb > 0 ? ` (${triposrStatus.vramAllocatedMb} MB)` : ''}
                        </button>
                      )}
                      {triposrStatus?.online && triposrStatus.managedProcessRunning && (
                        <button
                          type="button"
                          disabled={triposrActionBusy}
                          onClick={() => void handleTriposrAction('stop')}
                          className="flex items-center gap-1 rounded border border-red-500/40 bg-red-600/15 hover:bg-red-600/25 disabled:opacity-60 px-2 py-0.5 text-[10px] text-red-200 cursor-pointer"
                        >
                          <Square className="w-2.5 h-2.5" />
                          <span>Stop</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void refreshMesh3dStatus()}
                        title="Refresh TripoSR sidecar status"
                        className="rounded border border-slate-700 bg-[#0A0C10] hover:bg-slate-800 p-1 text-slate-300 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {meshEngine === 'builtin' ? (
                    <div className="flex flex-wrap items-center gap-2 text-slate-300">
                      <label className="flex items-center gap-1">
                        <span className="text-slate-400">Mode</span>
                        <select
                          aria-label="3D meshing mode"
                          value={meshMode}
                          onChange={(e) => {
                            const next = e.target.value as 'inflated_character' | 'extruded_cutout' | 'height_relief';
                            setMeshMode(next);
                            setMeshThickness(next === 'extruded_cutout' ? 0.14 : next === 'height_relief' ? 0.24 : 0.36);
                          }}
                          className="rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px] text-slate-200"
                        >
                          <option value="inflated_character">Volumetric Inflated 3D (Rounded)</option>
                          <option value="extruded_cutout">Solid Extruded Cutout (Props/Tokens)</option>
                          <option value="height_relief">3D Relief / Bas-Relief</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1">
                        <span className="text-slate-400">Grid</span>
                        <select
                          aria-label="3D mesh grid resolution"
                          value={meshResolution}
                          onChange={(e) => setMeshResolution(Number(e.target.value))}
                          className="rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px] text-slate-200"
                        >
                          <option value={48}>48 (Low-poly)</option>
                          <option value={72}>72 (Balanced)</option>
                          <option value={96}>96 (Detailed)</option>
                          <option value={128}>128 (High)</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1">
                        <span className="text-slate-400">Height</span>
                        <input
                          type="number"
                          min={0.3}
                          max={6}
                          step={0.1}
                          aria-label="3D mesh height in meters"
                          value={meshHeight}
                          onChange={(e) => setMeshHeight(Math.max(0.3, Math.min(6, Number(e.target.value) || 1.8)))}
                          className="w-12 rounded border border-slate-700 bg-[#0A0C10] px-1 py-0.5 text-[11px] text-slate-200 tabular-nums"
                        />
                        <span className="text-slate-500">m</span>
                      </label>
                      <label className="flex items-center gap-1">
                        <span className="text-slate-400">Depth</span>
                        <input
                          type="number"
                          min={0.04}
                          max={0.8}
                          step={0.02}
                          aria-label="3D mesh thickness ratio"
                          value={meshThickness}
                          onChange={(e) => setMeshThickness(Math.max(0.04, Math.min(0.8, Number(e.target.value) || 0.36)))}
                          className="w-12 rounded border border-slate-700 bg-[#0A0C10] px-1 py-0.5 text-[11px] text-slate-200 tabular-nums"
                        />
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={meshRemoveBg}
                          onChange={(e) => setMeshRemoveBg(e.target.checked)}
                          className="accent-cyan-500"
                        />
                        <span>Remove BG</span>
                      </label>
                      {meshRemoveBg && (
                        <label className="flex items-center gap-1" title="Color matching tolerance for border flood-fill background removal.">
                          <span className="text-slate-400">Tol</span>
                          <input
                            type="number"
                            min={5}
                            max={120}
                            step={2}
                            aria-label="Background removal tolerance"
                            value={meshBgTol}
                            onChange={(e) => setMeshBgTol(Math.max(5, Math.min(120, Number(e.target.value) || 34)))}
                            className="w-12 rounded border border-slate-700 bg-[#0A0C10] px-1 py-0.5 text-[11px] text-slate-200 tabular-nums"
                          />
                        </label>
                      )}
                      {meshMode === 'height_relief' && (
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={meshDoubleSided}
                            onChange={(e) => setMeshDoubleSided(e.target.checked)}
                            className="accent-cyan-500"
                          />
                          <span>Double-sided</span>
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={meshBusy}
                        onClick={() => void handleGenerateMesh3d()}
                        className="flex items-center gap-1 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-60 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                      >
                        {meshBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Box className="w-3 h-3" />}
                        <span>{meshBusy ? 'Meshing…' : 'Build 3D Mesh (.glb)'}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-slate-300">
                        <label className="flex items-center gap-1">
                          <span className="text-slate-400">MC Res</span>
                          <select
                            aria-label="TripoSR marching cubes resolution"
                            value={meshMcResolution}
                            onChange={(e) => setMeshMcResolution(Number(e.target.value))}
                            className="rounded border border-slate-700 bg-[#0A0C10] px-1.5 py-0.5 text-[11px] text-slate-200"
                          >
                            <option value={128}>128 (Fast / Low VRAM)</option>
                            <option value={192}>192 (Balanced)</option>
                            <option value={256}>256 (Detailed · 8 GB OK)</option>
                          </select>
                        </label>
                        <label className="flex items-center gap-1" title="How tightly to frame the foreground subject before running TripoSR.">
                          <span className="text-slate-400">FG Ratio</span>
                          <input
                            type="number"
                            min={0.5}
                            max={0.95}
                            step={0.05}
                            aria-label="TripoSR foreground ratio"
                            value={meshFgRatio}
                            onChange={(e) => setMeshFgRatio(Math.max(0.5, Math.min(0.95, Number(e.target.value) || 0.85)))}
                            className="w-12 rounded border border-slate-700 bg-[#0A0C10] px-1 py-0.5 text-[11px] text-slate-200 tabular-nums"
                          />
                        </label>
                        <label className="flex items-center gap-1">
                          <span className="text-slate-400">Height</span>
                          <input
                            type="number"
                            min={0.3}
                            max={6}
                            step={0.1}
                            aria-label="TripoSR mesh height in meters"
                            value={meshHeight}
                            onChange={(e) => setMeshHeight(Math.max(0.3, Math.min(6, Number(e.target.value) || 1.8)))}
                            className="w-12 rounded border border-slate-700 bg-[#0A0C10] px-1 py-0.5 text-[11px] text-slate-200 tabular-nums"
                          />
                          <span className="text-slate-500">m</span>
                        </label>
                        <label className="flex items-center gap-1 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={meshRemoveBg}
                            onChange={(e) => setMeshRemoveBg(e.target.checked)}
                            className="accent-purple-500"
                          />
                          <span>Auto Remove BG (rembg)</span>
                        </label>
                        <button
                          type="button"
                          disabled={meshBusy}
                          onClick={() => void handleGenerateMesh3d()}
                          className="flex items-center gap-1 rounded bg-purple-600 hover:bg-purple-500 disabled:opacity-60 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                        >
                          {meshBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                          <span>{meshBusy ? 'Running TripoSR…' : 'Build 360° Mesh (TripoSR)'}</span>
                        </button>
                      </div>
                      {triposrStatus && !triposrStatus.installed && !triposrStatus.online && (
                        <p className="text-[10px] text-amber-200">
                          First-time Windows setup: double-click <code className="text-amber-100">scripts\Install-TripoSR.bat</code> to create an isolated Python venv and download <code>stabilityai/TripoSR</code> (~1.7 GB).
                          {' '}
                          {(() => {
                            const missing: string[] = [];
                            if (triposrStatus.venvReady === false) missing.push('venv');
                            if (triposrStatus.repoReady === false) missing.push('TripoSR repo');
                            if (triposrStatus.weightsReady === false) missing.push('model weights');
                            return missing.length > 0
                              ? `Missing at ${triposrStatus.runtimeDir || 'triposr-runtime'}: ${missing.join(', ')}.`
                              : null;
                          })()}
                        </p>
                      )}
                      {triposrStatus && triposrStatus.installed && !triposrStatus.online && (
                        <p className="text-[10px] text-sky-200">
                          TripoSR is installed and ready — click <strong>Start TripoSR</strong> above (or double-click <code>scripts\Start-TripoSR.bat</code>) to start the local GPU sidecar.
                        </p>
                      )}
                      {triposrStatus?.online && !triposrStatus.ready && (
                        <div className="flex flex-wrap items-center gap-2 text-[10px] text-amber-200">
                          <p className="flex-1 min-w-[220px]">
                            Sidecar is running, missing:{' '}
                            <strong>{triposrStatus.missing?.join(', ') || 'runtime component'}</strong>.
                            {triposrStatus.weightsReady === false && (
                              <> Expected <code>config.yaml</code> &amp; <code>model.ckpt</code> in <code>{triposrStatus.modelDir || 'triposr-runtime\\models\\TripoSR'}</code>.</>
                            )}
                            {triposrStatus.repoReady === false && (
                              <> Expected TripoSR repo in <code>{triposrStatus.repoDir || 'triposr-runtime\\TripoSR'}</code>.</>
                            )}
                            {triposrStatus.error && (
                              <> Details: <code>{triposrStatus.error}</code></>
                            )}
                          </p>
                          {triposrStatus.weightsReady === false && (
                            <button
                              type="button"
                              disabled={triposrActionBusy}
                              onClick={() => void handleTriposrAction('download-weights')}
                              className="flex items-center gap-1 rounded border border-purple-500/50 bg-purple-600/25 hover:bg-purple-600/35 disabled:opacity-60 px-2.5 py-1 text-[11px] font-medium text-purple-100 cursor-pointer whitespace-nowrap"
                            >
                              {triposrActionBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Download className="w-3 h-3" />}
                              <span>{triposrActionBusy ? 'Downloading (~1.7 GB)…' : 'Download Weights (~1.7 GB)'}</span>
                            </button>
                          )}
                        </div>
                      )}
                      {triposrStatus?.online && triposrStatus.marchingCubesBackend === 'scikit-image' && (
                        <p className="text-[10px] text-slate-400">
                          Using pure-Python <code>scikit-image</code> marching cubes fallback (no Visual C++ Build Tools needed).
                        </p>
                      )}
                    </div>
                  )}

                  <p className="text-[10px] text-slate-400">
                    {meshEngine === 'builtin'
                      ? 'Built-in Fast creates an instant watertight UV-textured .glb locally (zero GPU needed). Switch to TripoSR AI (360°) for real AI-predicted backs, sides, robes & silhouettes.'
                      : 'TripoSR runs 100% locally on your GPU (RTX 3070 Ti 8 GB OK — free ComfyUI VRAM first if tight) and outputs a real 360° vertex-colored .glb ready for Blender or Godot 4.8.'}
                  </p>

                  {meshError && <p className="text-[11px] text-red-300">{meshError}</p>}

                  {meshResult && (
                    <div className="flex flex-col sm:flex-row gap-3 items-start rounded border border-slate-700/80 bg-[#0A0C10] p-2.5">
                      <Mesh3dPreviewCanvas
                        triangles={meshResult.previewTriangles}
                        heightMeters={meshResult.heightMeters}
                      />
                      <div className="flex-1 space-y-2 min-w-0">
                        <p className="text-[11px] text-emerald-300">{meshResult.note}</p>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-slate-300 tabular-nums">
                          <span>Vertices: {meshResult.vertexCount.toLocaleString()}</span>
                          <span>Triangles: {meshResult.triangleCount.toLocaleString()}</span>
                          <span>Size: {meshResult.widthMeters}×{meshResult.heightMeters}×{meshResult.depthMeters}m</span>
                          <span>BG removed: {meshResult.bgRemovedPct}%</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <a
                            href={meshResult.glbUrl}
                            download={meshResult.glbFilename}
                            className="flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-600/15 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-600/25"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download .glb ({(meshResult.glbBytes / 1024).toFixed(1)} KB)</span>
                          </a>
                          <a
                            href={meshResult.objUrl}
                            download={meshResult.objFilename}
                            className="flex items-center gap-1 rounded border border-slate-600 bg-slate-800/70 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download .obj ({(meshResult.objBytes / 1024).toFixed(1)} KB)</span>
                          </a>
                          <button
                            type="button"
                            disabled={meshBlenderBusy}
                            onClick={() => void handleSendMeshToBlender()}
                            title="Import this actual .glb 3D mesh into Blender with Material Preview & 3-point lighting enabled and open it automatically."
                            className="flex items-center gap-1 rounded bg-amber-600 hover:bg-amber-500 disabled:opacity-60 px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer"
                          >
                            {meshBlenderBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <ExternalLink className="w-3 h-3" />}
                            <span>{meshBlenderBusy ? 'Opening Blender…' : 'Send Mesh to Blender'}</span>
                          </button>
                          {meshBlenderNote?.blendUrl && meshBlenderNote.blendFilename && (
                            <a
                              href={meshBlenderNote.blendUrl}
                              download={meshBlenderNote.blendFilename}
                              className="flex items-center gap-1 rounded border border-amber-500/40 bg-amber-600/15 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-600/25"
                            >
                              <Download className="w-3 h-3" />
                              <span>.blend</span>
                            </a>
                          )}
                        </div>
                        {meshBlenderNote && (
                          <p className={`text-[11px] ${meshBlenderNote.ok ? 'text-emerald-300' : 'text-amber-200'}`}>
                            {meshBlenderNote.text}
                          </p>
                        )}
                        <p className="text-[10px] text-slate-500">
                          Click <strong>Send Mesh to Blender</strong> to open this actual 3D mesh in Blender with textures &amp; lighting turned on—or drop the <strong>.glb</strong> straight into Godot 4.8 (<code>res://assets/models/</code>).
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Preview Stage */}
              {viewportMode === 'inpaint' ? (
                <div className="p-3 bg-[#0A0C10]">
                  <ImageInpaintCanvas
                    baseImageDataUrl={inpaintBaseImage}
                    maskDataUrl={inpaintMask}
                    inpaintMethod={config.inpaintMethod}
                    activeGeneratedUrl={activeAsset?.dataUrl ?? null}
                    onChangeBaseImage={setInpaintBaseImage}
                    onChangeMask={(maskUrl, pct) => {
                      setInpaintMask(maskUrl);
                      setInpaintCoveragePct(pct);
                    }}
                    onChangeInpaintMethod={(method) => patchConfig({ inpaintMethod: method })}
                  />
                </div>
              ) : (
                <div className="relative bg-[#07090C] min-h-[420px] flex items-center justify-center p-4">
                  {/* Active WS intermediate frame or Active asset */}
                  {(previewFrameUrl || activeAsset?.dataUrl) ? (
                    <img
                      src={previewFrameUrl ?? activeAsset?.dataUrl}
                      alt={activeAsset?.prompt || 'Generated image preview'}
                      referrerPolicy="no-referrer"
                      className="max-h-[480px] max-w-full w-auto object-contain rounded border border-slate-800 shadow-lg"
                    />
                  ) : (
                    <div className="text-center max-w-md space-y-2 py-12">
                      <Sparkles className="w-7 h-7 text-red-500/80 mx-auto" />
                      <p className="text-sm font-medium text-slate-200">Ready for ComfyUI Image Generation</p>
                      <p className="text-xs text-slate-400">
                        Enter a prompt above, choose your checkpoint/UNET/GGUF model lane, optionally stack from {IMAGE_STUDIO_STYLES.length} styles or 4-slot references, and click Generate Image.
                      </p>
                    </div>
                  )}

                  {/* CUDA OOM Error Overlay */}
                  {live.run.oomDetected && (
                    <div className="absolute inset-4 rounded-lg border border-red-500/60 bg-[#0A0C10]/95 p-5 flex flex-col items-center justify-center text-center gap-3 z-20">
                      <AlertTriangle className="w-8 h-8 text-red-400" />
                      <div className="space-y-1 max-w-md">
                        <h3 className="text-sm font-semibold text-red-200">
                          CUDA Out of Memory on 8 GB GPU
                        </h3>
                        <p className="text-xs text-slate-300">
                          {live.run.oomDetail || 'ComfyUI ran out of VRAM during graph execution. Purge cached models or lower resolution / batch count.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAckOom}
                        className="rounded-md bg-red-600 hover:bg-red-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
                      >
                        Purge VRAM &amp; Acknowledge
                      </button>
                    </div>
                  )}

                  {/* Live Step Progress & Iterations/sec Banner */}
                  {live.run.active && (
                    <div className="absolute left-3 right-3 bottom-3 rounded-md border border-slate-700/80 bg-[#0A0C10]/90 px-3 py-2 backdrop-blur-sm space-y-1.5 z-10">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                        <div className="flex items-center gap-2 text-slate-100 font-medium">
                          <Loader2 className="w-3.5 h-3.5 text-red-400 animate-spin" />
                          <span>{live.run.stageLabel}</span>
                          {live.run.nodeLabel && (
                            <span className="text-slate-400 font-normal">({live.run.nodeLabel})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 text-[11px] text-slate-300">
                          {live.run.steps > 0 && (
                            <span>
                              Step {live.run.step}/{live.run.steps}
                            </span>
                          )}
                          {speedLabel && <span className="text-emerald-300">{speedLabel}</span>}
                          {etaLabel && <span className="text-slate-400">{etaLabel}</span>}
                        </div>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-red-500 transition-all duration-150"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Active Asset Metadata Line */}
              {activeAsset && viewportMode === 'render' && (
                <div className="border-t border-slate-800 bg-[#0D1017] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 tabular-nums">
                  <span className="truncate">
                    {activeAsset.modelName || 'ComfyUI'} · {activeAsset.width}×{activeAsset.height} ·{' '}
                    {activeAsset.steps} steps · CFG {activeAsset.cfg} · Seed {activeAsset.seed}
                  </span>
                  <span>
                    {activeAsset.elapsedSec}s
                    {activeAsset.iterPerSec ? ` · ${activeAsset.iterPerSec} it/s` : ''}
                    {activeAsset.vramPeakMb ? ` · Peak ${activeAsset.vramPeakMb} MB` : ''}
                  </span>
                </div>
              )}

              {/* Collapsible Real VRAM History Graph (inside Preview Window Container) */}
              <div className="border-t border-slate-800 bg-[#0D1017]">
                <button
                  type="button"
                  onClick={() => setVramChartOpen((o) => !o)}
                  className="w-full px-3 py-1.5 flex items-center justify-between text-[11px] text-slate-300 hover:bg-slate-800/40 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <Activity className="w-3.5 h-3.5 text-red-400" />
                    <span>VRAM History Graph ({vramHistory.length} measured sample{vramHistory.length === 1 ? '' : 's'})</span>
                  </span>
                  <span className="text-slate-400 tabular-nums">
                    {live.vram.vramUsedMb !== null
                      ? `Now: ${live.vram.vramUsedMb} MB / ${live.vram.vramTotalMb ?? 8192} MB`
                      : 'Unavailable'}
                  </span>
                </button>
                {vramChartOpen && (
                  <div className="px-3 pb-2.5 pt-1">
                    {vramSvg ? (
                      <div className="rounded border border-slate-800 bg-[#0A0C10] p-2">
                        <svg
                          viewBox={`0 0 ${vramSvg.width} ${vramSvg.height}`}
                          className="w-full h-20 overflow-visible"
                        >
                          <line
                            x1="0"
                            y1={vramSvg.height - 8}
                            x2={vramSvg.width}
                            y2={vramSvg.height - 8}
                            stroke="#1e293b"
                            strokeWidth="1"
                          />
                          <polyline
                            fill="none"
                            stroke="#ef4444"
                            strokeWidth="2"
                            strokeLinejoin="round"
                            strokeLinecap="round"
                            points={vramSvg.points}
                          />
                        </svg>
                        <div className="flex justify-between text-[10px] text-slate-500 tabular-nums mt-1">
                          <span>0 MB</span>
                          <span>Peak limit {vramSvg.maxMb} MB</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 py-1">
                        Waiting for live ComfyUI /system_stats VRAM readings (never simulated).
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Mandatory Docked Live Action Feed inside Preview Container */}
              <div className="border-t border-slate-800">
                <LiveActivityLogPanel
                  scope="imagestudio"
                  title="Live Action Feed"
                  variant="preview-dock"
                  emptyText="ComfyUI node execution, WS sampling speed (it/s), VRAM purge, and Vision logs stream here live."
                />
              </div>
            </div>

            {/* Persistent Saved Assets & Render History Strip */}
            <div className="rounded-lg border border-slate-800 bg-[#11151C] p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAssetStripTab('assets');
                      void refreshSavedAssets();
                    }}
                    className={`rounded px-2 py-1 text-[11px] font-medium border cursor-pointer ${
                      assetStripTab === 'assets'
                        ? 'border-cyan-500/60 bg-cyan-600/20 text-cyan-100'
                        : 'border-slate-800 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Saved Assets ({savedAssets.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssetStripTab('history')}
                    className={`rounded px-2 py-1 text-[11px] font-medium border cursor-pointer ${
                      assetStripTab === 'history'
                        ? 'border-red-500/60 bg-red-600/15 text-red-200'
                        : 'border-slate-800 bg-[#0A0C10] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Render History ({history.length}/{MAX_HISTORY_ITEMS})
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  {assetStripTab === 'assets' && (
                    <button
                      type="button"
                      onClick={() => void refreshSavedAssets()}
                      className="flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${savedAssetsLoading ? 'animate-spin' : ''}`} />
                      <span>Refresh</span>
                    </button>
                  )}
                  {assetStripTab === 'history' && history.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setHistory([]);
                        if (activeAssetId && !activeAssetId.startsWith('asset:')) {
                          setActiveAssetId(null);
                        }
                      }}
                      className="text-[11px] text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      Clear History
                    </button>
                  )}
                </div>
              </div>

              {savedAssetsError && assetStripTab === 'assets' && (
                <p className="text-[11px] text-amber-200">{savedAssetsError}</p>
              )}

              {assetStripTab === 'assets' ? (
                savedAssets.length === 0 ? (
                  <p className="text-[11px] text-slate-500 py-2">
                    {savedAssetsLoading
                      ? 'Loading saved image assets from disk…'
                      : 'Generated images are saved permanently to disk here until you delete them. Click any saved image to open it in the preview for Image to 3D, TripoSR, Blender, Inpaint, or SVG.'}
                  </p>
                ) : (
                  <div className="flex gap-2.5 overflow-x-auto pb-1">
                    {savedAssets.map((asset) => {
                      const assetKey = `asset:${asset.assetId}@${asset.version}`;
                      const selected = activeAsset?.id === assetKey || (activeAsset?.assetId === asset.assetId && activeAsset?.assetVersion === asset.version);
                      return (
                        <div
                          key={assetKey}
                          className={`shrink-0 w-36 rounded-md border p-1.5 bg-[#0A0C10] space-y-1.5 ${
                            selected ? 'border-cyan-500/70' : 'border-slate-800'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              const asGen: GeneratedImageAsset = {
                                id: assetKey,
                                dataUrl: asset.contentUrl,
                                assetId: asset.assetId,
                                assetVersion: asset.version,
                                prompt: asset.name,
                                negativePrompt: '',
                                seed: 0,
                                width: asset.width ?? 0,
                                height: asset.height ?? 0,
                                steps: 0,
                                cfg: 0,
                                sampler: '',
                                scheduler: '',
                                modelName: asset.sourceStudio || 'asset',
                                elapsedSec: 0,
                                iterPerSec: null,
                                vramPeakMb: null,
                                createdAt: Date.parse(asset.registeredAt) || Date.now(),
                              };
                              setActiveSavedAsset(asGen);
                              setActiveAssetId(assetKey);
                              setViewportMode('render');
                              setPreviewFrameUrl(null);
                            }}
                            title={`Open ${asset.name} in preview`}
                            className="block w-full h-24 rounded overflow-hidden bg-slate-950 cursor-pointer"
                          >
                            <img
                              src={asset.contentUrl}
                              alt={asset.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          </button>
                          <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400">
                            <span className="truncate" title={asset.name}>{asset.name}</span>
                            <span className="shrink-0">v{asset.version}</span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => void handleStageToReference(asset.contentUrl, 0)}
                              className="flex-1 rounded border border-slate-700 bg-[#11151C] py-0.5 text-[10px] text-slate-300 hover:border-cyan-500/50 cursor-pointer"
                            >
                              Stage Ref
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteSavedAsset(asset)}
                              title="Permanently delete from Saved Assets"
                              className="rounded border border-slate-800 p-1 text-slate-500 hover:text-red-300 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : history.length === 0 ? (
                <p className="text-[11px] text-slate-500 py-2">
                  Generated images appear here for quick replay, prompt reuse, Inpaint masking, or Reference slot staging.
                </p>
              ) : (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {history.map((item) => {
                    const selected = activeAsset?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`shrink-0 w-36 rounded-md border p-1.5 bg-[#0A0C10] space-y-1.5 ${
                          selected ? 'border-red-500/70' : 'border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSavedAsset(null);
                            setActiveAssetId(item.id);
                            setViewportMode('render');
                            setPreviewFrameUrl(null);
                          }}
                          className="block w-full h-24 rounded overflow-hidden bg-slate-950 cursor-pointer"
                        >
                          <img
                            src={item.dataUrl}
                            alt={item.prompt}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 tabular-nums">
                          <span className="truncate">#{item.seed}</span>
                          <span>{item.elapsedSec}s</span>
                        </div>
                        <div className="flex items-center gap-1">
                          {item.prompt && (
                            <button
                              type="button"
                              onClick={() => setPrompt(item.prompt)}
                              title="Load this render's prompt into the prompt box"
                              className="flex-1 rounded border border-slate-700 bg-[#11151C] py-0.5 text-[10px] text-slate-300 hover:border-amber-500/50 cursor-pointer"
                            >
                              Prompt
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleStageToReference(item.dataUrl, 0)}
                            className="flex-1 rounded border border-slate-700 bg-[#11151C] py-0.5 text-[10px] text-slate-300 hover:border-red-500/50 cursor-pointer"
                          >
                            Ref
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistory((prev) => prev.filter((x) => x.id !== item.id))}
                            title="Remove from render history (saved asset stays on disk)"
                            className="rounded border border-slate-800 p-1 text-slate-500 hover:text-red-300 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT COLUMN (5/12): 4-Tab Settings OR Input Tools Deck */}
          <div className="xl:col-span-5 flex flex-col gap-3 min-w-0">
            <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-[#11151C] p-1">
              <button
                type="button"
                onClick={() => setControlDeckTab('settings')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                  controlDeckTab === 'settings'
                    ? 'bg-red-600/15 text-red-200 border border-red-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Settings (4-Tab)</span>
              </button>
              <button
                type="button"
                onClick={() => setControlDeckTab('inputs')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors cursor-pointer ${
                  controlDeckTab === 'inputs'
                    ? 'bg-red-600/15 text-red-200 border border-red-500/40'
                    : 'text-slate-400 hover:text-slate-200 border border-transparent'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>Input, Describe &amp; BG</span>
              </button>
            </div>

            {controlDeckTab === 'settings' ? (
              <ImageSettingsTabs
                config={config}
                catalog={catalog}
                onPatchConfig={patchConfig}
              />
            ) : (
              <ImageInputDeck
                references={references}
                varyUpscaleMode={config.varyUpscaleMode}
                enhancementOrder={config.enhancementOrder}
                activeGeneratedUrl={activeAsset?.dataUrl ?? null}
                catalog={catalog}
                onUpdateReference={handleUpdateReference}
                onChangeVaryUpscale={(mode) => patchConfig({ varyUpscaleMode: mode })}
                onChangeEnhancementOrder={(order) => patchConfig({ enhancementOrder: order })}
                onApplyDescribedPrompt={handleApplyDescribedPrompt}
                onStageCutoutToDesigner={onAddLayerToDesigner}
                onSendImageToInpaint={handleSendToInpaint}
                onLogVisionEvent={logEvent}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

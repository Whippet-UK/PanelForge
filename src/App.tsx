import { MusicStudioWorkspace } from './components/musicStudio/MusicStudioWorkspace';
import { VoiceGeneratorWorkspace } from './components/voiceGenerator/VoiceGeneratorWorkspace';
import { UnifiedAudioDeckWorkspace } from './components/unifiedAudioDeck/UnifiedAudioDeckWorkspace';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Cable, ExternalLink, Gauge, HelpCircle, Layers, Layout, Moon, Sun, Type, Zap } from 'lucide-react';
import { AssetLibraryWorkspace } from './components/assets/AssetLibraryWorkspace';
import { BridgeWorkspace } from './components/bridge/BridgeWorkspace';
import { DesignerWorkspace } from './components/designer/DesignerWorkspace';
import { FullscreenDisplay } from './components/display/FullscreenDisplay';
import { FontStudioWorkspace } from './components/fonts/FontStudioWorkspace';
import { GaugeLibraryWorkspace } from './components/gauges/GaugeLibraryWorkspace';
import { StreamInjectWorkspace, type StreamInjectIncomingAsset } from './components/streamInject/StreamInjectWorkspace';
import { VideoStudioWorkspace } from './components/videoStudio/VideoStudioWorkspace';
import { SystemHubWorkspace } from './components/systemHub/SystemHubWorkspace';
import {
  DEFAULT_WORKSPACE_TABS,
  JOB_PROGRESS_EVENT,
  formatJobProgressBadge,
  loadNavTabOrder,
  loadShellTheme,
  resetNavTabOrder,
  saveNavTabOrder,
  saveShellTheme,
  type JobProgressPayload,
  type ShellTheme,
  type WorkspaceViewId,
} from './utils/globalShell';
import { HelpDrawer } from './components/help/HelpDrawer';
import { ImageStudioWorkspace } from './components/imageStudio/ImageStudioWorkspace';
import { JinkyServiceWorkspace } from './components/jinky/JinkyServiceWorkspace';
import { SensorsWorkspace } from './components/sensors/SensorsWorkspace';
import { FloatingPowerDisplay } from './components/sensors/FloatingPowerDisplay';
import { VectorTextureStudioWorkspace } from './components/vector/VectorTextureStudioWorkspace';
import {
  DEFAULT_TARIFF_SETTINGS,
  POWER_SETTINGS_KEY,
  POWER_USAGE_KEY,
  computePowerCostSummary,
  integratePowerSample,
  readPowerJson,
  type TariffSettings,
  type UsageStore,
} from './utils/powerCost';
import { GifStoryStudio } from '../gif-story-maker/frontend/src/components/GifStoryStudio';
import { GifStoryServicesToolbar } from '../gif-story-maker/frontend/src/components/GifStoryServicesToolbar';
import { DebugLogBar } from './components/debug/DebugLogBar';
import { reportClientDebugLog } from './utils/debugLog';
import { pushWorkspaceActivity } from './utils/liveActivityLog';
import { DEFAULT_TEMPLATES } from './data/defaultTemplates';
import { CRIMSON_CARBON_SENSOR_TEMPLATES } from './data/crimsonCarbonSensorTemplates';
import { ensureFontLoaded, FREE_FONT_CATALOG } from './data/freeFonts';
import {
  createInitialSnapshot,
  extractBridgeHardwareInfo,
  extractDiscoveredBridgeSensors,
  extractBridgeValues,
  updateLiveTelemetrySnapshot,
} from './engine/telemetryEngine';
import { CustomFontRecord, CustomGaugePack, PanelTemplate } from './types/panel';
import { BridgeConfig, FpsProvider, FpsTelemetryStatus, SensorThresholdRule, TelemetrySnapshot } from './types/telemetry';
import { getBuiltinGaugePacks } from './utils/gaugeGenerator';
import {
  buildWorkspaceBundle,
  deleteGaugePackFromDB,
  deleteTemplateFromDB,
  deleteUploadedFontFromDB,
  getStoredActiveTemplateId,
  getStoredLiveTemplateId,
  loadActiveGoogleFontIds,
  loadAlertRules,
  loadBridgeConfig,
  loadSavedGaugePacks,
  loadSavedTemplates,
  loadUploadedFontsFromDB,
  parseWorkspaceBundle,
  resolveProjectSelectionAfterDelete,
  saveActiveGoogleFontIds,
  saveAlertRules,
  saveBridgeConfig,
  saveGaugePackToDB,
  saveTemplateToDB,
  saveUploadedFontToDB,
  setStoredActiveTemplateId,
  setStoredLiveTemplateId,
} from './utils/storage';

type WorkspaceView = WorkspaceViewId;
type SensorPanelTab = 'designer' | 'sensors' | 'gauges' | 'vector' | 'fonts' | 'bridge';

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/gif-story') ? 'gifstory' : 'sensor-panel'
  );
  const [navTabOrder, setNavTabOrder] = useState<WorkspaceView[]>(() => loadNavTabOrder());
  const [draggedTabId, setDraggedTabId] = useState<WorkspaceView | null>(null);
  const [shellTheme, setShellTheme] = useState<ShellTheme>(() => loadShellTheme());
  const [jobBadges, setJobBadges] = useState<Partial<Record<WorkspaceView, JobProgressPayload>>>({});

  useEffect(() => {
    document.documentElement.classList.toggle('pf-light', shellTheme === 'light');
  }, [shellTheme]);

  useEffect(() => {
    const onJobProgress = (event: Event) => {
      const detail = (event as CustomEvent<JobProgressPayload>).detail;
      if (!detail || !detail.workspace) return;
      setJobBadges((prev) => ({
        ...prev,
        [detail.workspace]: detail.active ? detail : undefined,
      }));
    };
    window.addEventListener(JOB_PROGRESS_EVENT, onJobProgress);
    return () => window.removeEventListener(JOB_PROGRESS_EVENT, onJobProgress);
  }, []);

  useEffect(() => {
    const activeBadge = Object.values(jobBadges)
      .map((entry) => formatJobProgressBadge(entry))
      .find(Boolean);
    document.title = activeBadge ? `[${activeBadge}] Jinkymark Studio` : 'Jinkymark Studio';
  }, [jobBadges]);

  const handleChangeShellTheme = useCallback((next: ShellTheme) => {
    setShellTheme(next);
    saveShellTheme(next);
  }, []);

  const handleResetNavOrder = useCallback(() => {
    setNavTabOrder(resetNavTabOrder());
  }, []);

  const handleTabDrop = useCallback((targetId: WorkspaceView) => {
    if (!draggedTabId || draggedTabId === targetId) return;
    setNavTabOrder((prev) => {
      const next = prev.filter((id) => id !== draggedTabId);
      const targetIndex = next.indexOf(targetId);
      if (targetIndex < 0) next.push(draggedTabId);
      else next.splice(targetIndex, 0, draggedTabId);
      return saveNavTabOrder(next);
    });
    setDraggedTabId(null);
  }, [draggedTabId]);

  const orderedNavTabs = useMemo(() => {
    const metaMap = new Map(DEFAULT_WORKSPACE_TABS.map((t) => [t.id, t]));
    return navTabOrder.map((id) => metaMap.get(id)).filter((t): t is (typeof DEFAULT_WORKSPACE_TABS)[number] => Boolean(t));
  }, [navTabOrder]);

  const [sensorPanelTab, setSensorPanelTab] = useState<SensorPanelTab>('designer');
  const [audioDeckLaunchAssetName, setAudioDeckLaunchAssetName] = useState<string | null>(null);
  const [streamInjectIncomingAsset, setStreamInjectIncomingAsset] = useState<StreamInjectIncomingAsset | null>(null);
  const [videoStudioIncomingAsset, setVideoStudioIncomingAsset] = useState<{ asset: import('./types/creativeAssets').CreativeAssetPublicRecord; nonce: number } | null>(null);
  const [videoStudioIncomingAudio, setVideoStudioIncomingAudio] = useState<{ asset: import('./types/creativeAssets').CreativeAssetPublicRecord; nonce: number } | null>(null);
  useEffect(() => {
    const openAudioDeck = (event: Event) => {
      const detail = (event as CustomEvent<{ assetName?: string }>).detail;
      setAudioDeckLaunchAssetName(typeof detail?.assetName === 'string' ? detail.assetName : null);
      setActiveView('audio-deck');
    };
    window.addEventListener('panelforge:open-audio-deck', openAudioDeck);
    return () => window.removeEventListener('panelforge:open-audio-deck', openAudioDeck);
  }, []);
  const [helpOpen, setHelpOpen] = useState(false);
  const [displayWindow, setDisplayWindow] = useState<Window | null>(null);
  const [displayLaunchError, setDisplayLaunchError] = useState<string | null>(null);

  // Templates & 100-state gauge packs
  const builtInTemplates = useMemo(() => [...DEFAULT_TEMPLATES, ...CRIMSON_CARBON_SENSOR_TEMPLATES], []);
  const [templates, setTemplates] = useState<PanelTemplate[]>(builtInTemplates);
  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    () => getStoredActiveTemplateId() || DEFAULT_TEMPLATES[0].id
  );
  const [liveTemplateId, setLiveTemplateId] = useState<string>(
    () => getStoredLiveTemplateId() || getStoredActiveTemplateId() || DEFAULT_TEMPLATES[0].id
  );
  const [gaugePacks, setGaugePacks] = useState<CustomGaugePack[]>(() => getBuiltinGaugePacks());
  const [fonts, setFonts] = useState<CustomFontRecord[]>(() => {
    const storedIds = loadActiveGoogleFontIds();
    return FREE_FONT_CATALOG.map((f) => ({
      ...f,
      activeInDesigner: storedIds ? storedIds.includes(f.id) : f.activeInDesigner,
    }));
  });

  // Telemetry state
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(() => createInitialSnapshot());
  const [fpsStatus, setFpsStatus] = useState<FpsTelemetryStatus>({
    provider: 'rtss',
    available: false,
    active: false,
    processId: null,
    processName: null,
    fps: null,
    frameTimeMs: null,
    sampleAt: null,
    lastError: null,
    rtss: {
      supported: true,
      running: false,
      version: null,
      selectedProcessId: null,
      activeProcessId: null,
      activeProcessName: null,
      fps: null,
      frameTimeMs: null,
      sampleAt: null,
      apps: [],
      lastError: null,
    },
    presentMon: {
      available: false,
      active: false,
      processId: null,
      processName: null,
      startedAt: null,
      fps: null,
      frameTimeMs: null,
      sampleAt: null,
      lastError: null,
    },
  });

  // Real PC Hardware Bridge state
  const [bridgeConfig, setBridgeConfig] = useState<BridgeConfig>(() => loadBridgeConfig());
  const [alertRules, setAlertRules] = useState<SensorThresholdRule[]>(() => loadAlertRules());
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [lastBridgePacketAt, setLastBridgePacketAt] = useState<number | null>(null);
  const bridgeValuesRef = useRef<Record<string, number>>({});
  const bridgeDiscoveredSensorsRef = useRef<TelemetrySnapshot['discoveredSensors']>([]);
  const bridgeHardwareInfoRef = useRef<Partial<TelemetrySnapshot['hardwareInfo']>>({});
  const bridgePacketAtRef = useRef(0);
  const fpsValuesRef = useRef<Record<string, number>>({});
  const fpsProviderRef = useRef<FpsProvider>('rtss');
  const prevBridgeConnectedRef = useRef<boolean | null>(null);
  const prevAlertMapRef = useRef<Record<string, string>>({});
  const alertRulesRef = useRef<SensorThresholdRule[]>(alertRules);
  alertRulesRef.current = alertRules;
  const bridgeConfigRef = useRef<BridgeConfig>(bridgeConfig);
  bridgeConfigRef.current = bridgeConfig;
  const bridgeConnectedRef = useRef<boolean>(bridgeConnected);
  bridgeConnectedRef.current = bridgeConnected;

  const flushTelemetrySnapshot = useCallback((connectedOverride?: boolean) => {
    const cfg = bridgeConfigRef.current;
    const isConnected = connectedOverride ?? bridgeConnectedRef.current;
    setTelemetry((prev) => {
      const isFresh = Date.now() - bridgePacketAtRef.current <= Math.max(5000, cfg.pollIntervalMs * 3);
      const hasFreshBridge = cfg.enabled && isConnected && isFresh;
      const values = { ...(hasFreshBridge ? bridgeValuesRef.current : {}), ...fpsValuesRef.current };
      const hasFps = Object.keys(fpsValuesRef.current).length > 0;
      const source = hasFreshBridge && hasFps ? 'mixed' : hasFps ? fpsProviderRef.current : cfg.protocol;
      return updateLiveTelemetrySnapshot(
        prev,
        values,
        hasFreshBridge ? bridgeDiscoveredSensorsRef.current : [],
        source,
        hasFreshBridge ? bridgeHardwareInfoRef.current : {},
        alertRulesRef.current,
      );
    });
  }, []);

  // Global Power & Electricity tracking (runs across all workspace tabs)
  const [powerSettings, setPowerSettings] = useState<TariffSettings>(() =>
    readPowerJson<TariffSettings>(POWER_SETTINGS_KEY, DEFAULT_TARIFF_SETTINGS),
  );
  const [powerUsage, setPowerUsage] = useState<UsageStore>(() =>
    readPowerJson<UsageStore>(POWER_USAGE_KEY, { days: [] }),
  );
  const [floatingPowerOpen, setFloatingPowerOpen] = useState(false);
  const powerSampleRef = useRef<{ at: number; watts: number } | null>(null);
  const powerSettingsRef = useRef<TariffSettings>(powerSettings);
  powerSettingsRef.current = powerSettings;

  useEffect(() => {
    try {
      window.localStorage.setItem(POWER_SETTINGS_KEY, JSON.stringify(powerSettings));
    } catch {
      // ignore storage quota errors
    }
  }, [powerSettings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(POWER_USAGE_KEY, JSON.stringify(powerUsage));
    } catch {
      // ignore storage quota errors
    }
  }, [powerUsage]);

  const powerSummary = useMemo(
    () => computePowerCostSummary(powerSettings, powerUsage, telemetry),
    [powerSettings, powerUsage, telemetry],
  );

  useEffect(() => {
    if (!powerSummary.hasPower) {
      powerSampleRef.current = null;
      return;
    }
    const prevSample = powerSampleRef.current;
    if (prevSample && telemetry.timestamp <= prevSample.at) {
      return;
    }
    if (prevSample) {
      setPowerUsage((prev) =>
        integratePowerSample(prev, prevSample, telemetry.timestamp, powerSummary.livePowerW, powerSettingsRef.current),
      );
    }
    powerSampleRef.current = { at: telemetry.timestamp, watts: powerSummary.livePowerW };
  }, [telemetry.timestamp, powerSummary.hasPower, powerSummary.livePowerW]);

  const handleResetPowerUsage = useCallback(() => {
    powerSampleRef.current = null;
    setPowerUsage({ days: [] });
  }, []);

  const acceptBridgePacket = useCallback((payload: unknown) => {
    const discovered = extractDiscoveredBridgeSensors(payload);
    const mapped = { ...extractBridgeValues(payload, bridgeConfig.sensorMap), ...discovered.values };
    const packetAt = Date.now();
    bridgeValuesRef.current = mapped;
    bridgeDiscoveredSensorsRef.current = discovered.definitions;
    bridgeHardwareInfoRef.current = extractBridgeHardwareInfo(payload);
    bridgePacketAtRef.current = packetAt;
    setLastBridgePacketAt(packetAt);
    if (Object.keys(mapped).length > 0) {
      setBridgeConnected(true);
      setBridgeError(null);
      flushTelemetrySnapshot(true);
    } else {
      setBridgeConnected(false);
      setBridgeError('The sensor source responded, but no readings matched Jinkymark Studio sensors. Check the name mappings.');
      flushTelemetrySnapshot(false);
    }
  }, [bridgeConfig.sensorMap, flushTelemetrySnapshot]);

  useEffect(() => {
    if (prevBridgeConnectedRef.current === bridgeConnected) return;
    if (prevBridgeConnectedRef.current !== null || bridgeConnected) {
      if (bridgeConnected) {
        const count = Object.keys(bridgeValuesRef.current).length;
        pushWorkspaceActivity({
          scope: 'bridge',
          tone: 'success',
          title: `Sensor bridge online (${bridgeConfig.protocol.toUpperCase()})`,
          detail: `${count} mapped readings active`,
          source: 'Stream',
        });
        pushWorkspaceActivity({
          scope: 'sensors',
          tone: 'success',
          title: 'Live sensor stream receiving telemetry',
          detail: `${count} sensors active`,
          source: 'Feed',
        });
      } else {
        pushWorkspaceActivity({
          scope: 'bridge',
          tone: 'warn',
          title: 'Sensor bridge offline / stale',
          detail: bridgeError ?? 'Waiting for fresh telemetry packet',
          source: 'Stream',
          mirrorToDebugBar: false,
        });
        pushWorkspaceActivity({
          scope: 'sensors',
          tone: 'warn',
          title: 'Live sensor stream offline',
          detail: bridgeError ?? 'Values marked unavailable until feed resumes',
          source: 'Feed',
          mirrorToDebugBar: false,
        });
      }
    }
    prevBridgeConnectedRef.current = bridgeConnected;
  }, [bridgeConnected, bridgeConfig.protocol, bridgeError]);

  useEffect(() => {
    const prev = prevAlertMapRef.current;
    const next: Record<string, string> = {};
    for (const [sensorId, reading] of Object.entries(telemetry.readings)) {
      const state = reading.status;
      next[sensorId] = state;
      if ((state === 'warning' || state === 'critical') && prev[sensorId] !== state) {
        pushWorkspaceActivity({
          scope: 'sensors',
          tone: state === 'critical' ? 'error' : 'warn',
          title: `${state.toUpperCase()} threshold triggered on ${sensorId}`,
          detail: `Current value: ${reading.value.toFixed(1)}`,
          source: 'Alert',
          mirrorToDebugBar: false,
        });
      }
    }
    prevAlertMapRef.current = next;
  }, [telemetry.readings]);

  // Hydrate custom templates, 100-state gauge packs & custom fonts from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [savedTemplates, savedGauges, uploadedFonts] = await Promise.all([
        loadSavedTemplates(),
        loadSavedGaugePacks(),
        loadUploadedFontsFromDB(),
      ]);
      if (!mounted) return;
      if (savedTemplates.length > 0) {
        const mergedMap = new Map<string, PanelTemplate>();
        for (const t of builtInTemplates) mergedMap.set(t.id, t);
        for (const t of savedTemplates) mergedMap.set(t.id, t);
        setTemplates(Array.from(mergedMap.values()));
      }
      if (savedGauges.length > 0) {
        const builtins = getBuiltinGaugePacks();
        const merged = [...builtins, ...savedGauges.filter((g) => g.sourceType !== 'builtin')];
        setGaugePacks(merged);
      }
      if (uploadedFonts.length > 0) {
        setFonts((prev) => [...prev, ...uploadedFonts]);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [builtInTemplates]);

  // Capture unhandled browser errors and promise rejections for the Debug Log bar
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      const location = event.filename
        ? `${event.filename.split('/').pop()}:${event.lineno}:${event.colno}`
        : undefined;
      void reportClientDebugLog({
        subsystem: 'Browser',
        severity: 'error',
        message: event.message || 'Unhandled runtime error in browser UI.',
        detail: location,
      });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason instanceof Error
        ? `${event.reason.message}${event.reason.stack ? '\n' + event.reason.stack.slice(0, 400) : ''}`
        : String(event.reason ?? 'Unhandled promise rejection');
      void reportClientDebugLog({
        subsystem: 'Browser',
        severity: 'error',
        message: 'Unhandled async promise rejection.',
        detail: reason,
      });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  // Ensure all active fonts are loaded in document
  const activeFonts = useMemo(() => fonts.filter((f) => f.activeInDesigner), [fonts]);
  useEffect(() => {
    for (const f of activeFonts) {
      ensureFontLoaded(f);
    }
  }, [activeFonts]);

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === activeTemplateId) ?? templates[0],
    [templates, activeTemplateId]
  );

  const liveTemplate = useMemo(
    () => templates.find((t) => t.id === liveTemplateId) ?? activeTemplate,
    [templates, liveTemplateId, activeTemplate]
  );

  const handleLaunchDisplay = useCallback(() => {
    setDisplayLaunchError(null);
    if (displayWindow && !displayWindow.closed) {
      displayWindow.focus();
      return;
    }
    const nextWindow = window.open('', 'PanelForgeLiveDisplay', 'popup=yes,width=1440,height=900,resizable=yes');
    if (!nextWindow) {
      setDisplayLaunchError('The display window was blocked. Allow pop-ups for Jinkymark Studio, then try again.');
      return;
    }
    nextWindow.document.open();
    nextWindow.document.write('<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Jinkymark Studio Display</title></head><body style="margin:0;overflow:hidden;background:#000"><div id="panelforge-display-root"></div></body></html>');
    nextWindow.document.close();
    nextWindow.focus();
    setDisplayWindow(nextWindow);
  }, [displayWindow]);

  const handleCloseDisplay = useCallback(() => {
    if (displayWindow && !displayWindow.closed) displayWindow.close();
    setDisplayWindow(null);
  }, [displayWindow]);

  // Fallback refresh timer aligned to pollIntervalMs so FPS-only updates and stale cleanup stay prompt.
  useEffect(() => {
    const cadenceMs = Math.max(250, Math.min(900, bridgeConfig.pollIntervalMs));
    const interval = window.setInterval(() => {
      flushTelemetrySnapshot();
    }, cadenceMs);
    return () => window.clearInterval(interval);
  }, [bridgeConfig.pollIntervalMs, flushTelemetrySnapshot]);

  const applyFpsStatus = useCallback((status: FpsTelemetryStatus) => {
    setFpsStatus(status);
    fpsProviderRef.current = status.provider;
    const fresh = status.active && status.sampleAt !== null && Date.now() - status.sampleAt <= 3500;
    fpsValuesRef.current = fresh && status.fps !== null && status.frameTimeMs !== null
      ? { 'gpu.fps': status.fps, 'gpu.frametime': status.frameTimeMs }
      : {};
  }, []);

  // FPS telemetry polling (RTSS shared memory or PresentMon) stays active across workspaces.
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const response = await fetch('/api/telemetry/fps/status', { cache: 'no-store' });
        const payload = await response.json().catch(() => ({})) as Partial<FpsTelemetryStatus> & { error?: string };
        if (cancelled) return;
        if (!response.ok || !payload.provider || !payload.rtss || !payload.presentMon) {
          fpsValuesRef.current = {};
          setFpsStatus((current) => ({
            ...current,
            available: false,
            active: false,
            fps: null,
            frameTimeMs: null,
            sampleAt: null,
            lastError: typeof payload.error === 'string' ? payload.error : `FPS telemetry status unavailable (HTTP ${response.status}).`,
          }));
          return;
        }
        applyFpsStatus(payload as FpsTelemetryStatus);
      } catch {
        if (cancelled) return;
        fpsValuesRef.current = {};
        setFpsStatus((current) => ({
          ...current,
          available: false,
          active: false,
          fps: null,
          frameTimeMs: null,
          sampleAt: null,
          lastError: 'Jinkymark Studio cannot reach its local FPS telemetry service.',
        }));
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 500);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [applyFpsStatus]);

  // Real PC Hardware Bridge connection manager
  useEffect(() => {
    if (!bridgeConfig.enabled) {
      setBridgeConnected(false);
      setBridgeError(null);
      bridgeValuesRef.current = {};
      bridgeDiscoveredSensorsRef.current = [];
      bridgeHardwareInfoRef.current = {};
      bridgePacketAtRef.current = 0;
      setLastBridgePacketAt(null);
      return;
    }

    if (bridgeConfig.protocol === 'websocket') {
      let ws: WebSocket | null = null;
      try {
        ws = new WebSocket(bridgeConfig.url);
        ws.onopen = () => {
          setBridgeError(null);
        };
        ws.onmessage = (evt) => {
          try {
            const parsed = JSON.parse(String(evt.data));
            acceptBridgePacket(parsed);
          } catch {
            // ignore malformed packet
          }
        };
        ws.onerror = () => {
          setBridgeConnected(false);
          bridgeValuesRef.current = {};
          bridgeDiscoveredSensorsRef.current = [];
          setBridgeError(`Unable to reach WebSocket bridge at ${bridgeConfig.url}`);
        };
        ws.onclose = () => {
          setBridgeConnected(false);
          bridgeValuesRef.current = {};
          bridgeDiscoveredSensorsRef.current = [];
        };
      } catch (err) {
        setBridgeConnected(false);
        setBridgeError(err instanceof Error ? err.message : 'WebSocket connection failed');
      }
      return () => {
        ws?.close();
      };
    }

    // HTTP polling mode (e.g. LibreHardwareMonitor web server) with single-flight, no-cache & sequence guard
    let cancelled = false;
    let inFlight = false;
    let pollSeq = 0;
    let activeController: AbortController | null = null;
    const poll = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      const seq = ++pollSeq;
      const controller = new AbortController();
      activeController = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 2500);
      try {
        const res = await fetch(bridgeConfig.url, {
          cache: 'no-store',
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
          signal: controller.signal,
        });
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        const json = await res.json();
        if (cancelled || seq !== pollSeq) return;
        acceptBridgePacket(json);
      } catch (err) {
        if (cancelled || seq !== pollSeq) return;
        setBridgeConnected(false);
        bridgeValuesRef.current = {};
        bridgeDiscoveredSensorsRef.current = [];
        bridgeHardwareInfoRef.current = {};
        bridgePacketAtRef.current = 0;
        flushTelemetrySnapshot(false);
        setBridgeError(
          `HTTP poll failed (${err instanceof Error ? err.message : 'network error'}). Check the endpoint and enable LibreHardwareMonitor Options → Remote Web Server → Run on port 8085.`
        );
      } finally {
        window.clearTimeout(timeoutId);
        if (activeController === controller) activeController = null;
        if (seq === pollSeq) inFlight = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, Math.max(250, bridgeConfig.pollIntervalMs));
    return () => {
      cancelled = true;
      activeController?.abort();
      window.clearInterval(timer);
    };
  }, [bridgeConfig, acceptBridgePacket, flushTelemetrySnapshot]);

  useEffect(() => {
    if (!bridgeConfig.enabled || !bridgeConnected) return;
    const timer = window.setInterval(() => {
      const staleAfter = Math.max(5000, bridgeConfig.pollIntervalMs * 3);
      if (Date.now() - bridgePacketAtRef.current > staleAfter) {
        bridgeValuesRef.current = {};
        bridgeDiscoveredSensorsRef.current = [];
        setBridgeConnected(false);
        setBridgeError('No fresh sensor packet received. Live readings are unavailable until the feed returns.');
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [bridgeConfig.enabled, bridgeConfig.pollIntervalMs, bridgeConnected]);

  const handleSelectTemplate = useCallback((id: string) => {
    setActiveTemplateId(id);
    setStoredActiveTemplateId(id);
  }, []);

  const handleSelectLiveTemplate = useCallback((id: string) => {
    setLiveTemplateId(id);
    setStoredLiveTemplateId(id);
  }, []);

  const handleUpdateTemplate = useCallback((updated: PanelTemplate) => {
    setTemplates((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    saveTemplateToDB(updated).catch(() => {});
  }, []);

  const handleSaveTemplate = useCallback(async (tpl: PanelTemplate): Promise<void> => {
    const saved: PanelTemplate = { ...tpl, updatedAt: Date.now() };
    setTemplates((prev) => {
      const exists = prev.some((t) => t.id === saved.id);
      return exists ? prev.map((t) => (t.id === saved.id ? saved : t)) : [...prev, saved];
    });
    await saveTemplateToDB(saved);
  }, []);

  const handleCreateNewTemplate = useCallback(() => {
    const newTpl: PanelTemplate = {
      id: `tpl-${Date.now()}`,
      name: `Custom Panel ${templates.length + 1}`,
      description: 'Custom SensorPanel layout',
      width: 1920,
      height: 1080,
      backgroundColor: 'transparent',
      backgroundFit: 'cover',
      widgets: [],
      updatedAt: Date.now(),
      isBuiltIn: false,
    };
    setTemplates((prev) => [...prev, newTpl]);
    // Open the new project in Designer only so the Live Display Window is never disturbed.
    setActiveTemplateId(newTpl.id);
    setStoredActiveTemplateId(newTpl.id);
    saveTemplateToDB(newTpl).catch(() => {});
  }, [templates.length]);

  const handleDuplicateTemplate = useCallback(() => {
    const clone: PanelTemplate = {
      ...activeTemplate,
      id: `tpl-${Date.now()}`,
      name: `${activeTemplate.name} (Copy)`,
      isBuiltIn: false,
      updatedAt: Date.now(),
      widgets: activeTemplate.widgets.map((w) => ({
        ...w,
        id: `${w.id}-copy-${Math.random().toString(36).slice(2, 5)}`,
      })),
    };
    setTemplates((prev) => [...prev, clone]);
    setActiveTemplateId(clone.id);
    setStoredActiveTemplateId(clone.id);
    saveTemplateToDB(clone).catch(() => {});
  }, [activeTemplate]);

  const handleDeleteTemplate = useCallback(
    (id: string) => {
      setTemplates((prev) => {
        const next = prev.filter((t) => t.id !== id);
        const { nextActiveTemplateId, nextLiveTemplateId } = resolveProjectSelectionAfterDelete(
          next,
          id,
          activeTemplateId,
          liveTemplateId,
        );
        if (nextActiveTemplateId && nextActiveTemplateId !== activeTemplateId) {
          setActiveTemplateId(nextActiveTemplateId);
          setStoredActiveTemplateId(nextActiveTemplateId);
        }
        if (nextLiveTemplateId && nextLiveTemplateId !== liveTemplateId) {
          setLiveTemplateId(nextLiveTemplateId);
          setStoredLiveTemplateId(nextLiveTemplateId);
        }
        return next;
      });
      deleteTemplateFromDB(id).catch(() => {});
    },
    [activeTemplateId, liveTemplateId]
  );

  const handleImportTemplateJson = useCallback((tpl: PanelTemplate) => {
    setTemplates((prev) => [...prev, tpl]);
    setActiveTemplateId(tpl.id);
    setStoredActiveTemplateId(tpl.id);
    saveTemplateToDB(tpl).catch(() => {});
  }, []);

  const handleSaveGaugePack = useCallback(async (pack: CustomGaugePack) => {
    setGaugePacks((prev) => [...prev.filter((p) => p.id !== pack.id), pack]);
    await saveGaugePackToDB(pack);
  }, []);

  const handleDeleteGaugePack = useCallback(async (id: string) => {
    setGaugePacks((prev) => prev.filter((p) => p.id !== id));
    await deleteGaugePackFromDB(id);
  }, []);

  const handleToggleFontActive = useCallback((id: string) => {
    setFonts((prev) => {
      const next = prev.map((f) =>
        f.id === id ? { ...f, activeInDesigner: !f.activeInDesigner } : f
      );
      saveActiveGoogleFontIds(
        next.filter((f) => f.source === 'google' && f.activeInDesigner).map((f) => f.id)
      );
      return next;
    });
  }, []);

  const handleUploadCustomFont = useCallback(async (font: CustomFontRecord) => {
    setFonts((prev) => [...prev, font]);
    await saveUploadedFontToDB(font);
  }, []);

  const handleDeleteUploadedFont = useCallback(async (id: string) => {
    setFonts((prev) => prev.filter((f) => f.id !== id));
    await deleteUploadedFontFromDB(id);
  }, []);

  const handleResetMinMax = useCallback(() => {
    setTelemetry((prev) => {
      const resetReadings = { ...prev.readings };
      for (const [id, r] of Object.entries(resetReadings)) {
        resetReadings[id] = {
          ...r,
          min: r.value,
          max: r.value,
          avg: r.value,
          samples: 1,
        };
      }
      return { ...prev, readings: resetReadings };
    });
  }, []);

  const handleSaveBridgeConfig = useCallback((next: BridgeConfig) => {
    setBridgeConfig(next);
    saveBridgeConfig(next);
  }, []);

  const handleSaveAlertRules = useCallback((next: SensorThresholdRule[]) => {
    setAlertRules(next);
    saveAlertRules(next);
  }, []);

  const handleExportWorkspace = useCallback(() => {
    const activeGoogleFontIds = fonts
      .filter((f) => f.source === 'google' && f.activeInDesigner)
      .map((f) => f.id);
    const bundle = buildWorkspaceBundle({
      activeTemplateId,
      liveTemplateId,
      activeGoogleFontIds,
      bridgeConfig,
      alertRules,
      templates,
      gaugePacks,
      fonts,
    });
    const dateStamp = new Date().toISOString().slice(0, 10);
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `panelforge-workspace-${dateStamp}.panelforge-workspace.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [activeTemplateId, alertRules, bridgeConfig, fonts, gaugePacks, liveTemplateId, templates]);

  const handleImportWorkspace = useCallback(async (rawText: string): Promise<string> => {
    const bundle = parseWorkspaceBundle(rawText);

    await Promise.all([
      ...bundle.templates.map((tpl) => saveTemplateToDB({ ...tpl, isBuiltIn: false })),
      ...bundle.gaugePacks.map((pack) => saveGaugePackToDB({ ...pack, sourceType: pack.sourceType === 'builtin' ? 'multi-file' : pack.sourceType })),
      ...bundle.uploadedFonts.map((font) => saveUploadedFontToDB({ ...font, source: 'upload' })),
    ]);

    saveActiveGoogleFontIds(bundle.activeGoogleFontIds);
    saveBridgeConfig(bundle.bridgeConfig);
    saveAlertRules(bundle.alertRules);
    setBridgeConfig(bundle.bridgeConfig);
    setAlertRules(bundle.alertRules);

    if (bundle.uploadedAssets && bundle.uploadedAssets.length > 0) {
      try {
        const existingRaw = localStorage.getItem('panelforge.uploadedDesignAssets.v1');
        const existingParsed = existingRaw ? JSON.parse(existingRaw) : [];
        const existingList = Array.isArray(existingParsed) ? existingParsed : [];
        const mergedAssets = new Map<string, unknown>();
        for (const asset of existingList) {
          if (asset && typeof asset === 'object' && typeof (asset as { id?: string }).id === 'string') {
            mergedAssets.set((asset as { id: string }).id, asset);
          }
        }
        for (const asset of bundle.uploadedAssets) {
          mergedAssets.set(asset.id, asset);
        }
        localStorage.setItem('panelforge.uploadedDesignAssets.v1', JSON.stringify(Array.from(mergedAssets.values())));
      } catch {
        // ignore storage quota errors on optional design assets
      }
    }

    setTemplates((prev) => {
      const merged = new Map<string, PanelTemplate>();
      for (const t of prev) merged.set(t.id, t);
      for (const t of bundle.templates) merged.set(t.id, { ...t, isBuiltIn: false });
      const nextList = Array.from(merged.values());
      if (bundle.activeTemplateId && nextList.some((t) => t.id === bundle.activeTemplateId)) {
        setActiveTemplateId(bundle.activeTemplateId);
        setStoredActiveTemplateId(bundle.activeTemplateId);
      }
      if (bundle.liveTemplateId && nextList.some((t) => t.id === bundle.liveTemplateId)) {
        setLiveTemplateId(bundle.liveTemplateId);
        setStoredLiveTemplateId(bundle.liveTemplateId);
      }
      return nextList;
    });

    setGaugePacks((prev) => {
      const merged = new Map<string, CustomGaugePack>();
      for (const g of prev) merged.set(g.id, g);
      for (const g of bundle.gaugePacks) {
        merged.set(g.id, { ...g, sourceType: g.sourceType === 'builtin' ? 'multi-file' : g.sourceType });
      }
      return Array.from(merged.values());
    });

    setFonts((prev) => {
      const uploadedMap = new Map<string, CustomFontRecord>();
      for (const f of prev.filter((item) => item.source === 'upload')) uploadedMap.set(f.id, f);
      for (const f of bundle.uploadedFonts) uploadedMap.set(f.id, { ...f, source: 'upload' });
      const activeGoogleSet = new Set(bundle.activeGoogleFontIds);
      const googleFonts = prev
        .filter((item) => item.source !== 'upload')
        .map((item) => ({
          ...item,
          activeInDesigner: bundle.activeGoogleFontIds.length > 0 ? activeGoogleSet.has(item.id) : item.activeInDesigner,
        }));
      return [...googleFonts, ...Array.from(uploadedMap.values())];
    });

    return `Restored ${bundle.templates.length} template(s), ${bundle.gaugePacks.length} gauge pack(s), ${bundle.uploadedFonts.length} font(s), and ${bundle.alertRules.length} alert rule(s).`;
  }, []);

  const handleTestPayload = useCallback(
    (jsonText: string): { mappedCount: number; error?: string } => {
      try {
        const parsed = JSON.parse(jsonText);
        const mapped = extractBridgeValues(parsed, bridgeConfig.sensorMap);
        const count = Object.keys(mapped).length;
        return { mappedCount: count };
      } catch (err) {
        return {
          mappedCount: 0,
          error: err instanceof Error ? err.message : 'Invalid JSON',
        };
      }
    },
    [bridgeConfig.sensorMap]
  );

  const openSensorPanelTab = useCallback((tab: SensorPanelTab) => {
    setActiveView('sensor-panel');
    setSensorPanelTab(tab);
  }, []);

  const debugViewContext = activeView === 'sensor-panel' ? `sensor-panel:${sensorPanelTab}` : activeView;

  return (
    <div className="pf-shell-root h-screen w-screen flex flex-col overflow-hidden bg-[#0A0C10] text-slate-100">
      {/* Top Bar Contract: Zone 1 Brand — Zone 2 Top Workspaces (draggable) — Zone 3 Theme, Help & Display Window */}
      <header className="pf-shell-header h-14 shrink-0 bg-[#11151C] border-b border-slate-800 px-3 lg:px-6 flex items-center justify-between gap-3 lg:gap-6 min-w-0">
        <a
          href="#sensor-panel"
          onClick={(e) => {
            e.preventDefault();
            openSensorPanelTab('designer');
          }}
          className="text-sm lg:text-base font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Jinkymark Studio
        </a>

        <nav className="flex min-w-0 items-center gap-3 lg:gap-5 overflow-x-auto text-xs lg:text-sm font-medium" aria-label="Main workspaces">
          {orderedNavTabs.map((item) => {
            const badge = formatJobProgressBadge(jobBadges[item.id]);
            return (
              <button
                key={item.id}
                type="button"
                draggable
                onDragStart={() => setDraggedTabId(item.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => handleTabDrop(item.id)}
                onDragEnd={() => setDraggedTabId(null)}
                onClick={() => setActiveView(item.id)}
                title={`${item.description} (Drag to reorder tabs)`}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                  activeView === item.id
                    ? 'border-red-500 text-slate-100'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                } ${draggedTabId === item.id ? 'opacity-50' : ''}`}
              >
                <span>{item.label}</span>
                {badge && (
                  <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 tabular-nums">
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0 flex items-center gap-1.5 lg:gap-2">
          <button
            type="button"
            onClick={() => handleChangeShellTheme(shellTheme === 'dark' ? 'light' : 'dark')}
            title={shellTheme === 'dark' ? 'Switch shell to Light theme' : 'Switch shell to Dark theme'}
            aria-label={shellTheme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            className="flex items-center justify-center p-2 rounded-lg border border-slate-700 bg-[#0A0C10] hover:bg-slate-800 text-slate-200 transition-colors shrink-0 cursor-pointer"
          >
            {shellTheme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-sky-300" />}
          </button>
          <button
            type="button"
            onClick={() => setFloatingPowerOpen((prev) => !prev)}
            title={floatingPowerOpen ? 'Hide draggable Power & Electricity display' : 'Open draggable Power & Electricity display across all tabs'}
            aria-label={floatingPowerOpen ? 'Hide Power & Electricity display' : 'Open Power & Electricity display'}
            className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-2 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              floatingPowerOpen
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-slate-700 bg-[#0A0C10] hover:bg-slate-800 text-slate-200'
            }`}
          >
            <Zap className={`w-3.5 h-3.5 ${powerSummary.hasPower ? 'text-amber-400' : 'text-slate-400'}`} />
            <span className="tabular-nums font-mono">
              {powerSummary.hasPower ? `${powerSummary.livePowerW.toFixed(0)}W` : 'Power'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            title="Open searchable offline Jinkymark Studio guide (0 AI tokens)"
            className="flex items-center gap-1.5 px-2.5 lg:px-3 py-2 rounded-lg border border-slate-700 bg-[#0A0C10] hover:bg-slate-800 text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5 text-slate-400" />
            <span>Help</span>
          </button>
          <button
            onClick={handleLaunchDisplay}
            title={displayLaunchError ?? 'Open the live panel in a separate window'}
            className="flex items-center gap-1.5 lg:gap-2 px-3 lg:px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{displayWindow && !displayWindow.closed ? 'Focus Display Window' : 'Open Display Window'}</span>
            <span className="xl:hidden">{displayWindow && !displayWindow.closed ? 'Focus Display' : 'Display Window'}</span>
          </button>
          {displayLaunchError && <p role="status" className="mt-1 max-w-56 text-[10px] text-red-300">{displayLaunchError}</p>}
        </div>
      </header>

      {activeView === 'sensor-panel' && (
        <div className="pf-shell-subnav h-10 shrink-0 bg-[#0D1017] border-b border-slate-800 px-6 flex items-center justify-between gap-4 overflow-x-auto">
          <nav className="flex items-center gap-1.5" aria-label="Sensor Panel studio tabs">
            {(
              [
                { id: 'designer', label: 'Designer', icon: Layout },
                { id: 'sensors', label: 'Sensors', icon: Activity },
                { id: 'gauges', label: 'Gauge Studio', icon: Gauge },
                { id: 'vector', label: 'Vector & Textures', icon: Layers },
                { id: 'fonts', label: 'Font Studio', icon: Type },
                { id: 'bridge', label: 'PC Bridge', icon: Cable },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = sensorPanelTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSensorPanelTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-red-600/15 text-red-200 border border-red-500/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-red-400' : 'text-slate-500'}`} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-3 text-[11px] text-slate-400 shrink-0">
            <span className="flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  bridgeConnected ? 'bg-emerald-400' : 'bg-slate-600'
                }`}
              />
              <span>{bridgeConnected ? 'Bridge Online' : 'Bridge Offline'}</span>
            </span>
            <span className="text-slate-700">|</span>
            <span>
              {fpsStatus.active && fpsStatus.fps !== null
                ? `${fpsStatus.provider.toUpperCase()} ${Math.round(fpsStatus.fps)} FPS`
                : `FPS (${fpsStatus.provider.toUpperCase()}): Idle`}
            </span>
          </div>
        </div>
      )}

      <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {activeView === 'sensor-panel' && sensorPanelTab === 'designer' && (
        <DesignerWorkspace
          templates={templates}
          activeTemplate={activeTemplate}
          liveTemplate={liveTemplate}
          onSelectTemplate={handleSelectTemplate}
          onSelectLiveTemplate={handleSelectLiveTemplate}
          onUpdateTemplate={handleUpdateTemplate}
          onSaveTemplate={handleSaveTemplate}
          onCreateNewTemplate={handleCreateNewTemplate}
          onDuplicateTemplate={handleDuplicateTemplate}
          onDeleteTemplate={handleDeleteTemplate}
          onImportTemplateJson={handleImportTemplateJson}
          onExportWorkspace={handleExportWorkspace}
          onImportWorkspace={handleImportWorkspace}
          telemetry={telemetry}
          gaugePacks={gaugePacks}
          onOpenGaugeStudio={() => openSensorPanelTab('gauges')}
          activeFonts={activeFonts}
          onOpenFontStudio={() => openSensorPanelTab('fonts')}
        />
      )}

      {activeView === 'sensor-panel' && sensorPanelTab === 'sensors' && (
        <SensorsWorkspace
          telemetry={telemetry}
          alertRules={alertRules}
          onSaveAlertRules={handleSaveAlertRules}
          onResetMinMax={handleResetMinMax}
          powerSummary={powerSummary}
          powerSettings={powerSettings}
          onUpdatePowerSettings={setPowerSettings}
          onResetPowerUsage={handleResetPowerUsage}
          floatingPowerOpen={floatingPowerOpen}
          onToggleFloatingPower={() => setFloatingPowerOpen((prev) => !prev)}
        />
      )}

      {activeView === 'sensor-panel' && sensorPanelTab === 'gauges' && (
        <GaugeLibraryWorkspace
          gaugePacks={gaugePacks}
          onSavePack={handleSaveGaugePack}
          onDeletePack={handleDeleteGaugePack}
          onUsePackInDesigner={(pack) => {
            const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
            const isVerticalPill =
              pack.id === 'builtin-bar-thermo-101' || pack.id.startsWith('matrix-vpill-');
            const isSemi = pack.id.startsWith('matrix-semi-180-');
            const isLinear =
              (pack.category === 'Linear & Bars' || pack.id.startsWith('matrix-hbar-')) &&
              !isVerticalPill;
            const isLightPack = pack.id.includes('-light-');
            const wSize = isVerticalPill ? 120 : isLinear ? 340 : isSemi ? 280 : 260;
            const hSize = isVerticalPill ? 260 : isLinear ? 110 : isSemi ? 210 : 260;
            const newWidget = {
              id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: 'custom_gauge' as const,
              name: pack.name.replace(/\s*\(101 States\)/i, ''),
              x: Math.max(24, Math.round(activeTemplate.width / 2 - wSize / 2)),
              y: Math.max(24, Math.round(activeTemplate.height / 2 - hSize / 2)),
              width: wSize,
              height: hSize,
              zIndex: maxZ + 1,
              visible: true,
              locked: false,
              sensorId: 'cpu.package_temp',
              gaugePackId: pack.id,
              showValueOverlay: !isLinear && !isVerticalPill,
              overlayOffsetY: isSemi ? 28 : 0,
              showUnit: true,
              showLabel: false,
              fontFamily: 'display' as const,
              fontSize: isSemi ? 38 : 44,
              fontWeight: '700' as const,
              textAlign: 'center' as const,
              textColor: isLightPack ? '#0F172A' : '#F8FAFC',
              labelColor: isLightPack ? '#475569' : '#94A3B8',
              accentColor: '#EF4444',
              warningColor: '#F59E0B',
              criticalColor: '#FF2D55',
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              borderRadius: 8,
              opacity: 1,
            };
            handleUpdateTemplate({
              ...activeTemplate,
              widgets: [...activeTemplate.widgets, newWidget],
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
        />
      )}

      {activeView === 'sensor-panel' && sensorPanelTab === 'vector' && (
        <VectorTextureStudioWorkspace
          onAddVectorBezelToPanel={(svgDataUri, name) => {
            const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
            const wSize = 280;
            const newWidget = {
              id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: 'image' as const,
              name,
              x: Math.max(24, Math.round(activeTemplate.width / 2 - wSize / 2)),
              y: Math.max(24, Math.round(activeTemplate.height / 2 - wSize / 2)),
              width: wSize,
              height: wSize,
              zIndex: maxZ + 1,
              visible: true,
              locked: false,
              sensorId: 'cpu.package_temp',
              showUnit: false,
              showLabel: false,
              fontFamily: 'display' as const,
              fontSize: 20,
              fontWeight: '600' as const,
              textAlign: 'center' as const,
              textColor: '#F8FAFC',
              labelColor: '#94A3B8',
              accentColor: '#EF4444',
              warningColor: '#F59E0B',
              criticalColor: '#FF2D55',
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              borderRadius: 8,
              opacity: 1,
              imageUrl: svgDataUri,
              imageFit: 'contain' as const,
            };
            handleUpdateTemplate({
              ...activeTemplate,
              widgets: [...activeTemplate.widgets, newWidget],
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
          onSaveGaugePackAndUse={async (pack) => {
            await handleSaveGaugePack(pack);
            const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
            const wSize = 260;
            const newWidget = {
              id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: 'custom_gauge' as const,
              name: pack.name.replace(/\s*\(101 States\)/i, ''),
              x: Math.max(24, Math.round(activeTemplate.width / 2 - wSize / 2)),
              y: Math.max(24, Math.round(activeTemplate.height / 2 - wSize / 2)),
              width: wSize,
              height: wSize,
              zIndex: maxZ + 1,
              visible: true,
              locked: false,
              sensorId: 'cpu.package_temp',
              gaugePackId: pack.id,
              showValueOverlay: true,
              showUnit: true,
              showLabel: false,
              fontFamily: 'display' as const,
              fontSize: 42,
              fontWeight: '700' as const,
              textAlign: 'center' as const,
              textColor: '#F8FAFC',
              labelColor: '#94A3B8',
              accentColor: '#EF4444',
              warningColor: '#F59E0B',
              criticalColor: '#FF2D55',
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              borderRadius: 8,
              opacity: 1,
            };
            handleUpdateTemplate({
              ...activeTemplate,
              widgets: [...activeTemplate.widgets, newWidget],
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
          onApplyRasterAsBackground={(dataUrl) => {
            handleUpdateTemplate({
              ...activeTemplate,
              backgroundImageUrl: dataUrl,
              backgroundFit: 'cover',
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
          onAddRasterWidgetToPanel={(dataUrl, name) => {
            const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
            const wSize = 320;
            const newWidget = {
              id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: 'image' as const,
              name,
              x: Math.max(24, Math.round(activeTemplate.width / 2 - wSize / 2)),
              y: Math.max(24, Math.round(activeTemplate.height / 2 - wSize / 2)),
              width: wSize,
              height: wSize,
              zIndex: maxZ + 1,
              visible: true,
              locked: false,
              sensorId: 'cpu.package_temp',
              showUnit: false,
              showLabel: false,
              fontFamily: 'display' as const,
              fontSize: 20,
              fontWeight: '600' as const,
              textAlign: 'center' as const,
              textColor: '#F8FAFC',
              labelColor: '#94A3B8',
              accentColor: '#EF4444',
              warningColor: '#F59E0B',
              criticalColor: '#FF2D55',
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              borderRadius: 8,
              opacity: 1,
              imageUrl: dataUrl,
              imageFit: name.toLowerCase().includes('cutout') ? ('contain' as const) : ('cover' as const),
            };
            handleUpdateTemplate({
              ...activeTemplate,
              widgets: [...activeTemplate.widgets, newWidget],
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
        />
      )}

      {activeView === 'sensor-panel' && sensorPanelTab === 'fonts' && (
        <FontStudioWorkspace
          fonts={fonts}
          onToggleFontActive={handleToggleFontActive}
          onUploadCustomFont={handleUploadCustomFont}
          onDeleteUploadedFont={handleDeleteUploadedFont}
        />
      )}

      {activeView === 'sensor-panel' && sensorPanelTab === 'bridge' && (
        <BridgeWorkspace
          config={bridgeConfig}
          connected={bridgeConnected}
          lastError={bridgeError}
          lastPacketAt={lastBridgePacketAt}
          fpsStatus={fpsStatus}
          onFpsStatusChange={applyFpsStatus}
          onSaveConfig={handleSaveBridgeConfig}
          onTestPayload={handleTestPayload}
        />
      )}

      {activeView === 'image-studio' && (
        <ImageStudioWorkspace
          onAddLayerToDesigner={(dataUrl, name) => {
            const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
            const wSize = 320;
            const newWidget = {
              id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: 'image' as const,
              name,
              x: Math.max(24, Math.round(activeTemplate.width / 2 - wSize / 2)),
              y: Math.max(24, Math.round(activeTemplate.height / 2 - wSize / 2)),
              width: wSize,
              height: wSize,
              zIndex: maxZ + 1,
              visible: true,
              locked: false,
              sensorId: 'cpu.package_temp',
              showUnit: false,
              showLabel: false,
              fontFamily: 'display' as const,
              fontSize: 20,
              fontWeight: '600' as const,
              textAlign: 'center' as const,
              textColor: '#F8FAFC',
              labelColor: '#94A3B8',
              accentColor: '#EF4444',
              warningColor: '#F59E0B',
              criticalColor: '#FF2D55',
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              borderRadius: 8,
              opacity: 1,
              imageUrl: dataUrl,
              imageFit: name.toLowerCase().includes('cutout') ? ('contain' as const) : ('cover' as const),
            };
            handleUpdateTemplate({
              ...activeTemplate,
              widgets: [...activeTemplate.widgets, newWidget],
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
          onSetPanelBackground={(dataUrl) => {
            handleUpdateTemplate({
              ...activeTemplate,
              backgroundImageUrl: dataUrl,
              backgroundFit: 'cover',
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
        />
      )}

      {activeView === 'music-studio' && <MusicStudioWorkspace />}
      {activeView === 'voice-generator' && <VoiceGeneratorWorkspace />}
      {activeView === 'audio-deck' && (
        <UnifiedAudioDeckWorkspace
          initialAssetName={audioDeckLaunchAssetName}
          onInitialAssetHandled={() => setAudioDeckLaunchAssetName(null)}
          onSendToStreamInject={(asset, role) => {
            setStreamInjectIncomingAsset({ asset, role, nonce: Date.now() });
            setActiveView('stream-inject');
          }}
          onSendToVideoStudioAudio={(asset) => {
            setVideoStudioIncomingAudio({ asset, nonce: Date.now() });
            setActiveView('video-studio');
          }}
        />
      )}
      {activeView === 'jinky' && <JinkyServiceWorkspace />}
      {activeView === 'gifstory' && (
        <div className="flex h-full min-h-0 flex-col">
          <GifStoryServicesToolbar apiBase="/api/gif-story" />
          <div className="min-h-0 flex-1 overflow-hidden">
            <GifStoryStudio apiBase="/api/gif-story" />
          </div>
        </div>
      )}
      {activeView === 'video-studio' && (
        <VideoStudioWorkspace
          incomingStartAsset={videoStudioIncomingAsset}
          onConsumeIncomingAsset={() => setVideoStudioIncomingAsset(null)}
          incomingAudioAsset={videoStudioIncomingAudio}
          onConsumeIncomingAudioAsset={() => setVideoStudioIncomingAudio(null)}
        />
      )}
      {activeView === 'stream-inject' && (
        <StreamInjectWorkspace
          incomingAsset={streamInjectIncomingAsset}
          onConsumeIncomingAsset={() => setStreamInjectIncomingAsset(null)}
        />
      )}
      {activeView === 'assets' && (
        <AssetLibraryWorkspace
          onSendImageToDesignerLayer={(dataUrl, name) => {
            const maxZ = activeTemplate.widgets.reduce((m, w) => Math.max(m, w.zIndex), 10);
            const wSize = 320;
            const newWidget = {
              id: `w-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              type: 'image' as const,
              name,
              x: Math.max(24, Math.round(activeTemplate.width / 2 - wSize / 2)),
              y: Math.max(24, Math.round(activeTemplate.height / 2 - wSize / 2)),
              width: wSize,
              height: wSize,
              zIndex: maxZ + 1,
              visible: true,
              locked: false,
              sensorId: 'cpu.package_temp',
              showUnit: false,
              showLabel: false,
              fontFamily: 'display' as const,
              fontSize: 20,
              fontWeight: '600' as const,
              textAlign: 'center' as const,
              textColor: '#F8FAFC',
              labelColor: '#94A3B8',
              accentColor: '#EF4444',
              warningColor: '#F59E0B',
              criticalColor: '#FF2D55',
              backgroundColor: 'transparent',
              borderColor: 'transparent',
              borderRadius: 8,
              opacity: 1,
              imageUrl: dataUrl,
              imageFit: 'contain' as const,
            };
            handleUpdateTemplate({
              ...activeTemplate,
              widgets: [...activeTemplate.widgets, newWidget],
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
          onSetPanelBackground={(dataUrl) => {
            handleUpdateTemplate({
              ...activeTemplate,
              backgroundImageUrl: dataUrl,
              backgroundFit: 'cover',
              updatedAt: Date.now(),
            });
            openSensorPanelTab('designer');
          }}
          onSendAudioToAudioDeck={(assetName) => {
            setAudioDeckLaunchAssetName(assetName);
            setActiveView('audio-deck');
          }}
          onSendToStreamInject={(asset, role) => {
            setStreamInjectIncomingAsset({ asset, role, nonce: Date.now() });
            setActiveView('stream-inject');
          }}
          onSendToVideoStudio={(asset) => {
            setVideoStudioIncomingAsset({ asset, nonce: Date.now() });
            setActiveView('video-studio');
          }}
        />
      )}
      {activeView === 'system-hub' && (
        <SystemHubWorkspace
          theme={shellTheme}
          onChangeTheme={handleChangeShellTheme}
          onResetNavOrder={handleResetNavOrder}
        />
      )}
      </main>

      <DebugLogBar activeView={debugViewContext} />
      <FloatingPowerDisplay
        open={floatingPowerOpen}
        onClose={() => setFloatingPowerOpen(false)}
        onOpenSettings={() => openSensorPanelTab('sensors')}
        summary={powerSummary}
        settings={powerSettings}
      />
      <HelpDrawer open={helpOpen} onClose={() => setHelpOpen(false)} />

      {displayWindow && !displayWindow.closed && (
        <FullscreenDisplay
          displayWindow={displayWindow}
          template={liveTemplate}
          templates={templates}
          onSelectTemplate={handleSelectLiveTemplate}
          alertRules={alertRules}
          telemetry={telemetry}
          gaugePacks={gaugePacks}
          activeFonts={activeFonts}
          bridgeConfig={bridgeConfig}
          onExit={handleCloseDisplay}
        />
      )}
    </div>
  );
}

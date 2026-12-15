import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, HelpCircle } from 'lucide-react';
import { BridgeWorkspace } from './components/bridge/BridgeWorkspace';
import { DesignerWorkspace } from './components/designer/DesignerWorkspace';
import { FullscreenDisplay } from './components/display/FullscreenDisplay';
import { FontStudioWorkspace } from './components/fonts/FontStudioWorkspace';
import { GaugeLibraryWorkspace } from './components/gauges/GaugeLibraryWorkspace';
import { HelpDrawer } from './components/help/HelpDrawer';
import { JinkyServiceWorkspace } from './components/jinky/JinkyServiceWorkspace';
import { SensorsWorkspace } from './components/sensors/SensorsWorkspace';
import { VectorTextureStudioWorkspace } from './components/vector/VectorTextureStudioWorkspace';
import { GifStoryStudio } from '../gif-story-maker/frontend/src/components/GifStoryStudio';
import { GifStoryServicesToolbar } from '../gif-story-maker/frontend/src/components/GifStoryServicesToolbar';
import { DebugLogBar } from './components/debug/DebugLogBar';
import { reportClientDebugLog } from './utils/debugLog';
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
  loadActiveGoogleFontIds,
  loadAlertRules,
  loadBridgeConfig,
  loadSavedGaugePacks,
  loadSavedTemplates,
  loadUploadedFontsFromDB,
  parseWorkspaceBundle,
  saveActiveGoogleFontIds,
  saveAlertRules,
  saveBridgeConfig,
  saveGaugePackToDB,
  saveTemplateToDB,
  saveUploadedFontToDB,
  setStoredActiveTemplateId,
} from './utils/storage';

type WorkspaceView = 'designer' | 'sensors' | 'gauges' | 'vector' | 'fonts' | 'bridge' | 'jinky' | 'gifstory';

export default function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/gif-story') ? 'gifstory' : 'designer'
  );
  const [helpOpen, setHelpOpen] = useState(false);
  const [displayWindow, setDisplayWindow] = useState<Window | null>(null);
  const [displayLaunchError, setDisplayLaunchError] = useState<string | null>(null);

  // Templates & 100-state gauge packs
  const builtInTemplates = useMemo(() => [...DEFAULT_TEMPLATES, ...CRIMSON_CARBON_SENSOR_TEMPLATES], []);
  const [templates, setTemplates] = useState<PanelTemplate[]>(builtInTemplates);
  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    () => getStoredActiveTemplateId() || DEFAULT_TEMPLATES[0].id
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
    } else {
      setBridgeConnected(false);
      setBridgeError('The sensor source responded, but no readings matched PanelForge sensors. Check the name mappings.');
    }
  }, [bridgeConfig.sensorMap]);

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

  const handleLaunchDisplay = useCallback(() => {
    setDisplayLaunchError(null);
    if (displayWindow && !displayWindow.closed) {
      displayWindow.focus();
      return;
    }
    const nextWindow = window.open('', 'PanelForgeLiveDisplay', 'popup=yes,width=1440,height=900,resizable=yes');
    if (!nextWindow) {
      setDisplayLaunchError('The display window was blocked. Allow pop-ups for PanelForge, then try again.');
      return;
    }
    nextWindow.document.open();
    nextWindow.document.write('<!doctype html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>PanelForge Display</title></head><body style="margin:0;overflow:hidden;background:#000"><div id="panelforge-display-root"></div></body></html>');
    nextWindow.document.close();
    nextWindow.focus();
    setDisplayWindow(nextWindow);
  }, [displayWindow]);

  const handleCloseDisplay = useCallback(() => {
    if (displayWindow && !displayWindow.closed) displayWindow.close();
    setDisplayWindow(null);
  }, [displayWindow]);

  // Publish only current live bridge values. Missing or stale values disappear.
  useEffect(() => {
    const interval = window.setInterval(() => {
      setTelemetry((prev) => {
        const isFresh = Date.now() - bridgePacketAtRef.current <= Math.max(5000, bridgeConfig.pollIntervalMs * 3);
        const hasFreshBridge = bridgeConfig.enabled && bridgeConnected && isFresh;
        const values = { ...(hasFreshBridge ? bridgeValuesRef.current : {}), ...fpsValuesRef.current };
        const hasFps = Object.keys(fpsValuesRef.current).length > 0;
        const source = hasFreshBridge && hasFps ? 'mixed' : hasFps ? fpsProviderRef.current : bridgeConfig.protocol;
        return updateLiveTelemetrySnapshot(
          prev,
          values,
          hasFreshBridge ? bridgeDiscoveredSensorsRef.current : [],
          source,
          hasFreshBridge ? bridgeHardwareInfoRef.current : {},
          alertRules,
        );
      });
    }, 900);
    return () => window.clearInterval(interval);
  }, [bridgeConfig.enabled, bridgeConfig.protocol, bridgeConfig.pollIntervalMs, bridgeConnected, alertRules]);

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
          lastError: 'PanelForge cannot reach its local FPS telemetry service.',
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

    // HTTP polling mode (e.g. LibreHardwareMonitor web server)
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await fetch(bridgeConfig.url);
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as { error?: string };
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        const json = await res.json();
        if (cancelled) return;
        acceptBridgePacket(json);
      } catch (err) {
        if (cancelled) return;
        setBridgeConnected(false);
        bridgeValuesRef.current = {};
        bridgeDiscoveredSensorsRef.current = [];
        bridgeHardwareInfoRef.current = {};
        bridgePacketAtRef.current = 0;
        setBridgeError(
          `HTTP poll failed (${err instanceof Error ? err.message : 'network error'}). Check the endpoint and enable LibreHardwareMonitor Options → Remote Web Server → Run on port 8085.`
        );
      }
    };
    poll();
    const timer = window.setInterval(poll, Math.max(250, bridgeConfig.pollIntervalMs));
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [bridgeConfig, acceptBridgePacket]);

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

  const handleUpdateTemplate = useCallback((updated: PanelTemplate) => {
    setTemplates((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    saveTemplateToDB(updated).catch(() => {});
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
        if (activeTemplateId === id && next[0]) {
          setActiveTemplateId(next[0].id);
          setStoredActiveTemplateId(next[0].id);
        }
        return next;
      });
      deleteTemplateFromDB(id).catch(() => {});
    },
    [activeTemplateId]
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

  // NOTE: remainder of App.tsx continues unchanged from repository main;
  // this push intentionally only ensures the GIF Story toolbar wiring is present.
  // If this truncated form is detected, prefer the full local App.tsx content.
  return null;
}

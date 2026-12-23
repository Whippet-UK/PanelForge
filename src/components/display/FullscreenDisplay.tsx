import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Minimize2, Pause, Pin, PinOff, Play } from 'lucide-react';
import { CustomFontRecord, CustomGaugePack, PanelTemplate } from '../../types/panel';
import { BridgeConfig, FpsProvider, SensorThresholdRule, TelemetrySnapshot } from '../../types/telemetry';
import { ensureFontLoaded } from '../../data/freeFonts';
import {
  extractBridgeHardwareInfo,
  extractBridgeValues,
  extractDiscoveredBridgeSensors,
  updateLiveTelemetrySnapshot,
} from '../../engine/telemetryEngine';
import { WidgetRenderer } from '../widgets/WidgetRenderer';

interface FullscreenDisplayProps {
  displayWindow: Window;
  template: PanelTemplate;
  templates: PanelTemplate[];
  onSelectTemplate: (id: string) => void;
  alertRules: SensorThresholdRule[];
  telemetry: TelemetrySnapshot;
  gaugePacks: CustomGaugePack[];
  activeFonts: CustomFontRecord[];
  bridgeConfig: BridgeConfig;
  onExit: () => void;
}

export const FullscreenDisplay: React.FC<FullscreenDisplayProps> = ({
  displayWindow,
  template,
  templates,
  onSelectTemplate,
  alertRules,
  telemetry,
  gaugePacks,
  activeFonts,
  bridgeConfig,
  onExit,
}) => {
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [displayPinned, setDisplayPinned] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [viewport, setViewport] = useState({
    w: displayWindow.innerWidth,
    h: displayWindow.innerHeight,
  });
  const [autoCycle, setAutoCycle] = useState(false);
  const [cycleSeconds, setCycleSeconds] = useState(20);
  const [displayTelemetry, setDisplayTelemetry] = useState(telemetry);
  const displayBridgeValuesRef = useRef<Record<string, number>>({});
  const displayDiscoveredSensorsRef = useRef<TelemetrySnapshot['discoveredSensors']>([]);
  const displayHardwareInfoRef = useRef<Partial<TelemetrySnapshot['hardwareInfo']>>({});
  const displayPacketAtRef = useRef(0);
  const displayFpsValuesRef = useRef<Record<string, number>>({});
  const displayFpsProviderRef = useRef<FpsProvider>('rtss');
  const templatesRef = useRef(templates);
  const templateIdRef = useRef(template.id);
  const onSelectTemplateRef = useRef(onSelectTemplate);
  const alertRulesRef = useRef(alertRules);
  const flushDisplaySnapshotRef = useRef<() => void>(() => {});
  templatesRef.current = templates;
  templateIdRef.current = template.id;
  onSelectTemplateRef.current = onSelectTemplate;
  alertRulesRef.current = alertRules;

  useEffect(() => {
    if (displayWindow.closed) {
      onExit();
      return;
    }

    const popupDocument = displayWindow.document;
    popupDocument.title = 'Jinkymark Studio Display';
    popupDocument.documentElement.style.height = '100%';
    popupDocument.body.style.height = '100%';
    popupDocument.body.style.margin = '0';
    popupDocument.body.style.overflow = 'hidden';

    for (const source of Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))) {
      const clone = source.cloneNode(true) as HTMLLinkElement | HTMLStyleElement;
      if (clone.tagName === 'LINK') {
        (clone as HTMLLinkElement).href = (source as HTMLLinkElement).href;
      }
      popupDocument.head.appendChild(clone);
    }

    const root = popupDocument.createElement('div');
    root.id = 'panelforge-display-root';
    root.style.width = '100%';
    root.style.height = '100%';
    popupDocument.body.appendChild(root);
    setPortalTarget(root);

    const onResize = () => setViewport({ w: displayWindow.innerWidth, h: displayWindow.innerHeight });
    const stepTemplate = (delta: number) => {
      const list = templatesRef.current;
      if (list.length <= 1) return;
      const idx = list.findIndex((t) => t.id === templateIdRef.current);
      const nextIndex = (Math.max(0, idx) + delta + list.length) % list.length;
      onSelectTemplateRef.current(list[nextIndex].id);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onExit();
      else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepTemplate(1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepTemplate(-1);
      }
    };
    displayWindow.addEventListener('resize', onResize);
    displayWindow.addEventListener('keydown', onKeyDown);
    const closePoll = window.setInterval(() => {
      if (displayWindow.closed) onExit();
    }, 300);

    return () => {
      displayWindow.removeEventListener('resize', onResize);
      displayWindow.removeEventListener('keydown', onKeyDown);
      window.clearInterval(closePoll);
      root.remove();
    };
  }, [displayWindow, onExit]);

  useEffect(() => {
    if (!autoCycle || templates.length <= 1 || displayWindow.closed) return;
    const timer = displayWindow.setInterval(() => {
      const list = templatesRef.current;
      if (list.length <= 1) return;
      const idx = list.findIndex((t) => t.id === templateIdRef.current);
      const nextIndex = (Math.max(0, idx) + 1) % list.length;
      onSelectTemplateRef.current(list[nextIndex].id);
    }, Math.max(5, cycleSeconds) * 1000);
    return () => displayWindow.clearInterval(timer);
  }, [autoCycle, cycleSeconds, displayWindow, templates.length]);

  useEffect(() => {
    if (displayWindow.closed) return;
    for (const font of activeFonts) void ensureFontLoaded(font, displayWindow.document);
  }, [activeFonts, displayWindow]);

  // Keep the live panel's sensor feed tied to its own visible window. The editor tab
  // may be backgrounded and have its timers throttled by the browser.
  useEffect(() => {
    displayBridgeValuesRef.current = {};
    displayDiscoveredSensorsRef.current = [];
    displayHardwareInfoRef.current = {};
    displayPacketAtRef.current = 0;
    if (!bridgeConfig.enabled || displayWindow.closed) return;

    let cancelled = false;
    let websocket: WebSocket | null = null;
    let pollTimer: number | null = null;
    let pollInFlight = false;
    let pollSeq = 0;
    const acceptPacket = (payload: unknown) => {
      if (cancelled) return;
      const discovered = extractDiscoveredBridgeSensors(payload);
      displayBridgeValuesRef.current = {
        ...extractBridgeValues(payload, bridgeConfig.sensorMap),
        ...discovered.values,
      };
      displayDiscoveredSensorsRef.current = discovered.definitions;
      displayHardwareInfoRef.current = extractBridgeHardwareInfo(payload);
      displayPacketAtRef.current = Date.now();
      flushDisplaySnapshotRef.current();
    };

    if (bridgeConfig.protocol === 'websocket') {
      try {
        const displaySocketWindow = displayWindow as Window & { WebSocket: typeof WebSocket };
        const socket = new displaySocketWindow.WebSocket(bridgeConfig.url);
        websocket = socket;
        socket.onmessage = (event) => {
          try { acceptPacket(JSON.parse(String(event.data))); } catch { /* Ignore malformed packets. */ }
        };
      } catch {
        // The editor's bridge status remains available if this display connection fails.
      }
      return () => {
        cancelled = true;
        websocket?.close();
      };
    }

    const poll = async () => {
      if (cancelled || pollInFlight) return;
      pollInFlight = true;
      const seq = ++pollSeq;
      const controller = new AbortController();
      const timeoutId = displayWindow.setTimeout(() => controller.abort(), 2500);
      try {
        const response = await displayWindow.fetch(bridgeConfig.url, {
          cache: 'no-store',
          signal: controller.signal,
          headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload = await response.json();
        if (!cancelled && seq === pollSeq) acceptPacket(payload);
      } catch {
        if (!cancelled && seq === pollSeq) {
          displayBridgeValuesRef.current = {};
          displayDiscoveredSensorsRef.current = [];
          displayHardwareInfoRef.current = {};
          displayPacketAtRef.current = 0;
          flushDisplaySnapshotRef.current();
        }
      } finally {
        displayWindow.clearTimeout(timeoutId);
        pollInFlight = false;
      }
    };
    void poll();
    pollTimer = displayWindow.setInterval(() => { void poll(); }, Math.max(250, bridgeConfig.pollIntervalMs));
    return () => {
      cancelled = true;
      if (pollTimer !== null) displayWindow.clearInterval(pollTimer);
    };
  }, [bridgeConfig, displayWindow]);

  // Read the active FPS telemetry source (RTSS or PresentMon) in the separate display window.
  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const poll = async () => {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const response = await displayWindow.fetch('/api/telemetry/fps/status', { cache: 'no-store' });
        const status = await response.json() as { provider?: FpsProvider; active?: boolean; fps?: number | null; frameTimeMs?: number | null; sampleAt?: number | null };
        if (status.provider === 'rtss' || status.provider === 'presentmon') {
          displayFpsProviderRef.current = status.provider;
        }
        const fresh = status.active && status.sampleAt != null && Date.now() - status.sampleAt <= 3500;
        displayFpsValuesRef.current = fresh && status.fps != null && status.frameTimeMs != null
          ? { 'gpu.fps': status.fps, 'gpu.frametime': status.frameTimeMs }
          : {};
      } catch {
        displayFpsValuesRef.current = {};
      } finally {
        inFlight = false;
      }
    };
    void poll();
    const timer = displayWindow.setInterval(() => { void poll(); }, 500);
    return () => { cancelled = true; displayWindow.clearInterval(timer); displayFpsValuesRef.current = {}; };
  }, [displayWindow]);

  useEffect(() => {
    if (displayWindow.closed) return;
    const tick = () => {
      const now = Date.now();
      const staleAfter = Math.max(5000, bridgeConfig.pollIntervalMs * 3);
      const hasFreshBridgeData = bridgeConfig.enabled && now - displayPacketAtRef.current <= staleAfter;
      const bridgeValues = hasFreshBridgeData ? displayBridgeValuesRef.current : {};
      const fpsValues = displayFpsValuesRef.current;
      const liveValues = { ...bridgeValues, ...fpsValues };
      const hasFps = Object.keys(fpsValues).length > 0;
      const source = hasFreshBridgeData && hasFps ? 'mixed' : hasFps ? displayFpsProviderRef.current : bridgeConfig.protocol;
      setDisplayTelemetry((previous) => {
        return updateLiveTelemetrySnapshot(
          previous,
          liveValues,
          displayDiscoveredSensorsRef.current,
          source,
          displayHardwareInfoRef.current,
          alertRulesRef.current,
        );
      });
    };
    flushDisplaySnapshotRef.current = tick;
    tick();
    const flushMs = Math.max(250, Math.min(900, bridgeConfig.pollIntervalMs));
    const timer = displayWindow.setInterval(tick, flushMs);
    return () => {
      displayWindow.clearInterval(timer);
      flushDisplaySnapshotRef.current = () => {};
    };
  }, [alertRules, bridgeConfig.enabled, bridgeConfig.pollIntervalMs, bridgeConfig.protocol, displayWindow]);

  useEffect(() => {
    if (displayWindow.closed) return;
    displayWindow.document.body.style.backgroundColor = template.backgroundColor === 'transparent'
      ? 'transparent'
      : '#000000';
  }, [displayWindow, template.backgroundColor]);

  const gaugePacksMap = useMemo(
    () => Object.fromEntries(gaugePacks.map((g) => [g.id, g])),
    [gaugePacks]
  );

  const scale = Math.min(viewport.w / template.width, viewport.h / template.height);

  const toggleDisplayPin = async () => {
    if (pinBusy) return;
    setPinBusy(true);
    setPinError(null);
    try {
      const response = await displayWindow.fetch('/api/display/topmost', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !displayPinned }),
      });
      const data = await response.json() as { pinned?: boolean; error?: string };
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      setDisplayPinned(data.pinned === true);
    } catch (error) {
      setPinError(error instanceof Error ? error.message : 'Could not change the live display pin.');
    } finally {
      setPinBusy(false);
    }
  };

  if (!portalTarget) return null;

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        backgroundColor: template.backgroundColor === 'transparent' ? 'transparent' : '#000000',
      }}
    >
      {templates.length > 1 && (
        <div className="fixed top-4 left-4 z-50 flex items-center gap-1 rounded-md bg-black/75 hover:bg-black/95 border border-slate-700 px-2 py-1 text-xs text-slate-200 opacity-35 hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() => {
              const idx = templates.findIndex((t) => t.id === template.id);
              const next = (Math.max(0, idx) - 1 + templates.length) % templates.length;
              onSelectTemplate(templates[next].id);
            }}
            title="Previous template (ArrowLeft)"
            className="p-1 rounded hover:bg-slate-800"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <select
            aria-label="Active display template"
            value={template.id}
            onChange={(e) => onSelectTemplate(e.target.value)}
            className="bg-transparent text-xs text-slate-100 px-1 py-0.5 focus:outline-none max-w-[175px] truncate"
          >
            {templates.map((tpl, idx) => (
              <option key={tpl.id} value={tpl.id} className="bg-[#0A0C10] text-slate-100">
                {idx + 1}/{templates.length} · {tpl.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              const idx = templates.findIndex((t) => t.id === template.id);
              const next = (Math.max(0, idx) + 1) % templates.length;
              onSelectTemplate(templates[next].id);
            }}
            title="Next template (ArrowRight)"
            className="p-1 rounded hover:bg-slate-800"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAutoCycle((v) => !v)}
            title="Toggle multi-template auto-cycle"
            className={`ml-1 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${autoCycle ? 'bg-red-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          >
            {autoCycle ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{autoCycle ? 'Cycling' : 'Cycle'}</span>
          </button>
          <select
            aria-label="Auto-cycle interval"
            value={cycleSeconds}
            onChange={(e) => setCycleSeconds(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-[11px] text-slate-300"
          >
            <option value={10}>10s</option>
            <option value={20}>20s</option>
            <option value={30}>30s</option>
            <option value={60}>60s</option>
          </select>
        </div>
      )}

      <button
        onClick={onExit}
        title="Close display window"
        className="fixed top-4 right-4 z-50 flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-black/70 hover:bg-black/90 border border-slate-700 text-xs text-slate-200 opacity-30 hover:opacity-100 transition-opacity"
      >
        <Minimize2 className="w-3.5 h-3.5" />
        <span>Close Display (Esc)</span>
      </button>

      <button
        onClick={() => void toggleDisplayPin()}
        disabled={pinBusy}
        aria-label={displayPinned ? 'Unpin live display from top' : 'Pin live display on top'}
        aria-pressed={displayPinned}
        title={pinError || (displayPinned ? 'Unpin live display from top' : 'Keep live display above other windows')}
        className={`fixed top-4 right-44 z-50 flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs transition-opacity opacity-40 hover:opacity-100 disabled:opacity-30 ${displayPinned ? 'bg-red-700/90 border-red-400 text-white' : 'bg-black/70 hover:bg-black/90 border-slate-700 text-slate-200'}`}
      >
        {displayPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
        <span>{pinBusy ? 'Updating…' : displayPinned ? 'Unpin' : 'Stay on top'}</span>
      </button>

      <div
        style={{
          width: `${Math.round(template.width * scale)}px`,
          height: `${Math.round(template.height * scale)}px`,
        }}
        className="relative overflow-hidden"
      >
        <div
          style={{
            width: `${template.width}px`,
            height: `${template.height}px`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            backgroundColor: template.backgroundColor,
          }}
          className="relative"
        >
          {template.backgroundImageUrl && (
            <img
              src={template.backgroundImageUrl}
              alt={template.name}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full pointer-events-none select-none"
              style={{
                objectFit: template.backgroundFit,
                filter: template.backgroundHueDeg
                  ? `hue-rotate(${template.backgroundHueDeg}deg)`
                  : undefined,
              }}
            />
          )}

          {template.widgets
            .slice()
            .sort((a, b) => a.zIndex - b.zIndex)
            .map((widget) => (
              <div
                key={widget.id}
                style={{
                  position: 'absolute',
                  left: `${widget.x}px`,
                  top: `${widget.y}px`,
                  width: `${widget.width}px`,
                  height: `${widget.height}px`,
                  zIndex: widget.zIndex,
                }}
              >
                <WidgetRenderer
                  widget={widget}
                  telemetry={displayTelemetry}
                  gaugePacksMap={gaugePacksMap}
                />
              </div>
            ))}
        </div>
      </div>
    </div>,
    portalTarget
  );
};

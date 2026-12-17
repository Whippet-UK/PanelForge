import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Gauge, Plug, RefreshCw, Square, Terminal, Unplug } from 'lucide-react';
import { SENSOR_DEFINITIONS } from '../../engine/telemetryEngine';
import { BridgeConfig, BridgeProtocol, FpsProvider, FpsTelemetryStatus } from '../../types/telemetry';
import { InfoTooltip } from '../help/InfoTooltip';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { pushWorkspaceActivity } from '../../utils/liveActivityLog';

interface CaptureProcess { name: string; processId: number; windowTitle: string }

interface BridgeWorkspaceProps {
  config: BridgeConfig;
  connected: boolean;
  lastError: string | null;
  lastPacketAt: number | null;
  fpsStatus: FpsTelemetryStatus;
  onFpsStatusChange: (next: FpsTelemetryStatus) => void;
  onSaveConfig: (next: BridgeConfig) => void;
  onTestPayload: (jsonText: string) => { mappedCount: number; error?: string };
}

const BRIDGE_SCRIPT_NODE = `// Jinkymark Studio Local PC Hardware Bridge (LibreHardwareMonitor -> WebSocket)
// 1. Run LibreHardwareMonitor.exe -> Options -> Remote Web Server -> Run (port 8085)
// 2. Run: npm install ws && node panelforge-bridge.mjs

import { WebSocketServer } from 'ws';

const LHM_URL = 'http://localhost:8085/data.json';
const WS_PORT = 8765;

const wss = new WebSocketServer({ port: WS_PORT });
console.log(\`Jinkymark Studio Bridge listening on ws://localhost:\${WS_PORT}\`);

setInterval(async () => {
  if (wss.clients.size === 0) return;
  try {
    const res = await fetch(LHM_URL);
    const data = await res.json();
    const payload = JSON.stringify(data);
    for (const client of wss.clients) {
      if (client.readyState === 1) client.send(payload);
    }
  } catch (err) {
    console.error('Waiting for LibreHardwareMonitor on port 8085...');
  }
}, 1000);
`;

export const BridgeWorkspace: React.FC<BridgeWorkspaceProps> = ({
  config,
  connected,
  lastError,
  lastPacketAt,
  fpsStatus,
  onFpsStatusChange,
  onSaveConfig,
  onTestPayload,
}) => {
  const [draft, setDraft] = useState<BridgeConfig>(config);
  const [testJson, setTestJson] = useState('{}');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [captureProcesses, setCaptureProcesses] = useState<CaptureProcess[]>([]);
  const [captureProcessId, setCaptureProcessId] = useState('');
  const [captureQuery, setCaptureQuery] = useState('');
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [captureBusy, setCaptureBusy] = useState(false);

  const presentMonStatus = fpsStatus.presentMon;
  const rtssStatus = fpsStatus.rtss;
  const prevFpsStateRef = useRef<string>('');

  useEffect(() => {
    const key = `${fpsStatus.provider}|${fpsStatus.active}|${fpsStatus.processName ?? ''}|${fpsStatus.lastError ?? ''}`;
    if (key === prevFpsStateRef.current) return;
    prevFpsStateRef.current = key;
    if (fpsStatus.lastError) {
      pushWorkspaceActivity({ scope: 'bridge', source: fpsStatus.provider.toUpperCase(), tone: 'warn', title: 'FPS telemetry warning', detail: fpsStatus.lastError });
    } else if (fpsStatus.active) {
      pushWorkspaceActivity({ scope: 'bridge', source: fpsStatus.provider.toUpperCase(), tone: 'success', title: `FPS live: ${fpsStatus.processName || '3D process'}`, detail: fpsStatus.fps !== null ? `${fpsStatus.fps.toFixed(1)} FPS (${fpsStatus.frameTimeMs?.toFixed(2) ?? '—'} ms)` : undefined });
    }
  }, [fpsStatus]);

  useEffect(() => {
    if (fpsStatus.provider === 'presentmon') {
      void refreshCaptureProcesses();
    }
  }, [fpsStatus.provider]);

  const refreshFpsStatus = async () => {
    setCaptureError(null);
    pushWorkspaceActivity({ scope: 'bridge', source: 'FPS', title: 'Refreshing FPS telemetry status' });
    try {
      const response = await fetch('/api/telemetry/fps/status', { cache: 'no-store' });
      const data = await response.json() as FpsTelemetryStatus & { error?: string };
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      onFpsStatusChange(data);
      pushWorkspaceActivity({ scope: 'bridge', source: 'FPS', tone: 'success', title: `FPS provider status updated (${data.provider.toUpperCase()})`, detail: data.active ? `${data.processName} (${data.fps?.toFixed(1) ?? '—'} FPS)` : 'No active 3D hook yet' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not refresh FPS telemetry status.';
      setCaptureError(msg);
      pushWorkspaceActivity({ scope: 'bridge', source: 'FPS', tone: 'error', title: 'Failed to refresh FPS status', detail: msg });
    }
  };

  const updateFpsProvider = async (patch: { provider?: FpsProvider; rtssTargetPid?: number | null }) => {
    setCaptureBusy(true);
    setCaptureError(null);
    pushWorkspaceActivity({ scope: 'bridge', source: 'FPS', title: 'Updating FPS telemetry source', detail: patch.provider ? `Provider: ${patch.provider}` : `Target PID: ${patch.rtssTargetPid ?? 'Auto'}` });
    try {
      const response = await fetch('/api/telemetry/fps/provider', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await response.json() as { status?: FpsTelemetryStatus; error?: string };
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      if (data.status) onFpsStatusChange(data.status);
      pushWorkspaceActivity({ scope: 'bridge', source: 'FPS', tone: 'success', title: 'FPS telemetry configuration applied' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not update FPS source.';
      setCaptureError(msg);
      pushWorkspaceActivity({ scope: 'bridge', source: 'FPS', tone: 'error', title: 'Failed to update FPS source', detail: msg });
    } finally {
      setCaptureBusy(false);
    }
  };

  const refreshCaptureProcesses = async () => {
    setCaptureError(null);
    try {
      const response = await fetch('/api/telemetry/presentmon/processes', { cache: 'no-store' });
      const data = await response.json() as { processes?: CaptureProcess[]; error?: string };
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      setCaptureProcesses(data.processes ?? []);
      pushWorkspaceActivity({ scope: 'bridge', source: 'PresentMon', title: `Scanned ${(data.processes ?? []).length} running processes` });
      if (presentMonStatus.processId && data.processes?.some((process) => process.processId === presentMonStatus.processId)) {
        setCaptureProcessId(String(presentMonStatus.processId));
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Could not list running processes.';
      setCaptureError(msg);
      pushWorkspaceActivity({ scope: 'bridge', source: 'PresentMon', tone: 'error', title: 'Process scan failed', detail: msg });
    }
  };

  const controlCapture = async (action: 'start' | 'stop') => {
    setCaptureBusy(true);
    setCaptureError(null);
    pushWorkspaceActivity({ scope: 'bridge', source: 'PresentMon', title: action === 'start' ? `Starting PresentMon ETW capture on PID ${captureProcessId}` : 'Stopping PresentMon ETW capture' });
    try {
      const response = await fetch(`/api/telemetry/presentmon/${action}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: action === 'start' ? JSON.stringify({ processId: Number(captureProcessId) }) : '{}',
      });
      const data = await response.json() as { error?: string };
      if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
      await refreshFpsStatus();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'PresentMon capture could not be changed.';
      setCaptureError(msg);
      pushWorkspaceActivity({ scope: 'bridge', source: 'PresentMon', tone: 'error', title: `PresentMon ${action} failed`, detail: msg });
    } finally {
      setCaptureBusy(false);
    }
  };

  const handleToggleEnable = () => {
    const next = { ...draft, enabled: !draft.enabled };
    setDraft(next);
    onSaveConfig(next);
    pushWorkspaceActivity({
      scope: 'bridge',
      source: 'LHM',
      tone: next.enabled ? 'success' : 'warn',
      title: next.enabled ? 'PC telemetry bridge enabled' : 'PC telemetry bridge disconnected',
      detail: `${next.protocol.toUpperCase()} · ${next.url}`,
    });
  };

  const handleApply = () => {
    onSaveConfig(draft);
    pushWorkspaceActivity({
      scope: 'bridge',
      source: 'LHM',
      tone: 'success',
      title: 'Saved bridge endpoint settings',
      detail: `${draft.protocol.toUpperCase()} · ${draft.url} (${draft.pollIntervalMs} ms)`,
    });
  };

  const handleDownloadScript = () => {
    const blob = new Blob([BRIDGE_SCRIPT_NODE], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'panelforge-bridge.mjs';
    a.click();
    URL.revokeObjectURL(url);
    pushWorkspaceActivity({ scope: 'bridge', source: 'Export', title: 'Downloaded panelforge-bridge.mjs' });
  };

  const handleDownloadBat = () => {
    const batContent = `@echo off
setlocal EnableDelayedExpansion
title Jinkymark Studio Launcher
cd /d "%~dp0"
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [ERROR] Node.js was not found. Install Node.js LTS from https://nodejs.org/
    pause
    exit /b 1
)
if not exist "node_modules" (
    echo First run detected: installing packages...
    call npm install
    if %errorlevel% neq 0 (
        pause
        exit /b 1
    )
)
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm run dev
pause
`;
    const blob = new Blob([batContent], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Start-PanelForge.bat';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyScript = async () => {
    await navigator.clipboard.writeText(BRIDGE_SCRIPT_NODE);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  const handleRunPayloadTest = () => {
    const res = onTestPayload(testJson);
    if (res.error) {
      setTestResult(`Error: ${res.error}`);
      pushWorkspaceActivity({ scope: 'bridge', source: 'Tester', tone: 'error', title: 'Payload validation failed', detail: res.error });
    } else {
      const msg = `${res.mappedCount} readings matched. Payload was not applied to live telemetry.`;
      setTestResult(msg);
      pushWorkspaceActivity({ scope: 'bridge', source: 'Tester', tone: 'success', title: 'Validated sample sensor payload', detail: msg });
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#0A0C10] p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">Real PC Hardware Telemetry Bridge</h2>
            <p className="text-sm text-slate-400 mt-1">
              Read live Windows hardware values from LibreHardwareMonitor through Jinkymark Studio's local relay. Custom HTTP and WebSocket sources remain configurable.
            </p>
          </div>

          <button
            onClick={handleToggleEnable}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              draft.enabled
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-red-600 hover:bg-red-500 text-white'
            }`}
          >
            {draft.enabled ? <Unplug className="w-4 h-4" /> : <Plug className="w-4 h-4" />}
            <span>{draft.enabled ? 'Disconnect Bridge' : 'Connect Local Bridge'}</span>
          </button>
        </div>

        <section className="bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Gauge className="w-4 h-4 text-red-400" />
                <span>Application FPS &amp; Frame Time</span>
                <InfoTooltip
                  label="RTSS vs PresentMon FPS Capture"
                  description="RTSS Shared Memory reads live hooked 3D FPS without ETW permissions and is recommended by default. PresentMon (ETW) targets a specific PID when RTSS is not installed."
                />
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {fpsStatus.provider === 'rtss'
                  ? 'Reads live FPS and frame time from RivaTuner Statistics Server shared memory (RTSSSharedMemoryV2). Tracks hooked 3D/DirectX/Vulkan/OpenGL applications automatically without Windows ETW permissions.'
                  : 'PresentMon follows the selected process by PID, so Jinkymark Studio and the game window do not need to be in focus. It counts real frame submissions; if the app pauses rendering in the background, readings stay unavailable until frames resume.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-lg border border-slate-800 bg-[#0A0C10] p-0.5 text-xs">
                <button
                  type="button"
                  disabled={captureBusy}
                  onClick={() => void updateFpsProvider({ provider: 'rtss' })}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${fpsStatus.provider === 'rtss' ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  RTSS Shared Memory
                </button>
                <button
                  type="button"
                  disabled={captureBusy}
                  onClick={() => void updateFpsProvider({ provider: 'presentmon' })}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${fpsStatus.provider === 'presentmon' ? 'bg-red-600 text-white' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  PresentMon (ETW)
                </button>
              </div>
              <span className={`text-xs font-mono ${fpsStatus.active ? 'text-emerald-400' : fpsStatus.provider === 'rtss' && rtssStatus.running ? 'text-amber-400' : 'text-slate-400'}`}>
                {fpsStatus.provider === 'rtss'
                  ? (fpsStatus.active
                    ? `● RTSS live: ${fpsStatus.processName} (${fpsStatus.processId})`
                    : rtssStatus.running
                      ? `▲ RTSS ${rtssStatus.version ?? 'v2'} running · Waiting for 3D app`
                      : '○ RTSS not detected')
                  : (presentMonStatus.active ? `● Capturing ${presentMonStatus.processName} (${presentMonStatus.processId})` : '○ Capture stopped')}
              </span>
            </div>
          </div>

          {fpsStatus.provider === 'rtss' ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={rtssStatus.selectedProcessId === null ? '' : String(rtssStatus.selectedProcessId)}
                onChange={(event) => {
                  const val = event.target.value;
                  void updateFpsProvider({ rtssTargetPid: val ? Number(val) : null });
                }}
                aria-label="Select RTSS hooked application"
                className="min-w-64 flex-1 bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100"
              >
                <option value="">Auto-follow active 3D application ({rtssStatus.apps.filter((app) => app.active).length} rendering)</option>
                {rtssStatus.apps.map((app) => (
                  <option key={app.processId} value={app.processId}>
                    {app.name} · PID {app.processId}{app.fps !== null ? ` · ${app.fps.toFixed(1)} FPS` : ' · idle'}{app.foreground ? ' · foreground' : ''}
                  </option>
                ))}
              </select>
              <button onClick={() => void refreshFpsStatus()} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161B24] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800">
                <RefreshCw className="w-3.5 h-3.5" /> Refresh RTSS
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <input value={captureQuery} onChange={(event) => setCaptureQuery(event.target.value)} placeholder="Filter by process, window title or PID" aria-label="Filter running processes" className="min-w-48 flex-1 bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100" />
              <select value={captureProcessId} onChange={(event) => setCaptureProcessId(event.target.value)} className="min-w-64 flex-1 bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100">
                <option value="">Select a running application…</option>
                {captureProcesses.filter((process) => `${process.name} ${process.windowTitle} ${process.processId}`.toLowerCase().includes(captureQuery.trim().toLowerCase())).map((process) => <option key={`${process.processId}-${process.name}`} value={process.processId}>{process.name}{process.windowTitle ? ` · ${process.windowTitle}` : ''} · PID ${process.processId}</option>)}
              </select>
              <button onClick={() => void refreshCaptureProcesses()} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#161B24] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
              {presentMonStatus.active ? (
                <button disabled={captureBusy} onClick={() => void controlCapture('stop')} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs text-white disabled:opacity-50"><Square className="w-3.5 h-3.5" /> Stop capture</button>
              ) : (
                <button disabled={captureBusy || !captureProcessId} onClick={() => void controlCapture('start')} className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs text-white disabled:opacity-50">Start capture</button>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-[#090B10] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Live FPS</div>
              <div className="mt-1 font-mono text-xl text-slate-100">{fpsStatus.fps === null ? 'Unavailable' : fpsStatus.fps.toFixed(1)}</div>
            </div>
            <div className="rounded-lg bg-[#090B10] p-3">
              <div className="text-[10px] uppercase tracking-wider text-slate-500">Frame Time</div>
              <div className="mt-1 font-mono text-xl text-slate-100">{fpsStatus.frameTimeMs === null ? 'Unavailable' : `${fpsStatus.frameTimeMs.toFixed(2)} ms`}</div>
            </div>
            <div className="col-span-2 rounded-lg bg-[#090B10] p-3 text-xs text-slate-400 sm:col-span-2">
              {fpsStatus.provider === 'rtss' ? (
                <>
                  {captureError || fpsStatus.lastError || (fpsStatus.active && fpsStatus.sampleAt
                    ? `Reading ${fpsStatus.processName} (PID ${fpsStatus.processId}) from RTSS shared memory · ${new Date(fpsStatus.sampleAt).toLocaleTimeString()}`
                    : 'Waiting for RTSS shared memory readings.')}
                  <div className="mt-1 text-[10px] text-slate-500">
                    Run RivaTuner Statistics Server (standalone or with MSI Afterburner) on Windows. Set Application detection level to Low or Medium if a game does not appear. Stale/paused slots revert to Unavailable automatically.
                  </div>
                </>
              ) : (
                <>
                  {captureError || presentMonStatus.lastError || (presentMonStatus.active ? (presentMonStatus.sampleAt ? `Last frame sample: ${new Date(presentMonStatus.sampleAt).toLocaleTimeString()}` : 'Capture started; waiting for frames from the selected process.') : 'Select a game or graphics application, then start capture.')}
                  <div className="mt-1 text-[10px] text-slate-500">Windows may require Jinkymark Studio to run as Administrator or your account to belong to Performance Log Users. Without ETW permission, capture reports an error and readings stay unavailable.</div>
                  <details className="mt-2 text-[11px] text-slate-400">
                    <summary className="cursor-pointer text-slate-300">How to grant capture permission</summary>
                    <ol className="ml-4 mt-2 list-decimal space-y-1">
                      <li>Press Win+R, enter <code>lusrmgr.msc</code>, then press Enter.</li>
                      <li>Open Groups → Performance Log Users → Add. Enter your own Windows sign-in name, choose Check Names, then OK.</li>
                      <li>Sign out of Windows and back in, then restart Jinkymark Studio.</li>
                    </ol>
                    <p className="mt-2">If Local Users and Groups is unavailable on your Windows edition, close Jinkymark Studio and run <code>Start-PanelForge.bat</code> as administrator instead.</p>
                  </details>
                </>
              )}
            </div>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Connection Settings */}
          <div className="lg:col-span-6 bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Endpoint Configuration</h3>
              <span
                className={`text-xs font-mono ${
                  connected ? 'text-emerald-400' : draft.enabled ? 'text-amber-400' : 'text-slate-400'
                }`}
              >
                {connected ? '● Receiving live readings' : draft.enabled ? '▲ Connecting...' : '○ Waiting for live source'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-1 text-xs text-slate-400 mb-1">
                  <span>Transport Protocol</span>
                  <InfoTooltip
                    label="LHM Transport Protocol"
                    description="HTTP Polling uses Jinkymark Studio's built-in same-PC relay to read LibreHardwareMonitor port 8085 safely without CORS errors. WebSocket connects to panelforge-bridge.mjs."
                  />
                </label>
                <select
                  value={draft.protocol}
                  onChange={(e) => {
                    const protocol = e.target.value as BridgeProtocol;
                    setDraft({
                      ...draft,
                      protocol,
                      url:
                        protocol === 'websocket'
                          ? 'ws://localhost:8765'
                          : '/api/telemetry/librehardwaremonitor',
                    });
                  }}
                  className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100"
                >
                  <option value="websocket">WebSocket (ws://)</option>
                  <option value="http">HTTP Polling (Jinkymark Studio local LHM relay)</option>
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs text-slate-400 mb-1">
                  <span>Poll Interval (ms)</span>
                  <InfoTooltip
                    label="Sensor Poll Interval"
                    description="How often Jinkymark Studio polls LHM in HTTP mode (250–5000 ms). 1000 ms gives smooth gauges with minimal CPU overhead."
                  />
                </label>
                <input
                  type="number"
                  min={250}
                  max={5000}
                  step={250}
                  value={draft.pollIntervalMs}
                  onChange={(e) => setDraft({ ...draft, pollIntervalMs: Number(e.target.value) })}
                  className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="flex items-center gap-1 text-xs text-slate-400 mb-1">
                <span>Telemetry URL</span>
                <InfoTooltip
                  label="Relay Endpoint URL"
                  description="Default /api/telemetry/librehardwaremonitor proxies http://127.0.0.1:8085/data.json from the local PC."
                />
              </label>
              <input
                type="text"
                value={draft.url}
                onChange={(e) => setDraft({ ...draft, url: e.target.value })}
                className="w-full bg-[#0A0C10] border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-100"
              />
            </div>

            {lastError && (
              <div className="p-2.5 rounded-lg bg-red-950/40 border border-red-800/60 text-xs text-red-300">
                {lastError}
              </div>
            )}

            {lastPacketAt && (
              <div className="text-xs font-mono text-slate-400">
                Last telemetry packet: {new Date(lastPacketAt).toLocaleTimeString()}
              </div>
            )}

            <div className="flex justify-end">
              <button
                onClick={handleApply}
                className="px-4 py-2 rounded-lg bg-[#161B24] hover:bg-[#1E2532] border border-slate-700 text-xs font-medium text-slate-100"
              >
                Save Bridge Settings
              </button>
            </div>
          </div>

          {/* Companion Node.js Script */}
          <div className="lg:col-span-6 bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">Windows / Linux Bridge Agent</h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleDownloadBat}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#161B24] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                  title="Download Windows one-click launcher (installs missing dependencies on first run only)"
                >
                  <Terminal className="w-3.5 h-3.5 text-red-400" />
                  <span>Start-PanelForge.bat</span>
                </button>
                <button
                  onClick={handleCopyScript}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#161B24] border border-slate-700 text-xs text-slate-200 hover:bg-slate-800"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  onClick={handleDownloadScript}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-red-600 hover:bg-red-500 text-xs text-white font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Bridge .mjs</span>
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-400">
                Jinkymark Studio reads LibreHardwareMonitor through its local relay at port 8085, avoiding browser cross-origin restrictions. In LibreHardwareMonitor, enable Options → Remote Web Server → Run. The relay stays on this PC and is not exposed to other network devices.
            </p>
            <pre className="bg-[#07090D] border border-slate-800 rounded-lg p-3 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-56">
              {BRIDGE_SCRIPT_NODE}
            </pre>
          </div>
        </div>

        {/* JSON Payload Tester & Sensor Label Mapper */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Validate a Real Sensor Payload</h3>
              <button
                onClick={handleRunPayloadTest}
                className="px-3 py-1.5 rounded bg-red-600 hover:bg-red-500 text-xs font-medium text-white"
              >
                Check Mapping Only
              </button>
            </div>
            <textarea
              value={testJson}
              onChange={(e) => setTestJson(e.target.value)}
              placeholder="Paste a payload captured from your running LibreHardwareMonitor source. This check never inserts readings into the live display."
              rows={9}
              className="w-full bg-[#07090D] border border-slate-800 rounded-lg p-3 text-xs font-mono text-slate-200 focus:outline-none focus:border-red-500"
            />
            <p className="text-[11px] text-slate-500">Mapping validation only. A pasted payload is not treated as a live reading and will not change sensor values.</p>
            {testResult && <p className="text-xs font-mono text-emerald-400">{testResult}</p>}
          </div>

          <div className="lg:col-span-6 bg-[#11151C] border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-100">LibreHardwareMonitor Name Mapping</h3>
            <p className="text-xs text-slate-400">
              Match every Jinkymark Studio sensor ID to the exact sensor path from your live LibreHardwareMonitor feed. Readings with incompatible units stay unavailable.
            </p>
            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {SENSOR_DEFINITIONS.map((def) => (
                <div key={def.id} className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-6 text-xs font-mono text-slate-300 truncate" title={def.id}>
                    {def.id}
                  </span>
                  <input
                    type="text"
                    value={draft.sensorMap[def.id] ?? ''}
                    placeholder={def.shortLabel}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        sensorMap: { ...draft.sensorMap, [def.id]: e.target.value },
                      })
                    }
                    className="col-span-6 bg-[#0A0C10] border border-slate-800 rounded px-2.5 py-1 text-xs font-mono text-slate-100"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Dedicated Live Log Window (Bridge has no preview stage) */}
        <LiveActivityLogPanel
          scope="bridge"
          title="PC Bridge Live Action Feed"
          variant="panel"
          emptyText="Waiting for LibreHardwareMonitor relay polls, RTSS/PresentMon FPS hooks, or bridge actions."
        />
      </div>
    </div>
  );
};

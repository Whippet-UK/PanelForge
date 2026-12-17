import { useCallback, useEffect, useRef, useState } from 'react';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';

const modes = ['Text to Song', 'Song Cover', 'Extend', 'Edit', 'AI Lyrics Generator', 'Stem Separator', 'Track Library'] as const;
const engines = ['ACE-Step', 'AudioCraft', 'Demucs'] as const;

interface AceStepStatus {
  connected: boolean;
  apiUrl: string;
  checkedAt: string;
  error?: string;
  health?: {
    status: string;
    version: string | null;
    modelsInitialized: boolean;
    llmInitialized: boolean;
    loadedModel: string | null;
    loadedLmModel: string | null;
  };
  inventory?: {
    defaultModel: string | null;
    models: Array<{ name: string; isDefault: boolean; isLoaded: boolean; supportedTaskTypes: string[] }>;
    lmModels: Array<{ name: string; isLoaded: boolean }>;
    loadedLmModel: string | null;
    llmInitialized: boolean;
  } | null;
  inventoryError?: string | null;
}

export function MusicStudioWorkspace() {
  const [mode, setMode] = useState<(typeof modes)[number]>('Text to Song');
  const [engine, setEngine] = useState<(typeof engines)[number]>('ACE-Step');
  const [prompt, setPrompt] = useState('');
  const [tracks, setTracks] = useState<{ name: string; url: string }[]>([]);
  const [status, setStatus] = useState<AceStepStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);
  const lastConnectionState = useRef<boolean | null>(null);

  const refreshStatus = useCallback(async (manual = false) => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    const showRun = manual || lastConnectionState.current === null;
    setChecking(true);
    if (manual) {
      pushWorkspaceActivity({
        scope: 'musicstudio',
        title: 'Manual ACE-Step connection check requested',
        detail: 'Reading the local health endpoint and model inventory. This check does not initialise models.',
        source: 'PanelForge',
      });
    }
    if (showRun) {
      setWorkspaceActiveRun('musicstudio', {
        active: true,
        stepLabel: 'Checking local ACE-Step API and model inventory',
        startedAt: Date.now(),
        steps: [
          { id: 'health', label: 'Check ACE-Step health', status: 'active' },
          { id: 'inventory', label: 'Read model inventory', status: 'pending' },
        ],
      });
    }

    try {
      const response = await fetch('/api/music-studio/status', { cache: 'no-store' });
      const payload = await response.json() as AceStepStatus;
      if (!response.ok || !payload.connected) {
        throw new Error(payload.error || `PanelForge could not connect to ACE-Step (HTTP ${response.status}).`);
      }

      setStatus(payload);
      if (lastConnectionState.current !== true) {
        pushWorkspaceActivity({
          scope: 'musicstudio',
          title: 'ACE-Step API connected',
          detail: `Connected to ${payload.apiUrl}. Health check succeeded; model inventory was read without loading or downloading models.`,
          tone: 'success',
          source: 'ACE-Step',
        });
      }
      if (payload.inventoryError) {
        pushWorkspaceActivity({
          scope: 'musicstudio',
          title: 'Model inventory unavailable',
          detail: payload.inventoryError,
          tone: 'warn',
          source: 'ACE-Step',
        });
      } else if (lastConnectionState.current !== true && payload.inventory) {
        pushWorkspaceActivity({
          scope: 'musicstudio',
          title: 'Local model inventory received',
          detail: `${payload.inventory.models.length} music model(s), ${payload.inventory.lmModels.length} language model(s); default: ${payload.inventory.defaultModel || 'not reported'}.`,
          tone: 'success',
          source: 'ACE-Step',
        });
      }
      lastConnectionState.current = true;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'ACE-Step connection failed.';
      setStatus({
        connected: false,
        apiUrl: 'http://127.0.0.1:8001',
        checkedAt: new Date().toISOString(),
        error: message,
      });
      if (lastConnectionState.current !== false) {
        pushWorkspaceActivity({
          scope: 'musicstudio',
          title: 'ACE-Step API unavailable',
          detail: message,
          tone: 'warn',
          source: 'PanelForge',
        });
      }
      lastConnectionState.current = false;
    } finally {
      checkingRef.current = false;
      setChecking(false);
      if (showRun) {
        setWorkspaceActiveRun('musicstudio', {
          active: false,
          stepLabel: 'Connection check finished',
          startedAt: null,
          steps: [
            { id: 'health', label: 'Check ACE-Step health', status: 'done' },
            { id: 'inventory', label: 'Read model inventory', status: 'done' },
          ],
        });
      }
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    const timer = window.setInterval(() => { void refreshStatus(); }, 15000);
    return () => {
      window.clearInterval(timer);
      setWorkspaceActiveRun('musicstudio', { active: false, stepLabel: '', startedAt: null });
    };
  }, [refreshStatus]);

  function importTracks(files: FileList | null) {
    if (!files) return;
    const added = Array.from(files)
      .filter(file => file.type.startsWith('audio/') || /\.(wav|mp3|flac|ogg|m4a)$/i.test(file.name))
      .map(file => ({ name: file.name, url: URL.createObjectURL(file) }));
    if (added.length) {
      setTracks(prev => [...prev, ...added]);
      pushWorkspaceActivity({
        scope: 'musicstudio',
        title: `Imported ${added.length} audio file(s)`,
        detail: added.map(file => file.name).join(', '),
        source: 'Track Library',
      });
    }
  }

  const aceConnected = Boolean(status?.connected);
  const selectedEngineMessage = engine === 'ACE-Step'
    ? 'ACE-Step is the only connected engine in this stage.'
    : `${engine} integration is not part of this stage yet.`;

  return <section className="h-full overflow-auto p-6 space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold">Music Studio</h1>
        <p className="text-sm text-slate-400">Phase 20 · ACE-Step connection stage</p>
      </div>
      <button
        type="button"
        onClick={() => void refreshStatus(true)}
        disabled={checking}
        className="rounded border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 hover:bg-slate-700 disabled:cursor-wait disabled:opacity-60"
      >
        {checking ? 'Checking…' : 'Refresh connection'}
      </button>
    </div>

    <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">ACE-Step 1.5 · Local API</h2>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${aceConnected ? 'bg-emerald-950 text-emerald-300' : 'bg-amber-950 text-amber-300'}`}>
          {checking && !status ? 'Checking' : aceConnected ? 'Connected' : status ? 'Offline' : 'Not checked'}
        </span>
      </div>
      <p className="text-xs text-slate-400">API: {status?.apiUrl || 'http://127.0.0.1:8001'}</p>
      {status?.error && <p className="text-sm text-amber-300">{status.error}</p>}
      {status?.connected && status.inventoryError && <p className="text-sm text-amber-300">Model inventory unavailable: {status.inventoryError}</p>}
      {status?.connected && status.health && (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-lg bg-slate-950 p-3">
              <p className="text-xs text-slate-500">API version</p>
              <p className="text-sm font-medium">{status.health.version || 'Unknown'}</p>
            </div>
            <div className="rounded-lg bg-slate-950 p-3">
              <p className="text-xs text-slate-500">Music models initialised</p>
              <p className="text-sm font-medium">{status.health.modelsInitialized ? 'Yes' : 'No — lazy loading'}</p>
            </div>
            <div className="rounded-lg bg-slate-950 p-3">
              <p className="text-xs text-slate-500">Language model initialised</p>
              <p className="text-sm font-medium">{status.health.llmInitialized ? 'Yes' : 'No'}</p>
            </div>
          </div>
          {status.inventory && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Detected local models</h3>
                <span className="text-xs text-slate-400">Default: {status.inventory.defaultModel || 'Not reported'}</span>
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                {status.inventory.models.map(model => (
                  <div key={model.name} className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-medium">{model.name}</span>
                      <span className="text-[10px] text-slate-400">{model.isLoaded ? 'Loaded' : 'On disk · not loaded'}</span>
                    </div>
                    {model.isDefault && <p className="mt-1 text-[10px] text-emerald-300">Default DiT model</p>}
                    {model.supportedTaskTypes.length > 0 && (
                      <p className="mt-1 text-[10px] text-slate-500">{model.supportedTaskTypes.join(' · ')}</p>
                    )}
                  </div>
                ))}
              </div>
              {status.inventory.lmModels.length > 0 && (
                <div className="space-y-1">
                  <h4 className="text-xs font-semibold text-slate-300">Language models</h4>
                  {status.inventory.lmModels.map(model => (
                    <div key={model.name} className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span>{model.name}</span>
                      <span>{model.isLoaded ? 'Loaded' : 'On disk · not loaded'}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
      <p className="text-xs text-slate-500">Connection and inventory checks are read-only. They do not initialise models, allocate GPU memory, or download weights.</p>
    </div>

    <div className="flex flex-wrap gap-2">
      {modes.map(item => (
        <button
          key={item}
          type="button"
          onClick={() => {
            setMode(item);
            pushWorkspaceActivity({ scope: 'musicstudio', title: `Selected ${item}`, source: 'Music Studio' });
          }}
          className={`rounded px-3 py-2 text-sm ${mode === item ? 'bg-red-700' : 'bg-slate-800'}`}
        >
          {item}
        </button>
      ))}
    </div>

    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <h2 className="text-lg font-semibold">{mode}</h2>
      <label className="block text-sm">Engine
        <select
          className="ml-3 rounded bg-slate-800 p-2"
          value={engine}
          onChange={event => {
            setEngine(event.target.value as typeof engine);
            pushWorkspaceActivity({ scope: 'musicstudio', title: `Selected engine: ${event.target.value}`, source: 'Music Studio' });
          }}
        >
          {engines.map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
      <p className="text-sm text-slate-400">{selectedEngineMessage}</p>
      {engine === 'ACE-Step' && !aceConnected && (
        <p className="text-sm text-amber-300">Start the existing ACE-Step API on 127.0.0.1:8001, then refresh the connection.</p>
      )}
      <label className="block text-sm">Prompt / notes
        <textarea
          className="mt-2 block w-full rounded border border-slate-700 bg-slate-950 p-3"
          value={prompt}
          onChange={event => setPrompt(event.target.value)}
          rows={4}
          placeholder="Generation controls will be connected after this read-only connection stage is verified."
        />
      </label>
    </div>

    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <h2 className="text-lg font-semibold">Track Library</h2>
      <label className="block text-sm">Import audio for this session
        <input
          type="file"
          accept="audio/*,.flac"
          multiple
          className="mt-2 block"
          onChange={event => { importTracks(event.target.files); event.target.value = ''; }}
        />
      </label>
      {tracks.map(track => (
        <div key={track.url} className="space-y-1">
          <p className="text-sm">{track.name}</p>
          <audio controls src={track.url} />
        </div>
      ))}
    </div>

    <LiveActivityLogPanel scope="musicstudio" />
  </section>;
}

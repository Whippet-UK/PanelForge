import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LiveActivityLogPanel } from '../common/LiveActivityLogPanel';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import { pushWorkspaceActivity, setWorkspaceActiveRun } from '../../utils/liveActivityLog';
import { selectMusicStudioEngine } from '../../utils/musicStudioEngineRouter';
import { InfoTooltip } from '../help/InfoTooltip';
import {
  MUSIC_STUDIO_MOOD_PRESETS,
  MUSIC_STUDIO_STYLE_PRESET_GROUPS,
  MUSIC_STUDIO_VOCAL_PRESETS,
} from '../../data/musicStudioPresets';

const modes = ['Text to Song', 'Sound Effects', 'Stem Separator', 'AI Lyrics Generator', 'Song Cover', 'Extend', 'Edit', 'Track Library'] as const;
type Mode = typeof modes[number];
type EngineModel = 'facebook/musicgen-small' | 'facebook/musicgen-medium' | 'facebook/audiogen-medium';
interface AceStepStatus {
  connected: boolean; start?: { state: 'idle' | 'starting' | 'started' | 'failed'; message: string; startedAt: string | null }; apiUrl: string; checkedAt: string; error?: string;
  health?: { status: string; version: string | null; modelsInitialized: boolean; llmInitialized: boolean; loadedModel: string | null; loadedLmModel: string | null };
  inventory?: { defaultModel: string | null; models: Array<{ name: string; isDefault: boolean; isLoaded: boolean; supportedTaskTypes: string[] }>; lmModels: Array<{ name: string; isLoaded: boolean }>; loadedLmModel: string | null; llmInitialized: boolean } | null;
  inventoryError?: string | null;
}
interface EngineInventory {
  models: Array<{ id: EngineModel; localPath: string | null; available: boolean }>;
  demucs: { checkpointPresent: boolean; checkpointPath: string };
  activeJobId: string | null;
}
interface MusicJob {
  id: string; action: 'generate' | 'separate' | 'ace-step'; canCancel?: boolean; state: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  createdAt: string; startedAt: string | null; finishedAt: string | null; stage: string; progress: number | null;
  logs: string[]; outputFiles: Array<{ name: string; url: string }>; error: string | null;
}
interface Track { name: string; url: string; path?: string; source: 'import' | 'generated' | 'stem'; }

const modelLabels: Record<EngineModel, string> = {
  'facebook/musicgen-small': 'MusicGen Small · fastest / lowest memory',
  'facebook/musicgen-medium': 'MusicGen Medium · CPU-routed on 8 GB VRAM',
  'facebook/audiogen-medium': 'AudioGen Medium · CPU-routed on 8 GB VRAM',
};

function togglePresetText(current: string, value: string): string {
  const selected = current.split(',').map(item => item.trim()).filter(Boolean);
  return selected.includes(value) ? selected.filter(item => item !== value).join(', ') : [...selected, value].join(', ');
}

function PresetTagTray({
  idKey,
  label,
  summary,
  tags,
  selectedTags,
  selectedCount,
  openByDefault,
  emptyText,
  onToggle,
}: {
  idKey: string;
  label: string;
  summary: string;
  tags: readonly string[];
  selectedTags: Set<string>;
  selectedCount: number;
  openByDefault: boolean;
  emptyText?: string;
  onToggle: (value: string) => void;
}) {
  return (
    <details
      key={idKey}
      open={openByDefault}
      className="rounded border border-slate-800 bg-slate-950/60 p-2"
    >
      <summary className="cursor-pointer text-xs font-medium text-slate-300">
        {label} · {tags.length}
        {selectedCount > 0 ? ` (${selectedCount} selected)` : ''}
      </summary>
      <p className="mt-1 text-[11px] text-slate-500">{summary}</p>
      <div className="mt-2 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto pr-1">
        {tags.length > 0 ? (
          tags.map(value => {
            const selected = selectedTags.has(value);
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => onToggle(value)}
                className={`rounded border px-2 py-1 text-[11px] ${selected ? 'border-red-500 bg-red-950/40 text-red-200' : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'}`}
              >
                {value}
              </button>
            );
          })
        ) : (
          <p className="text-[11px] text-slate-500">{emptyText || 'No matching tags.'}</p>
        )}
      </div>
    </details>
  );
}

async function readError(response: Response): Promise<string> {
  const body = await response.json().catch(() => ({}));
  return typeof body.error === 'string' ? body.error : `Request failed (HTTP ${response.status}).`;
}

export function MusicStudioWorkspace() {
  const [mode, setMode] = useState<Mode>('Text to Song');
  const [textToSongMode, setTextToSongMode] = useState<'Basic' | 'Expert'>('Basic');
  const [engine, setEngine] = useState<'Automatic' | 'ACE-Step' | 'AudioCraft'>('Automatic');
  const [model, setModel] = useState<EngineModel>('facebook/musicgen-small');
  const [prompt, setPrompt] = useState('');
  const [lyrics, setLyrics] = useState('');
  const [instrumental, setInstrumental] = useState(false);
  const [vocalLanguage, setVocalLanguage] = useState('en');
  const [lyricTheme, setLyricTheme] = useState('');
  const [writingLyrics, setWritingLyrics] = useState(false);
  const [style, setStyle] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [mood, setMood] = useState('');
  const [negative, setNegative] = useState('');
  const [duration, setDuration] = useState(20);
  const [guidance, setGuidance] = useState(3);
  const [temperature, setTemperature] = useState(1);
  const [coverStrength, setCoverStrength] = useState(0.8);
  const [editStart, setEditStart] = useState(10);
  const [editEnd, setEditEnd] = useState(20);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [selectedTrack, setSelectedTrack] = useState('');
  const [status, setStatus] = useState<AceStepStatus | null>(null);
  const [inventory, setInventory] = useState<EngineInventory | null>(null);
  const [checking, setChecking] = useState(false);
  const [startingAceStep, setStartingAceStep] = useState(false);
  const [busy, setBusy] = useState(false);
  const [job, setJob] = useState<MusicJob | null>(null);
  const [notice, setNotice] = useState('');
  const checkingRef = useRef(false);
  const lastConnectionState = useRef<boolean | null>(null);
  const lastInventorySignature = useRef<string>('');
  const jobRef = useRef<MusicJob | null>(null);

  const refreshStatus = useCallback(async (manual = false) => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    const showRun = manual || lastConnectionState.current === null;
    if (showRun) setWorkspaceActiveRun('musicstudio', {
      active: true, stepLabel: 'Checking local music engines and model inventory', startedAt: Date.now(),
      steps: [{ id: 'ace', label: 'Check ACE-Step API', status: 'active' }, { id: 'models', label: 'Inspect local AudioCraft and Demucs assets', status: 'pending' }],
    });
    try {
      const [aceResponse, engineResponse] = await Promise.all([
        fetch('/api/music-studio/status', { cache: 'no-store' }),
        fetch('/api/music-studio/engines', { cache: 'no-store' }),
      ]);
      const ace = await aceResponse.json() as AceStepStatus;
      const local = await engineResponse.json() as EngineInventory;
      setStatus(ace);
      setInventory(local);
      if (ace.connected && lastConnectionState.current !== true) {
        pushWorkspaceActivity({ scope: 'musicstudio', title: 'ACE-Step API connected', detail: `Read-only connection to ${ace.apiUrl}; no models were loaded or downloaded.`, tone: 'success', source: 'ACE-Step' });
      } else if (!ace.connected && lastConnectionState.current !== false) {
        pushWorkspaceActivity({ scope: 'musicstudio', title: 'ACE-Step API unavailable', detail: ace.error || 'Local API did not respond.', tone: 'warn', source: 'PanelForge' });
      }
      lastConnectionState.current = ace.connected;
      const inventorySignature = JSON.stringify({
        models: local.models.map(item => [item.id, item.available]),
        demucs: local.demucs.checkpointPresent,
      });
      if (manual || inventorySignature !== lastInventorySignature.current) {
        pushWorkspaceActivity({
          scope: 'musicstudio', title: 'Local engine inventory updated',
          detail: `${local.models.filter(item => item.available).length}/${local.models.length} AudioCraft models found; Demucs checkpoint ${local.demucs.checkpointPresent ? 'found' : 'not detected'}.`,
          tone: 'normal', source: 'Music Studio',
        });
      }
      lastInventorySignature.current = inventorySignature;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Music engine inspection failed.';
      setNotice(message);
    } finally {
      checkingRef.current = false; setChecking(false);
      if (showRun) setWorkspaceActiveRun('musicstudio', { active: false, stepLabel: 'Engine inspection finished', startedAt: null });
    }
  }, []);

  const startAceStep = useCallback(async () => {
    setStartingAceStep(true); setNotice('');
    try {
      const response = await fetch('/api/music-studio/ace-step/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const result = await response.json() as { message?: string; error?: string };
      if (!response.ok && response.status !== 202) throw new Error(result.error || 'ACE-Step startup failed.');
      setNotice(result.message || 'ACE-Step launch requested. Waiting for its health check…');
      for (let attempt = 0; attempt < 30; attempt += 1) {
        await new Promise(resolve => window.setTimeout(resolve, 2000));
        await refreshStatus();
        const check = await fetch('/api/music-studio/status', { cache: 'no-store' });
        const state = await check.json() as AceStepStatus;
        if (state.connected) { setNotice('ACE-Step API is ready. Model initialisation is reported separately below.'); break; }
        if (state.start?.state === 'failed') { setNotice(state.start.message || state.error || 'ACE-Step exited before becoming ready.'); break; }
        if (attempt === 29) setNotice('ACE-Step has not reported ready after 60 seconds. Check the ACE-Step console and refresh engines; no model download was attempted.');
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'ACE-Step startup failed.'); }
    finally { setStartingAceStep(false); }
  }, [refreshStatus]);

  const refreshTracks = useCallback(async () => {
    try {
      const response = await fetch('/api/music-studio/tracks', { cache: 'no-store' });
      if (!response.ok) throw new Error(await readError(response));
      const result = await response.json() as { tracks: Track[] };
      setTracks(result.tracks);
      setSelectedTrack(current => result.tracks.some(track => track.url === current) ? current : result.tracks[0]?.url || '');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not load the local track library.');
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
    void refreshTracks();
    const timer = window.setInterval(() => { void refreshStatus(); }, 20000);
    return () => { window.clearInterval(timer); setWorkspaceActiveRun('musicstudio', { active: false, stepLabel: '', startedAt: null }); };
  }, [refreshStatus, refreshTracks]);

  const addTrack = useCallback((track: Track) => {
    setTracks(previous => [track, ...previous.filter(item => item.url !== track.url)]);
    setSelectedTrack(track.url);
  }, []);

  const importTracks = useCallback(async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files)) {
      if (!/\.(wav|mp3|flac|ogg|m4a)$/i.test(file.name) && !file.type.startsWith('audio/')) continue;
      if (file.size > 18 * 1024 * 1024) { setNotice(`${file.name} exceeds the 18 MB session import limit.`); continue; }
      try {
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read audio file.'));
          reader.onerror = () => reject(new Error('Could not read audio file.'));
          reader.readAsDataURL(file);
        });
        const response = await fetch('/api/music-studio/import', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: file.name, data }),
        });
        if (!response.ok) throw new Error(await readError(response));
        const saved = await response.json() as { name: string; path: string };
        addTrack({ name: saved.name, path: saved.path, url: '/api/music-studio/tracks/file?path=' + encodeURIComponent(saved.path), source: 'import' });
        pushWorkspaceActivity({ scope: 'musicstudio', title: `Imported ${saved.name}`, detail: 'Audio copied into the local Music Studio imports folder for this project.', source: 'Track Library' });
      } catch (error) {
        setNotice(error instanceof Error ? error.message : 'Audio import failed.');
      }
    }
  }, [addTrack]);

  const pollJob = useCallback(async (id: string) => {
    let finished = false;
    while (!finished) {
      await new Promise(resolve => window.setTimeout(resolve, 1200));
      const response = await fetch(`/api/music-studio/jobs/${id}`, { cache: 'no-store' });
      if (!response.ok) throw new Error(await readError(response));
      const next = await response.json() as MusicJob;
      jobRef.current = next;
      setJob(next);
      const active = next.state === 'running' || next.state === 'queued';
      setWorkspaceActiveRun('musicstudio', {
        active, stepLabel: next.stage, startedAt: next.startedAt ? new Date(next.startedAt).getTime() : Date.now(),
        steps: [{ id: 'worker', label: next.action === 'separate' ? 'Separate vocals and instrumental' : next.action === 'ace-step' ? 'Run ACE-Step audio task' : 'Generate audio with local model', status: active ? 'active' : next.state === 'completed' ? 'done' : next.state === 'failed' ? 'error' : 'skipped', detail: next.error || undefined }],
      });
      finished = !active;
    }
    const finalJob = jobRef.current;
    if (finalJob?.state === 'completed') {
      for (const output of finalJob.outputFiles) addTrack({ name: output.name, url: output.url, source: finalJob.action === 'separate' ? 'stem' : 'generated' });
      pushWorkspaceActivity({ scope: 'musicstudio', title: 'Music job completed', detail: finalJob.outputFiles.map(file => file.name).join(', '), tone: 'success', source: 'Music Studio' });
    } else {
      pushWorkspaceActivity({ scope: 'musicstudio', title: `Music job ${finalJob?.state || 'ended'}`, detail: finalJob?.error || finalJob?.stage || 'No output was produced.', tone: finalJob?.state === 'cancelled' ? 'warn' : 'error', source: 'Music Studio' });
    }
    await refreshTracks();
    await refreshStatus();
  }, [addTrack, refreshStatus, refreshTracks]);

  const hasSelectedLibraryTrack = useMemo(
    () => tracks.some(item => item.url === selectedTrack && Boolean(item.path)),
    [selectedTrack, tracks],
  );
  const selectedStyleTags = useMemo(
    () => new Set(style.split(',').map(item => item.trim()).filter(Boolean)),
    [style],
  );
  const selectedMoodTags = useMemo(
    () => new Set(mood.split(',').map(item => item.trim()).filter(Boolean)),
    [mood],
  );
  const normalizedTagFilter = tagFilter.trim().toLowerCase();
  const filteredVocalPresets = useMemo(
    () =>
      normalizedTagFilter
        ? MUSIC_STUDIO_VOCAL_PRESETS.filter(value => value.toLowerCase().includes(normalizedTagFilter))
        : MUSIC_STUDIO_VOCAL_PRESETS,
    [normalizedTagFilter],
  );
  const filteredMoodPresets = useMemo(
    () =>
      normalizedTagFilter
        ? MUSIC_STUDIO_MOOD_PRESETS.filter(value => value.toLowerCase().includes(normalizedTagFilter))
        : MUSIC_STUDIO_MOOD_PRESETS,
    [normalizedTagFilter],
  );
  const filteredStyleGroups = useMemo(
    () =>
      MUSIC_STUDIO_STYLE_PRESET_GROUPS.map(group => ({
        ...group,
        filteredTags: normalizedTagFilter
          ? group.tags.filter(
              value =>
                value.toLowerCase().includes(normalizedTagFilter) ||
                group.label.toLowerCase().includes(normalizedTagFilter),
            )
          : group.tags,
        selectedCount: group.tags.reduce(
          (count, value) => count + (selectedStyleTags.has(value) ? 1 : 0),
          0,
        ),
      })).filter(group => !normalizedTagFilter || group.filteredTags.length > 0),
    [normalizedTagFilter, selectedStyleTags],
  );
  const filteredLyricStyleGroups = useMemo(
    () => filteredStyleGroups.filter(group => group.id !== 'moods'),
    [filteredStyleGroups],
  );
  const selectedVocalCount = useMemo(
    () =>
      MUSIC_STUDIO_VOCAL_PRESETS.reduce(
        (count, value) => count + (selectedStyleTags.has(value) ? 1 : 0),
        0,
      ),
    [selectedStyleTags],
  );
  const selectedMoodCount = useMemo(
    () =>
      MUSIC_STUDIO_MOOD_PRESETS.reduce(
        (count, value) => count + (selectedMoodTags.has(value) ? 1 : 0),
        0,
      ),
    [selectedMoodTags],
  );
  const availableAudioCraftModels = useMemo(
    () => (inventory?.models ?? []).filter(item => item.available).map(item => item.id),
    [inventory],
  );
  const routeDecision = useMemo(
    () =>
      selectMusicStudioEngine({
        mode,
        selectedEngine: engine,
        preferredMusicGenModel: model === 'facebook/musicgen-medium' ? 'facebook/musicgen-medium' : 'facebook/musicgen-small',
        prompt,
        style,
        mood,
        lyrics,
        instrumental,
        duration,
        editStart,
        editEnd,
        aceStepConnected: Boolean(status?.connected),
        availableAudioCraftModels,
        demucsAvailable: Boolean(inventory?.demucs.checkpointPresent),
        hasSourceTrack: hasSelectedLibraryTrack,
      }),
    [availableAudioCraftModels, duration, editEnd, editStart, engine, hasSelectedLibraryTrack, instrumental, inventory?.demucs.checkpointPresent, lyrics, mode, model, mood, prompt, status?.connected, style],
  );

  const startGeneration = useCallback(async () => {
    setNotice('');
    if (!routeDecision.canRun) {
      setNotice(routeDecision.warning || routeDecision.reason);
      return;
    }
    if (routeDecision.action === 'separate') {
      const track = tracks.find(item => item.url === selectedTrack && item.path);
      if (!track?.path) { setNotice('Select a track from the persistent local library.'); return; }
      setBusy(true);
      try {
        const response = await fetch('/api/music-studio/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'separate', inputPath: track.path }) });
        if (!response.ok) throw new Error(await readError(response));
        const created = await response.json() as MusicJob;
        setJob(created); jobRef.current = created;
        pushWorkspaceActivity({ scope: 'musicstudio', title: 'Demucs stem separation started', detail: track.name, source: 'Demucs' });
        await pollJob(created.id);
      } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not start stem separation.'); }
      finally { setBusy(false); }
      return;
    }
    if (routeDecision.action === 'ace-step' && routeDecision.operation && routeDecision.operation !== 'text2music') {
      const source = tracks.find(item => item.url === selectedTrack && item.path);
      if (!source?.path) { setNotice('Import and select a source track in the Track Library first.'); return; }
      setBusy(true);
      try {
        const response = await fetch('/api/music-studio/jobs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'ace-step',
            operation: routeDecision.operation,
            sourcePath: source.path,
            prompt,
            style,
            mood,
            negative,
            duration,
            vocalLanguage,
            coverStrength,
            editStart,
            editEnd,
          }),
        });
        if (!response.ok) throw new Error(await readError(response));
        const created = await response.json() as MusicJob;
        setJob(created); jobRef.current = created;
        pushWorkspaceActivity({ scope: 'musicstudio', title: 'ACE-Step ' + mode.toLowerCase() + ' started', detail: 'Source: ' + source.name + (mode === 'Edit' ? ' · replace ' + editStart + 's–' + editEnd + 's' : ''), source: 'ACE-Step' });
        await pollJob(created.id);
      } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not start ' + mode.toLowerCase() + '.'); }
      finally { setBusy(false); }
      return;
    }

    const useAceStep = routeDecision.action === 'ace-step';
    const promptText = prompt.trim() || (useAceStep ? lyricTheme.trim() || style.trim() || 'Original song' : '');
    const chosenModel = routeDecision.modelId || model;
    setBusy(true);
    try {
      const requestBody = useAceStep
        ? { action: 'ace-step', operation: 'text2music', prompt: promptText, lyrics, style, mood, negative, duration, vocalLanguage }
        : { action: 'generate', model: chosenModel, prompt: promptText, style, mood, negative, duration, guidance, temperature };
      const response = await fetch('/api/music-studio/jobs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(requestBody),
      });
      if (!response.ok) throw new Error(await readError(response));
      const created = await response.json() as MusicJob;
      setJob(created); jobRef.current = created;
      pushWorkspaceActivity({
        scope: 'musicstudio',
        title: `${routeDecision.engineLabel} job started`,
        detail: `${duration}s · ${routeDecision.reason}`,
        source: useAceStep ? 'ACE-Step' : 'Music Studio',
      });
      await pollJob(created.id);
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not start audio generation.'); }
    finally { setBusy(false); }
  }, [coverStrength, duration, editEnd, editStart, guidance, lyrics, lyricTheme, mode, model, mood, negative, pollJob, prompt, routeDecision, selectedTrack, style, temperature, tracks, vocalLanguage]);

  const cancelJob = async () => {
    if (!job || job.state !== 'running' || job.canCancel === false) return;
    const response = await fetch(`/api/music-studio/jobs/${job.id}/cancel`, { method: 'POST' });
    if (!response.ok) { setNotice(await readError(response)); return; }
    const cancelled = await response.json() as MusicJob;
    setJob(cancelled); jobRef.current = cancelled;
    setWorkspaceActiveRun('musicstudio', { active: false, stepLabel: 'Cancelled by user', startedAt: null });
    pushWorkspaceActivity({ scope: 'musicstudio', title: 'Music job cancelled', detail: job.id, tone: 'warn', source: 'Music Studio' });
    setBusy(false);
  };


  const generateLyrics = useCallback(async () => {
    setNotice('');
    if (!lyricTheme.trim()) { setNotice('Enter a theme or story for the lyrics.'); return; }
    setWritingLyrics(true);
    try {
      const response = await fetch('/api/music-studio/lyrics', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: lyricTheme, style, mood, language: vocalLanguage }),
      });
      if (!response.ok) throw new Error(await readError(response));
      const result = await response.json() as { ok: boolean; lyrics: string; model: string; language: string };
      if (!result.ok || !result.lyrics?.trim()) throw new Error('The local Jinky model returned no usable lyrics.');
      setLyrics(result.lyrics);
      pushWorkspaceActivity({
        scope: 'musicstudio', title: 'Original lyrics generated with local Jinky',
        detail: `Model: ${result.model} · Language: ${result.language}`, tone: 'success', source: 'Jinky',
      });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Local lyric generation failed.');
      pushWorkspaceActivity({ scope: 'musicstudio', title: 'Local lyric generation failed', detail: error instanceof Error ? error.message : 'Unknown error', tone: 'error', source: 'Jinky' });
    } finally { setWritingLyrics(false); }
  }, [lyricTheme, mood, style, vocalLanguage]);

  const modeInfo: Record<Mode, string> = {
    'Text to Song': 'Use the editable style prompt with searchable multi-select tag trays (voice delivery, genres, moods, BPM, pacing, instruments, drums/bass, groove, mix aesthetic, era, structure, atmosphere and use case), then insert lyric sections quickly. Instrumental routes to MusicGen; supplied lyrics route to the connected ACE-Step singing API.',
    'Sound Effects': 'Generate sound effects and ambience with AudioGen Medium using the CPU profile on the 8 GB GPU system.',
    'Stem Separator': 'Split an imported track into vocals and instrumental stems using an already-cached Demucs checkpoint.',
    'AI Lyrics Generator': 'Generate original lyrics with your configured local Jinky model, edit them, then send them to Text to Song for ACE-Step singing.',
    'Song Cover': 'Use ACE-Step cover mode to create a new arrangement from an imported source track. Adjust cover strength to control source influence.',
    Extend: 'Use ACE-Step complete mode to continue an imported track. The selected source audio is sent as reference audio.',
    Edit: 'Use ACE-Step repaint mode to regenerate only a selected time range of an imported track while retaining the surrounding audio.',
    'Track Library': 'Import, audition and select local audio files. Imported tracks, generated WAVs and stems are loaded from persistent project storage and can be reused as source audio.',
  };
  const wantsAceStep = routeDecision.action === 'ace-step';
  const canRun = !busy && routeDecision.canRun;

  return <section className="h-full overflow-auto p-6 space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><div className="flex items-center gap-2"><h1 className="text-2xl font-bold">Music Studio</h1><InfoTooltip label="Music Studio" description="Routes song generation, sound effects, covers, edits, and stem separation across your local ACE-Step 1.5, AudioCraft, and Demucs installs. Missing models are reported without automatic downloads." /></div><p className="text-sm text-slate-400">Phase 20 · Local music generation, source-audio editing, sound effects and stem separation · At wide widths, creation stays beside the track library; on smaller screens the workspace stacks naturally.</p></div>
      <div className="flex gap-2"><button type="button" onClick={() => void startAceStep()} disabled={startingAceStep || status?.connected} className="rounded border border-emerald-700 bg-emerald-900/50 px-3 py-2 text-sm hover:bg-emerald-800 disabled:opacity-60">{status?.connected ? 'ACE-Step ready' : startingAceStep ? 'Starting ACE-Step…' : 'Start ACE-Step'}</button><button type="button" onClick={() => void refreshStatus(true)} disabled={checking} className="rounded border border-slate-700 bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700 disabled:opacity-60">{checking ? 'Scanning…' : 'Refresh engines'}</button></div>
    </div>

    <div className="grid gap-3 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-2">
        <div className="flex justify-between gap-2"><div className="flex items-center gap-1.5"><h2 className="font-semibold">ACE-Step 1.5 · Local audio engine</h2><InfoTooltip label="ACE-Step 1.5 Engine" description="Connects to an already-running local ACE-Step HTTP server for singing, covers, continuations, and region repainting. PanelForge never downloads weights or auto-starts it." /></div><span className={status?.connected ? 'text-emerald-300' : 'text-amber-300'}>{status?.connected ? 'API connected' : 'Offline'}</span></div>
        <p className="text-xs text-slate-400">{status?.apiUrl || 'http://127.0.0.1:8101'} · {status?.health?.version || 'Version unavailable'}</p>
        <p className="text-sm text-slate-300">ACE-Step uses the local asynchronous release_task/query_result API for singing, covers, continuation and region repaint. Source-audio modes use tracks from the persistent library. The current API does not expose task cancellation.</p>
        {status?.error && <p className="text-xs text-amber-300">{status.error}</p>}{status?.health && <p className="text-xs text-slate-400">API reachable · DiT models {status.health.modelsInitialized ? 'initialised' : 'not initialised'} · language model {status.health.llmInitialized ? 'initialised' : 'not initialised'}</p>}
        {status?.inventory && <p className="text-xs text-slate-400">{status.inventory.models.length} DiT models · {status.inventory.lmModels.length} language models · loaded: {status.health?.loadedModel || 'none reported'}</p>}
      </div>
      <div className="rounded-xl border border-slate-700 bg-slate-900/50 p-4 space-y-2">
        <div className="flex items-center gap-1.5"><h2 className="font-semibold">AudioCraft & Demucs · Offline inventory</h2><InfoTooltip label="Offline Audio Inventory" description="Read-only check for locally cached MusicGen, AudioGen, and Demucs model weights. Missing packages or weights are reported clearly and never downloaded." /></div>
        <div className="space-y-1">{inventory?.models.map(item => <div key={item.id} className="flex justify-between gap-3 text-xs"><span>{modelLabels[item.id]}</span><span className={item.available ? 'text-emerald-300' : 'text-amber-300'}>{item.available ? 'Local weights found' : 'Not found'}</span></div>)}</div>
        <p className="text-xs text-slate-400">Demucs checkpoint: {inventory?.demucs.checkpointPresent ? 'Detected' : 'Not detected'} · heavy jobs are run sequentially.</p>
        <p className="text-xs text-slate-500">Offline mode is enforced. Missing packages or weights are reported; nothing is downloaded automatically.</p>
      </div>
    </div>

    <div className="flex flex-wrap gap-2">{modes.map(item => <button key={item} type="button" onClick={() => { setMode(item); pushWorkspaceActivity({ scope: 'musicstudio', title: `Selected ${item}`, source: 'Music Studio' }); }} className={`rounded px-3 py-2 text-sm ${mode === item ? 'bg-red-700' : 'bg-slate-800 hover:bg-slate-700'}`}>{item}</button>)}</div>

    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)]">
      <div className="min-w-0">
    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <div><h2 className="text-lg font-semibold">{mode}</h2><p className="mt-1 text-sm text-slate-400">{modeInfo[mode]}</p></div>
      {(mode === 'Text to Song' || mode === 'Sound Effects') && <>
        {mode === 'Text to Song' && <div className="flex items-center gap-2"><span className="text-sm text-slate-400">Workspace</span><button type="button" aria-pressed={textToSongMode === 'Basic'} onClick={() => { setTextToSongMode('Basic'); setEngine('Automatic'); }} className={`rounded px-3 py-1.5 text-sm ${textToSongMode === 'Basic' ? 'bg-red-700' : 'bg-slate-800'}`}>Basic</button><button type="button" aria-pressed={textToSongMode === 'Expert'} onClick={() => setTextToSongMode('Expert')} className={`rounded px-3 py-1.5 text-sm ${textToSongMode === 'Expert' ? 'bg-red-700' : 'bg-slate-800'}`}>Expert</button></div>}
        {mode === 'Sound Effects' ? <p className="text-sm">Engine: AudioGen Medium (CPU-routed on the 8 GB profile)</p> : textToSongMode === 'Expert' && <label className="block text-sm">Engine
          <select className="mt-1 block rounded bg-slate-800 p-2" value={engine} onChange={event => setEngine(event.target.value as typeof engine)}>
            <option value="Automatic">Automatic · lyrics/vocals → ACE-Step; SFX → AudioGen; music → MusicGen</option>
            <option value="ACE-Step">ACE-Step 1.5 · singing</option>
            <option value="AudioCraft">AudioCraft · instrumental MusicGen</option>
          </select>
        </label>}
        {mode === 'Text to Song' && textToSongMode === 'Expert' && engine !== 'ACE-Step' && !lyrics.trim() && <label className="block text-sm">MusicGen model<select className="mt-1 block rounded bg-slate-800 p-2" value={model} onChange={event => setModel(event.target.value as EngineModel)}>{(['facebook/musicgen-small', 'facebook/musicgen-medium'] as EngineModel[]).map(id => <option key={id} value={id}>{modelLabels[id]}{inventory?.models.find(item => item.id === id)?.available ? ' · available' : ' · missing'}</option>)}</select></label>}
        {mode === 'Sound Effects' && <p className="text-sm text-slate-300">AudioGen Medium · CPU profile on 8 GB VRAM · {inventory?.models.find(item => item.id === 'facebook/audiogen-medium')?.available ? 'weights detected' : 'weights missing'}</p>}
        <label className="block text-sm">Prompt<textarea className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-3" rows={3} value={prompt} onChange={event => setPrompt(event.target.value)} placeholder={mode === 'Sound Effects' ? 'e.g. distant thunder rolling across a mountain valley' : 'Describe the song, genre, arrangement and sound…'} /></label>
        {mode === 'Text to Song' && lyrics.trim() && engine === 'AudioCraft' && <p className="text-sm text-amber-300">MusicGen is instrumental-only. Switch Engine to Automatic or ACE-Step to sing these lyrics.</p>}
        {mode === 'Text to Song' && lyrics.trim() && engine === 'Automatic' && !status?.connected && <p className="text-sm text-amber-300">Lyrics detected. Automatic routing requires the local ACE-Step API to be connected.</p>}
        {mode === 'Text to Song' && textToSongMode === 'Expert' && engine === 'ACE-Step' && !lyrics.trim() && <p className="text-sm text-amber-300">Add lyrics to enable ACE-Step singing, or choose Automatic for an instrumental.</p>}
        {mode === 'Text to Song' && <div className="space-y-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={instrumental} onChange={event => { setInstrumental(event.target.checked); if (event.target.checked) { setLyrics(''); setEngine('Automatic'); } }} /> Instrumental only · bypass vocals and route to MusicGen</label>
          {!instrumental && <div className="space-y-2">
            <div className="space-y-2">
              <label className="block text-sm">Lyrics (optional · lyrics route to ACE-Step singing)<textarea className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-3" rows={6} value={lyrics} onChange={event => setLyrics(event.target.value)} placeholder="[Verse 1]\nWrite your lyrics here…\n\n[Chorus]\nYour chorus…" /></label>
              <div className="flex flex-wrap items-center gap-1.5" aria-label="Insert lyric section">
                <span className="mr-1 text-[11px] text-slate-500">Quick insert:</span>
                {['Verse 1', 'Chorus', 'Verse 2', 'Bridge', 'Drop', 'Outro'].map(section => <button key={section} type="button" className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:border-red-500/60" onClick={() => setLyrics(current => (current.trimEnd() ? current.trimEnd() + '\n\n' : '') + '[' + section + ']\n')}>{section}</button>)}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <details
                  key={`voice-${Boolean(normalizedTagFilter)}`}
                  open={Boolean(normalizedTagFilter && filteredVocalPresets.length > 0)}
                  className="rounded border border-slate-800 bg-slate-950/60 p-2"
                >
                  <summary className="cursor-pointer text-xs font-medium text-slate-300">
                    Voice / delivery tags · {filteredVocalPresets.length}
                    {selectedVocalCount > 0 ? ` (${selectedVocalCount} selected)` : ''}
                  </summary>
                  <p className="mt-1 text-[11px] text-slate-500">Multi-select vocal styles appended to the editable style prompt.</p>
                  <div className="mt-2 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {filteredVocalPresets.length > 0 ? (
                      filteredVocalPresets.map(value => {
                        const selected = selectedStyleTags.has(value);
                        return (
                          <button
                            key={value}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => setStyle(current => togglePresetText(current, value))}
                            className={`rounded border px-2 py-1 text-[11px] ${selected ? 'border-red-500 bg-red-950/40 text-red-200' : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'}`}
                          >
                            {value}
                          </button>
                        );
                      })
                    ) : (
                      <p className="text-[11px] text-slate-500">No matching voice tags.</p>
                    )}
                  </div>
                </details>
                <label className="block text-sm">Vocal language<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={vocalLanguage} onChange={event => setVocalLanguage(event.target.value)}><option value="en">English</option><option value="zh">Chinese</option><option value="ja">Japanese</option><option value="ko">Korean</option><option value="es">Spanish</option><option value="fr">French</option><option value="de">German</option><option value="it">Italian</option><option value="pt">Portuguese</option><option value="ru">Russian</option></select></label>
              </div>
            </div>
          </div>}
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <label className="block flex-1 text-sm">
                Style prompt · genre, mood, voice, instruments, mix and era tags
                <input
                  className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-2"
                  value={style}
                  onChange={event => setStyle(event.target.value)}
                  placeholder="Pop, Dreamy, Female Soul Lead, Warm Analog, Mid-Tempo Groove…"
                />
              </label>
              {style.trim() && (
                <button
                  type="button"
                  onClick={() => setStyle('')}
                  className="rounded border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 hover:border-red-500/60 hover:text-red-200"
                >
                  Clear style
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={tagFilter}
                onChange={event => setTagFilter(event.target.value)}
                placeholder="Filter tags across all categories…"
                aria-label="Filter Music Studio style and voice tags"
                className="w-full rounded border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 sm:max-w-xs"
              />
              {normalizedTagFilter && (
                <button
                  type="button"
                  onClick={() => setTagFilter('')}
                  className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-slate-500"
                >
                  Reset filter
                </button>
              )}
              <span className="text-[11px] text-slate-500">
                {selectedStyleTags.size} tag{selectedStyleTags.size === 1 ? '' : 's'} in style prompt
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {filteredStyleGroups.map(group => (
                <details
                  key={`${group.id}-${Boolean(normalizedTagFilter)}`}
                  open={Boolean(normalizedTagFilter)}
                  className="rounded border border-slate-800 bg-slate-950/60 p-2"
                >
                  <summary className="cursor-pointer text-xs font-medium text-slate-300">
                    {group.label} · {group.filteredTags.length}
                    {group.selectedCount > 0 ? ` (${group.selectedCount} selected)` : ''}
                  </summary>
                  <p className="mt-1 text-[11px] text-slate-500">{group.summary}</p>
                  <div className="mt-2 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {group.filteredTags.map(value => {
                      const selected = selectedStyleTags.has(value);
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setStyle(current => togglePresetText(current, value))}
                          className={`rounded border px-2 py-1 text-[11px] ${selected ? 'border-red-500 bg-red-950/40 text-red-200' : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'}`}
                        >
                          {value}
                        </button>
                      );
                    })}
                  </div>
                </details>
              ))}
              {normalizedTagFilter && filteredStyleGroups.length === 0 && (
                <p className="text-xs text-slate-500 sm:col-span-2">No style tags match &ldquo;{tagFilter}&rdquo;.</p>
              )}
              {textToSongMode === 'Expert' && (
                <label className="block text-sm sm:col-span-2">
                  Avoid / negative style
                  <input
                    className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-2"
                    value={negative}
                    onChange={event => setNegative(event.target.value)}
                    placeholder="e.g. distortion, crowd noise"
                  />
                </label>
              )}
            </div>
          </div>
        </div>}
        <div className={`grid gap-3 ${textToSongMode === 'Expert' ? 'sm:grid-cols-3' : 'sm:grid-cols-1'}`}><label className="text-sm">Duration · {duration}s<input type="range" min="5" max="60" step="5" value={duration} onChange={event => setDuration(Number(event.target.value))} className="mt-2 block w-full" /></label>{textToSongMode === 'Expert' && <><label className="text-sm">Guidance · {guidance.toFixed(1)}<input type="range" min="1" max="10" step="0.5" value={guidance} onChange={event => setGuidance(Number(event.target.value))} className="mt-2 block w-full" /></label><label className="text-sm">Temperature · {temperature.toFixed(1)}<input type="range" min="0.1" max="2" step="0.1" value={temperature} onChange={event => setTemperature(Number(event.target.value))} className="mt-2 block w-full" /></label></>}</div>
      </>}
      {mode === 'Stem Separator' && <label className="block text-sm">Source track<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={selectedTrack} onChange={event => setSelectedTrack(event.target.value)}><option value="">Select an imported track…</option>{tracks.filter(item => item.path).map(item => <option key={item.url} value={item.url}>{item.name}</option>)}</select></label>}
      {mode === 'Track Library' && <p className="text-sm text-slate-400">Import WAV, MP3, FLAC, OGG or M4A audio (maximum 18 MB per file). Imported and generated audio and stems are listed from persistent local project storage and remain available after reopening Music Studio.</p>}
      {mode === 'AI Lyrics Generator' && <div className="space-y-3">
        <p className="text-sm text-slate-400">Writes original lyrics using the currently configured local Jinky model. Jinky must already be running and Ready; no external API or cloud model is used.</p>
        <label className="block text-sm">Theme / story<input className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-2" value={lyricTheme} onChange={event => setLyricTheme(event.target.value)} placeholder="e.g. a lonely astronaut sending a final message home" /></label>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-end gap-2">
            <label className="block flex-1 text-sm">Style / genre<input className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-2" value={style} onChange={event => setStyle(event.target.value)} placeholder="Synthwave, Rock, Folk…" /></label>
            {style.trim() && (
              <button
                type="button"
                onClick={() => setStyle('')}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-300 hover:border-red-500/60 hover:text-red-200"
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex items-end gap-2">
            <label className="block flex-1 text-sm">Mood<input className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-2" value={mood} onChange={event => setMood(event.target.value)} placeholder="Hopeful, Melancholic…" /></label>
            {mood.trim() && (
              <button
                type="button"
                onClick={() => setMood('')}
                className="rounded border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-300 hover:border-red-500/60 hover:text-red-200"
              >
                Clear
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={tagFilter}
            onChange={event => setTagFilter(event.target.value)}
            placeholder="Filter tags across all categories…"
            aria-label="Filter AI Lyrics Generator style, voice and mood tags"
            className="w-full rounded border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 sm:max-w-xs"
          />
          {normalizedTagFilter && (
            <button
              type="button"
              onClick={() => setTagFilter('')}
              className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-slate-500"
            >
              Reset filter
            </button>
          )}
          <span className="text-[11px] text-slate-500">
            {selectedStyleTags.size} style · {selectedMoodTags.size} mood tag{selectedMoodTags.size === 1 ? '' : 's'}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <PresetTagTray
            idKey={`lyrics-mood-${Boolean(normalizedTagFilter)}`}
            label="Mood presets"
            summary="Multi-select emotional tone tags added to the Mood field"
            tags={filteredMoodPresets}
            selectedTags={selectedMoodTags}
            selectedCount={selectedMoodCount}
            openByDefault={Boolean(normalizedTagFilter && filteredMoodPresets.length > 0)}
            emptyText="No matching mood tags."
            onToggle={value => setMood(current => togglePresetText(current, value))}
          />
          <PresetTagTray
            idKey={`lyrics-voice-${Boolean(normalizedTagFilter)}`}
            label="Voice / delivery tags"
            summary="Multi-select vocal delivery tags added to Style / genre"
            tags={filteredVocalPresets}
            selectedTags={selectedStyleTags}
            selectedCount={selectedVocalCount}
            openByDefault={Boolean(normalizedTagFilter && filteredVocalPresets.length > 0)}
            emptyText="No matching voice tags."
            onToggle={value => setStyle(current => togglePresetText(current, value))}
          />
          {filteredLyricStyleGroups.map(group => (
            <PresetTagTray
              key={`${group.id}-${Boolean(normalizedTagFilter)}`}
              idKey={`lyrics-${group.id}-${Boolean(normalizedTagFilter)}`}
              label={group.label}
              summary={group.summary}
              tags={group.filteredTags}
              selectedTags={selectedStyleTags}
              selectedCount={group.selectedCount}
              openByDefault={Boolean(normalizedTagFilter)}
              onToggle={value => setStyle(current => togglePresetText(current, value))}
            />
          ))}
          {normalizedTagFilter &&
            filteredMoodPresets.length === 0 &&
            filteredVocalPresets.length === 0 &&
            filteredLyricStyleGroups.length === 0 && (
              <p className="text-xs text-slate-500 sm:col-span-2">No tags match &ldquo;{tagFilter}&rdquo;.</p>
            )}
        </div>
        <label className="block text-sm">Language<select className="mt-1 block rounded bg-slate-800 p-2" value={vocalLanguage} onChange={event => setVocalLanguage(event.target.value)}><option value="en">English</option><option value="zh">Chinese</option><option value="ja">Japanese</option><option value="ko">Korean</option><option value="es">Spanish</option><option value="fr">French</option><option value="de">German</option><option value="it">Italian</option><option value="pt">Portuguese</option><option value="ru">Russian</option></select></label>
        <button type="button" onClick={() => void generateLyrics()} disabled={writingLyrics || !lyricTheme.trim()} className="rounded bg-slate-700 px-4 py-2 text-sm font-semibold hover:bg-slate-600 disabled:opacity-50">{writingLyrics ? 'Writing lyrics with Jinky…' : 'Generate Lyrics'}</button>
        {lyrics && <div className="space-y-2"><label className="block text-sm">Generated lyrics (editable)<textarea className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-3" rows={12} value={lyrics} onChange={event => setLyrics(event.target.value)} /></label><button type="button" onClick={() => { if (!prompt.trim()) setPrompt(lyricTheme); setMode('Text to Song'); setEngine('Automatic'); pushWorkspaceActivity({ scope: 'musicstudio', title: 'Lyrics sent to Text to Song', source: 'Music Studio' }); }} className="rounded bg-red-700 px-4 py-2 text-sm font-semibold">Use Lyrics in Text to Song</button></div>}
      </div>}
      {(mode === 'Song Cover' || mode === 'Extend' || mode === 'Edit') && <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/50 p-3">
        <p className="text-sm text-slate-300">ACE-Step 1.5 source-audio task. Import a track into the Track Library, then select it here. The source file is passed to the local ACE-Step API; no external path or cloud service is used.</p>
        <label className="block text-sm">Source track<select className="mt-1 block w-full rounded bg-slate-800 p-2" value={selectedTrack} onChange={event => setSelectedTrack(event.target.value)}><option value="">Select an imported track…</option>{tracks.filter(item => item.path).map(item => <option key={item.url} value={item.url}>{item.name}</option>)}</select></label>
        {mode === 'Song Cover' && <label className="block text-sm">Cover strength · {coverStrength.toFixed(2)}<input type="range" min="0" max="1" step="0.05" value={coverStrength} onChange={event => setCoverStrength(Number(event.target.value))} className="mt-2 block w-full" /><span className="text-xs text-slate-500">Lower values allow more stylistic freedom; higher values retain more source influence.</span></label>}
        {mode === 'Extend' && <label className="block text-sm">Continuation duration · {duration}s<input type="range" min="10" max="60" step="5" value={duration} onChange={event => setDuration(Number(event.target.value))} className="mt-2 block w-full" /></label>}
        {mode === 'Edit' && <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Replace from (seconds)<input type="number" min="0" step="0.5" value={editStart} onChange={event => setEditStart(Number(event.target.value))} className="mt-1 block w-full rounded bg-slate-950 p-2" /></label><label className="block text-sm">Replace until (seconds)<input type="number" min="0" step="0.5" value={editEnd} onChange={event => setEditEnd(Number(event.target.value))} className="mt-1 block w-full rounded bg-slate-950 p-2" /></label></div>}
        <label className="block text-sm">Musical direction / instruction<textarea className="mt-1 block w-full rounded border border-slate-700 bg-slate-950 p-3" rows={3} value={prompt} onChange={event => setPrompt(event.target.value)} placeholder="Describe the desired style, arrangement or replacement section…" /></label>
        {!status?.connected && <p className="text-xs text-amber-300">ACE-Step API is offline. Start the local API and refresh engines before running this task.</p>}
      </div>}
      {(mode === 'Text to Song' || mode === 'Sound Effects' || mode === 'Stem Separator' || mode === 'Song Cover' || mode === 'Extend' || mode === 'Edit') && (
        <div className="space-y-2 rounded-lg border border-slate-700/80 bg-slate-950/60 p-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-200">Selected engine: {routeDecision.engineLabel}</span>
              <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${routeDecision.explicitOverride ? 'bg-violet-950/60 text-violet-200 border border-violet-700/60' : 'bg-sky-950/60 text-sky-200 border border-sky-700/60'}`}>
                {routeDecision.explicitOverride ? 'Manual override' : 'Auto-selected'}
              </span>
            </div>
            <span className={routeDecision.canRun ? 'text-emerald-300' : 'text-amber-300'}>
              {routeDecision.canRun ? 'Ready' : 'Needs action'}
            </span>
          </div>
          <p className="text-slate-300">{routeDecision.reason}</p>
          {routeDecision.warning && <p className="text-amber-300">{routeDecision.warning}</p>}
          {routeDecision.suggestedMode && routeDecision.suggestedMode !== mode && (
            <button
              type="button"
              onClick={() => setMode(routeDecision.suggestedMode!)}
              className="rounded border border-sky-700/70 bg-sky-950/40 px-2.5 py-1 text-[11px] text-sky-200 hover:bg-sky-900/50 cursor-pointer"
            >
              Switch to {routeDecision.suggestedMode}
            </button>
          )}
        </div>
      )}
      {(mode === 'Text to Song' || mode === 'Sound Effects' || mode === 'Stem Separator' || mode === 'Song Cover' || mode === 'Extend' || mode === 'Edit') && (
        <ModelLicenseNotice models={[{
          name: routeDecision.modelId
            ? routeDecision.modelId
            : mode === 'Stem Separator'
              ? inventory?.demucs.checkpointPath || 'Demucs checkpoint (exact file not reported)'
              : status?.health?.loadedModel || status?.inventory?.defaultModel || 'ACE-Step model (exact checkpoint not reported)',
          role: routeDecision.modelId?.includes('audiogen')
            ? 'AudioGen model'
            : mode === 'Stem Separator'
              ? 'Demucs checkpoint'
              : routeDecision.modelId?.includes('musicgen')
                ? 'MusicGen model'
                : 'ACE-Step model / weights',
        }]} compact />
      )}
      {notice && <p role="alert" className="rounded border border-amber-800 bg-amber-950/40 p-3 text-sm text-amber-200">{notice}</p>}
      {(mode === 'Text to Song' || mode === 'Sound Effects' || mode === 'Stem Separator' || mode === 'Song Cover' || mode === 'Extend' || mode === 'Edit') && <button type="button" onClick={() => void startGeneration()} disabled={!canRun} className="rounded bg-red-700 px-4 py-2 text-sm font-semibold hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-40">{busy ? 'Processing…' : mode === 'Stem Separator' ? 'Separate Stems' : routeDecision.modelId === 'facebook/audiogen-medium' ? 'Generate Sound Effect' : mode === 'Song Cover' ? 'Create Song Cover' : mode === 'Extend' ? 'Extend Track' : mode === 'Edit' ? 'Regenerate Selected Region' : wantsAceStep ? 'Generate Singing Track' : 'Generate Instrumental'}</button>}
    </div>
      </div>
      <aside className="min-w-0 space-y-4">


    {job && <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Current Job</h2><p className="text-xs text-slate-400">{job.id}</p></div><span className="text-sm">{job.state.toUpperCase()}</span></div>
      <p className="text-sm text-slate-300">{job.stage}</p>
      {job.progress !== null && <div className="h-2 overflow-hidden rounded bg-slate-800"><div className="h-full bg-red-600" style={{ width: `${job.progress}%` }} /></div>}
      {job.state === 'running' && job.canCancel !== false && <button type="button" onClick={() => void cancelJob()} className="rounded border border-red-800 px-3 py-1.5 text-sm text-red-300">Cancel job</button>}
      {job.state === 'running' && job.canCancel === false && <p className="text-xs text-amber-300">ACE-Step task cancellation is not exposed by the local API; the task will finish or time out.</p>}
      {job.error && <p className="text-sm text-red-300">{job.error}</p>}
      <div className="max-h-40 overflow-auto rounded bg-black/30 p-2 font-mono text-xs text-slate-400">{job.logs.length ? job.logs.map((line, index) => <p key={index}>{line}</p>) : <p>Waiting for worker output…</p>}</div>
    </div>}


    <div className="rounded-xl border border-slate-700 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2"><div className="flex items-center gap-1.5"><h2 className="text-lg font-semibold">Track Library</h2><InfoTooltip label="Track Library" description="Stores imported and generated audio in PanelForge storage and registers exact-version assets for reuse in AudioDeck, StreamInject, and the Asset Library." /></div><label className="cursor-pointer rounded bg-slate-800 px-3 py-2 text-sm hover:bg-slate-700">Import audio<input type="file" accept="audio/*,.flac" multiple className="hidden" onChange={event => { void importTracks(event.target.files); event.target.value = ''; }} /></label></div>
      {tracks.length === 0 && <p className="text-sm text-slate-500">No audio imported or generated in the local Music Studio library yet.</p>}
      {tracks.map(track => <div key={track.url} className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 p-3"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{track.name}</p><p className="text-xs text-slate-500">{track.source}</p><audio controls preload="metadata" src={track.url} className="mt-2 w-full" /></div><button type="button" onClick={() => setSelectedTrack(track.url)} className={`rounded px-3 py-1.5 text-xs ${selectedTrack === track.url ? 'bg-red-700' : 'bg-slate-800'}`}>{selectedTrack === track.url ? 'Selected' : 'Select'}</button><a href={track.url} download={track.name} className="text-xs text-sky-300 underline">Save</a><button type="button" title="Open this registered audio asset in AudioDeck for narration, dialogue or multitrack production" onClick={() => window.dispatchEvent(new CustomEvent('panelforge:open-audio-deck', { detail: { assetName: track.name } }))} className="text-xs text-cyan-300 underline">Use in AudioDeck</button></div>)}
    </div>
      </aside>
    </div>

    <LiveActivityLogPanel scope="musicstudio" />
  </section>;
}

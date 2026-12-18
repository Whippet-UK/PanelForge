import { JinkyActionFeed } from './JinkyActionFeed.tsx';
import { JinkyBlenderPreset } from './JinkyBlenderPreset.tsx';
import { JinkyGameStarter } from './JinkyGameStarter.tsx';
import { JinkyWorkspaceBrowser } from './JinkyWorkspaceBrowser.tsx';
import { JinkyGitDeliveryPanel } from './JinkyGitDeliveryPanel.tsx';
import { JinkyCreativeRoutePlanner } from './JinkyCreativeRoutePlanner.tsx';
import React, { useCallback, useEffect, useState } from 'react';
import { JinkyWebsiteAssetPlanner } from './JinkyWebsiteAssetPlanner.tsx';
import { Archive, BookmarkCheck, Download, FolderOpen, History, Plus, RefreshCw, Save, Trash2, Upload } from 'lucide-react';

export interface JinkyProjectRecord {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  status: 'active' | 'paused' | 'archived';
  originalBrief: string;
  summary: string;
  nextAction: string;
  dirty: boolean;
  lastCheckpointId: string | null;
  assets: Array<{ assetId: string; version: number }>;
}

export interface JinkyProjectAsset {
  assetId: string;
  version: number;
  name: string;
  originalFileName: string;
  mediaFamily: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  source: { studio: string; projectId?: string; operation?: string };
  licensing?: { status: 'unverified' | 'non-commercial-only' | 'reviewed'; warning?: string };
}

export interface JinkyProjectSession {
  schemaVersion: 1;
  id: string;
  projectId: string;
  startedAt: string;
  label: string;
}

export interface JinkyProjectHistoryEvent {
  id: string;
  sessionId: string;
  timestamp: string;
  type: string;
  data: Record<string, unknown>;
}

export interface JinkyProjectWorkspaceEntry {
  name: string;
  path: string;
  type: 'directory' | 'file';
}

export interface JinkyProjectCheckpoint {
  schemaVersion: 1;
  id: string;
  projectId: string;
  sessionId: string | null;
  createdAt: string;
  summary: string;
  nextAction: string;
  completed: string[];
  pending: string[];
  state: Record<string, unknown>;
}

export interface JinkyProjectContext {
  project: JinkyProjectRecord | null;
  sessionId: string | null;
  events: JinkyProjectHistoryEvent[];
  checkpoint?: JinkyProjectCheckpoint | null;
}

interface JinkyProjectManagerProps {
  onContextChange: (context: JinkyProjectContext) => void;
  onContinue: (checkpoint: JinkyProjectCheckpoint, workspaceEntries: JinkyProjectWorkspaceEntry[]) => void | Promise<void>;
  projectDirty: boolean;
  onProjectSaved: () => void;
  onProjectActivity: () => void;
}

const SELECTED_PROJECT_KEY = 'panelforge.jinky.activeProject.v1';

async function readApi<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Jinky project request failed with HTTP ' + response.status + '.');
  return payload;
}

export const JinkyProjectManager: React.FC<JinkyProjectManagerProps> = ({ onContextChange, onContinue, projectDirty, onProjectSaved, onProjectActivity }) => {
  const [projects, setProjects] = useState<JinkyProjectRecord[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [activeProject, setActiveProject] = useState<JinkyProjectRecord | null>(null);
  const [sessions, setSessions] = useState<JinkyProjectSession[]>([]);
  const [assets, setAssets] = useState<JinkyProjectAsset[]>([]);
  const [libraryAssets, setLibraryAssets] = useState<JinkyProjectAsset[]>([]);
  const [selectedLibraryAsset, setSelectedLibraryAsset] = useState('');
  const [assetBusy, setAssetBusy] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState('');
  const [newName, setNewName] = useState('');
  const [newBrief, setNewBrief] = useState('');
  const [summary, setSummary] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [showNewProject, setShowNewProject] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refreshProjects = useCallback(async () => {
    const data = await readApi<{ projects: JinkyProjectRecord[] }>(await fetch('/api/jinky/projects', { cache: 'no-store' }));
    setProjects(data.projects);
    return data.projects;
  }, []);

  const refreshAssets = useCallback(async (projectId: string) => {
    const data = await readApi<{ assets: JinkyProjectAsset[] }>(
      await fetch('/api/jinky/projects/' + projectId + '/assets', { cache: 'no-store' }),
    );
    if (window.localStorage.getItem(SELECTED_PROJECT_KEY) === projectId) setAssets(data.assets);
    return data.assets;
  }, []);

  const refreshLibraryAssets = useCallback(async () => {
    const data = await readApi<{ assets: JinkyProjectAsset[] }>(await fetch('/api/creative-assets', { cache: 'no-store' }));
    setLibraryAssets(data.assets);
    return data.assets;
  }, []);

  const loadSessions = useCallback(async (projectId: string) => {
    const data = await readApi<{ sessions: JinkyProjectSession[] }>(await fetch('/api/jinky/projects/' + projectId + '/sessions', { cache: 'no-store' }));
    setSessions(data.sessions);
    return data.sessions;
  }, []);

  const loadHistory = useCallback(async (projectId: string, sessionId: string) => {
    const data = await readApi<{ events: JinkyProjectHistoryEvent[] }>(
      await fetch('/api/jinky/projects/' + projectId + '/history?sessionId=' + encodeURIComponent(sessionId) + '&limit=500', { cache: 'no-store' }),
    );
    return data.events;
  }, []);

  const activate = useCallback(async (project: JinkyProjectRecord, sessionId: string, sessionList?: JinkyProjectSession[]) => {
    const events = await loadHistory(project.id, sessionId);
    const nextSessions = sessionList ?? await loadSessions(project.id);
    setActiveProject(project);
    setSelectedProjectId(project.id);
    setActiveSessionId(sessionId);
    setSelectedSessionId(sessionId);
    setSessions(nextSessions);
    setSummary(project.summary || '');
    setNextAction(project.nextAction || '');
    window.localStorage.setItem(SELECTED_PROJECT_KEY, project.id);
    void refreshAssets(project.id).catch(cause => setError(cause instanceof Error ? cause.message : 'Project assets could not be loaded.'));
    void refreshLibraryAssets().catch(cause => setError(cause instanceof Error ? cause.message : 'Shared asset library could not be loaded.'));
    onContextChange({ project, sessionId, events });
    setNotice('Loaded ' + project.name + ' and restored its selected history session.');
  }, [loadHistory, loadSessions, onContextChange, refreshAssets, refreshLibraryAssets]);

  const createSession = useCallback(async (project: JinkyProjectRecord, label: string) => {
    const data = await readApi<{ session: JinkyProjectSession }>(
      await fetch('/api/jinky/projects/' + project.id + '/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label }),
      }),
    );
    const list = await loadSessions(project.id);
    await activate(project, data.session.id, list);
  }, [activate, loadSessions]);

  const saveActiveProject = useCallback(async (showNotice = true) => {
    if (!activeProject) return null;
    const data = await readApi<{ project: JinkyProjectRecord }>(
      await fetch('/api/jinky/projects/' + activeProject.id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project: {
            name: activeProject.name,
            description: activeProject.description,
            originalBrief: activeProject.originalBrief,
            summary,
            nextAction,
            status: activeProject.status,
            dirty: false,
          },
        }),
      }),
    );
    let savedProject = data.project;
    if (activeSessionId) {
      await readApi<{ event: JinkyProjectHistoryEvent }>(await fetch('/api/jinky/projects/' + activeProject.id + '/history/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: activeSessionId, type: 'project.saved', data: { summary, nextAction } }),
      }));
      const checkpointData = await readApi<{ checkpoint: JinkyProjectCheckpoint }>(await fetch('/api/jinky/projects/' + activeProject.id + '/checkpoints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: activeSessionId, summary, nextAction, state: { reason: 'manual-save' } }),
      }));
      savedProject = { ...savedProject, dirty: false, lastCheckpointId: checkpointData.checkpoint.id, updatedAt: checkpointData.checkpoint.createdAt };
    }
    setActiveProject(savedProject);
    setProjects(current => current.map(project => project.id === savedProject.id ? savedProject : project));
    onProjectSaved();
    if (showNotice) setNotice('Saved ' + savedProject.name + ' and created a resumable checkpoint.');
    return savedProject;
  }, [activeProject, activeSessionId, nextAction, onProjectSaved, summary]);

  const saveOutgoingProject = useCallback(async () => {
    if (!activeProject) return;
    await saveActiveProject(false);
  }, [activeProject, saveActiveProject]);

  const loadProject = useCallback(async (projectId: string) => {
    if (!projectId) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (activeProject && activeProject.id !== projectId) await saveOutgoingProject();
      const data = await readApi<{ project: JinkyProjectRecord }>(await fetch('/api/jinky/projects/' + projectId, { cache: 'no-store' }));
      const list = await loadSessions(projectId);
      if (list.length > 0) {
        await activate(data.project, list[0].id, list);
      } else {
        await createSession(data.project, 'Initial project session');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Project could not be loaded.');
    } finally {
      setBusy(false);
    }
  }, [activeProject, activate, createSession, loadSessions, saveOutgoingProject]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const list = await refreshProjects();
        if (cancelled) return;
        const savedId = window.localStorage.getItem(SELECTED_PROJECT_KEY) || '';
        if (savedId && list.some(project => project.id === savedId)) {
          const project = list.find(item => item.id === savedId)!;
          const sessionList = await loadSessions(savedId);
          if (cancelled) return;
          if (sessionList.length > 0) await activate(project, sessionList[0].id, sessionList);
          else await createSession(project, 'Resumed project session');
        } else {
          onContextChange({ project: null, sessionId: null, events: [] });
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Project list could not be loaded.');
      }
    })();
    return () => { cancelled = true; };
  }, [activate, createSession, loadSessions, onContextChange, refreshProjects]);

  const createProject = async () => {
    const name = newName.trim();
    if (!name) {
      setError('Enter a name for the new project.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveOutgoingProject();
      const data = await readApi<{ project: JinkyProjectRecord }>(
        await fetch('/api/jinky/projects', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, originalBrief: newBrief.trim() }),
        }),
      );
      const list = await refreshProjects();
      await createSession(data.project, 'Initial project session');
      setProjects(list.some(project => project.id === data.project.id) ? list : [data.project, ...list]);
      setNewName('');
      setNewBrief('');
      setShowNewProject(false);
      setNotice('Created ' + data.project.name + '.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Project could not be created.');
    } finally {
      setBusy(false);
    }
  };


  const exportLinkedAssetsToFolder = async () => {
    if (!activeProject || assets.length === 0) return;
    const pickerWindow = window as unknown as { showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<any> };
    if (!pickerWindow.showDirectoryPicker) {
      setError('This browser does not support direct folder export. Use Export Backup or a Chromium-based browser with folder access support.');
      return;
    }
    setAssetBusy(true); setError(null); setNotice(null);
    let written = 0;
    try {
      const directory = await pickerWindow.showDirectoryPicker({ mode: 'readwrite' });
      const totalBytes = assets.reduce((sum, asset) => sum + asset.sizeBytes, 0);
      if (totalBytes > 512 * 1024 * 1024) throw new Error('Linked asset export is limited to 512 MB per operation.');
      const manifest: Array<Record<string, unknown>> = [];
      const chooseUnusedName = async (candidate: string) => {
        const clean = candidate.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/[. ]+$/g, '').slice(0, 160) || 'asset';
        const dot = clean.lastIndexOf('.');
        const stem = dot > 0 ? clean.slice(0, dot) : clean;
        const extension = dot > 0 ? clean.slice(dot) : '';
        for (let index = 0; index < 1000; index++) {
          const name = index === 0 ? clean : stem + ' (' + (index + 1) + ')' + extension;
          try { await directory.getFileHandle(name); }
          catch (cause) {
            if ((cause as { name?: string })?.name === 'NotFoundError') return name;
            throw cause;
          }
        }
        throw new Error('Could not find an unused filename in the selected folder.');
      };
      for (const asset of assets) {
        if (!/^[a-f0-9]{64}$/i.test(asset.sha256)) throw new Error('Asset ' + asset.name + ' has no valid registry SHA-256.');
        if (!Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes < 1 || asset.sizeBytes > 50 * 1024 * 1024) throw new Error('Asset ' + asset.name + ' exceeds the per-file export limit.');
        const response = await fetch('/api/creative-assets/' + encodeURIComponent(asset.assetId) + '/' + asset.version + '/content', { cache: 'no-store' });
        if (!response.ok) throw new Error('Could not read ' + asset.name + ' from the local asset registry (HTTP ' + response.status + ').');
        const bytes = await response.arrayBuffer();
        if (bytes.byteLength !== asset.sizeBytes) throw new Error('Asset size changed during export: ' + asset.name + '.');
        const digest = await window.crypto.subtle.digest('SHA-256', bytes);
        const sha256 = Array.from(new Uint8Array(digest)).map(value => value.toString(16).padStart(2, '0')).join('');
        if (sha256 !== asset.sha256.toLowerCase()) throw new Error('Asset integrity check failed; file was not written: ' + asset.name + '.');
        const filename = await chooseUnusedName(asset.originalFileName || asset.name);
        const handle = await directory.getFileHandle(filename, { create: true });
        const writable = await handle.createWritable();
        try { await writable.write(bytes); await writable.close(); }
        catch (cause) { await writable.abort?.().catch(() => undefined); throw cause; }
        written++;
        manifest.push({
          file: filename, assetId: asset.assetId, version: asset.version, sha256,
          sizeBytes: bytes.byteLength, mediaFamily: asset.mediaFamily, mimeType: asset.mimeType,
          source: asset.source, licensing: asset.licensing ?? { status: 'unverified' },
        });
      }
      const manifestName = await chooseUnusedName('panelforge-assets-manifest.json');
      const manifestHandle = await directory.getFileHandle(manifestName, { create: true });
      const manifestWriter = await manifestHandle.createWritable();
      await manifestWriter.write(JSON.stringify({
        schemaVersion: 1, exportedAt: new Date().toISOString(), projectId: activeProject.id,
        projectName: activeProject.name, assets: manifest,
      }, null, 2) + '\n');
      await manifestWriter.close();
      await recordAssetHistory('assets.exported', { count: written, manifest: manifestName });
      setNotice('Exported ' + written + ' linked assets and a provenance/licensing manifest to the folder you selected. Existing files were not overwritten.');
    } catch (cause) {
      setError((cause instanceof Error ? cause.message : 'Asset folder export failed.') + (written ? ' ' + written + ' verified files were already written; no existing files were overwritten.' : ''));
    } finally { setAssetBusy(false); }
  };

  const exportProjectBackup = async () => {
    if (!activeProject) return;
    setBusy(true);
    setError(null);
    try {
      await saveActiveProject();
      window.location.assign('/api/jinky/projects/' + activeProject.id + '/export');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Project could not be saved before export.');
    } finally {
      setBusy(false);
    }
  };

  const restoreProjectBackup = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    if (file.size > 512 * 1024 * 1024) {
      setError('Project backup files are limited to 512 MB.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveOutgoingProject();
      const restored = await readApi<{
        project: JinkyProjectRecord;
        importedAssetCount: number;
        restoredFileCount: number;
        restoredSessionCount: number;
        restoredCheckpointCount: number;
      }>(await fetch('/api/jinky/projects/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/zip' },
        body: file,
      }));
      const list = await refreshProjects();
      setProjects(list);
      const restoredSessions = await loadSessions(restored.project.id);
      if (restoredSessions.length > 0) await activate(restored.project, restoredSessions[0].id, restoredSessions);
      else await createSession(restored.project, 'Restored project session');
      setNotice('Restored ' + restored.project.name + ' as a separate project: ' + restored.restoredFileCount + ' files, ' + restored.importedAssetCount + ' assets, ' + restored.restoredSessionCount + ' history sessions and ' + restored.restoredCheckpointCount + ' checkpoints. The original project was not changed.');
    } catch (cause) {
      await refreshProjects().catch(() => undefined);
      setError(cause instanceof Error ? cause.message : 'Project backup could not be restored.');
    } finally {
      setBusy(false);
    }
  };

  const switchToGeneral = async () => {
    setBusy(true);
    setError(null);
    try {
      await saveOutgoingProject();
      setActiveProject(null);
      setActiveSessionId('');
      setSelectedSessionId('');
      setSessions([]);
      setAssets([]);
      setSelectedProjectId('');
      window.localStorage.removeItem(SELECTED_PROJECT_KEY);
      onContextChange({ project: null, sessionId: null, events: [] });
      setNotice('General Assistant mode. This conversation is not attached to a project.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not switch to General Assistant.');
    } finally {
      setBusy(false);
    }
  };

  const selectHistorySession = async (sessionId: string) => {
    if (!activeProject || !sessionId || sessionId === activeSessionId) return;
    setBusy(true);
    setError(null);
    try {
      const events = await loadHistory(activeProject.id, sessionId);
      setActiveSessionId(sessionId);
      setSelectedSessionId(sessionId);
      onContextChange({ project: activeProject, sessionId, events });
      setNotice('Restored history session ' + (sessions.find(session => session.id === sessionId)?.label || '') + '.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'History session could not be loaded.');
    } finally {
      setBusy(false);
    }
  };

  const deleteHistorySession = async () => {
    if (!activeProject || !selectedSessionId) return;
    const session = sessions.find(item => item.id === selectedSessionId);
    let checkpointWarning = '';
    try {
      const checkpointData = await readApi<{ checkpoint: JinkyProjectCheckpoint }>(
        await fetch('/api/jinky/projects/' + activeProject.id + '/checkpoints/latest', { cache: 'no-store' }),
      );
      if (checkpointData.checkpoint.sessionId === selectedSessionId) {
        checkpointWarning = '\n\nWARNING: This is the source session for the latest checkpoint. Deleting it removes its exact original prompts and decisions; the compact checkpoint summary will remain, but the full conversation will not.';
      }
    } catch {
      // No checkpoint exists, or it is not currently readable.
    }
    const confirmed = window.confirm(
      'Delete this history session?\n\n' + (session?.label || selectedSessionId) +
      checkpointWarning +
      '\n\nOnly its history records will be deleted. Project files, assets and other sessions will be preserved.',
    );
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    try {
      await readApi<{ ok: boolean }>(await fetch('/api/jinky/projects/' + activeProject.id + '/sessions/' + selectedSessionId, { method: 'DELETE' }));
      const remaining = await loadSessions(activeProject.id);
      if (selectedSessionId === activeSessionId) {
        if (remaining.length > 0) await selectHistorySession(remaining[0].id);
        else await createSession(activeProject, 'New session after history deletion');
      }
      if (remaining.length > 0) setSessions(remaining);
      setNotice('History session deleted. Project files and assets were left untouched.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'History session could not be deleted.');
    } finally {
      setBusy(false);
    }
  };

  const continueProject = async () => {
    if (!activeProject) return;
    setBusy(true);
    setError(null);
    try {
      const data = await readApi<{ checkpoint: JinkyProjectCheckpoint }>(
        await fetch('/api/jinky/projects/' + activeProject.id + '/checkpoints/latest', { cache: 'no-store' }),
      );
      const rootData = await readApi<{ entries: JinkyProjectWorkspaceEntry[] }>(
        await fetch('/api/jinky/workspace/files?path=&projectId=' + encodeURIComponent(activeProject.id), { cache: 'no-store' }),
      );
      const workspaceEntries = [...rootData.entries];
      const sourceDirectory = rootData.entries.find(entry => entry.type === 'directory' && entry.name.toLowerCase() === 'src');
      if (sourceDirectory) {
        const sourceData = await readApi<{ entries: JinkyProjectWorkspaceEntry[] }>(
          await fetch('/api/jinky/workspace/files?path=' + encodeURIComponent(sourceDirectory.path) + '&projectId=' + encodeURIComponent(activeProject.id), { cache: 'no-store' }),
        );
        workspaceEntries.push(...sourceData.entries);
      }
      if (data.checkpoint.sessionId && data.checkpoint.sessionId !== activeSessionId) {
        try {
          const events = await loadHistory(activeProject.id, data.checkpoint.sessionId);
          setActiveSessionId(data.checkpoint.sessionId);
          setSelectedSessionId(data.checkpoint.sessionId);
          onContextChange({ project: activeProject, sessionId: data.checkpoint.sessionId, events });
        } catch {
          setNotice('The checkpoint source session is no longer available. Continuing from the saved checkpoint summary instead.');
        }
      }
      await onContinue(data.checkpoint, workspaceEntries);
      setNotice('Loaded the latest checkpoint and checked the current project file inventory.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No resumable checkpoint is available yet.');
    } finally {
      setBusy(false);
    }
  };

  const recordAssetHistory = async (type: string, data: Record<string, unknown>) => {
    if (!activeProject || !activeSessionId) return;
    await readApi<{ event: JinkyProjectHistoryEvent }>(await fetch('/api/jinky/projects/' + activeProject.id + '/history/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: activeSessionId, type, data }),
    }));
    onProjectActivity();
  };

  const importLocalAssets = async (fileList: FileList | null) => {
    if (!activeProject || !fileList?.length) return;
    const selectedFiles = Array.from(fileList);
    const files = selectedFiles.filter(file => /\.(png|jpe?g|webp|avif|bmp|gif|wav|mp3|flac|ogg|m4a|aac|opus|aif|aiff|mp4|webm|woff2?|ttf|otf)$/i.test(file.name));
    const ignoredCount = selectedFiles.length - files.length;
    if (files.length === 0) {
      setError('The selected folder contains no supported image, animation, audio, video or font assets.');
      return;
    }
    if (files.length > 500 || activeProject.assets.length + files.length > 500) {
      setError('A Jinky project can reference up to 500 assets. Choose a smaller folder or import fewer files.');
      return;
    }
    const oversized = files.find(file => file.size > 50 * 1024 * 1024);
    if (oversized) {
      setError('Each imported asset must be 50 MB or smaller: ' + oversized.name);
      return;
    }
    const fromFolder = files.some(file => Boolean(file.webkitRelativePath));
    setAssetBusy(true);
    setError(null);
    let imported = 0;
    try {
      for (const file of files) {
        const relativePath = file.webkitRelativePath || file.name;
        const response = await fetch('/api/jinky/projects/' + activeProject.id + '/assets/import?filename=' + encodeURIComponent(file.name), {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: file,
        });
        const importedAsset = await readApi<{ asset: JinkyProjectAsset }>(response);
        try {
          await recordAssetHistory('asset.imported', { assetId: importedAsset.asset.assetId, version: importedAsset.asset.version, name: importedAsset.asset.name, mediaFamily: importedAsset.asset.mediaFamily, originalFileName: file.name, selectedRelativePath: relativePath, rightsStatus: importedAsset.asset.licensing?.status ?? 'unverified' });
        } catch (historyError) {
          setError('Asset imported, but its history event could not be saved: ' + (historyError instanceof Error ? historyError.message : 'history error'));
        }
        imported += 1;
      }
      await refreshAssets(activeProject.id);
      setNotice('Imported ' + imported + (fromFolder ? ' asset(s) from the selected folder' : ' local asset(s)') + ' into this project. ' + (ignoredCount ? 'Ignored ' + ignoredCount + ' unsupported file(s). ' : '') + 'Assets are registered in the shared Creative Asset Registry; licence status remains unverified.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'One or more local assets could not be imported.');
      await refreshAssets(activeProject.id).catch(() => undefined);
    } finally {
      setAssetBusy(false);
    }
  };

  const linkSharedAsset = async () => {
    if (!activeProject || !selectedLibraryAsset) return;
    const [assetId, versionText] = selectedLibraryAsset.split('@');
    const version = Number(versionText);
    setAssetBusy(true);
    setError(null);
    try {
      const linked = await readApi<{ asset: JinkyProjectAsset }>(await fetch('/api/jinky/projects/' + activeProject.id + '/assets/reference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId, version }),
      }));
      await refreshAssets(activeProject.id);
      try { await recordAssetHistory('asset.linked', { assetId: linked.asset.assetId, version: linked.asset.version, name: linked.asset.name, sourceStudio: linked.asset.source.studio }); }
      catch (historyError) { setError('Asset linked, but its history event could not be saved: ' + (historyError instanceof Error ? historyError.message : 'history error')); }
      setSelectedLibraryAsset('');
      setNotice('Linked the exact shared asset version to this project. The original source file was not copied or changed.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Shared asset could not be linked.');
    } finally {
      setAssetBusy(false);
    }
  };

  const unlinkProjectAsset = async (asset: JinkyProjectAsset) => {
    if (!activeProject) return;
    if (!window.confirm('Remove this asset reference from the current project? The shared Creative Asset Registry record and original source file will remain untouched.')) return;
    setAssetBusy(true);
    setError(null);
    try {
      await readApi<{ ok: boolean }>(await fetch('/api/jinky/projects/' + activeProject.id + '/assets/' + encodeURIComponent(asset.assetId) + '/' + asset.version, { method: 'DELETE' }));
      await refreshAssets(activeProject.id);
      try { await recordAssetHistory('asset.unlinked', { assetId: asset.assetId, version: asset.version, name: asset.name, sourceStudio: asset.source.studio }); }
      catch (historyError) { setError('Asset unlinked, but its history event could not be saved: ' + (historyError instanceof Error ? historyError.message : 'history error')); }
      setNotice('Removed the project reference. The shared asset and source file were preserved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Asset reference could not be removed.');
    } finally {
      setAssetBusy(false);
    }
  };

  const newHistorySession = async () => {
    if (!activeProject) return;
    setBusy(true);
    setError(null);
    try {
      await saveActiveProject(false);
      await createSession(activeProject, 'Session ' + new Date().toLocaleString());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'New history session could not be created.');
    } finally {
      setBusy(false);
    }
  };

  const activeDirty = Boolean(projectDirty || activeProject?.dirty || (activeProject && (summary !== activeProject.summary || nextAction !== activeProject.nextAction)));

  return (
    <section className="mb-4 rounded-lg border border-slate-800 bg-[#10151D] p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-auto min-w-[180px]">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
            <FolderOpen className="h-3.5 w-3.5 text-red-300" />
            {activeProject ? activeProject.name : 'General Assistant'}
            {activeProject && <span className={activeDirty ? 'rounded bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-300' : 'rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] text-emerald-300'}>{activeDirty ? 'Unsaved' : 'Saved'}</span>}
          </div>
          <p className="mt-0.5 text-[10px] text-slate-500">{activeProject ? 'Project workspace · history and assets isolated' : 'General use · no project history is attached'}</p>
        </div>
        <button type="button" onClick={() => setShowNewProject(value => !value)} disabled={busy} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-red-400/50 disabled:opacity-50"><Plus className="h-3 w-3" /> New Project</button>
        <select value={selectedProjectId} onChange={event => setSelectedProjectId(event.target.value)} disabled={busy || projects.length === 0} aria-label="Select a project to load" className="max-w-[220px] rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200">
          <option value="">Select project…</option>
          {projects.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
        <button type="button" onClick={() => void loadProject(selectedProjectId)} disabled={busy || !selectedProjectId || selectedProjectId === activeProject?.id} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-red-400/50 disabled:opacity-40"><FolderOpen className="h-3 w-3" /> Load</button>
        <button type="button" onClick={() => void saveActiveProject()} disabled={busy || !activeProject} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-emerald-400/50 disabled:opacity-40"><Save className="h-3 w-3" /> Save Project</button>
        <button type="button" onClick={() => void exportProjectBackup()} disabled={busy || !activeProject} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-sky-400/50 disabled:opacity-40"><Download className="h-3 w-3" /> Export Backup</button>
        <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-sky-400/50">
          <Archive className="h-3 w-3" /> Restore Backup
          <input type="file" accept=".zip,application/zip" className="hidden" disabled={busy} onChange={event => { void restoreProjectBackup(event.target.files); event.currentTarget.value = ''; }} />
        </label>
        <button type="button" onClick={() => void continueProject()} disabled={busy || !activeProject || !activeProject.lastCheckpointId} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-red-400/50 disabled:opacity-40"><BookmarkCheck className="h-3 w-3" /> Continue</button>
        <button type="button" onClick={() => void switchToGeneral()} disabled={busy || !activeProject} className="rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-400 hover:text-slate-200 disabled:opacity-40">General Assistant</button>
      </div>

      {showNewProject && (
        <div className="mt-3 grid gap-2 rounded border border-slate-700 bg-[#0C1118] p-3 md:grid-cols-[minmax(180px,1fr)_2fr_auto]">
          <input value={newName} onChange={event => setNewName(event.target.value)} placeholder="Project name" maxLength={120} className="rounded border border-slate-700 bg-[#090D13] px-2 py-2 text-xs text-slate-100 outline-none focus:border-red-400/60" />
          <input value={newBrief} onChange={event => setNewBrief(event.target.value)} placeholder="Project brief (optional — you can add more instructions later)" maxLength={12000} className="rounded border border-slate-700 bg-[#090D13] px-2 py-2 text-xs text-slate-100 outline-none focus:border-red-400/60" />
          <button type="button" onClick={() => void createProject()} disabled={busy || !newName.trim()} className="rounded bg-red-500/15 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-40">Create</button>
        </div>
      )}

      {activeProject && (
        <div className="mt-3 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold text-slate-200">Project Assets <span className="text-slate-500">({assets.length})</span></p>
              <p className="text-[10px] text-slate-500">Choose individual files or a folder you explicitly select; supported media and font assets are copied into this project. You can also link exact-version outputs from other PanelForge studios without duplicating their files. Folder selection does not scan other locations.</p>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-red-400/50">
              <Upload className="h-3 w-3" /> {assetBusy ? 'Working…' : 'Import local assets'}
              <input type="file" multiple className="hidden" disabled={assetBusy || busy} accept="image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp,audio/*,video/mp4,video/webm,.wav,.mp3,.flac,.ogg,.m4a,.aac,.opus,.aif,.aiff,.woff,.woff2,.ttf,.otf,.txt,.md,.pdf" onChange={event => { void importLocalAssets(event.target.files); event.currentTarget.value = ''; }} />
            </label>
            <button type="button" onClick={() => void exportLinkedAssetsToFolder()} disabled={assetBusy || busy || assets.length === 0} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-emerald-400/50 disabled:opacity-40"><Download className="h-3 w-3" /> Export assets to folder</button>
            <label className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-sky-400/50">
              <FolderOpen className="h-3 w-3" /> Import folder
              <input type="file" multiple className="hidden" disabled={assetBusy || busy} ref={node => { if (node) node.setAttribute('webkitdirectory', ''); }} onChange={event => { void importLocalAssets(event.target.files); event.currentTarget.value = ''; }} />
            </label>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select value={selectedLibraryAsset} onChange={event => setSelectedLibraryAsset(event.target.value)} disabled={assetBusy || busy || libraryAssets.length === 0} aria-label="Choose an existing shared creative asset" className="min-w-[220px] flex-1 rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200">
              <option value="">Link an existing shared asset…</option>
              {libraryAssets.filter(asset => !assets.some(current => current.assetId === asset.assetId && current.version === asset.version)).map(asset => <option key={asset.assetId + '@' + asset.version} value={asset.assetId + '@' + asset.version}>{asset.name} · {asset.mediaFamily} · {asset.source.studio} · v{asset.version}</option>)}
            </select>
            <button type="button" onClick={() => void linkSharedAsset()} disabled={assetBusy || !selectedLibraryAsset} className="rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 hover:border-red-400/50 disabled:opacity-40">Link asset</button>
            <button type="button" onClick={() => void refreshLibraryAssets().catch(cause => setError(cause instanceof Error ? cause.message : 'Shared asset library refresh failed.'))} disabled={assetBusy} className="rounded border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-400 hover:text-white disabled:opacity-40">Refresh library</button>
          </div>
          <JinkyActionFeed key={activeProject.id + '@' + activeSessionId} projectId={activeProject.id} sessionId={activeSessionId} loadHistory={loadHistory} />
          <JinkyBlenderPreset key={activeProject.id} projectId={activeProject.id} record={async (type, data) => { await refreshAssets(activeProject.id); await recordAssetHistory(type, data); }} />
          <JinkyGameStarter key={activeProject.id} projectId={activeProject.id} record={recordAssetHistory} />
          <JinkyWorkspaceBrowser key={activeProject.id} projectId={activeProject.id} record={recordAssetHistory} />
          <JinkyGitDeliveryPanel key={activeProject.id + '-git'} projectId={activeProject.id} />
          <JinkyCreativeRoutePlanner key={activeProject.id} initialBrief={activeProject.originalBrief} projectId={activeProject.id} onAssetsChanged={async () => { await refreshAssets(activeProject.id); const latest = await readApi<{ project: JinkyProjectRecord }>(await fetch('/api/jinky/projects/' + activeProject.id, { cache: 'no-store' })); setActiveProject(latest.project); setProjects(current => current.map(item => item.id === latest.project.id ? latest.project : item)); const events = activeSessionId ? await loadHistory(activeProject.id, activeSessionId) : []; onContextChange({ project: latest.project, sessionId: activeSessionId || null, events }); }} onTaskEvent={recordAssetHistory} />
          <JinkyWebsiteAssetPlanner
            key={activeProject.id + '@' + activeSessionId}
            projectId={activeProject.id}
            sessionId={activeSessionId}
            assets={assets}
            loadHistory={loadHistory}
            savePlan={async plan => { await recordAssetHistory('website.assets.planned', { plan }); }}
            saveDraft={async (draft, plan) => { await recordAssetHistory('website.draft.saved', { draft, plan }); }}
          />
          {assets.length > 0 && (
            <div className="mt-2 grid gap-1 sm:grid-cols-2">
              {assets.map(asset => (
                <div key={asset.assetId + '@' + asset.version} className="flex min-w-0 items-center justify-between gap-2 rounded border border-slate-800 bg-[#0B0F15] px-2 py-1.5">
                  <div className="min-w-0">
                    <p className="truncate text-[10px] text-slate-200">{asset.name} <span className="text-slate-500">v{asset.version}</span></p>
                    <p className="truncate text-[9px] text-slate-500">{asset.mediaFamily} · {asset.source.studio} · {(asset.sizeBytes / 1048576).toFixed(2)} MB · {asset.assetId.slice(0, 8)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className={asset.licensing?.status === 'reviewed' ? 'rounded bg-emerald-500/10 px-1.5 py-0.5 text-[9px] text-emerald-300' : 'rounded bg-amber-500/10 px-1.5 py-0.5 text-[9px] text-amber-200'}>{asset.licensing?.status ?? 'unverified'}</span>
                    <button type="button" onClick={() => void unlinkProjectAsset(asset)} disabled={assetBusy} title="Remove project reference only; preserve shared asset" className="rounded px-1 text-[9px] text-slate-500 hover:text-red-300 disabled:opacity-40">×</button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {assets.length === 0 && <p className="mt-2 text-[10px] text-slate-500">No assets linked to this project yet. Import local files or link an exact-version asset created by another PanelForge studio.</p>}
          {assetBusy && <p className="mt-2 text-[10px] text-slate-500">Copying selected files into project storage and registering them…</p>}
        </div>
      )}

      {activeProject && (
        <div className="mt-3 grid gap-2 border-t border-slate-800 pt-3 md:grid-cols-[minmax(180px,1fr)_minmax(180px,1fr)_auto_auto]">
          <label className="text-[10px] text-slate-400">Project summary
            <input value={summary} onChange={event => setSummary(event.target.value)} maxLength={12000} placeholder="What has been completed so far?" className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[11px] text-slate-200 outline-none focus:border-red-400/60" />
          </label>
          <label className="text-[10px] text-slate-400">Next action
            <input value={nextAction} onChange={event => setNextAction(event.target.value)} maxLength={2000} placeholder="The next precise task to resume" className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[11px] text-slate-200 outline-none focus:border-red-400/60" />
          </label>
          <label className="text-[10px] text-slate-400">History session
            <select value={selectedSessionId} onChange={event => void selectHistorySession(event.target.value)} disabled={busy || sessions.length === 0} className="mt-1 w-full rounded border border-slate-700 bg-[#0B0F15] px-2 py-1.5 text-[10px] text-slate-200">
              {sessions.map(session => <option key={session.id} value={session.id}>{session.label} · {new Date(session.startedAt).toLocaleString()}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-1.5">
            <button type="button" onClick={() => void newHistorySession()} disabled={busy} title="Start a separate history session in this project" className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1.5 text-[10px] text-slate-300 hover:text-white disabled:opacity-40"><History className="h-3 w-3" /> New session</button>
            <button type="button" onClick={() => void deleteHistorySession()} disabled={busy || !selectedSessionId} title="Delete selected history only; project files and assets are preserved" className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1.5 text-[10px] text-slate-400 hover:border-red-500/50 hover:text-red-300 disabled:opacity-40"><Trash2 className="h-3 w-3" /></button>
            <button type="button" onClick={() => void refreshProjects().catch(cause => setError(cause instanceof Error ? cause.message : 'Refresh failed.'))} disabled={busy} title="Refresh project list" className="rounded border border-slate-700 p-1.5 text-slate-400 hover:text-white disabled:opacity-40"><RefreshCw className="h-3 w-3" /></button>
          </div>
        </div>
      )}

      {(error || notice) && <div className={'mt-2 flex items-start gap-2 text-[10px] ' + (error ? 'text-red-300' : 'text-emerald-300')}><span className="min-w-0 flex-1">{error || notice}</span>{error && <button type="button" onClick={() => setError(null)} className="text-slate-500 hover:text-white">Dismiss</button>}</div>}
      {busy && <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-500"><RefreshCw className="h-3 w-3 animate-spin" /> Updating project workspace…</div>}
      {!activeProject && !showNewProject && projects.length === 0 && <p className="mt-2 text-[10px] text-slate-500">No saved projects yet. Use New Project to start one; otherwise Jinky remains in General Assistant mode.</p>}
    </section>
  );
};

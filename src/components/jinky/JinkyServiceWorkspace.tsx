import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AppWindow, Bot, Check, CircleStop, Copy, Cpu, ExternalLink, Eye, Globe, HelpCircle, Play, RefreshCw, Send, Square, Trash2, X } from 'lucide-react';
import { JinkyCodePreviewPanel, extractPreviewArtifact } from './JinkyCodePreviewPanel';

interface JinkyModelOption {
  path: string;
  fileName: string;
  alias: string;
  sizeBytes: number;
  isQwen3: boolean;
}

interface JinkyServiceStatus {
  runtimeExists: boolean;
  modelExists: boolean;
  runtimePath: string;
  modelPath: string;
  modelName: string;
  modelAlias?: string;
  modelSizeBytes?: number | null;
  modelsDir?: string;
  availableModels?: JinkyModelOption[];
  selectedModelIsQwen3?: boolean;
  loadedModelName: string | null;
  apiUrl: string;
  processRunning: boolean;
  managedByPanelForge: boolean;
  ready: boolean;
  configuredContextSize: number;
  configuredGpuLayers: number;
  configuredCpuThreads: number;
  workspacePath: string;
  startedAt: number | null;
  lastError: string | null;
  diagnostics: string | null;
  promptRulesVersion?: string;
  tavilyConfigured?: boolean;
}

interface InferenceMetrics {
  promptTokens: number | null;
  completionTokens: number | null;
  tokensPerSecond: number | null;
  timeToFirstTokenMs: number | null;
  totalTimeMs: number;
}

interface WebSource {
  title: string;
  url: string;
}

type ScrapeCommandCategory = 'deals' | 'extract' | 'coding' | 'utils';

interface ScrapeCommandMeta {
  command: string;
  aliases?: string[];
  category: ScrapeCommandCategory;
  syntax: string;
  description: string;
  example: string;
}

interface PreviewLayout {
  dockMode: 'right' | 'bottom';
  widthPct: number;
  heightPx: number;
}

type ChatRole = 'user' | 'assistant';
type JinkyIntent = 'question' | 'explanation' | 'research' | 'plan' | 'build';
type IntentSetting = 'auto' | JinkyIntent;
type JinkyProfile = 'auto' | 'analyst' | 'planner' | 'repository-explorer' | 'frontend-specialist' | 'backend-sensor-specialist' | 'implementer' | 'verifier-reviewer';
type MessageState = 'streaming' | 'stopped' | 'failed' | 'interrupted';
interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  reasoning?: string;
  state?: MessageState;
  buildPlan?: boolean;
  awaitingBuildClarification?: boolean;
  sources?: WebSource[];
}

interface ActivityEntry {
  id: number;
  time: string;
  title: string;
  detail?: string;
  tone: 'normal' | 'success' | 'error';
}

interface WorkspaceEntry {
  name: string;
  path: string;
  type: 'directory' | 'file';
}

interface WorkspaceFile {
  path: string;
  content: string;
  sourceBytes: number;
  truncated: boolean;
  sha256: string;
}

interface PendingPatch {
  files: Array<{ path: string; baseHash: string }>;
  patch: string;
  state: 'checking' | 'ready' | 'applying' | 'error';
  error?: string;
}

interface ValidationResult {
  ok: boolean;
  script: 'lint' | 'build';
  command: string;
  exitCode: number | null;
  signal: string | null;
  durationMs: number;
  output: string;
  outputTruncated: boolean;
  timedOut: boolean;
}

const MESSAGE_STORAGE_KEY = 'panelforge.jinky.messages.v1';
const PROMPT_STORAGE_KEY = 'panelforge.jinky.prompt-history.v1';
const PREVIEW_LAYOUT_STORAGE_KEY = 'panelforge.jinky.preview-layout.v1';
const DEFAULT_PREVIEW_LAYOUT: PreviewLayout = { dockMode: 'right', widthPct: 46, heightPx: 640 };
const MAX_SAVED_MESSAGES = 100;

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function readStoredPreviewLayout(): PreviewLayout {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PREVIEW_LAYOUT_STORAGE_KEY) ?? 'null');
    if (!value || typeof value !== 'object') return DEFAULT_PREVIEW_LAYOUT;
    const raw = value as Partial<PreviewLayout>;
    const dockMode = raw.dockMode === 'bottom' ? 'bottom' : 'right';
    const widthPct = typeof raw.widthPct === 'number' && Number.isFinite(raw.widthPct)
      ? Math.max(28, Math.min(68, Math.round(raw.widthPct)))
      : DEFAULT_PREVIEW_LAYOUT.widthPct;
    const heightPx = typeof raw.heightPx === 'number' && Number.isFinite(raw.heightPx)
      ? Math.max(320, Math.min(900, Math.round(raw.heightPx)))
      : DEFAULT_PREVIEW_LAYOUT.heightPx;
    return { dockMode, widthPct, heightPx };
  } catch {
    return DEFAULT_PREVIEW_LAYOUT;
  }
}

function readStoredMessages(): ChatMessage[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(MESSAGE_STORAGE_KEY) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is ChatMessage =>
      item && typeof item.id === 'string' &&
      (item.role === 'user' || item.role === 'assistant') &&
      typeof item.content === 'string' &&
      (item.buildPlan === undefined || typeof item.buildPlan === 'boolean') &&
      (item.awaitingBuildClarification === undefined || typeof item.awaitingBuildClarification === 'boolean'),
    ).map((item): ChatMessage => {
      const validSources = Array.isArray(item.sources)
        ? item.sources.filter((src): src is WebSource =>
          Boolean(src) && typeof src.title === 'string' && typeof src.url === 'string' && isSafeHttpUrl(src.url),
        )
        : undefined;
      return {
        ...item,
        reasoning: typeof item.reasoning === 'string' && item.reasoning ? item.reasoning : undefined,
        state: item.state === 'streaming' ? 'interrupted' : item.state,
        sources: validSources && validSources.length > 0 ? validSources : undefined,
      };
    }).slice(-MAX_SAVED_MESSAGES);
  } catch {
    return [];
  }
}

function readStoredPrompts(): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(PROMPT_STORAGE_KEY) ?? '[]');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, 20) : [];
  } catch {
    return [];
  }
}

async function readJsonResponse(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    const body = await response.text().catch(() => '');
    if (body.trimStart().toLowerCase().startsWith('<!doctype html') || body.includes('/@vite/client')) {
      throw new Error('The PanelForge server is running an older version without the Jinky API. Restart PanelForge from its normal launcher to load the new service routes.');
    }
    throw new Error('The PanelForge server returned a non-JSON response for the Jinky service. Restart PanelForge and try again.');
  }
  return await response.json() as Record<string, unknown>;
}

function makeMessageId(): string {
  return globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + '-' + String(Math.floor(Math.random() * 1_000_000));
}

function formatElapsed(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return minutes > 0 ? minutes + 'm ' + seconds + 's' : seconds + 's';
}

function formatGigabytes(bytes: number | null | undefined): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return null;
  return (bytes / (1024 ** 3)).toFixed(2) + ' GiB';
}

function splitThinkTags(rawContent: string, externalReasoning = ''): { reasoning: string; content: string } {
  const thinkParts: string[] = [];
  if (externalReasoning.trim()) thinkParts.push(externalReasoning.trim());
  let visible = rawContent
    .replace(/<think>([\s\S]*?)<\/think>/gi, (_match, inner: string) => {
      const trimmed = inner.trim();
      if (trimmed) thinkParts.push(trimmed);
      return '';
    })
    .replace(/<\|channel>thought\b([\s\S]*?)<channel\|>/gi, (_match, inner: string) => {
      const trimmed = inner.trim();
      if (trimmed) thinkParts.push(trimmed);
      return '';
    });
  const openTagMatch = visible.match(/<think>|<\|channel>thought\b/i);
  if (openTagMatch && openTagMatch.index !== undefined) {
    const partial = visible.slice(openTagMatch.index + openTagMatch[0].length).trim();
    if (partial) thinkParts.push(partial);
    visible = visible.slice(0, openTagMatch.index);
  }
  return {
    reasoning: thinkParts.join('\n\n'),
    content: visible.replace(/^\s*\n+/, ''),
  };
}

function extractUnifiedDiffProposal(raw: string): string | null {
  const diffStart = raw.indexOf('diff --git ');
  if (diffStart < 0) return null;
  let candidate = raw.slice(diffStart);
  const closingFence = candidate.search(/\r?\n```(?:\s|$)/);
  if (closingFence >= 0) {
    candidate = candidate.slice(0, closingFence);
  }
  const trimmed = candidate.trim();
  return trimmed.startsWith('diff --git ') ? trimmed : null;
}

function resolveIntent(setting: IntentSetting, promptText: string): { intent: JinkyIntent; reason: string } {
  if (setting !== 'auto') return { intent: setting, reason: 'Selected by the user.' };
  const rules: Array<{ intent: JinkyIntent; expression: RegExp; cue: string }> = [
    {
      intent: 'research',
      expression: /\b(research|web search|search(?: the)? (?:web|internet|online)|look up|find sources|compare sources|latest news|latest updates?|latest info(?:rmation)?|current information|recent news|most recent|who is (?:the )?(?:current|latest|most recent|new)|current (?:uk |us )?(?:prime minister|president|leader|governor|ceo|news|events|weather|price|version|release)|today's news|right now)\b/i,
      cue: 'research or current-information wording',
    },
    { intent: 'explanation', expression: /\b(explain|why does|how does|how do (?:i|we|you)|what does|what is meant by|what is)\b/i, cue: 'explanation wording' },
    { intent: 'plan', expression: /\b(plan|outline|steps only|planning)\b/i, cue: 'planning wording' },
    { intent: 'build', expression: /\b(build|implement|add|create|edit|fix|change|refactor|update|make|modify|remove|delete|repair|generate|integrate|enable|disable|scaffold|wire)\b/i, cue: 'implementation wording' },
  ];
  const match = rules.find((rule) => rule.expression.test(promptText));
  if (match) return { intent: match.intent, reason: 'Automatic route matched ' + match.cue + '.' };
  return { intent: 'question', reason: 'No task-specific cue matched; routed as a question.' };
}

function resolveProfile(setting: JinkyProfile, intent: JinkyIntent, promptText = '', hasAttachedFiles = false): Exclude<JinkyProfile, 'auto'> {
  if (setting !== 'auto') return setting;
  if (intent === 'plan') return 'planner';
  if (intent === 'build') return 'implementer';
  if (intent === 'research') return hasAttachedFiles ? 'repository-explorer' : 'analyst';
  if (/\b(find (?:all )?bugs?|bugs?|code review|review (?:this|the) (?:code|snippet)|audit|defects?)\b/i.test(promptText)) {
    return 'verifier-reviewer';
  }
  return 'analyst';
}

export const JinkyServiceWorkspace: React.FC = () => {
  const [status, setStatus] = useState<JinkyServiceStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [intentSetting, setIntentSetting] = useState<IntentSetting>('auto');
  const [profileSetting, setProfileSetting] = useState<JinkyProfile>('auto');
  const [messages, setMessages] = useState<ChatMessage[]>(readStoredMessages);
  const [promptHistory, setPromptHistory] = useState<string[]>(readStoredPrompts);
  const [workspaceFolder, setWorkspaceFolder] = useState('');
  const [workspaceEntries, setWorkspaceEntries] = useState<WorkspaceEntry[]>([]);
  const [workspaceFilePath, setWorkspaceFilePath] = useState('');
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFile[]>([]);
  const [pendingPatch, setPendingPatch] = useState<PendingPatch | null>(null);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [attachWorkspaceFiles, setAttachWorkspaceFiles] = useState(true);
  const [includeHistory, setIncludeHistory] = useState(true);
  const [useWebSearch, setUseWebSearch] = useState(false);
  const [enableThinking, setEnableThinking] = useState(false);
  const [patchRequestArmed, setPatchRequestArmed] = useState(false);
  const [validationScript, setValidationScript] = useState<'lint' | 'build' | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [metrics, setMetrics] = useState<InferenceMetrics | null>(null);
  const [busyAction, setBusyAction] = useState<'start' | 'stop' | 'refresh' | 'model' | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [autoPreview, setAutoPreview] = useState(true);
  const [previewMessageId, setPreviewMessageId] = useState<string | null>(null);
  const [previewLayout, setPreviewLayout] = useState<PreviewLayout>(readStoredPreviewLayout);
  const [resizingWidth, setResizingWidth] = useState(false);
  const [scrapeCommands, setScrapeCommands] = useState<ScrapeCommandMeta[]>([]);
  const [showCommandsCard, setShowCommandsCard] = useState(false);
  const [autocompleteDismissed, setAutocompleteDismissed] = useState(false);
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);
  const abortRef = useRef<AbortController | null>(null);
  const validationControllerRef = useRef<AbortController | null>(null);
  const messageSaveTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const initialBrowseDoneRef = useRef(false);
  const messagesRef = useRef(messages);
  const activityIdRef = useRef(0);
  const lastObservedServiceState = useRef<string | null>(null);
  const lastStatusError = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const promptInputRef = useRef<HTMLTextAreaElement>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const previewWrapperRef = useRef<HTMLDivElement>(null);
  const followLatestRef = useRef(true);
  const hasBuildPlan = messages.some((message) => message.role === 'assistant' && message.buildPlan === true);
  const latestMessage = messages[messages.length - 1];
  const awaitingBuildClarification = latestMessage?.role === 'assistant' && latestMessage.awaitingBuildClarification === true;
  const firstPromptToken = prompt.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const isDirectHelpPrompt = firstPromptToken === '/help-scrape' || firstPromptToken === '/?';
  const slashSuggestions = useMemo(() => {
    if (autocompleteDismissed || generating || scrapeCommands.length === 0) return [];
    if (!prompt.startsWith('/')) return [];
    if (/\s/.test(prompt)) return [];
    if (prompt.slice(1).includes('/')) return [];
    const query = prompt.toLowerCase();
    return scrapeCommands.filter((item) => {
      if (item.command.toLowerCase().startsWith(query)) return true;
      return Boolean(item.aliases?.some((alias) => alias.toLowerCase().startsWith(query)));
    });
  }, [autocompleteDismissed, generating, prompt, scrapeCommands]);
  const groupedScrapeCommands = useMemo(() => {
    const groups: Array<{ category: ScrapeCommandCategory; label: string; items: ScrapeCommandMeta[] }> = [
      { category: 'deals', label: 'Deals', items: [] },
      { category: 'extract', label: 'Extract', items: [] },
      { category: 'coding', label: 'Coding', items: [] },
      { category: 'utils', label: 'Utils', items: [] },
    ];
    for (const item of scrapeCommands) {
      const target = groups.find((group) => group.category === item.category);
      if (target) target.items.push(item);
    }
    return groups.filter((group) => group.items.length > 0);
  }, [scrapeCommands]);

  const recordActivity = useCallback((title: string, detail?: string, tone: ActivityEntry['tone'] = 'normal') => {
    const entry: ActivityEntry = {
      id: ++activityIdRef.current,
      time: new Date().toLocaleTimeString(),
      title,
      detail,
      tone,
    };
    setActivity((current) => [entry, ...current].slice(0, 100));
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/jinky/status', { cache: 'no-store' });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Jinky status is unavailable.');
      const nextStatus = data as unknown as JinkyServiceStatus;
      setStatus(nextStatus);
      setStatusError(null);
      if (lastStatusError.current) recordActivity('Service status restored', undefined, 'success');
      lastStatusError.current = null;
      const observedState = nextStatus.ready ? 'ready' : nextStatus.processRunning ? 'loading' : 'stopped';
      if (lastObservedServiceState.current !== observedState) {
        if (observedState === 'ready') {
          recordActivity('Local model ready', nextStatus.loadedModelName ?? nextStatus.modelName, 'success');
          if (lastObservedServiceState.current === 'loading' && nextStatus.startedAt !== null) {
            recordActivity('Model load time measured', formatElapsed(Date.now() - nextStatus.startedAt), 'success');
          }
        }
        else if (observedState === 'loading') recordActivity('Model process is loading', 'Waiting for the local model health endpoint.');
        else if (lastObservedServiceState.current !== null) recordActivity('Local model stopped');
        lastObservedServiceState.current = observedState;
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Jinky status is unavailable.';
      setStatus(null);
      setStatusError(message);
      lastObservedServiceState.current = null;
      if (lastStatusError.current !== message) recordActivity('Service status unavailable', message, 'error');
      lastStatusError.current = message;
    }
  }, [recordActivity]);

  const browseWorkspace = useCallback(async (relativePath: string, logActivity = true) => {
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const response = await fetch('/api/jinky/workspace/files?path=' + encodeURIComponent(relativePath), { cache: 'no-store' });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not list the workspace folder.');
      const path = typeof data.path === 'string' ? data.path : '';
      const entries = Array.isArray(data.entries) ? data.entries as WorkspaceEntry[] : [];
      setWorkspaceFolder(path);
      setWorkspaceEntries(entries);
      if (logActivity) {
        recordActivity('Workspace folder listed', (path || '(root)') + ' · ' + entries.length.toLocaleString() + ' entries');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not list the workspace folder.';
      setWorkspaceError(message);
      setWorkspaceEntries([]);
      if (logActivity) recordActivity('Workspace folder list failed', message, 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  }, [recordActivity]);

  const readWorkspaceFile = useCallback(async (relativePath: string) => {
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const response = await fetch('/api/jinky/workspace/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: relativePath }),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not read the workspace file.');
      const file: WorkspaceFile = {
        path: String(data.relativePath ?? relativePath),
        content: String(data.content ?? ''),
        sourceBytes: Number(data.sourceBytes ?? 0),
        truncated: data.truncated === true,
        sha256: String(data.sha256 ?? ''),
      };
      setWorkspaceFilePath(file.path);
      const existingFiles = workspaceFiles.filter((item) => item.path !== file.path);
      if (existingFiles.length >= 5) throw new Error('You can select up to five files. Remove one before adding another.');
      if (file.content.length + existingFiles.reduce((total, item) => total + item.content.length, 0) > 12000) {
        throw new Error('Selected file context is limited to 12,000 characters total. Remove a file or choose smaller files.');
      }
      setWorkspaceFiles([...existingFiles, file]);
      setAttachWorkspaceFiles(true);
      recordActivity('Project file read', file.path + ' · ' + file.sourceBytes.toLocaleString() + ' bytes' + (file.truncated ? ' · preview/context truncated to 12,000 characters' : ''), 'success');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not read the workspace file.';
      setWorkspaceError(message);
      recordActivity('Project file read failed', message, 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  }, [recordActivity, workspaceFiles]);

  useEffect(() => {
    void refreshStatus();
    const timer = window.setInterval(() => void refreshStatus(), 3000);
    return () => {
      window.clearInterval(timer);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      abortRef.current?.abort();
      validationControllerRef.current?.abort();
    };
  }, [refreshStatus]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/scrape-commands', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { commands?: ScrapeCommandMeta[] } | null) => {
        if (!cancelled && data && Array.isArray(data.commands)) {
          setScrapeCommands(data.commands);
        }
      })
      .catch(() => {
        // ignore optional scrape-commands metadata load failure
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status?.workspacePath && !initialBrowseDoneRef.current) {
      initialBrowseDoneRef.current = true;
      void browseWorkspace('', false);
    }
  }, [status?.workspacePath, browseWorkspace]);

  useEffect(() => {
    if (!patchRequestArmed) return;
    const stillValid =
      intentSetting === 'build' &&
      profileSetting === 'implementer' &&
      attachWorkspaceFiles &&
      workspaceFiles.length > 0 &&
      workspaceFiles.every((file) => !file.truncated);
    if (!stillValid) setPatchRequestArmed(false);
  }, [patchRequestArmed, intentSetting, profileSetting, attachWorkspaceFiles, workspaceFiles]);

  useEffect(() => {
    messagesRef.current = messages;
    if (messageSaveTimerRef.current !== null) window.clearTimeout(messageSaveTimerRef.current);
    messageSaveTimerRef.current = window.setTimeout(() => {
      messageSaveTimerRef.current = null;
      try {
        localStorage.setItem(MESSAGE_STORAGE_KEY, JSON.stringify(messages));
      } catch {
        setNotice('Conversation could not be saved in this browser storage.');
      }
    }, 250);
  }, [messages]);

  useEffect(() => {
    for (let i = messagesRef.current.length - 1; i >= 0; i -= 1) {
      const msg = messagesRef.current[i];
      if (msg.role === 'assistant' && msg.state !== 'streaming' && extractPreviewArtifact(msg.content)) {
        setPreviewMessageId(msg.id);
        break;
      }
    }
  }, []);

  useEffect(() => () => {
    if (messageSaveTimerRef.current !== null) window.clearTimeout(messageSaveTimerRef.current);
    try {
      localStorage.setItem(MESSAGE_STORAGE_KEY, JSON.stringify(messagesRef.current));
    } catch {
      // Keep the latest conversation in memory when browser storage is unavailable.
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(PROMPT_STORAGE_KEY, JSON.stringify(promptHistory));
    } catch {
      setNotice('Prompt history could not be saved in this browser storage.');
    }
  }, [promptHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(PREVIEW_LAYOUT_STORAGE_KEY, JSON.stringify(previewLayout));
    } catch {
      // Ignore storage failures for preview layout preferences.
    }
  }, [previewLayout]);

  useEffect(() => {
    if (!resizingWidth) return;
    const onPointerMove = (event: PointerEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const rawPct = ((rect.right - event.clientX) / rect.width) * 100;
      const nextPct = Math.max(28, Math.min(68, Math.round(rawPct)));
      setPreviewLayout((current) => current.widthPct === nextPct ? current : { ...current, widthPct: nextPct });
    };
    const onPointerUp = () => setResizingWidth(false);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [resizingWidth]);

  useEffect(() => {
    const element = chatScrollRef.current;
    if (element && followLatestRef.current) {
      element.scrollTop = element.scrollHeight;
      setShowJumpToLatest(false);
    }
  }, [messages]);

  const selectModel = async (modelPath: string) => {
    setBusyAction('model');
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/jinky/model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modelPath }),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not switch Jinky model.');
      const nextStatus = data.status as JinkyServiceStatus | undefined;
      if (nextStatus) setStatus(nextStatus);
      const message = typeof data.message === 'string' ? data.message : 'Selected GGUF model updated.';
      setNotice(message);
      recordActivity('Model selected', nextStatus?.modelName ?? modelPath, 'success');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not switch Jinky model.';
      setError(message);
      recordActivity('Model switch failed', message, 'error');
    } finally {
      setBusyAction(null);
    }
  };

  const controlService = async (action: 'start' | 'stop') => {
    setBusyAction(action);
    setError(null);
    setNotice(null);
    recordActivity(action === 'start' ? 'Start requested' : 'Stop requested');
    try {
      const response = await fetch('/api/jinky/' + action, {
        method: 'POST',
        ...(action === 'start' && status?.modelPath
          ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modelPath: status.modelPath }) }
          : {}),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not ' + action + ' Jinky.');
      const message = typeof data.message === 'string' ? data.message : 'Jinky ' + action + ' request sent.';
      setNotice(message);
      recordActivity(action === 'start' ? 'Local model start accepted' : 'Local model stop accepted', message, 'success');
      await refreshStatus();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not ' + action + ' Jinky.';
      setError(message);
      recordActivity('Service control failed', message, 'error');
      await refreshStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const stopGeneration = () => abortRef.current?.abort();

  const clearConversation = () => {
    if (generating) abortRef.current?.abort();
    setMessages([]);
    setMetrics(null);
    setPatchRequestArmed(false);
    setPreviewMessageId(null);
    setNotice(null);
    setError(null);
    try {
      localStorage.removeItem(MESSAGE_STORAGE_KEY);
    } catch {
      // The in-memory conversation is still cleared if browser storage is unavailable.
    }
    recordActivity('Conversation cleared');
  };

  const removeMessage = (id: string) => {
    setMessages((current) => current.filter((message) => message.id !== id));
    setPreviewMessageId((current) => (current === id ? null : current));
    recordActivity('Conversation message removed');
  };

  const openPreviewForMessage = (id: string, kindLabel?: string, characterCount?: number) => {
    setPreviewMessageId(id);
    if (kindLabel && typeof characterCount === 'number') {
      recordActivity('Live app preview opened', kindLabel + ' · ' + characterCount.toLocaleString() + ' characters');
    }
    window.requestAnimationFrame(() => {
      previewWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  };

  const copyToClipboard = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedId((current) => (current === id ? null : current));
      }, 1800);
    } catch {
      setNotice('Clipboard access was denied by the browser.');
    }
  };

  const refreshSelectedFiles = async () => {
    if (workspaceFiles.length === 0 || workspaceBusy || generating || pendingPatch !== null) return;
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const refreshed: WorkspaceFile[] = [];
      for (const existing of workspaceFiles) {
        const response = await fetch('/api/jinky/workspace/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: existing.path }),
        });
        const data = await readJsonResponse(response);
        if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not refresh ' + existing.path + '.');
        refreshed.push({
          path: String(data.relativePath ?? existing.path),
          content: String(data.content ?? ''),
          sourceBytes: Number(data.sourceBytes ?? 0),
          truncated: data.truncated === true,
          sha256: String(data.sha256 ?? ''),
        });
      }
      if (refreshed.reduce((total, item) => total + item.content.length, 0) > 12000) {
        throw new Error('Refreshed selected files exceed the 12,000 character total limit. Remove a file and try again.');
      }
      setWorkspaceFiles(refreshed);
      recordActivity('Selected files refreshed', refreshed.map((file) => file.path).join(', '), 'success');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not refresh selected files.';
      setWorkspaceError(message);
      recordActivity('Selected files refresh failed', message, 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  };

  const runValidation = async (script: 'lint' | 'build') => {
    if (validationScript !== null) return;
    const command = 'npm run ' + script;
    const detail = script === 'build'
      ? 'This runs the existing Vite production build and writes generated files to dist/.'
      : 'This runs the existing TypeScript check with no output files.';
    if (!window.confirm('Run ' + command + '?\n\n' + detail + '\n\nOnly this allowlisted command will run.')) return;
    const controller = new AbortController();
    validationControllerRef.current = controller;
    setValidationScript(script);
    setValidationResult(null);
    setValidationError(null);
    recordActivity('Validation started', command);
    try {
      const response = await fetch('/api/jinky/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ script }),
        signal: controller.signal,
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The validation command could not be run.');
      const result: ValidationResult = {
        ok: data.ok === true,
        script,
        command: typeof data.command === 'string' ? data.command : command,
        exitCode: typeof data.exitCode === 'number' ? data.exitCode : null,
        signal: typeof data.signal === 'string' ? data.signal : null,
        durationMs: Number(data.durationMs ?? 0),
        output: typeof data.output === 'string' ? data.output : '',
        outputTruncated: data.outputTruncated === true,
        timedOut: data.timedOut === true,
      };
      setValidationResult(result);
      const summary = result.timedOut ? 'Timed out after 10 minutes.' : 'Exit code ' + String(result.exitCode) + ' · ' + formatElapsed(result.durationMs);
      recordActivity(result.ok ? 'Validation passed' : 'Validation failed', command + ' · ' + summary, result.ok ? 'success' : 'error');
    } catch (cause) {
      if (controller.signal.aborted) {
        recordActivity('Validation cancelled', command);
      } else {
        const message = cause instanceof Error ? cause.message : 'The validation command failed.';
        setValidationError(message);
        recordActivity('Validation could not run', message, 'error');
      }
    } finally {
      if (validationControllerRef.current === controller) validationControllerRef.current = null;
      setValidationScript(null);
    }
  };

  const cancelValidation = () => {
    if (!validationControllerRef.current) return;
    recordActivity('Validation cancellation requested');
    validationControllerRef.current.abort();
  };

  const preparePatchRequest = () => {
    if (awaitingBuildClarification || !hasBuildPlan || !attachWorkspaceFiles || workspaceFiles.length === 0 || workspaceFiles.some((file) => file.truncated)) return;
    setIntentSetting('build');
    setProfileSetting('implementer');
    setPatchRequestArmed(true);
    setPrompt('Create one standard unified Git diff that implements the accepted plan in the selected files. Change only existing selected files, preserve unrelated content, and output only the diff without Markdown fences or commentary. Do not claim that the patch has been applied.');
    setError(null);
    recordActivity('Patch request prepared', 'A build plan exists and the user selected complete source files.');
  };

  const handleChatScroll = () => {
    const element = chatScrollRef.current;
    if (!element) return;
    const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 64;
    followLatestRef.current = atBottom;
    setShowJumpToLatest(!atBottom);
  };

  const jumpToLatest = () => {
    followLatestRef.current = true;
    const element = chatScrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
    setShowJumpToLatest(false);
  };

  const applySlashTemplate = (templateText: string) => {
    setPrompt(templateText);
    setAutocompleteDismissed(true);
    setAutocompleteIndex(0);
    setShowCommandsCard(false);
    window.requestAnimationFrame(() => promptInputRef.current?.focus());
  };

  const sendPrompt = async (event: React.FormEvent) => {
    event.preventDefault();
    const promptText = prompt.trim();
    const firstToken = promptText.split(/\s+/)[0]?.toLowerCase() ?? '';
    const isDirectHelp = firstToken === '/help-scrape' || firstToken === '/?';
    if (!promptText || (!status?.ready && !isDirectHelp) || generating) return;
    if (pendingPatch) {
      setError('Review or discard the current patch before starting another request.');
      return;
    }
    const detectedRoute = resolveIntent(intentSetting, promptText);
    const route = intentSetting === 'auto' && includeHistory && awaitingBuildClarification
      ? { intent: 'build' as const, reason: 'Continuing the pending build clarification.' }
      : detectedRoute;
    const attachedFiles = attachWorkspaceFiles ? workspaceFiles : [];
    const profile = resolveProfile(profileSetting, route.intent, promptText, attachedFiles.length > 0);
    const patchRequested = patchRequestArmed && route.intent === 'build' && profile === 'implementer' && attachedFiles.length > 0 && attachedFiles.every((file) => !file.truncated);
    const webSearchEnabled = Boolean(status?.tavilyConfigured) && (useWebSearch || route.intent === 'research');
    const attachedContentLength = attachedFiles.reduce((total, file) => total + file.content.length, 0);
    if (promptText.length + attachedContentLength > 20000) {
      setError('The prompt and selected file context exceed the 20,000 character request limit. Clear the file attachment or shorten the prompt.');
      return;
    }

    const userMessage: ChatMessage = { id: makeMessageId(), role: 'user', content: promptText };
    const assistantMessage: ChatMessage = { id: makeMessageId(), role: 'assistant', content: '', state: 'streaming' };
    const priorMessages = includeHistory ? messages : [];
    const conversation = [...priorMessages, userMessage]
      .filter((message) => message.content.trim())
      .slice(-24)
      .map((message) => ({ role: message.role, content: message.content }));
    let totalCharacters = conversation.reduce((total, message) => total + message.content.length, 0);
    const characterLimit = 20000 - attachedContentLength;
    while (conversation.length > 1 && totalCharacters > characterLimit) {
      const removed = conversation.shift();
      totalCharacters -= removed?.content.length ?? 0;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    const requestStartedAt = performance.now();
    let firstTokenAt: number | null = null;
    let result = '';
    let reasoning = '';
    const usageTotals: { promptTokens: number | null; completionTokens: number | null } = {
      promptTokens: null,
      completionTokens: null,
    };
    setMessages((current) => [
      ...current.map((message) => !patchRequested && message.buildPlan ? { ...message, buildPlan: false } : message),
      userMessage,
      assistantMessage,
    ].slice(-MAX_SAVED_MESSAGES));
    setPrompt('');
    setAutocompleteDismissed(false);
    setShowCommandsCard(false);
    setPatchRequestArmed(false);
    setPromptHistory((current) => [promptText, ...current.filter((item) => item !== promptText)].slice(0, 20));
    setMetrics(null);
    setError(null);
    setNotice(null);
    setGenerating(true);
    if (!isDirectHelp) {
      recordActivity('Intent selected', route.intent + ' · ' + route.reason);
      recordActivity('Specialist profile selected', profile + ' · one local model with a deterministic role prompt');
    }
    recordActivity('Prompt submitted', promptText.length.toLocaleString() + ' characters · ' + (includeHistory ? (conversation.length - 1).toLocaleString() + ' prior history msgs' : 'fresh single turn (history excluded)'));
    if (!isDirectHelp && attachedFiles.length > 0) recordActivity('Project context selected', attachedFiles.map((file) => file.path).join(', '));
    if (!isDirectHelp && webSearchEnabled) recordActivity('Tavily web search requested', 'Searching the web via server-side TAVILY_API_KEY.');
    if (!isDirectHelp && patchRequested) recordActivity('Patch mode enabled', 'The user requested a patch after a build plan.');

    try {
      const response = await fetch('/api/jinky/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: conversation,
          intent: route.intent,
          profile,
          patchRequested,
          webSearch: webSearchEnabled,
          enableThinking: Boolean(status?.selectedModelIsQwen3 && enableThinking),
          attachedFiles: attachedFiles.map((file) => ({ path: file.path, sha256: file.sha256 })),
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = await readJsonResponse(response);
        throw new Error(typeof data.error === 'string' ? data.error : 'Inference request failed with HTTP ' + response.status + '.');
      }
      if (!response.body) throw new Error('Jinky returned no response stream.');
      if (!isDirectHelp) {
        recordActivity('Model response stream opened', 'The local inference server accepted the conversation.');
        if (attachedFiles.length > 0) recordActivity('Project context sent to model', attachedFiles.map((file) => file.path).join(', '), 'success');
      }

      const decoder = new TextDecoder();
      const reader = response.body.getReader();
      let buffer = '';
      const processEventLine = (line: string) => {
        if (!line.startsWith('data:')) return;
        const payloadText = line.slice(5).trim();
        if (!payloadText || payloadText === '[DONE]') return;
        const payload = JSON.parse(payloadText) as {
          error?: string;
          panelforge_scrape?: { command?: string; direct?: boolean; cached?: boolean; sourceUrl?: string; chars?: number; error?: string };
          panelforge_search?: { query?: string; results?: Array<{ title?: unknown; url?: unknown }> };
          choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number };
        };
        if (payload.error) throw new Error(payload.error);
        if (payload.panelforge_scrape) {
          const scrapeMeta = payload.panelforge_scrape;
          const cmdLabel = scrapeMeta.command || 'slash command';
          if (scrapeMeta.error) {
            recordActivity('Slash command blocked or failed', cmdLabel + ' · ' + scrapeMeta.error, 'error');
          } else if (scrapeMeta.direct) {
            recordActivity('Slash command executed', cmdLabel + ' · 0 LLM tokens used', 'success');
          } else {
            recordActivity(
              'Web scrape completed',
              cmdLabel + ' · ' + (scrapeMeta.cached ? '5m cache hit' : 'live fetch') + (typeof scrapeMeta.chars === 'number' ? ' · ' + scrapeMeta.chars.toLocaleString() + ' chars' : ''),
              'success',
            );
          }
          if (!scrapeMeta.direct && typeof scrapeMeta.sourceUrl === 'string' && isSafeHttpUrl(scrapeMeta.sourceUrl)) {
            setMessages((current) => current.map((message) =>
              message.id === assistantMessage.id
                ? { ...message, sources: [{ title: cmdLabel + ' source', url: scrapeMeta.sourceUrl! }] }
                : message,
            ));
          }
        }
        if (payload.panelforge_search && Array.isArray(payload.panelforge_search.results)) {
          const validSources: WebSource[] = payload.panelforge_search.results
            .filter((item): item is { title: string; url: string } =>
              Boolean(item) && typeof item.url === 'string' && isSafeHttpUrl(item.url),
            )
            .map((item) => ({
              title: typeof item.title === 'string' && item.title.trim() ? item.title.trim() : item.url,
              url: item.url,
            }));
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, sources: validSources } : message,
          ));
          recordActivity(
            'Tavily web search completed',
            validSources.length.toLocaleString() + ' source' + (validSources.length === 1 ? '' : 's') + ' added as context',
            validSources.length > 0 ? 'success' : 'normal',
          );
        }
        const deltaReasoning = payload.choices?.[0]?.delta?.reasoning_content;
        if (typeof deltaReasoning === 'string' && deltaReasoning.length > 0) {
          if (firstTokenAt === null) {
            firstTokenAt = performance.now();
            recordActivity('First model token received', 'Measured from the browser stream.', 'success');
          }
          reasoning += deltaReasoning;
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, reasoning } : message,
          ));
        }
        const content = payload.choices?.[0]?.delta?.content;
        if (typeof content === 'string' && content.length > 0) {
          if (firstTokenAt === null) {
            firstTokenAt = performance.now();
            recordActivity('First response text received', 'Measured from the browser stream.', 'success');
          }
          result += content;
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, content: result } : message,
          ));
        }
        if (typeof payload.usage?.prompt_tokens === 'number') usageTotals.promptTokens = payload.usage.prompt_tokens;
        if (typeof payload.usage?.completion_tokens === 'number') usageTotals.completionTokens = payload.usage.completion_tokens;
      };

      while (true) {
        const { done, value } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) processEventLine(line);
        if (done) break;
      }
      if (buffer) processEventLine(buffer);

      const completedAt = performance.now();
      const totalTimeMs = completedAt - requestStartedAt;
      const decodeTimeSeconds = firstTokenAt === null ? 0 : (completedAt - firstTokenAt) / 1000;
      const tokensPerSecond = usageTotals.completionTokens !== null && decodeTimeSeconds > 0
        ? usageTotals.completionTokens / decodeTimeSeconds
        : null;
      setMetrics({
        promptTokens: usageTotals.promptTokens,
        completionTokens: usageTotals.completionTokens,
        tokensPerSecond,
        timeToFirstTokenMs: firstTokenAt === null ? null : firstTokenAt - requestStartedAt,
        totalTimeMs,
      });
      const splitFinal = splitThinkTags(result, reasoning);
      const cleanResult = splitFinal.content;
      const cleanReasoning = splitFinal.reasoning;
      const generatedArtifact = extractPreviewArtifact(cleanResult);
      const isWorkspaceBuildPlan = route.intent === 'build' && !patchRequested && Boolean(cleanResult.trim()) && !cleanResult.trim().endsWith('?') && (!generatedArtifact || attachedFiles.length > 0);
      setMessages((current) => current.map((message) =>
        message.id === assistantMessage.id
          ? {
            ...message,
            content: cleanResult,
            ...(cleanReasoning ? { reasoning: cleanReasoning } : {}),
            state: undefined,
            buildPlan: isWorkspaceBuildPlan,
            awaitingBuildClarification: route.intent === 'build' && !patchRequested && cleanResult.trim().endsWith('?'),
          }
          : message,
      ));
      recordActivity('Response completed', usageTotals.completionTokens === null ? 'Runtime token usage was not reported.' : usageTotals.completionTokens.toLocaleString() + ' output tokens reported by the runtime.', 'success');
      if (generatedArtifact && autoPreview) {
        setPreviewMessageId(assistantMessage.id);
        recordActivity('Live app preview opened', generatedArtifact.kindLabel + ' · ' + generatedArtifact.characterCount.toLocaleString() + ' characters', 'success');
        if (previewLayout.dockMode === 'bottom') {
          window.requestAnimationFrame(() => previewWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
        }
      }
      if (route.intent === 'build' && !patchRequested && cleanResult.trim() && (cleanResult.trim().endsWith('?') || !generatedArtifact || attachedFiles.length > 0)) {
        const asksClarification = cleanResult.trim().endsWith('?');
        recordActivity(asksClarification ? 'Build clarification requested' : 'Build planning response received', asksClarification ? 'Answer the clarification before requesting a patch.' : 'Review this response before requesting a patch.');
      }
      if (!cleanResult && !cleanReasoning) setNotice('The local server completed without visible text output.');
      else if (!cleanResult && cleanReasoning) setNotice('The model emitted only thinking output before finishing.');
      const proposedPatch = extractUnifiedDiffProposal(cleanResult);
      if (patchRequested && !proposedPatch) {
        setNotice('Jinky returned no unified diff. No project files were changed.');
        recordActivity('No patch draft returned', 'The response contained no unified diff; nothing was sent for patch review.');
      }
      if (patchRequested && route.intent === 'build' && profile === 'implementer' && attachedFiles.length > 0 && attachedFiles.every((file) => !file.truncated) && proposedPatch) {
        const draft: PendingPatch = { files: attachedFiles.map((file) => ({ path: file.path, baseHash: file.sha256 })), patch: proposedPatch, state: 'checking' };
        setPendingPatch(draft);
        recordActivity('Patch draft received', attachedFiles.map((file) => file.path).join(', '));
        try {
          const previewResponse = await fetch('/api/jinky/workspace/preview-patch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files: draft.files, patch: proposedPatch }),
          });
          const previewData = await readJsonResponse(previewResponse);
          if (!previewResponse.ok) throw new Error(typeof previewData.error === 'string' ? previewData.error : 'Patch review failed.');
          const changedFiles = Array.isArray(previewData.files) ? previewData.files as Array<{ path: string; baseHash: string }> : [];
          if (changedFiles.length === 0 || changedFiles.some((file) => typeof file.path !== 'string' || typeof file.baseHash !== 'string')) throw new Error('Patch review returned no valid changed-file list.');
          setPendingPatch({ ...draft, files: changedFiles, state: 'ready' });
          recordActivity('Patch applies cleanly', changedFiles.map((file) => file.path).join(', '), 'success');
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : 'Patch review failed.';
          setPendingPatch({ ...draft, state: 'error', error: message });
          recordActivity('Patch review failed', message, 'error');
        }
      }
    } catch (cause) {
      if (controller.signal.aborted) {
        setMessages((current) => current.map((message) =>
          message.id === assistantMessage.id ? { ...message, state: result ? 'stopped' : 'interrupted' } : message,
        ));
        setNotice('Generation stopped.');
        recordActivity('Generation stopped', result ? 'Partial response retained.' : 'No response text arrived before stopping.');
      } else {
        const message = cause instanceof Error ? cause.message : 'Jinky generation failed.';
        setError(message);
        setMessages((current) => current.map((item) =>
          item.id === assistantMessage.id ? { ...item, state: 'failed' } : item,
        ));
        recordActivity('Generation failed', message, 'error');
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
      void refreshStatus();
    }
  };

  const applyReviewedPatch = async () => {
    if (!pendingPatch || pendingPatch.state !== 'ready') return;
    const changedPaths = pendingPatch.files.map((file) => file.path);
    const confirmed = window.confirm('Apply this reviewed patch to these files?\n\n' + changedPaths.join('\n') + '\n\nThis will modify the listed project files.');
    if (!confirmed) return;
    setPendingPatch({ ...pendingPatch, state: 'applying' });
    recordActivity('User approved patch', changedPaths.join(', '));
    try {
      const response = await fetch('/api/jinky/workspace/apply-patch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: pendingPatch.files, patch: pendingPatch.patch, approved: true }),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The reviewed patch could not be applied.');
      const updatedFiles = Array.isArray(data.files) ? data.files as WorkspaceFile[] : [];
      if (updatedFiles.length !== pendingPatch.files.length || updatedFiles.some((file) => typeof file.path !== 'string' || typeof file.content !== 'string' || typeof file.sourceBytes !== 'number' || typeof file.truncated !== 'boolean' || typeof file.sha256 !== 'string')) throw new Error('The server applied the patch but returned an incomplete updated-file list.');
      setWorkspaceFiles((current) => current.map((file) => updatedFiles.find((updated) => updated.path === file.path) ?? file));
      setPendingPatch(null);
      setNotice(typeof data.message === 'string' ? data.message : 'The reviewed patch was applied.');
      recordActivity('Project files updated', changedPaths.join(', '), 'success');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The reviewed patch could not be applied.';
      setPendingPatch({ ...pendingPatch, state: 'error', error: message });
      setError(message);
      recordActivity('Patch application failed', message, 'error');
    }
  };

  const statusLabel = !status
    ? statusError?.includes('Restart PanelForge') ? 'Restart PanelForge' : 'Checking service…'
    : !status.runtimeExists || !status.modelExists
      ? 'Required local files missing'
      : status.ready
        ? 'Ready'
        : status.lastError
          ? 'Startup error'
          : status.processRunning
            ? 'Loading model' + (status.startedAt !== null ? ' · ' + formatElapsed(Date.now() - status.startedAt) : '')
            : 'Stopped';
  const statusColor = status?.ready ? 'text-emerald-300' : status?.processRunning ? 'text-amber-300' : 'text-slate-400';

  const previewArtifactsById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof extractPreviewArtifact>>();
    for (const message of messages) {
      if (message.role === 'assistant' && message.state !== 'streaming') {
        const artifact = extractPreviewArtifact(message.content);
        if (artifact) map.set(message.id, artifact);
      }
    }
    return map;
  }, [messages]);

  const latestPreviewableMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (previewArtifactsById.has(messages[i].id)) return messages[i].id;
    }
    return null;
  }, [messages, previewArtifactsById]);

  const activePreviewMessage = previewMessageId
    ? messages.find((message) => message.id === previewMessageId) ?? null
    : null;
  const activePreviewArtifact = activePreviewMessage ? (previewArtifactsById.get(activePreviewMessage.id) ?? null) : null;
  const previewOpen = Boolean(activePreviewMessage && activePreviewArtifact);
  const sideDocked = previewOpen && previewLayout.dockMode === 'right';

  return (
    <main className="flex-1 min-h-0 overflow-y-auto bg-[#0A0C10] p-6">
      <div className={(sideDocked ? 'max-w-[1680px]' : 'max-w-6xl') + ' mx-auto space-y-5'}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-300"><Bot className="h-5 w-5" /></div>
            <div>
              <h1 className="text-lg font-semibold text-slate-100">Jinky · Local Assistant</h1>
              <p className="text-xs text-slate-400">Private local inference through the existing llama.cpp runtime.</p>
            </div>
          </div>
          <button onClick={clearConversation} disabled={messages.length === 0 && !generating} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 disabled:opacity-40">
            <Trash2 className="h-3.5 w-3.5" /> Clear conversation
          </button>
        </header>

        <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-slate-400">Service status</div>
              <div className={'mt-1 text-sm font-semibold ' + statusColor} role="status">{statusLabel}</div>
              {status?.ready && !status.managedByPanelForge && <div className="mt-1 text-[11px] text-slate-500">Connected to an existing local llama.cpp service.</div>}
              {status?.ready && status.loadedModelName && <div className="mt-1 text-[11px] text-slate-500">Server-reported model: {status.loadedModelName}</div>}
              {status?.lastError && <div className="mt-1 max-w-2xl text-[11px] text-red-300">{status.lastError}</div>}
              {status?.diagnostics && !status?.ready && <div className="mt-1 max-w-2xl text-[10px] text-slate-500 break-words">{status.diagnostics}</div>}
              {statusError && <div role="alert" className="mt-1 max-w-2xl text-[11px] text-amber-300">{statusError}</div>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => void refreshStatus()} disabled={busyAction !== null} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-3 py-2 text-xs text-slate-200 disabled:opacity-50">
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
              {!status?.processRunning ? (
                <button onClick={() => void controlService('start')} disabled={busyAction !== null || !status?.runtimeExists || !status?.modelExists || status?.ready} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                  <Play className="h-3.5 w-3.5" /> {busyAction === 'start' ? 'Starting…' : 'Start Jinky'}
                </button>
              ) : (
                <button onClick={() => void controlService('stop')} disabled={busyAction !== null} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-3 py-2 text-xs text-slate-200 disabled:opacity-50">
                  <CircleStop className="h-3.5 w-3.5" /> {busyAction === 'stop' ? 'Stopping…' : 'Stop Jinky'}
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wide text-slate-500">Model file</span>
                {status?.availableModels && status.availableModels.length > 0 && (
                  <span className="text-[10px] text-slate-400">{status.availableModels.length} GGUF found</span>
                )}
              </div>
              {status?.availableModels && status.availableModels.length > 0 && (
                <select
                  aria-label="Select local GGUF model"
                  value={status.modelPath}
                  onChange={(event) => void selectModel(event.target.value)}
                  disabled={busyAction !== null || status.processRunning || status.ready}
                  className="mt-1.5 w-full rounded-md border border-slate-700 bg-[#11151C] px-2.5 py-1.5 text-xs text-slate-100 disabled:opacity-60"
                >
                  {status.availableModels.map((model) => {
                    const sizeText = formatGigabytes(model.sizeBytes);
                    return (
                      <option key={model.path} value={model.path}>
                        {model.fileName}{sizeText ? ` (${sizeText})` : ''}
                      </option>
                    );
                  })}
                </select>
              )}
              <div className="mt-1.5 break-all text-xs text-slate-200">{status?.modelPath ?? 'Checking…'}</div>
              {status && !status.modelExists && <div className="mt-1 text-[10px] text-red-300">Model file not found. No model was copied or downloaded.</div>}
              {status?.modelExists && (
                <div className="mt-1 text-[10px] text-emerald-400">
                  {status.processRunning || status.ready
                    ? 'Active in llama.cpp. Stop Jinky to switch to another GGUF model.'
                    : `Present locally (${formatGigabytes(status.modelSizeBytes) ?? 'size unknown'}); loaded only after Start Jinky.`}
                </div>
              )}
              {status?.modelsDir && (
                <div className="mt-1 break-all text-[10px] text-slate-500">
                  Models folder: {status.modelsDir} (click Refresh after adding a .gguf file)
                </div>
              )}
            </div>
            <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">llama.cpp server</div>
              <div className="mt-1 break-all text-xs text-slate-200">{status?.runtimePath ?? 'Checking…'}</div>
              <div className="mt-1 text-[10px] text-slate-500">Local API: {status?.apiUrl ?? 'checking'}</div>
              {status?.runtimeExists && <div className="mt-1 text-[10px] text-emerald-400">Runtime executable is present; startup errors report unavailable dependencies.</div>}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-md border border-slate-800 bg-[#0D1016] p-3 text-[11px] text-slate-400">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>
              Configured start profile: {status?.configuredGpuLayers ?? 28} GPU layers, {status?.configuredContextSize ?? 4096} context, {status?.configuredCpuThreads ?? 6} CPU threads. These are launch settings, not measured performance. Starting loads {formatGigabytes(status?.modelSizeBytes) ? `the ${formatGigabytes(status?.modelSizeBytes)} model` : 'the selected model'} and uses system memory and GPU resources.
              {status?.selectedModelIsQwen3 ? ' Qwen3 model active: thinking is toggled below in the prompt bar.' : ''}
            </span>
          </div>
        </section>

        <div ref={splitContainerRef} className={sideDocked ? 'flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-0' : 'space-y-5'}>
          <div className={sideDocked ? 'min-w-0 flex-1 space-y-4 lg:pr-2' : 'space-y-5'}>
            <div className={sideDocked ? 'grid gap-4 xl:grid-cols-[minmax(0,1fr)_280px]' : 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]'}>
              <section className="min-w-0 rounded-xl border border-slate-800 bg-[#11151C] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Conversation</h2>
                <p className="mt-1 text-[11px] text-slate-500">
                  {includeHistory
                    ? 'Recent messages stay in this browser and are sent as context unless you toggle off history or clear them.'
                    : 'Fresh turn mode: prior messages stay visible here but are NOT sent to the model.'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {generating && <span className="text-[10px] text-amber-300">Generating from the local model…</span>}
                {!activePreviewArtifact && latestPreviewableMessageId && (
                  <button
                    type="button"
                    onClick={() => {
                      const artifact = previewArtifactsById.get(latestPreviewableMessageId);
                      openPreviewForMessage(latestPreviewableMessageId, artifact?.kindLabel, artifact?.characterCount);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200 hover:bg-red-500/20"
                  >
                    <AppWindow className="h-3 w-3" /> Open app preview
                  </button>
                )}
                <button type="button" onClick={clearConversation} disabled={messages.length === 0 && !generating} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                  <Trash2 className="h-3 w-3" /> Clear conversation
                </button>
              </div>
            </div>

            <div ref={chatScrollRef} onScroll={handleChatScroll} className="relative h-[380px] overflow-y-auto rounded-md border border-slate-800 bg-[#0D1016] p-3">
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">Start Jinky, then send a prompt to begin a conversation.</div>
              ) : (
                <div className="space-y-3">
                  {messages.map((message) => {
                    const parsed = message.role === 'assistant'
                      ? splitThinkTags(message.content, message.reasoning)
                      : { reasoning: '', content: message.content };
                    return (
                    <article key={message.id} className={'rounded-md border p-3 ' + (message.role === 'user' ? 'border-slate-700 bg-[#151A23]' : 'border-red-500/20 bg-red-500/[0.04]')}>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className={'text-[10px] font-semibold uppercase tracking-wide ' + (message.role === 'user' ? 'text-slate-400' : 'text-red-300')}>{message.role === 'user' ? 'You' : 'Jinky'}</span>
                        <div className="flex items-center gap-2.5">
                          {message.state && <span className="text-[10px] text-amber-300">{message.state === 'streaming' ? 'Streaming…' : message.state === 'stopped' ? 'Stopped' : message.state === 'failed' ? 'Failed' : 'Interrupted'}</span>}
                          {previewArtifactsById.has(message.id) && (
                            <button
                              type="button"
                              onClick={() => {
                                const artifact = previewArtifactsById.get(message.id);
                                openPreviewForMessage(message.id, artifact?.kindLabel, artifact?.characterCount);
                              }}
                              className={'inline-flex items-center gap-1 text-[10px] ' + (previewMessageId === message.id ? 'text-red-300 font-medium' : 'text-slate-400 hover:text-slate-200')}
                            >
                              <Eye className="h-3 w-3" /> {previewMessageId === message.id ? 'Previewing' : 'Preview app'}
                            </button>
                          )}
                          {parsed.content && message.state !== 'streaming' && (
                            <button type="button" onClick={() => void copyToClipboard('msg-' + message.id, parsed.content)} className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200">
                              {copiedId === 'msg-' + message.id ? <><Check className="h-3 w-3 text-emerald-300" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
                            </button>
                          )}
                          {message.state !== 'streaming' && (
                            <button type="button" onClick={() => removeMessage(message.id)} title="Remove this message from conversation history" className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-red-300">
                              <X className="h-3 w-3" /> Remove
                            </button>
                          )}
                        </div>
                      </div>
                      {parsed.reasoning && (
                        <details className="mb-2 rounded border border-slate-800 bg-[#0A0C10] px-2.5 py-1.5 text-[11px] text-slate-400">
                          <summary className="cursor-pointer text-[10px] text-slate-400 hover:text-slate-200">
                            Model thinking output ({parsed.reasoning.length.toLocaleString()} chars)
                          </summary>
                          <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-[11px] leading-relaxed text-slate-400">{parsed.reasoning}</pre>
                        </details>
                      )}
                      {parsed.content && <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-200">{parsed.content}</pre>}
                      {message.sources && message.sources.length > 0 && (
                        <div className="mt-2.5 border-t border-slate-800/80 pt-2">
                          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-medium text-emerald-300">
                            <Globe className="h-3 w-3" /> Tavily web search sources
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {message.sources.map((source, index) => (
                              <a
                                key={source.url + String(index)}
                                href={source.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex max-w-full items-center gap-1 rounded border border-slate-700 bg-[#0D1016] px-2 py-0.5 text-[10px] text-slate-300 hover:border-emerald-500/40 hover:text-emerald-200"
                              >
                                <span className="truncate max-w-[260px]">{source.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 shrink-0 text-slate-500" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                      {!parsed.content && message.role === 'assistant' && message.state === 'streaming' && (
                        <div className="text-xs text-slate-500">{parsed.reasoning ? 'Thinking…' : 'Waiting for response text…'}</div>
                      )}
                    </article>
                    );
                  })}
                </div>
              )}
            </div>
            {showJumpToLatest && <button onClick={jumpToLatest} className="mt-2 text-[11px] text-red-300 hover:text-red-200">Jump to latest response</button>}

            <form onSubmit={sendPrompt} className="relative mt-3 space-y-2">
              {slashSuggestions.length > 0 && (
                <div role="listbox" aria-label="Slash commands" className="rounded-md border border-slate-700 bg-[#0D1016] p-1.5 shadow-lg">
                  <div className="mb-1 flex items-center justify-between px-2 text-[10px] text-slate-500">
                    <span>Slash commands · Tab or Enter to insert · Esc to dismiss</span>
                    <span>{slashSuggestions.length} match{slashSuggestions.length === 1 ? '' : 'es'}</span>
                  </div>
                  <div className="max-h-52 space-y-0.5 overflow-y-auto">
                    {slashSuggestions.map((item, index) => {
                      const active = index === Math.min(autocompleteIndex, slashSuggestions.length - 1);
                      return (
                        <button
                          key={item.command}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => applySlashTemplate(item.command === '/help-scrape' ? '/help-scrape' : `${item.command} `)}
                          className={'flex w-full items-start justify-between gap-3 rounded px-2 py-1.5 text-left text-xs transition-colors ' + (active ? 'bg-slate-800/90 text-slate-100' : 'text-slate-300 hover:bg-slate-800/50')}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-semibold text-red-300">{item.syntax}</span>
                              <span className="text-[10px] text-slate-500">{item.category}</span>
                            </div>
                            <p className="truncate text-[11px] text-slate-400">{item.description}</p>
                          </div>
                          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-slate-500">Insert</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {showCommandsCard && (
                <section aria-label="Slash-command reference" className="rounded-md border border-slate-700 bg-[#0D1016] p-3">
                  <div className="mb-2 flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                    <div>
                      <h3 className="text-xs font-semibold text-slate-200">Slash Commands</h3>
                      <p className="text-[10px] text-slate-500">Runs only on exact leading slash commands. Forces thinking off for fast output; type /help-scrape for 0-token cheat sheet.</p>
                    </div>
                    <button type="button" onClick={() => setShowCommandsCard(false)} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0">
                      <X className="h-3 w-3" /> Close
                    </button>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    {groupedScrapeCommands.map((group) => (
                      <div key={group.category} className="space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-300">{group.label}</div>
                        <div className="space-y-1.5">
                          {group.items.map((item) => (
                            <div key={item.command} className="flex items-start justify-between gap-2 border-t border-slate-800/70 pt-1.5 first:border-t-0 first:pt-0">
                              <div className="min-w-0">
                                <div className="font-mono text-[11px] text-red-300">
                                  {item.syntax}
                                  {item.aliases?.length ? <span className="ml-1.5 text-[10px] text-slate-500">({item.aliases.join(', ')})</span> : null}
                                </div>
                                <div className="text-[10px] text-slate-400">{item.description}</div>
                              </div>
                              <button
                                type="button"
                                onClick={() => applySlashTemplate(item.example)}
                                className="shrink-0 whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800"
                              >
                                Example
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <textarea
                ref={promptInputRef}
                value={prompt}
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setPrompt(nextValue);
                  setAutocompleteDismissed(false);
                  setAutocompleteIndex(0);
                }}
                onKeyDown={(event) => {
                  if (slashSuggestions.length > 0) {
                    if (event.key === 'ArrowDown') {
                      event.preventDefault();
                      setAutocompleteIndex((current) => (current + 1) % slashSuggestions.length);
                      return;
                    }
                    if (event.key === 'ArrowUp') {
                      event.preventDefault();
                      setAutocompleteIndex((current) => (current - 1 + slashSuggestions.length) % slashSuggestions.length);
                      return;
                    }
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      setAutocompleteDismissed(true);
                      return;
                    }
                    if (event.key === 'Tab' || (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.shiftKey)) {
                      const picked = slashSuggestions[Math.min(autocompleteIndex, slashSuggestions.length - 1)];
                      if (picked) {
                        event.preventDefault();
                        applySlashTemplate(picked.command === '/help-scrape' ? '/help-scrape' : `${picked.command} `);
                        return;
                      }
                    }
                  }
                  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && (status?.ready || isDirectHelpPrompt) && prompt.trim() && !generating && pendingPatch === null) {
                    event.preventDefault();
                    void sendPrompt(event);
                  }
                }}
                maxLength={20000}
                rows={3}
                placeholder="Ask Jinky a question, enter a prompt, or type / for scrape commands… (Ctrl+Enter to send)"
                className="w-full resize-y rounded-md border border-slate-800 bg-[#0D1016] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="jinky-intent" className="text-[10px] text-slate-500">Task mode</label>
                <select id="jinky-intent" value={intentSetting} onChange={(event) => setIntentSetting(event.target.value as IntentSetting)} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  <option value="auto">Auto route</option>
                  <option value="question">Question</option>
                  <option value="explanation">Explanation</option>
                  <option value="research">Research</option>
                  <option value="plan">Plan only</option>
                  <option value="build">Build / edit plan</option>
                </select>
                <label htmlFor="jinky-profile" className="text-[10px] text-slate-500">Role</label>
                <select id="jinky-profile" value={profileSetting} onChange={(event) => setProfileSetting(event.target.value as JinkyProfile)} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  <option value="auto">Automatic role</option>
                  <option value="analyst">Request analyst</option>
                  <option value="planner">Planner</option>
                  <option value="repository-explorer">Repository explorer</option>
                  <option value="frontend-specialist">Frontend specialist</option>
                  <option value="backend-sensor-specialist">Backend / sensor specialist</option>
                  <option value="implementer">Implementer</option>
                  <option value="verifier-reviewer">Verifier / reviewer</option>
                </select>
                <span className="text-[10px] text-slate-600">Role prompts guide one model; they do not grant extra tools or scan more files.</span>
                {resolveIntent(intentSetting, prompt).intent === 'research' && (
                  status?.tavilyConfigured
                    ? <span className="text-[10px] text-emerald-300">Tavily web search is configured and will run for this Research request.</span>
                    : <span className="text-[10px] text-amber-300">Tavily web search is not configured (optional TAVILY_API_KEY in .env); Jinky can use only this conversation.</span>
                )}
                {(awaitingBuildClarification || resolveIntent(intentSetting, prompt).intent === 'build') && (
                  <span className="inline-flex items-center gap-2 text-[10px] text-slate-500">
                    <span>{patchRequestArmed ? 'Patch request is ready to send.' : awaitingBuildClarification ? 'Answer Jinky’s clarification before requesting a patch.' : hasBuildPlan ? 'Build plan available. Select complete files, then prepare a patch request.' : 'Jinky will return a plan or clarification first. You can request a patch after reviewing that response.'}</span>
                    {patchRequestArmed && (
                      <button type="button" onClick={() => { setPatchRequestArmed(false); recordActivity('Patch mode cancelled'); }} className="inline-flex items-center gap-1 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800">
                        <X className="h-2.5 w-2.5" /> Cancel patch mode
                      </button>
                    )}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[10px] text-slate-500">{prompt.length.toLocaleString()} / 20,000 characters</span>
                  <button
                    type="button"
                    onClick={() => setShowCommandsCard((current) => !current)}
                    aria-expanded={showCommandsCard}
                    className={'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 transition-colors ' + (showCommandsCard ? 'border-red-500/50 bg-red-500/10 text-red-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
                  >
                    <HelpCircle className="h-3 w-3" /> Commands
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input type="checkbox" checked={includeHistory} onChange={(event) => setIncludeHistory(event.target.checked)} disabled={generating} />
                    Include chat history ({messages.filter((m) => m.content.trim()).length})
                  </label>
                  {status?.tavilyConfigured && (
                    <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                      <input
                        type="checkbox"
                        checked={useWebSearch || resolveIntent(intentSetting, prompt).intent === 'research'}
                        disabled={generating || resolveIntent(intentSetting, prompt).intent === 'research'}
                        onChange={(event) => setUseWebSearch(event.target.checked)}
                      />
                      <Globe className="h-3 w-3 text-emerald-300" />
                      Web search (Tavily)
                    </label>
                  )}
                  {status?.selectedModelIsQwen3 && (
                    <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                      <input
                        type="checkbox"
                        checked={enableThinking}
                        disabled={generating}
                        onChange={(event) => setEnableThinking(event.target.checked)}
                      />
                      Qwen3 thinking (&lt;think&gt;)
                    </label>
                  )}
                </div>
                {generating ? (
                  <button type="button" onClick={stopGeneration} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-200 whitespace-nowrap shrink-0"><Square className="h-3 w-3" /> Stop generation</button>
                ) : (
                  <button type="submit" disabled={!prompt.trim() || (!status?.ready && !isDirectHelpPrompt) || pendingPatch !== null} className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 whitespace-nowrap shrink-0"><Send className="h-3.5 w-3.5" /> Send prompt</button>
                )}
              </div>
            </form>

            {pendingPatch && <section className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/[0.04] p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-amber-200">Review proposed patch · {pendingPatch.files.length} file{pendingPatch.files.length === 1 ? '' : 's'}</h3>
                  <p className="mt-1 break-all text-[10px] text-slate-400">{pendingPatch.files.map((file) => file.path).join(', ')}. This exact diff has not been written; PanelForge checked it against the unchanged source files.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => void copyToClipboard('pending-patch', pendingPatch.patch)} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800">
                    {copiedId === 'pending-patch' ? <><Check className="h-3 w-3 text-emerald-300" /> Copied</> : <><Copy className="h-3 w-3" /> Copy diff</>}
                  </button>
                  <span className={'text-[10px] ' + (pendingPatch.state === 'ready' ? 'text-emerald-300' : pendingPatch.state === 'error' ? 'text-red-300' : 'text-amber-300')}>
                    {pendingPatch.state === 'checking' ? 'Checking diff…' : pendingPatch.state === 'ready' ? 'Ready for your approval' : pendingPatch.state === 'applying' ? 'Applying approved patch…' : 'Review failed'}
                  </span>
                </div>
              </div>
              {pendingPatch.error && <p role="alert" className="mt-2 text-[10px] text-red-300">{pendingPatch.error}</p>}
              <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-slate-800 bg-[#0D1016] p-2 font-mono text-[10px] leading-relaxed">
                {pendingPatch.patch.split(/\r?\n/).map((line, index) => {
                  const tone = line.startsWith('diff --git ') || line.startsWith('--- ') || line.startsWith('+++ ')
                    ? 'text-slate-100 font-semibold'
                    : line.startsWith('@@ ')
                      ? 'text-sky-300'
                      : line.startsWith('+')
                        ? 'text-emerald-300 bg-emerald-500/10'
                        : line.startsWith('-')
                          ? 'text-red-300 bg-red-500/10'
                          : 'text-slate-400';
                  return <div key={index} className={tone}>{line || ' '}</div>;
                })}
              </pre>
              <div className="mt-2 flex flex-wrap justify-end gap-2">
                <button onClick={() => { setPendingPatch(null); recordActivity('Patch draft discarded', pendingPatch.files.map((file) => file.path).join(', ')); }} disabled={pendingPatch.state === 'checking' || pendingPatch.state === 'applying'} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-300 disabled:opacity-50">Discard draft</button>
                <button onClick={() => void applyReviewedPatch()} disabled={pendingPatch.state !== 'ready'} className="rounded-md bg-emerald-700 px-2.5 py-1.5 text-[10px] font-semibold text-white disabled:opacity-50">Apply reviewed patch</button>
              </div>
            </section>}

            <details className="mt-3 rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <summary className="cursor-pointer text-[11px] font-medium text-slate-400">Recent prompts ({promptHistory.length})</summary>
              <div className="mt-2 space-y-1">
                {promptHistory.length === 0 ? <div className="text-[10px] text-slate-500">Prompts you send will appear here.</div> : promptHistory.map((item, index) => (
                  <button key={String(index) + item} onClick={() => setPrompt(item)} className="block w-full rounded px-2 py-1.5 text-left text-[10px] text-slate-300 hover:bg-slate-800">{item}</button>
                ))}
                {promptHistory.length > 0 && <button onClick={() => { setPromptHistory([]); localStorage.removeItem(PROMPT_STORAGE_KEY); }} className="mt-1 text-[10px] text-red-300">Clear prompt history</button>}
              </div>
            </details>

            {error && <p role="alert" className="mt-3 rounded-md border border-red-500/30 bg-red-500/10 p-2.5 text-xs text-red-300">{error}</p>}
            {notice && <p role="status" className="mt-3 rounded-md border border-slate-700 bg-[#0D1016] p-2.5 text-xs text-slate-300">{notice}</p>}

            {metrics && (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  ['Prompt tokens', metrics.promptTokens === null ? 'Not reported' : metrics.promptTokens.toLocaleString()],
                  ['Output tokens', metrics.completionTokens === null ? 'Not reported' : metrics.completionTokens.toLocaleString()],
                  ['Output speed', metrics.tokensPerSecond === null ? 'Not reported' : metrics.tokensPerSecond.toFixed(2) + ' tokens/s'],
                  ['Time to first token', metrics.timeToFirstTokenMs === null ? 'Unavailable' : (metrics.timeToFirstTokenMs / 1000).toFixed(2) + ' s'],
                  ['Total request time', (metrics.totalTimeMs / 1000).toFixed(2) + ' s'],
                  ['API charge', '$0 · local inference'],
                  ['Context used', 'Not reported by runtime'],
                ].map(([label, value]) => <div key={label} className="rounded-md border border-slate-800 bg-[#0D1016] p-2"><div className="text-[9px] uppercase tracking-wide text-slate-500">{label}</div><div className="mt-1 text-xs tabular-nums text-slate-200">{value}</div></div>)}
              </div>
            )}
          </section>

          <aside className="space-y-4">
            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <div className="mb-3 flex items-center gap-2"><Activity className="h-4 w-4 text-red-300" /><h2 className="text-sm font-semibold text-slate-100">Activity</h2></div>
              <p className="mb-3 text-[10px] text-slate-500">Events come from actual service and request transitions in this session.</p>
              <div className="max-h-[330px] space-y-2 overflow-y-auto">
                {activity.length === 0 ? <div className="text-[11px] text-slate-500">No activity recorded yet.</div> : activity.map((entry) => (
                  <div key={entry.id} className="border-l border-slate-700 pl-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className={'text-[10px] font-medium ' + (entry.tone === 'error' ? 'text-red-300' : entry.tone === 'success' ? 'text-emerald-300' : 'text-slate-300')}>{entry.title}</span>
                      <time className="shrink-0 text-[9px] tabular-nums text-slate-600">{entry.time}</time>
                    </div>
                    {entry.detail && <div className="mt-0.5 break-words text-[10px] text-slate-500">{entry.detail}</div>}
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <h2 className="text-sm font-semibold text-slate-100">Runtime details</h2>
              <dl className="mt-3 space-y-2 text-[10px]">
                <div><dt className="text-slate-500">Active model</dt><dd className="mt-0.5 break-all text-slate-300">{status?.loadedModelName ?? (status?.ready ? status.modelName : status?.processRunning ? 'Loading model…' : 'Not loaded')}</dd></div>
                <div><dt className="text-slate-500">Configured profile</dt><dd className="mt-0.5 text-slate-300">{status?.configuredGpuLayers ?? 28} GPU layers · {status?.configuredContextSize ?? 4096} context · {status?.configuredCpuThreads ?? 6} threads</dd></div>
                <div><dt className="text-slate-500">Context usage</dt><dd className="mt-0.5 text-slate-300">Not reported by the current stream API</dd></div>
                <div><dt className="text-slate-500">Server review rules</dt><dd className="mt-0.5 text-slate-300">{status ? (status.promptRulesVersion ?? 'Pre-v1.6.54 (restart PanelForge server)') : 'Checking…'}</dd></div>
                <div><dt className="text-slate-500">Web search (Tavily)</dt><dd className={'mt-0.5 ' + (status?.tavilyConfigured ? 'text-emerald-300' : 'text-slate-400')}>{status ? (status.tavilyConfigured ? 'Configured via .env (TAVILY_API_KEY)' : 'Not configured (add TAVILY_API_KEY to .env)') : 'Checking…'}</dd></div>
                <div><dt className="text-slate-500">Local API</dt><dd className="mt-0.5 break-all text-slate-300">{status?.apiUrl ?? 'Checking…'}</dd></div>
              </dl>
            </section>

            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <h2 className="text-sm font-semibold text-slate-100">Project file context</h2>
              <p className="mt-1 text-[10px] text-slate-500">Workspace access stays inside the configured root. Secret files, binaries, and downloaded/runtime folders are excluded. Select up to five complete text files (12,000 characters total); their hashes are checked again before each request and patch.</p>
              <div className="mt-3 break-all text-[9px] text-slate-600">Root: {status?.workspacePath ?? 'Checking…'}</div>

              <div className="mt-3 flex gap-1.5">
                <input value={workspaceFolder} onChange={(event) => setWorkspaceFolder(event.target.value)} disabled={generating || pendingPatch !== null} aria-label="Workspace folder path" placeholder="Workspace folder" className="min-w-0 flex-1 rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-200" />
                <button onClick={() => void browseWorkspace(workspaceFolder)} disabled={workspaceBusy || generating || pendingPatch !== null} className="rounded-md border border-slate-700 px-2 py-1.5 text-[10px] text-slate-300 disabled:opacity-50">Browse</button>
              </div>
              {workspaceFolder && <button onClick={() => { const parent = workspaceFolder.replace(/\\/g, '/').split('/').filter(Boolean).slice(0, -1).join('/'); void browseWorkspace(parent); }} disabled={workspaceBusy || generating || pendingPatch !== null} className="mt-1 text-[9px] text-slate-500">Go to parent folder</button>}

              <div className="mt-2 max-h-36 space-y-0.5 overflow-y-auto rounded-md border border-slate-800 bg-[#0D1016] p-1.5">
                {workspaceEntries.length === 0 ? <div className="p-1 text-[10px] text-slate-600">{workspaceBusy ? 'Loading folder…' : 'No readable entries in this folder.'}</div> : workspaceEntries.map((entry) => (
                  <button key={entry.path} onClick={() => entry.type === 'directory' ? void browseWorkspace(entry.path) : void readWorkspaceFile(entry.path)} disabled={workspaceBusy || generating || pendingPatch !== null} className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1 text-left text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-50">
                    <span className="truncate">{entry.type === 'directory' ? '▸ ' : '· '}{entry.name}</span>
                    <span className="shrink-0 text-[8px] uppercase text-slate-600">{entry.type}</span>
                  </button>
                ))}
              </div>

              <div className="mt-2 flex gap-1.5">
                <input value={workspaceFilePath} onChange={(event) => setWorkspaceFilePath(event.target.value)} disabled={generating || pendingPatch !== null} aria-label="Workspace file path" placeholder="Relative file path, e.g. src/App.tsx" className="min-w-0 flex-1 rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-200" />
                <button onClick={() => void readWorkspaceFile(workspaceFilePath)} disabled={workspaceBusy || generating || pendingPatch !== null || !workspaceFilePath.trim()} className="rounded-md border border-slate-700 px-2 py-1.5 text-[10px] text-slate-300 disabled:opacity-50">Read</button>
              </div>

              {workspaceError && <p role="alert" className="mt-2 text-[10px] text-red-300">{workspaceError}</p>}
              {workspaceFiles.length > 0 && <>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input type="checkbox" checked={attachWorkspaceFiles} onChange={(event) => setAttachWorkspaceFiles(event.target.checked)} />
                    Attach {workspaceFiles.length} selected file{workspaceFiles.length === 1 ? '' : 's'} ({workspaceFiles.reduce((total, file) => total + file.content.length, 0).toLocaleString()} characters)
                  </label>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => void refreshSelectedFiles()} disabled={workspaceBusy || generating || pendingPatch !== null} className="text-[10px] text-slate-400 hover:text-slate-200 disabled:opacity-40">Refresh</button>
                    <button type="button" onClick={() => { setWorkspaceFiles([]); recordActivity('Selected files cleared'); }} disabled={workspaceBusy || generating || pendingPatch !== null} className="text-[10px] text-red-300 hover:text-red-200 disabled:opacity-40">Clear</button>
                  </div>
                </div>
                <div className="mt-2 max-h-56 space-y-2 overflow-y-auto">
                  {workspaceFiles.map((file) => <details key={file.path} className="rounded border border-slate-800 bg-[#0D1016] p-2">
                    <summary className="cursor-pointer break-all text-[10px] text-slate-300">{file.path}{file.truncated ? ' · truncated' : ''}</summary>
                    <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words text-[9px] leading-relaxed text-slate-400">{file.content}</pre>
                    {file.truncated && <p className="mt-1 text-[9px] text-amber-300">This preview contains only the first 12,000 characters; it cannot be a patch target.</p>}
                    <button onClick={() => { setWorkspaceFiles((current) => current.filter((item) => item.path !== file.path)); recordActivity('Project file removed', file.path); }} disabled={generating || pendingPatch !== null} className="mt-1 text-[9px] text-red-300 disabled:opacity-50">Remove file</button>
                  </details>)}
                </div>
                <button onClick={preparePatchRequest} disabled={awaitingBuildClarification || !hasBuildPlan || workspaceFiles.some((file) => file.truncated) || !attachWorkspaceFiles || pendingPatch !== null || generating} className="mt-2 w-full rounded-md border border-amber-500/40 px-2 py-1.5 text-[10px] font-medium text-amber-200 disabled:opacity-40">Prepare patch for selected files</button>
                {!hasBuildPlan && <p className="mt-1 text-[9px] text-slate-500">A build plan or clarification must be returned before patch mode is enabled.</p>}
                {workspaceFiles.some((file) => file.truncated) && <p className="mt-1 text-[9px] text-slate-500">Patch drafting requires every selected file to be complete.</p>}
              </>}
            </section>

            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <h2 className="text-sm font-semibold text-slate-100">Project validation</h2>
              <p className="mt-1 text-[10px] text-slate-500">Only the existing lint and build commands are available. Jinky will not install dependencies or run arbitrary commands.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => void runValidation('lint')} disabled={validationScript !== null || generating || pendingPatch !== null} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 disabled:opacity-50">Run lint</button>
                <button onClick={() => void runValidation('build')} disabled={validationScript !== null || generating || pendingPatch !== null} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-[10px] text-slate-200 disabled:opacity-50">Run build</button>
                {validationScript !== null && <>
                  <span className="self-center text-[10px] text-amber-300">Running npm run {validationScript}…</span>
                  <button onClick={cancelValidation} className="rounded-md border border-red-500/40 px-2.5 py-1.5 text-[10px] text-red-200">Cancel</button>
                </>}
              </div>
              {validationError && <p role="alert" className="mt-2 text-[10px] text-red-300">{validationError}</p>}
              {validationResult && <div className="mt-3 rounded-md border border-slate-800 bg-[#0D1016] p-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                  <span className={validationResult.ok ? 'text-emerald-300' : 'text-red-300'}>{validationResult.ok ? 'Passed' : validationResult.timedOut ? 'Timed out' : 'Failed'} · {validationResult.command}</span>
                  <span className="text-slate-500">Exit {String(validationResult.exitCode)} · {formatElapsed(validationResult.durationMs)}{validationResult.signal ? ' · ' + validationResult.signal : ''}</span>
                </div>
                {validationResult.outputTruncated && <p className="mt-1 text-[9px] text-amber-300">Output exceeded the display limit; showing the last 200,000 characters.</p>}
                <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words text-[9px] leading-relaxed text-slate-300">{validationResult.output || '(The command produced no output.)'}</pre>
              </div>}
            </section>
          </aside>
          </div>
          </div>

          {previewOpen && activePreviewMessage && activePreviewArtifact && (
            <>
              {sideDocked && (
                <div
                  onPointerDown={(event) => {
                    event.preventDefault();
                    setResizingWidth(true);
                  }}
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize live app preview width"
                  title="Drag to resize preview width"
                  className="hidden lg:flex w-3 shrink-0 cursor-col-resize items-center justify-center self-stretch rounded hover:bg-slate-800/70"
                >
                  <div className="h-16 w-1 rounded-full bg-slate-700" />
                </div>
              )}
              <div
                ref={previewWrapperRef}
                className={sideDocked ? 'w-full shrink-0 lg:sticky lg:top-4 lg:w-[var(--jinky-preview-width)]' : 'w-full'}
                style={sideDocked ? ({ '--jinky-preview-width': previewLayout.widthPct + '%' } as React.CSSProperties) : undefined}
              >
                <JinkyCodePreviewPanel
                  artifact={activePreviewArtifact}
                  previewId={activePreviewMessage.id}
                  autoPreview={autoPreview}
                  onAutoPreviewChange={setAutoPreview}
                  dockMode={previewLayout.dockMode}
                  onDockModeChange={(mode) => setPreviewLayout((current) => ({ ...current, dockMode: mode }))}
                  heightPx={previewLayout.heightPx}
                  onHeightChange={(height) => setPreviewLayout((current) => ({ ...current, heightPx: height }))}
                  isParentResizing={resizingWidth}
                  onClose={() => setPreviewMessageId(null)}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
};

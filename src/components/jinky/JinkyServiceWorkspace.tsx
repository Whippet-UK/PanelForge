import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, AppWindow, Bot, Check, ChevronDown, ChevronRight, CircleStop, Clock, Copy, Cpu, ExternalLink, Eye, Globe, HelpCircle, ImagePlus, Mic, MicOff, Play, Radio, RefreshCw, Send, Square, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { JinkyCodePreviewPanel, extractPreviewArtifact } from './JinkyCodePreviewPanel';
import { JinkyCreativeRoutePlanner } from './JinkyCreativeRoutePlanner';
import { JinkyPhotoEditCard } from './JinkyPhotoEditCard';
import {
  ALLOWED_JINKY_PHOTO_TYPES,
  JINKY_PHOTO_ROLE_SHORT_LABELS,
  MAX_JINKY_ATTACHED_PHOTOS,
  MAX_JINKY_PHOTO_RAW_BYTES,
  inferDefaultEditStrength,
  inferPhotoRoleForUpload,
  shouldOpenPhotoEditCard,
  stripPhotoDataUrlsFromMessage,
  type JinkyAttachedPhoto,
  type JinkyPhotoRole,
  type JinkyPhotoSummary,
} from '../../utils/jinkyPhotoAttachments';
import { JinkyProjectManager, type JinkyProjectContext, type JinkyProjectCheckpoint, type JinkyProjectRecord, type JinkyProjectWorkspaceEntry } from './JinkyProjectManager';
import { JinkyProfileShortcodesPanel } from './JinkyProfileShortcodesPanel';
import { JinkyLocalRagPanel } from './JinkyLocalRagPanel';
import { JinkyMcpAdapterPanel } from './JinkyMcpAdapterPanel';
import { JinkyUnrealMcpPanel } from './JinkyUnrealMcpPanel';
import { JinkyRepairLoopPanel } from './JinkyRepairLoopPanel';
import { expandProfileShortcodes, loadProfileShortcodes, saveProfileShortcodes, type ProfileShortcode } from '../../utils/jinkyProfileShortcodes';
import {
  DEFAULT_RAG_CHAR_BUDGET,
  DEFAULT_RAG_TOP_K,
  loadLocalRagDocuments,
  retrieveLocalRagContext,
  saveLocalRagDocuments,
  type RagDocument,
} from '../../utils/jinkyLocalRag';
import { InfoTooltip } from '../help/InfoTooltip';
import {
  JinkySpeechQueue,
  type JinkyVoiceStatus,
  KOKORO_V1_FALLBACK_VOICES,
  type MicCaptureController,
  StreamingThoughtFilter,
  type VoiceSynthesisOverrides,
  formatKokoroVoiceLabel,
  inferKokoroLangFromVoice,
  normalizeVoiceCommand,
  splitCompletedSentences,
  startMicSilenceMonitor,
} from '../../utils/jinkyVoice';
import { ModelLicenseNotice } from '../common/ModelLicenseNotice';
import { WireframeVoiceAvatar } from '../WireframeVoiceAvatar';
import { resolveJinkyAutonomousRoute, type JinkyAutonomousRoute, type JinkyDirectCreativeJob } from '../../utils/jinky-direct-job-routing';
import { createTokenSpeedWatchdog, JINKY_SLOW_TOKEN_SPEED_THRESHOLD, type TokenSpeedState } from '../../utils/jinkyTokenSpeedWatchdog';
import { JinkyTaskHistoryPanel } from './JinkyTaskHistoryPanel';
import { useInlineConfirm } from '../common/InlineConfirmDialog';
import {
  DEFAULT_JINKY_RESPONSE_STYLE,
  JINKY_RESPONSE_STYLES,
  JINKY_RESPONSE_STYLE_LABELS,
  sanitizeJinkyResponseStyle,
  type JinkyResponseStyle,
} from '../../utils/jinkyResponseStyle';

interface JinkyModelOption {
  path: string;
  fileName: string;
  alias: string;
  sizeBytes: number;
  isQwen3: boolean;
  hasMmprojMatch?: boolean;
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
  flashAttnEnabled?: boolean;
  mmprojPath?: string | null;
  availableMmprojModels?: Array<{ path: string; fileName: string; sizeBytes: number }>;
  workspacePath: string;
  startedAt: number | null;
  lastError: string | null;
  diagnostics: string | null;
  promptRulesVersion?: string;
  tavilyConfigured?: boolean;
  contextTelemetry?: {
    slotAvailable: boolean;
    runtimeContextSize: number | null;
    slotTokensUsed: number | null;
    slotProcessing: boolean | null;
    source: 'slots' | 'props' | 'unavailable';
  } | null;
  lastUsage?: {
    promptTokens: number | null;
    completionTokens: number | null;
    totalTokens: number | null;
    reportedAt: number;
  } | null;
}

interface InferenceMetrics {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  contextSize: number | null;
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
type JinkyResponseLength = 'auto' | 'concise' | 'detailed';
type HistoryLimit = '4' | '6' | '12' | 'all';
type JinkyJobMode = 'auto-orchestrate' | 'general-chat' | 'image-generation' | 'image-editing' | 'audio-generation' | 'music-generation' | 'gif-animation' | '3d-assets' | 'website-builder' | 'game-builder' | 'project-builder' | 'research';
type JinkyRouteCatalogue = { registeredExecutorCount: number; capabilities: Array<{ id: string; health: 'available' | 'unavailable' | 'unknown'; operations: Array<{ id: string; executorRegistered: boolean }> }> };

interface JinkyUiPreferences {
  jobMode: JinkyJobMode;
  intentSetting: IntentSetting;
  profileSetting: JinkyProfile;
  attachWorkspaceFiles: boolean;
  includeHistory: boolean;
  historyLimit: HistoryLimit;
  responseLength: JinkyResponseLength;
  responseStyle: JinkyResponseStyle;
  useWebSearch: boolean;
  enableThinking: boolean;
  autoPreview: boolean;
  autoRunGodot: boolean;
  launchCtxSize: 2048 | 4096 | 8192 | 16384;
  launchGpuLayers: number;
  launchCpuThreads: number;
  launchFlashAttn: boolean;
  launchMmprojPath: string;
}

const JINKY_UI_PREFERENCES_STORAGE_KEY = 'panelforge.jinky.ui-preferences.v1';

const DEFAULT_JINKY_UI_PREFERENCES: JinkyUiPreferences = {
  jobMode: 'auto-orchestrate',
  intentSetting: 'auto',
  profileSetting: 'auto',
  attachWorkspaceFiles: true,
  includeHistory: true,
  historyLimit: '6',
  responseLength: 'auto',
  responseStyle: DEFAULT_JINKY_RESPONSE_STYLE,
  useWebSearch: false,
  enableThinking: false,
  autoPreview: true,
  autoRunGodot: true,
  launchCtxSize: 8192,
  launchGpuLayers: 28,
  launchCpuThreads: 6,
  launchFlashAttn: true,
  launchMmprojPath: '',
};

function readStoredJinkyUiPreferences(): { values: JinkyUiPreferences; persisted: boolean } {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(JINKY_UI_PREFERENCES_STORAGE_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return { values: DEFAULT_JINKY_UI_PREFERENCES, persisted: false };
    const value = raw as Partial<JinkyUiPreferences>;
    const values: JinkyUiPreferences = {
      jobMode: ['auto-orchestrate', 'general-chat', 'image-generation', 'image-editing', 'audio-generation', 'music-generation', 'gif-animation', '3d-assets', 'website-builder', 'game-builder', 'project-builder', 'research'].includes(String(value.jobMode)) ? value.jobMode as JinkyJobMode : DEFAULT_JINKY_UI_PREFERENCES.jobMode,
      intentSetting: ['auto', 'question', 'explanation', 'research', 'plan', 'build'].includes(String(value.intentSetting))
        ? value.intentSetting as IntentSetting : DEFAULT_JINKY_UI_PREFERENCES.intentSetting,
      profileSetting: ['auto', 'analyst', 'planner', 'repository-explorer', 'frontend-specialist', 'backend-sensor-specialist', 'implementer', 'verifier-reviewer'].includes(String(value.profileSetting))
        ? value.profileSetting as JinkyProfile : DEFAULT_JINKY_UI_PREFERENCES.profileSetting,
      attachWorkspaceFiles: typeof value.attachWorkspaceFiles === 'boolean' ? value.attachWorkspaceFiles : DEFAULT_JINKY_UI_PREFERENCES.attachWorkspaceFiles,
      includeHistory: typeof value.includeHistory === 'boolean' ? value.includeHistory : DEFAULT_JINKY_UI_PREFERENCES.includeHistory,
      historyLimit: ['4', '6', '12', 'all'].includes(String(value.historyLimit)) ? value.historyLimit as HistoryLimit : DEFAULT_JINKY_UI_PREFERENCES.historyLimit,
      responseLength: ['auto', 'concise', 'detailed'].includes(String(value.responseLength)) ? value.responseLength as JinkyResponseLength : DEFAULT_JINKY_UI_PREFERENCES.responseLength,
      responseStyle: sanitizeJinkyResponseStyle(value.responseStyle),
      useWebSearch: typeof value.useWebSearch === 'boolean' ? value.useWebSearch : DEFAULT_JINKY_UI_PREFERENCES.useWebSearch,
      enableThinking: typeof value.enableThinking === 'boolean' ? value.enableThinking : DEFAULT_JINKY_UI_PREFERENCES.enableThinking,
      autoPreview: typeof value.autoPreview === 'boolean' ? value.autoPreview : DEFAULT_JINKY_UI_PREFERENCES.autoPreview,
      autoRunGodot: typeof value.autoRunGodot === 'boolean' ? value.autoRunGodot : DEFAULT_JINKY_UI_PREFERENCES.autoRunGodot,
      launchCtxSize: value.launchCtxSize === 2048 || value.launchCtxSize === 4096 || value.launchCtxSize === 8192 || value.launchCtxSize === 16384 ? value.launchCtxSize : DEFAULT_JINKY_UI_PREFERENCES.launchCtxSize,
      launchGpuLayers: typeof value.launchGpuLayers === 'number' && Number.isInteger(value.launchGpuLayers) ? Math.max(0, Math.min(40, value.launchGpuLayers)) : DEFAULT_JINKY_UI_PREFERENCES.launchGpuLayers,
      launchCpuThreads: typeof value.launchCpuThreads === 'number' && Number.isInteger(value.launchCpuThreads) ? Math.max(2, Math.min(12, value.launchCpuThreads)) : DEFAULT_JINKY_UI_PREFERENCES.launchCpuThreads,
      launchFlashAttn: typeof value.launchFlashAttn === 'boolean' ? value.launchFlashAttn : DEFAULT_JINKY_UI_PREFERENCES.launchFlashAttn,
      launchMmprojPath: typeof value.launchMmprojPath === 'string' ? value.launchMmprojPath : DEFAULT_JINKY_UI_PREFERENCES.launchMmprojPath,
    };
    return { values, persisted: true };
  } catch {
    return { values: DEFAULT_JINKY_UI_PREFERENCES, persisted: false };
  }
}
type MessageState = 'streaming' | 'stopped' | 'failed' | 'interrupted';
type TurnActionSummary = {
  workedMs: number;
  thoughtMs?: number;
  intent: JinkyIntent;
  profile: string;
  jobMode?: JinkyJobMode;
  modelName?: string;
  filesRead?: Array<{ path: string; detail: string }>;
  webSearch?: { query?: string; count: number; sources?: WebSource[] };
  slashCommand?: { command: string; detail: string };
  patchCheck?: { ok: boolean; files: string[]; error?: string };
  filesEdited?: string[];
  validationRuns?: Array<{ script: 'lint' | 'build'; ok: boolean; durationMs: number; exitCode: number | null }>;
};

interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  reasoning?: string;
  state?: MessageState;
  buildPlan?: boolean;
  awaitingBuildClarification?: boolean;
  truncated?: boolean;
  finishReason?: string;
  sources?: WebSource[];
  actionSummary?: TurnActionSummary;
  creativeTask?: JinkyDirectCreativeJob;
  autonomousRoute?: JinkyAutonomousRoute;
  autoProposeDag?: boolean;
  attachedPhotos?: JinkyPhotoSummary[];
  photoEdit?: { photos: JinkyPhotoSummary[]; prompt: string; strength: number };
}

interface ActivityGroupItem {
  label: string;
  detail?: string;
  tone?: 'normal' | 'success' | 'error';
}

interface ActivityEntry {
  id: number;
  time: string;
  title: string;
  detail?: string;
  tone: 'normal' | 'success' | 'error';
  groupKey?: string;
  items?: ActivityGroupItem[];
}

interface BuildChecklistStep {
  id: 'route' | 'context' | 'generate' | 'diff' | 'apply' | 'validate';
  label: string;
  status: 'pending' | 'active' | 'done' | 'error' | 'skipped';
  detail?: string;
}

interface ActiveTurnLiveState {
  messageId: string;
  startedAt: number;
  thinkStartedAt: number | null;
  thinkEndedAt: number | null;
  stepLabel: string;
  intent: JinkyIntent;
  profile: string;
  filesRead: Array<{ path: string; detail: string }>;
  webSearch?: { query?: string; count: number };
  slashCommand?: { command: string; detail: string };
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
  sliced?: boolean;
  totalLines?: number;
  lineRange?: { startLine: number; endLine: number } | null;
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
const VOICE_MODE_STORAGE_KEY = 'panelforge.jinky.voice-mode.v2';
const VOICE_SETTINGS_STORAGE_KEY = 'panelforge.jinky.voice-settings.v1';
const VOICE_AVATAR_STORAGE_KEY = 'panelforge.jinky.voice-avatar.v1';
const SERVICE_PANEL_COLLAPSED_STORAGE_KEY = 'panelforge.jinky.service-panel-collapsed.v1';
const DEFAULT_PREVIEW_LAYOUT: PreviewLayout = { dockMode: 'right', widthPct: 46, heightPx: 640 };
const MAX_SAVED_MESSAGES = 100;

interface VoiceUiSettings {
  voice: string;
  lang: string; // 'auto' or explicit lang code like 'en-gb', 'en-us'
  speed: number;
  volume: number;
}

const DEFAULT_VOICE_UI_SETTINGS: VoiceUiSettings = {
  voice: 'bf_emma',
  lang: 'auto',
  speed: 1.05,
  volume: 1.0,
};

function readStoredVoiceMode(): boolean {
  try {
    return localStorage.getItem(VOICE_MODE_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

function readStoredVoiceSettings(): VoiceUiSettings {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(VOICE_SETTINGS_STORAGE_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object') return DEFAULT_VOICE_UI_SETTINGS;
    const data = raw as Partial<VoiceUiSettings>;
    const voice = typeof data.voice === 'string' && data.voice.trim() ? data.voice.trim() : DEFAULT_VOICE_UI_SETTINGS.voice;
    const lang = typeof data.lang === 'string' && data.lang.trim() ? data.lang.trim() : DEFAULT_VOICE_UI_SETTINGS.lang;
    const speed = typeof data.speed === 'number' && Number.isFinite(data.speed)
      ? Math.max(0.7, Math.min(1.5, Math.round(data.speed * 20) / 20))
      : DEFAULT_VOICE_UI_SETTINGS.speed;
    const volume = typeof data.volume === 'number' && Number.isFinite(data.volume)
      ? Math.max(0, Math.min(1, Math.round(data.volume * 20) / 20))
      : DEFAULT_VOICE_UI_SETTINGS.volume;
    return { voice, lang, speed, volume };
  } catch {
    return DEFAULT_VOICE_UI_SETTINGS;
  }
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function formatContextUsageDisplay(
  usedTokens: number | null,
  maxContext: number | null,
  sourceNote?: string,
): { text: string; tone: 'normal' | 'warn' | 'critical'; pct: number | null } {
  if (usedTokens === null || maxContext === null || maxContext <= 0) {
    return { text: 'Unavailable (not reported by runtime)', tone: 'normal', pct: null };
  }
  const pct = Math.min(999, Math.round((usedTokens / maxContext) * 100));
  const tone: 'normal' | 'warn' | 'critical' = pct >= 92 ? 'critical' : pct >= 80 ? 'warn' : 'normal';
  return {
    text: `${usedTokens.toLocaleString()} / ${maxContext.toLocaleString()} (${pct}%)${sourceNote ? ' · ' + sourceNote : ''}`,
    tone,
    pct,
  };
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
      const validSummary = item.actionSummary && typeof item.actionSummary === 'object' && typeof item.actionSummary.workedMs === 'number'
        ? item.actionSummary
        : undefined;
      return {
        ...item,
        reasoning: typeof item.reasoning === 'string' && item.reasoning ? item.reasoning : undefined,
        state: item.state === 'streaming' ? 'interrupted' : item.state,
        truncated: item.truncated === true ? true : undefined,
        finishReason: typeof item.finishReason === 'string' && item.finishReason ? item.finishReason : undefined,
        sources: validSources && validSources.length > 0 ? validSources : undefined,
        actionSummary: validSummary,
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
      throw new Error('The Jinkymark Studio server is running an older version without the Jinky API. Restart Jinkymark Studio from its normal launcher to load the new service routes.');
    }
    throw new Error('The Jinkymark Studio server returned a non-JSON response for the Jinky service. Restart Jinkymark Studio and try again.');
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

function stripVerboseHistoryForPayload(content: string): string {
  return content
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/<\|channel>thought\b[\s\S]*?<channel\|>/gi, '')
    .replace(/<untrusted_web_context>[\s\S]*?<\/untrusted_web_context>/gi, '[previous scraped web context omitted]')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function stitchContinuationText(base: string, chunk: string): string {
  if (!base) return chunk;
  if (!chunk) return base;
  const trimmedBaseTail = base.replace(/[ \t]+$/, '');
  const baseInsideFence = ((trimmedBaseTail.match(/```/g) ?? []).length % 2) === 1;
  let addition = chunk;
  if (baseInsideFence) {
    // Drop a redundant opening fence if the model restarted a code block while resuming.
    addition = addition.replace(/^\s*```[a-zA-Z0-9_+.-]*[ \t]*\r?\n/, '');
  }
  const tailTokenMatch = base.match(/([A-Za-z_$][A-Za-z0-9_$]*)$/);
  if (tailTokenMatch) {
    const tailToken = tailTokenMatch[1];
    const leadMatch = addition.match(/^\s*([A-Za-z_$][A-Za-z0-9_$]*)/);
    if (leadMatch && leadMatch[1] === tailToken) {
      // Avoid doubling a split identifier/keyword like "...const" + "const dateObj".
      return base.slice(0, base.length - tailToken.length) + addition.trimStart();
    }
  }
  return base + addition;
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
  const [storedPreferences] = useState(readStoredJinkyUiPreferences);
  const hasStoredPreferencesRef = useRef(storedPreferences.persisted);
  const [status, setStatus] = useState<JinkyServiceStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState('');
  const [jobMode, setJobMode] = useState<JinkyJobMode>(storedPreferences.values.jobMode);
  const [routeCatalogue, setRouteCatalogue] = useState<JinkyRouteCatalogue | null>(null);
  const [routeCatalogueError, setRouteCatalogueError] = useState<string | null>(null);
  const [intentSetting, setIntentSetting] = useState<IntentSetting>(storedPreferences.values.intentSetting);
  const [profileSetting, setProfileSetting] = useState<JinkyProfile>(storedPreferences.values.profileSetting);
  const [messages, setMessages] = useState<ChatMessage[]>(readStoredMessages);
  const [activeProject, setActiveProject] = useState<JinkyProjectRecord | null>(null);
  const [activeProjectSessionId, setActiveProjectSessionId] = useState<string | null>(null);
  const [projectDirty, setProjectDirty] = useState(false);
  const [promptHistory, setPromptHistory] = useState<string[]>(readStoredPrompts);
  const [workspaceFolder, setWorkspaceFolder] = useState('');
  const [workspaceEntries, setWorkspaceEntries] = useState<WorkspaceEntry[]>([]);
  const [workspaceFilePath, setWorkspaceFilePath] = useState('');
  const [workspaceFiles, setWorkspaceFiles] = useState<WorkspaceFile[]>([]);
  const [attachedPhotos, setAttachedPhotos] = useState<JinkyAttachedPhoto[]>([]);
  const [composerDragActive, setComposerDragActive] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [pendingPatch, setPendingPatch] = useState<PendingPatch | null>(null);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const [attachWorkspaceFiles, setAttachWorkspaceFiles] = useState(storedPreferences.values.attachWorkspaceFiles);
  const [includeHistory, setIncludeHistory] = useState(storedPreferences.values.includeHistory);
  const [historyLimit, setHistoryLimit] = useState<HistoryLimit>(storedPreferences.values.historyLimit);
  const [responseLength, setResponseLength] = useState<JinkyResponseLength>(storedPreferences.values.responseLength);
  const [responseStyle, setResponseStyle] = useState<JinkyResponseStyle>(storedPreferences.values.responseStyle);
  const [showLineRangeOptions, setShowLineRangeOptions] = useState(false);
  const [rangeStartLine, setRangeStartLine] = useState('');
  const [rangeEndLine, setRangeEndLine] = useState('');
  const [useWebSearch, setUseWebSearch] = useState(storedPreferences.values.useWebSearch);
  const [enableThinking, setEnableThinking] = useState(storedPreferences.values.enableThinking);
  const [patchRequestArmed, setPatchRequestArmed] = useState(false);
  const [validationScript, setValidationScript] = useState<'lint' | 'build' | null>(null);
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [activityCollapsed, setActivityCollapsed] = useState(false);
  const [autoCollapseActivity, setAutoCollapseActivity] = useState(false);
  const [expandedActivityIds, setExpandedActivityIds] = useState<Record<number, boolean>>({});
  const [expandedTurnHistoryIds, setExpandedTurnHistoryIds] = useState<Record<string, boolean>>({});
  const [liveTurnIdsCollapsed, setLiveTurnIdsCollapsed] = useState<Record<string, boolean>>({});
  const [activeTurnLive, setActiveTurnLive] = useState<ActiveTurnLiveState | null>(null);
  const [liveTimerTick, setLiveTimerTick] = useState(0);
  const [buildChecklist, setBuildChecklist] = useState<BuildChecklistStep[] | null>(null);
  const [buildChecklistCollapsed, setBuildChecklistCollapsed] = useState(false);
  const [showFollowActivity, setShowFollowActivity] = useState(false);
  const [metrics, setMetrics] = useState<InferenceMetrics | null>(null);
  const [busyAction, setBusyAction] = useState<'start' | 'stop' | 'refresh' | 'model' | null>(null);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [autoPreview, setAutoPreview] = useState(storedPreferences.values.autoPreview);
  const [autoRunGodot, setAutoRunGodot] = useState(storedPreferences.values.autoRunGodot);
  const [godotRunStates, setGodotRunStates] = useState<Record<string, {
    status: 'running' | 'ok' | 'error' | 'unavailable';
    runId?: string;
    projectDir?: string;
    rootNodeType?: string;
    launched?: boolean;
    checkPassed?: boolean | null;
    summary?: string;
    errorOutput?: string | null;
    openingMode?: 'play' | 'godot' | 'vscode' | null;
  }>>({});
  const [previewMessageId, setPreviewMessageId] = useState<string | null>(null);
  const [previewLayout, setPreviewLayout] = useState<PreviewLayout>(readStoredPreviewLayout);
  const [resizingWidth, setResizingWidth] = useState(false);
  const [scrapeCommands, setScrapeCommands] = useState<ScrapeCommandMeta[]>([]);
  const [showCommandsCard, setShowCommandsCard] = useState(false);
  const [showShortcodesPanel, setShowShortcodesPanel] = useState(false);
  const [profileShortcodes, setProfileShortcodes] = useState<ProfileShortcode[]>(() => loadProfileShortcodes());
  useEffect(() => {
    saveProfileShortcodes(profileShortcodes);
  }, [profileShortcodes]);
  const [showRagPanel, setShowRagPanel] = useState(false);
  const [showMcpPanel, setShowMcpPanel] = useState(false);
  const [mcpRefreshTick, setMcpRefreshTick] = useState(0);
  const [showRepairPanel, setShowRepairPanel] = useState(false);
  const [ragDocuments, setRagDocuments] = useState<RagDocument[]>(() => loadLocalRagDocuments());
  const [ragEnabled, setRagEnabled] = useState(false);
  const [ragTopK, setRagTopK] = useState(DEFAULT_RAG_TOP_K);
  const [ragCharBudget, setRagCharBudget] = useState(DEFAULT_RAG_CHAR_BUDGET);
  useEffect(() => {
    saveLocalRagDocuments(ragDocuments);
  }, [ragDocuments]);
  const [autocompleteDismissed, setAutocompleteDismissed] = useState(false);
  const [autocompleteIndex, setAutocompleteIndex] = useState(0);
  const [launchCtxSize, setLaunchCtxSize] = useState<2048 | 4096 | 8192 | 16384>(storedPreferences.values.launchCtxSize);
  const [launchGpuLayers, setLaunchGpuLayers] = useState(storedPreferences.values.launchGpuLayers);
  const [launchCpuThreads, setLaunchCpuThreads] = useState(storedPreferences.values.launchCpuThreads);
  const [launchFlashAttn, setLaunchFlashAttn] = useState(storedPreferences.values.launchFlashAttn);
  const [launchMmprojPath, setLaunchMmprojPath] = useState(storedPreferences.values.launchMmprojPath);
  const [voiceMode, setVoiceMode] = useState<boolean>(readStoredVoiceMode);
  const [showVoiceAvatar, setShowVoiceAvatar] = useState<boolean>(() => {
    try {
      return localStorage.getItem(VOICE_AVATAR_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [servicePanelCollapsed, setServicePanelCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SERVICE_PANEL_COLLAPSED_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [voiceSettings, setVoiceSettings] = useState<VoiceUiSettings>(readStoredVoiceSettings);
  const [useMic, setUseMic] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<JinkyVoiceStatus | null>(null);
  const [voiceSpeaking, setVoiceSpeaking] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [voiceInstalling, setVoiceInstalling] = useState(false);
  const [voiceCardFeedback, setVoiceCardFeedback] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(null);
  const [micState, setMicState] = useState<'off' | 'listening' | 'recording' | 'transcribing'>('off');
  const launchSyncedOnceRef = useRef(false);
  const voiceAutoStartAttemptedRef = useRef(false);
  const voiceSidecarStoppedManuallyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const validationControllerRef = useRef<AbortController | null>(null);
  const { confirmDialog, requestConfirm } = useInlineConfirm();
  const messageSaveTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const messagesRef = useRef(messages);
  const generalMessagesRef = useRef<ChatMessage[]>(readStoredMessages());
  const activeProjectRef = useRef<JinkyProjectRecord | null>(null);
  const voiceModeRef = useRef(voiceMode);
  const voiceSettingsRef = useRef(voiceSettings);
  const generatingRef = useRef(generating);
  const voiceSpeakingRef = useRef(voiceSpeaking);
  const statusReadyRef = useRef(Boolean(status?.ready));
  const pendingPatchRef = useRef(pendingPatch);
  const speechQueueRef = useRef<JinkySpeechQueue | null>(null);
  const thoughtFilterRef = useRef<StreamingThoughtFilter>(new StreamingThoughtFilter());
  const sentenceBufferRef = useRef('');
  const micControllerRef = useRef<MicCaptureController | null>(null);
  const runInferenceTurnRef = useRef<((options: { promptText: string; clearInput: boolean }) => Promise<void>) | null>(null);
  const clearConversationRef = useRef<(() => void) | null>(null);
  const activityIdRef = useRef(0);
  const lastObservedServiceState = useRef<string | null>(null);
  const lastStatusError = useRef<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const activityScrollRef = useRef<HTMLDivElement>(null);
  const promptInputRef = useRef<HTMLTextAreaElement>(null);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const handleProjectContextChange = useCallback((context: JinkyProjectContext) => {
    if (context.project && !activeProjectRef.current) generalMessagesRef.current = messagesRef.current;
    activeProjectRef.current = context.project;
    setActiveProject(context.project);
    setActiveProjectSessionId(context.sessionId);
    setProjectDirty(Boolean(context.project?.dirty));
    const restoredMessages: ChatMessage[] = [];
    for (const event of context.events) {
      if (event.type === 'user.prompt' && typeof event.data.prompt === 'string') {
        restoredMessages.push({ id: event.id, role: 'user', content: event.data.prompt });
      } else if (event.type === 'assistant.response' && typeof event.data.content === 'string') {
        restoredMessages.push({
          id: event.id,
          role: 'assistant',
          content: event.data.content,
          ...(typeof event.data.reasoning === 'string' ? { reasoning: event.data.reasoning } : {}),
        });
      }
    }
    setMessages(context.project ? restoredMessages.slice(-MAX_SAVED_MESSAGES) : generalMessagesRef.current);
    setPendingPatch(null);
    setWorkspaceFiles([]);
    setWorkspaceFolder('');
    setWorkspaceEntries([]);
    setWorkspaceFilePath('');
    setWorkspaceError(null);
    setNotice(context.project ? 'Project history restored.' : 'General Assistant mode. No project is active.');
  }, []);

  const persistProjectEvent = useCallback(async (type: string, data: Record<string, unknown>) => {
    if (!activeProject || !activeProjectSessionId) return;
    const response = await fetch('/api/jinky/projects/' + activeProject.id + '/history/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: activeProjectSessionId, type, data }),
    });
    const payload = await readJsonResponse(response);
    if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : 'Project history could not be saved.');
    setProjectDirty(true);
  }, [activeProject, activeProjectSessionId]);

  const previewWrapperRef = useRef<HTMLDivElement>(null);
  const followLatestRef = useRef(true);
  const followActivityRef = useRef(true);
  const lastAssistantTurnIdRef = useRef<string | null>(null);
  const hasBuildPlan = messages.some((message) => message.role === 'assistant' && message.buildPlan === true);
  const latestMessage = messages[messages.length - 1];
  const awaitingBuildClarification = latestMessage?.role === 'assistant' && latestMessage.awaitingBuildClarification === true;
  const firstPromptToken = prompt.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const isDirectHelpPrompt =
    firstPromptToken === '/help-scrape' ||
    firstPromptToken === '/?' ||
    ((firstPromptToken === '/lhm' || firstPromptToken === '/fps' || firstPromptToken === '/forge') &&
      !/(?:^|\s)--ask(?:\s|$)/i.test(prompt));
  const willRoutePhotoEdit = shouldOpenPhotoEditCard(attachedPhotos.length, prompt, jobMode);
  const canSendCurrentPrompt = Boolean(
    prompt.trim() &&
    (status?.ready || isDirectHelpPrompt || willRoutePhotoEdit) &&
    !generating &&
    pendingPatch === null,
  );
  const readPhotoDimensions = (dataUrl: string): Promise<{ width: number; height: number }> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 1024, height: img.naturalHeight || 1024 });
      img.onerror = () => resolve({ width: 1024, height: 1024 });
      img.src = dataUrl;
    });
  const addPhotoFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((file) => file.type.startsWith('image/'));
    if (files.length === 0) return;
    setError(null);
    const remaining = MAX_JINKY_ATTACHED_PHOTOS - attachedPhotos.length;
    if (remaining <= 0) {
      setError(`You can attach up to ${MAX_JINKY_ATTACHED_PHOTOS} photos per prompt. Remove one first.`);
      return;
    }
    const nextPhotos: JinkyAttachedPhoto[] = [];
    const currentSnapshot = [...attachedPhotos];
    for (const file of files.slice(0, remaining)) {
      if (!ALLOWED_JINKY_PHOTO_TYPES.has(file.type.toLowerCase())) {
        setError(`Unsupported image type (${file.type || file.name}). Use PNG, JPEG, or WebP.`);
        continue;
      }
      if (file.size > MAX_JINKY_PHOTO_RAW_BYTES) {
        setError(`${file.name} exceeds the 12 MB upload limit.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error(`Could not read ${file.name}.`));
        reader.readAsDataURL(file);
      }).catch(() => '');
      if (!dataUrl) {
        setError(`Could not read ${file.name}.`);
        continue;
      }
      const dims = await readPhotoDimensions(dataUrl);
      const role = inferPhotoRoleForUpload(currentSnapshot, prompt);
      const item: JinkyAttachedPhoto = {
        id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name || 'photo.png',
        mimeType: file.type,
        sizeBytes: file.size,
        width: dims.width,
        height: dims.height,
        dataUrl,
        role,
      };
      nextPhotos.push(item);
      currentSnapshot.push(item);
    }
    if (nextPhotos.length > 0) {
      setAttachedPhotos((prev) => [...prev, ...nextPhotos].slice(0, MAX_JINKY_ATTACHED_PHOTOS));
      recordActivity(
        `Attached ${nextPhotos.length} photo${nextPhotos.length === 1 ? '' : 's'} to prompt`,
        nextPhotos.map((p) => `${p.name} (${p.role})`).join(', '),
      );
    }
  };
  const updateAttachedPhotoRole = (id: string, nextRole: JinkyPhotoRole) => {
    setAttachedPhotos((prev) =>
      prev.map((photo) => {
        if (photo.id === id) return { ...photo, role: nextRole };
        if (nextRole === 'base' && photo.role === 'base') return { ...photo, role: 'style-ref' };
        return photo;
      }),
    );
  };
  const removeAttachedPhoto = (id: string) => {
    setAttachedPhotos((prev) => {
      const next = prev.filter((photo) => photo.id !== id);
      if (next.length > 0 && !next.some((photo) => photo.role === 'base')) {
        next[0] = { ...next[0], role: 'base' };
      }
      return next;
    });
  };
  const useEditedPhotoAsBase = (photo: JinkyAttachedPhoto) => {
    setAttachedPhotos((prev) => {
      const others = prev.filter((item) => item.role !== 'base').slice(0, MAX_JINKY_ATTACHED_PHOTOS - 1);
      return [{ ...photo, role: 'base' }, ...others];
    });
    setNotice('Loaded edited image into the prompt box as the new Base photo. Describe your next tweak and send.');
    window.requestAnimationFrame(() => promptInputRef.current?.focus());
  };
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

  const recordActivity = useCallback((
    title: string,
    detail?: string,
    tone: ActivityEntry['tone'] = 'normal',
    options?: { groupKey?: string; groupTitle?: (count: number) => string; item?: ActivityGroupItem; items?: ActivityGroupItem[] },
  ) => {
    const time = new Date().toLocaleTimeString();
    setActivity((current) => {
      if (options?.groupKey && options.item && current.length > 0) {
        const last = current[current.length - 1];
        if (last.groupKey === options.groupKey) {
          const nextItems = [...(last.items ?? []), options.item];
          const nextTitle = options.groupTitle ? options.groupTitle(nextItems.length) : title;
          const nextTone: ActivityEntry['tone'] =
            tone === 'error' || last.tone === 'error' ? 'error' : tone === 'success' || last.tone === 'success' ? 'success' : 'normal';
          const updatedLast: ActivityEntry = {
            ...last,
            time,
            title: nextTitle,
            detail: `${nextItems.length} item${nextItems.length === 1 ? '' : 's'} (click to expand)`,
            tone: nextTone,
            items: nextItems,
          };
          return [...current.slice(0, -1), updatedLast].slice(-120);
        }
      }
      const initialItems = options?.items ?? (options?.item ? [options.item] : undefined);
      const entry: ActivityEntry = {
        id: ++activityIdRef.current,
        time,
        title: options?.groupKey && options.groupTitle && initialItems ? options.groupTitle(initialItems.length) : title,
        detail: options?.groupKey && initialItems && initialItems.length > 1
          ? `${initialItems.length} items (click to expand)`
          : detail,
        tone,
        ...(options?.groupKey ? { groupKey: options.groupKey } : {}),
        ...(initialItems && initialItems.length > 0 ? { items: initialItems } : {}),
      };
      return [...current, entry].slice(-120);
    });
  }, []);

  const updateBuildChecklistStep = useCallback((
    stepId: BuildChecklistStep['id'],
    status: BuildChecklistStep['status'],
    detail?: string,
  ) => {
    setBuildChecklist((current) => {
      if (!current) return current;
      return current.map((step) =>
        step.id === stepId ? { ...step, status, ...(detail !== undefined ? { detail } : {}) } : step,
      );
    });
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

  const cancelVoiceOutput = useCallback(() => {
    thoughtFilterRef.current.reset();
    sentenceBufferRef.current = '';
    speechQueueRef.current?.cancelAll();
    setVoiceSpeaking(false);
  }, []);

  const refreshVoiceStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/jinky/voice/status', { cache: 'no-store' });
      if (!response.ok) return;
      const data = await readJsonResponse(response);
      setVoiceStatus(data as unknown as JinkyVoiceStatus);
    } catch {
      // Voice sidecar is optional; keep text chat working silently when unavailable.
    }
  }, []);

  const browseWorkspace = useCallback(async (relativePath: string, logActivity = true) => {
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const projectQuery = activeProject ? '&projectId=' + encodeURIComponent(activeProject.id) : '';
      const response = await fetch('/api/jinky/workspace/files?path=' + encodeURIComponent(relativePath) + projectQuery, { cache: 'no-store' });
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
  }, [activeProject, recordActivity]);

  const readWorkspaceFile = useCallback(async (relativePath: string, overrideRange?: { startLine?: number; endLine?: number } | null) => {
    setWorkspaceBusy(true);
    setWorkspaceError(null);
    try {
      const requestBody: { path: string; startLine?: number; endLine?: number; projectId?: string } = { path: relativePath };
      if (activeProject) requestBody.projectId = activeProject.id;
      if (overrideRange === undefined && showLineRangeOptions) {
        const startRaw = rangeStartLine.trim();
        const endRaw = rangeEndLine.trim();
        if (startRaw) {
          const parsedStart = Number(startRaw);
          if (!Number.isInteger(parsedStart) || parsedStart < 1) throw new Error('Start line must be a whole number starting at 1.');
          requestBody.startLine = parsedStart;
        }
        if (endRaw) {
          const parsedEnd = Number(endRaw);
          if (!Number.isInteger(parsedEnd) || parsedEnd < 1) throw new Error('End line must be a whole number starting at 1.');
          requestBody.endLine = parsedEnd;
        }
      } else if (overrideRange && (overrideRange.startLine !== undefined || overrideRange.endLine !== undefined)) {
        if (overrideRange.startLine !== undefined) requestBody.startLine = overrideRange.startLine;
        if (overrideRange.endLine !== undefined) requestBody.endLine = overrideRange.endLine;
      }

      const response = await fetch('/api/jinky/workspace/read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not read the workspace file.');
      const rawLineRange = data.lineRange && typeof data.lineRange === 'object'
        ? data.lineRange as { startLine?: unknown; endLine?: unknown }
        : null;
      const lineRange = rawLineRange && typeof rawLineRange.startLine === 'number' && typeof rawLineRange.endLine === 'number'
        ? { startLine: rawLineRange.startLine, endLine: rawLineRange.endLine }
        : null;
      const file: WorkspaceFile = {
        path: String(data.relativePath ?? relativePath),
        content: String(data.content ?? ''),
        sourceBytes: Number(data.sourceBytes ?? 0),
        truncated: data.truncated === true,
        sliced: data.sliced === true,
        totalLines: typeof data.totalLines === 'number' ? data.totalLines : undefined,
        lineRange,
        sha256: String(data.sha256 ?? ''),
      };
      setWorkspaceFilePath(file.path);
      const existingFiles = workspaceFiles.filter((item) => item.path !== file.path);
      if (existingFiles.length >= 5) throw new Error('You can select up to five files. Remove one before adding another.');
      if (file.content.length + existingFiles.reduce((total, item) => total + item.content.length, 0) > 12000) {
        throw new Error('Selected file context is limited to 12,000 characters total. Remove a file or use a narrower line range.');
      }
      setWorkspaceFiles([...existingFiles, file]);
      setAttachWorkspaceFiles(true);
      const rangeNote = file.sliced && file.lineRange ? `lines ${file.lineRange.startLine}-${file.lineRange.endLine}` : 'full file';
      const readDetail = `${file.sourceBytes.toLocaleString()} bytes · ${rangeNote}${file.truncated ? ' · truncated to 12,000 chars' : ''}`;
      recordActivity(
        'Project file read',
        `${file.path} · ${readDetail}`,
        'success',
        {
          groupKey: 'file-read',
          groupTitle: (count) => (count === 1 ? `Read 1 file (${file.path})` : `Read ${count} files`),
          item: { label: file.path, detail: readDetail, tone: 'success' },
        },
      );
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not read the workspace file.';
      setWorkspaceError(message);
      recordActivity('Project file read failed', message, 'error');
    } finally {
      setWorkspaceBusy(false);
    }
  }, [activeProject, rangeEndLine, rangeStartLine, recordActivity, showLineRangeOptions, workspaceFiles]);

  useEffect(() => {
    voiceModeRef.current = voiceMode;
    try {
      localStorage.setItem(VOICE_MODE_STORAGE_KEY, voiceMode ? 'true' : 'false');
    } catch {
      // ignore storage failures for voice mode preference
    }
  }, [voiceMode]);

  useEffect(() => {
    try {
      localStorage.setItem(VOICE_AVATAR_STORAGE_KEY, showVoiceAvatar ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [showVoiceAvatar]);

  useEffect(() => {
    try {
      localStorage.setItem(SERVICE_PANEL_COLLAPSED_STORAGE_KEY, servicePanelCollapsed ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, [servicePanelCollapsed]);

  useEffect(() => {
    voiceSettingsRef.current = voiceSettings;
    speechQueueRef.current?.setVolume(voiceSettings.volume);
    try {
      localStorage.setItem(VOICE_SETTINGS_STORAGE_KEY, JSON.stringify(voiceSettings));
    } catch {
      // ignore storage failures for voice preferences
    }
  }, [voiceSettings]);

  const getActiveVoiceOverrides = useCallback((): VoiceSynthesisOverrides => {
    const cur = voiceSettingsRef.current;
    return {
      voice: cur.voice,
      lang: cur.lang === 'auto' ? inferKokoroLangFromVoice(cur.voice) : cur.lang,
      speed: cur.speed,
    };
  }, []);

  const availableVoiceOptions = useMemo(() => {
    const discovered = voiceStatus?.availableVoices && voiceStatus.availableVoices.length > 0
      ? voiceStatus.availableVoices
      : [...KOKORO_V1_FALLBACK_VOICES];
    const combined = Array.from(new Set([voiceSettings.voice, ...discovered].filter(Boolean)));
    const rankPrefix = (id: string) => {
      const p = id.slice(0, 2).toLowerCase();
      if (id === 'bf_emma') return 0;
      if (p === 'bf') return 1;
      if (p === 'bm') return 2;
      if (p === 'af') return 3;
      if (p === 'am') return 4;
      return 5;
    };
    return combined.sort((a, b) => rankPrefix(a) - rankPrefix(b) || a.localeCompare(b));
  }, [voiceStatus?.availableVoices, voiceSettings.voice]);

  const effectiveVoiceLang = voiceSettings.lang === 'auto'
    ? inferKokoroLangFromVoice(voiceSettings.voice)
    : voiceSettings.lang;

  useEffect(() => {
    generatingRef.current = generating;
  }, [generating]);

  useEffect(() => {
    voiceSpeakingRef.current = voiceSpeaking;
  }, [voiceSpeaking]);

  useEffect(() => {
    statusReadyRef.current = Boolean(status?.ready);
  }, [status?.ready]);

  useEffect(() => {
    pendingPatchRef.current = pendingPatch;
  }, [pendingPatch]);

  useEffect(() => {
    const queue = new JinkySpeechQueue({
      volume: voiceSettingsRef.current.volume,
      onSpeakingChange: (speaking) => {
        setVoiceSpeaking(speaking);
        if (!speaking) {
          setVoiceCardFeedback((curr) => (curr?.tone === 'info' && curr.text.startsWith('Synthesizing') ? null : curr));
        }
      },
      onError: (msg) => {
        setNotice(msg);
        setVoiceCardFeedback({ tone: 'error', text: msg });
        recordActivity('Voice playback unavailable', msg, 'error');
      },
    });
    speechQueueRef.current = queue;
    return () => {
      queue.cancelAll();
      speechQueueRef.current = null;
      micControllerRef.current?.stop();
      micControllerRef.current = null;
    };
  }, [recordActivity]);

  useEffect(() => {
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (generatingRef.current || voiceSpeakingRef.current) {
        cancelVoiceOutput();
        abortRef.current?.abort();
      }
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [cancelVoiceOutput]);

  useEffect(() => {
    void refreshStatus();
    void refreshVoiceStatus();
    const timer = window.setInterval(() => {
      void refreshStatus();
      void refreshVoiceStatus();
    }, 3000);
    return () => {
      window.clearInterval(timer);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      abortRef.current?.abort();
      validationControllerRef.current?.abort();
    };
  }, [refreshStatus, refreshVoiceStatus]);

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
    if (status?.workspacePath) void browseWorkspace('', false);
  }, [status?.workspacePath, activeProject?.id, browseWorkspace]);

  useEffect(() => {
    if (!status || launchSyncedOnceRef.current) return;
    launchSyncedOnceRef.current = true;
    if (hasStoredPreferencesRef.current) return;
    const ctx = status.configuredContextSize;
    if (ctx === 2048 || ctx === 4096 || ctx === 8192 || ctx === 16384) {
      setLaunchCtxSize(ctx);
    }
    if (Number.isFinite(status.configuredGpuLayers)) {
      setLaunchGpuLayers(Math.max(0, Math.min(40, Math.round(status.configuredGpuLayers))));
    }
    if (Number.isFinite(status.configuredCpuThreads)) {
      setLaunchCpuThreads(Math.max(2, Math.min(12, Math.round(status.configuredCpuThreads))));
    }
    if (typeof status.flashAttnEnabled === 'boolean') {
      setLaunchFlashAttn(status.flashAttnEnabled);
    }
    if (typeof status.mmprojPath === 'string') {
      setLaunchMmprojPath(status.mmprojPath);
    }
  }, [status]);

  useEffect(() => {
    try {
      const preferences: JinkyUiPreferences = {
        jobMode,
        intentSetting,
        profileSetting,
        attachWorkspaceFiles,
        includeHistory,
        historyLimit,
        responseLength,
        responseStyle,
        useWebSearch,
        enableThinking,
        autoPreview,
        autoRunGodot,
        launchCtxSize,
        launchGpuLayers,
        launchCpuThreads,
        launchFlashAttn,
        launchMmprojPath,
      };
      localStorage.setItem(JINKY_UI_PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Keep the active settings in memory when browser storage is unavailable.
    }
  }, [
    jobMode, intentSetting, profileSetting, attachWorkspaceFiles, includeHistory, historyLimit,
    responseLength, responseStyle, useWebSearch, enableThinking, autoPreview, autoRunGodot, launchCtxSize,
    launchGpuLayers, launchCpuThreads, launchFlashAttn, launchMmprojPath,
  ]);

  const isGdscriptLanguage = (language: string): boolean => {
    const norm = language.trim().toLowerCase();
    return norm === 'gdscript' || norm === 'gd';
  };

  const inferGodotSketchTitle = (code: string, fallbackPrompt?: string): string => {
    const classMatch = code.match(/^\s*class_name\s+([A-Za-z_][A-Za-z0-9_]*)/m);
    if (classMatch?.[1]) return classMatch[1].replace(/_/g, ' ').slice(0, 60);
    if (fallbackPrompt) {
      const cleaned = fallbackPrompt.replace(/[`"'\r\n]+/g, ' ').trim();
      if (cleaned) return cleaned.slice(0, 48);
    }
    return 'Jinky Godot Sketch';
  };

  const runGodotQuickRunBlock = useCallback(async (
    key: string,
    code: string,
    title: string,
    autoPlay: boolean,
  ) => {
    setGodotRunStates((prev) => ({
      ...prev,
      [key]: { ...prev[key], status: 'running', summary: 'Creating Godot 4.8 project & running --check-only…', errorOutput: null },
    }));
    recordActivity('Godot quick-run started', `${title} (${autoPlay ? 'check + play' : 'check only'})`);
    try {
      const response = await fetch('/api/jinky/godot/quick-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          title,
          autoPlay,
          ...(activeProject ? { projectId: activeProject.id } : {}),
        }),
      });
      const payload = await readJsonResponse(response);
      if (!response.ok) {
        throw new Error(typeof payload.error === 'string' ? payload.error : 'Godot quick-run failed.');
      }
      const godotAvailable = payload.godotAvailable === true;
      const checkPassed = typeof payload.checkPassed === 'boolean' ? payload.checkPassed : null;
      const ok = payload.ok === true;
      const summary = typeof payload.summary === 'string' ? payload.summary : 'Godot quick-run finished.';
      const errorOutput = typeof payload.errorOutput === 'string' ? payload.errorOutput : null;
      const runId = typeof payload.runId === 'string' ? payload.runId : undefined;
      const projectDir = typeof payload.projectDir === 'string' ? payload.projectDir : undefined;
      const rootNodeType = typeof payload.rootNodeType === 'string' ? payload.rootNodeType : undefined;
      const launched = payload.launched === true;
      const status: 'ok' | 'error' | 'unavailable' = !ok
        ? 'error'
        : !godotAvailable
          ? 'unavailable'
          : 'ok';
      setGodotRunStates((prev) => ({
        ...prev,
        [key]: { status, runId, projectDir, rootNodeType, launched, checkPassed, summary, errorOutput, openingMode: null },
      }));
      recordActivity(
        status === 'error'
          ? 'Godot script check failed'
          : status === 'unavailable'
            ? 'Godot project created (engine not found)'
            : launched
              ? 'Godot game launched'
              : 'Godot script check passed',
        summary,
        status === 'error' ? 'error' : status === 'ok' ? 'success' : 'normal',
      );
      setNotice(summary);
      return runId;
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Godot quick-run failed.';
      setGodotRunStates((prev) => ({
        ...prev,
        [key]: { ...prev[key], status: 'error', summary: msg, errorOutput: msg, openingMode: null },
      }));
      recordActivity('Godot quick-run error', msg, 'error');
      setNotice(msg);
      return undefined;
    }
  }, [activeProject, recordActivity]);

  const openGodotQuickRunBlock = useCallback(async (
    key: string,
    code: string,
    title: string,
    mode: 'play' | 'godot' | 'vscode',
  ) => {
    let targetRunId = godotRunStates[key]?.runId;
    if (!targetRunId) {
      // Ensure project folder exists first (never auto-launch twice if user clicked editor/vscode).
      targetRunId = await runGodotQuickRunBlock(key, code, title, mode === 'play');
      if (mode === 'play' || !targetRunId) return;
    }
    setGodotRunStates((prev) => ({
      ...prev,
      [key]: { ...prev[key], status: prev[key]?.status ?? 'ok', openingMode: mode },
    }));
    try {
      const response = await fetch('/api/jinky/godot/quick-run/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: targetRunId,
          mode,
          ...(activeProject ? { projectId: activeProject.id } : {}),
        }),
      });
      const payload = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : `Could not open ${mode}.`);
      const message = typeof payload.message === 'string' ? payload.message : `Opened ${mode}.`;
      setNotice(message);
      recordActivity('Opened Godot quick-run project', message, 'success');
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : `Could not open ${mode}.`;
      setNotice(msg);
      recordActivity('Godot open failed', msg, 'error');
    } finally {
      setGodotRunStates((prev) => ({
        ...prev,
        [key]: { ...prev[key], status: prev[key]?.status ?? 'ok', openingMode: null },
      }));
    }
  }, [activeProject, godotRunStates, recordActivity, runGodotQuickRunBlock]);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch('/api/jinky/tasks/catalogue', { signal: controller.signal, cache: 'no-store' });
        const payload = await readJsonResponse(response);
        if (!response.ok || !Array.isArray(payload.capabilities) || typeof payload.registeredExecutorCount !== 'number') {
          throw new Error(typeof payload.error === 'string' ? payload.error : 'Connected task routes could not be inspected.');
        }
        setRouteCatalogue(payload as unknown as JinkyRouteCatalogue);
        setRouteCatalogueError(null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setRouteCatalogueError(error instanceof Error ? error.message : 'Connected task routes could not be inspected.');
      }
    })();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!patchRequestArmed) return;
    const stillValid =
      intentSetting === 'build' &&
      profileSetting === 'implementer' &&
      attachWorkspaceFiles &&
      workspaceFiles.length > 0 &&
      workspaceFiles.every((file) => !file.truncated && !file.sliced);
    if (!stillValid) setPatchRequestArmed(false);
  }, [patchRequestArmed, intentSetting, profileSetting, attachWorkspaceFiles, workspaceFiles]);

  useEffect(() => {
    messagesRef.current = messages;
    activeProjectRef.current = activeProject;
    if (messageSaveTimerRef.current !== null) window.clearTimeout(messageSaveTimerRef.current);
    if (activeProject) return;
    generalMessagesRef.current = messages;
    messageSaveTimerRef.current = window.setTimeout(() => {
      messageSaveTimerRef.current = null;
      try {
        localStorage.setItem(MESSAGE_STORAGE_KEY, JSON.stringify(generalMessagesRef.current.map(stripPhotoDataUrlsFromMessage)));
      } catch {
        setNotice('Conversation could not be saved in this browser storage.');
      }
    }, 250);
  }, [activeProject, messages]);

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
      if (!activeProjectRef.current) localStorage.setItem(MESSAGE_STORAGE_KEY, JSON.stringify(messagesRef.current.map(stripPhotoDataUrlsFromMessage)));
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

  useEffect(() => {
    if (activityCollapsed) return;
    const element = activityScrollRef.current;
    if (element && followActivityRef.current) {
      element.scrollTop = element.scrollHeight;
      setShowFollowActivity(false);
    }
  }, [activity, activityCollapsed, buildChecklist]);

  useEffect(() => {
    if (!generating) return;
    const timer = window.setInterval(() => setLiveTimerTick(performance.now()), 100);
    return () => window.clearInterval(timer);
  }, [generating]);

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
      if (nextStatus) {
        setStatus(nextStatus);
        if (nextStatus.configuredContextSize === 2048 || nextStatus.configuredContextSize === 4096 || nextStatus.configuredContextSize === 8192 || nextStatus.configuredContextSize === 16384) {
          setLaunchCtxSize(nextStatus.configuredContextSize);
        }
        if (Number.isFinite(nextStatus.configuredGpuLayers)) {
          setLaunchGpuLayers(Math.max(0, Math.min(40, Math.round(nextStatus.configuredGpuLayers))));
        }
        if (Number.isFinite(nextStatus.configuredCpuThreads)) {
          setLaunchCpuThreads(Math.max(2, Math.min(12, Math.round(nextStatus.configuredCpuThreads))));
        }
        if (typeof nextStatus.flashAttnEnabled === 'boolean') {
          setLaunchFlashAttn(nextStatus.flashAttnEnabled);
        }
        setLaunchMmprojPath(typeof nextStatus.mmprojPath === 'string' ? nextStatus.mmprojPath : '');
      }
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
        ...(action === 'start'
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                ...(status?.modelPath ? { modelPath: status.modelPath } : {}),
                ctxSize: launchCtxSize,
                gpuLayers: launchGpuLayers,
                cpuThreads: launchCpuThreads,
                flashAttn: launchFlashAttn,
                mmprojPath: launchMmprojPath || null,
              }),
            }
          : {}),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not ' + action + ' Jinky.');
      const message = typeof data.message === 'string' ? data.message : 'Jinky ' + action + ' request sent.';
      setNotice(message);
      recordActivity(action === 'start' ? 'Local model start accepted' : 'Local model stop accepted', message, 'success');
      await refreshStatus();
      if (action === 'start') {
        voiceSidecarStoppedManuallyRef.current = false;
        void refreshVoiceStatus();
        window.setTimeout(() => { void refreshVoiceStatus(); }, 1500);
        window.setTimeout(() => { void refreshVoiceStatus(); }, 3500);
      } else {
        void refreshVoiceStatus();
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not ' + action + ' Jinky.';
      setError(message);
      recordActivity('Service control failed', message, 'error');
      await refreshStatus();
    } finally {
      setBusyAction(null);
    }
  };

  const controlVoiceSidecar = useCallback(async (action: 'start' | 'stop', opts?: { silent?: boolean }) => {
    if (action === 'stop') voiceSidecarStoppedManuallyRef.current = true;
    else voiceSidecarStoppedManuallyRef.current = false;
    setVoiceBusy(true);
    try {
      const response = await fetch('/api/jinky/voice/' + action, { method: 'POST' });
      const data = await readJsonResponse(response);
      if (data.status && typeof data.status === 'object') {
        setVoiceStatus(data.status as JinkyVoiceStatus);
      }
      if (!response.ok) {
        const msg = typeof data.error === 'string' ? data.error : `Voice sidecar ${action} failed.`;
        if (!opts?.silent) {
          setNotice(msg);
          setVoiceCardFeedback({ tone: 'error', text: msg });
        }
        recordActivity(`Voice sidecar ${action} failed`, msg, 'error');
        return;
      }
      const msg = typeof data.message === 'string' ? data.message : `Voice sidecar ${action} completed.`;
      if (!opts?.silent) {
        setNotice(msg);
        setVoiceCardFeedback({ tone: 'success', text: msg });
      }
      recordActivity(action === 'start' ? 'Voice sidecar started (CPU)' : 'Voice sidecar stopped', msg, 'success');
      await refreshVoiceStatus();
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : `Voice sidecar ${action} failed.`;
      if (!opts?.silent) {
        setNotice(msg);
        setVoiceCardFeedback({ tone: 'error', text: msg });
      }
      recordActivity(`Voice sidecar ${action} failed`, msg, 'error');
    } finally {
      setVoiceBusy(false);
    }
  }, [recordActivity, refreshVoiceStatus]);

  const installVoicePackages = useCallback(async () => {
    setVoiceInstalling(true);
    const startMsg = 'Downloading & installing kokoro-onnx, faster-whisper, and numpy via pip on CPU…';
    setNotice(startMsg);
    setVoiceCardFeedback({ tone: 'info', text: startMsg });
    recordActivity('Installing CPU voice packages', 'pip install --upgrade kokoro-onnx faster-whisper numpy');
    try {
      const response = await fetch('/api/jinky/voice/install', { method: 'POST' });
      const data = await readJsonResponse(response);
      if (data.status && typeof data.status === 'object') {
        setVoiceStatus(data.status as JinkyVoiceStatus);
      }
      if (!response.ok) {
        const msg = typeof data.error === 'string' ? data.error : 'Voice package installation failed.';
        setNotice(msg);
        setVoiceCardFeedback({ tone: 'error', text: msg });
        recordActivity('Voice package install failed', msg, 'error');
        return;
      }
      const msg = typeof data.message === 'string' ? data.message : 'Installed CPU voice packages and restarted voice sidecar.';
      setNotice(msg);
      setVoiceCardFeedback({ tone: 'success', text: msg });
      recordActivity('Voice packages ready (CPU)', msg, 'success');
      await refreshVoiceStatus();
    } catch (cause) {
      const msg = cause instanceof Error ? cause.message : 'Voice package installation failed.';
      setNotice(msg);
      setVoiceCardFeedback({ tone: 'error', text: msg });
      recordActivity('Voice package install failed', msg, 'error');
    } finally {
      setVoiceInstalling(false);
    }
  }, [recordActivity, refreshVoiceStatus]);

  useEffect(() => {
    if (
      voiceMode &&
      (status?.ready || status?.processRunning) &&
      voiceStatus &&
      !voiceStatus.sidecarOnline &&
      !voiceStatus.processRunning &&
      voiceStatus.scriptExists &&
      voiceStatus.modelExists &&
      voiceStatus.voicesExists &&
      !voiceAutoStartAttemptedRef.current &&
      !voiceSidecarStoppedManuallyRef.current &&
      !voiceBusy &&
      !voiceInstalling
    ) {
      voiceAutoStartAttemptedRef.current = true;
      void controlVoiceSidecar('start', { silent: true });
    }
  }, [voiceMode, status?.ready, status?.processRunning, voiceStatus, voiceBusy, voiceInstalling, controlVoiceSidecar]);

  const toggleVoiceMode = () => {
    if (voiceMode) {
      cancelVoiceOutput();
      setVoiceMode(false);
      recordActivity('Voice mode turned off');
      return;
    }
    setVoiceMode(true);
    recordActivity('Voice mode turned on', voiceStatus?.sidecarOnline ? `CPU · ${voiceStatus.voice} (${voiceStatus.lang})` : 'Sidecar offline — starts automatically with Start Jinky');
    if (
      (status?.ready || status?.processRunning) &&
      voiceStatus &&
      !voiceStatus.sidecarOnline &&
      voiceStatus.scriptExists &&
      voiceStatus.modelExists &&
      voiceStatus.voicesExists &&
      !voiceBusy
    ) {
      void controlVoiceSidecar('start');
    }
  };

  const stopGeneration = () => {
    cancelVoiceOutput();
    abortRef.current?.abort();
  };

  const clearConversation = () => {
    cancelVoiceOutput();
    if (generating) abortRef.current?.abort();
    lastAssistantTurnIdRef.current = null;
    setMessages([]);
    setMetrics(null);
    setBuildChecklist(null);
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

  clearConversationRef.current = clearConversation;

  useEffect(() => {
    if (!useMic) {
      micControllerRef.current?.stop();
      micControllerRef.current = null;
      setMicState('off');
      return;
    }
    let cancelled = false;
    void startMicSilenceMonitor({
      shouldPauseCapture: () => generatingRef.current || voiceSpeakingRef.current,
      onSpeechStateChange: (state) => {
        if (!cancelled) setMicState(state);
      },
      onTranscript: (text) => {
        if (cancelled) return;
        const cmd = normalizeVoiceCommand(text);
        if (cmd === 'stop_voice') {
          cancelVoiceOutput();
          abortRef.current?.abort();
          setVoiceMode(false);
          setUseMic(false);
          setNotice('Voice and microphone stopped via voice command.');
          recordActivity('Voice command: stop voice', text);
          return;
        }
        if (cmd === 'clear_memory') {
          clearConversationRef.current?.();
          recordActivity('Voice command: clear memory', text);
          return;
        }
        if (!generatingRef.current && statusReadyRef.current && !pendingPatchRef.current) {
          recordActivity('Mic transcript captured', text, 'success');
          void runInferenceTurnRef.current?.({ promptText: text, clearInput: false });
        } else {
          setPrompt((prev) => (prev ? `${prev} ${text}` : text));
          setNotice('Captured speech into prompt box.');
        }
      },
      onError: (msg) => {
        if (cancelled) return;
        setNotice(msg);
        recordActivity('Microphone input error', msg, 'error');
        if (/denied|not allowed|not supported|requested device not found/i.test(msg)) {
          setUseMic(false);
        }
      },
    }).then((controller) => {
      if (cancelled) {
        controller.stop();
      } else {
        micControllerRef.current = controller;
      }
    }).catch((cause) => {
      if (cancelled) return;
      const msg = cause instanceof Error ? cause.message : 'Could not start microphone capture.';
      setNotice(msg);
      recordActivity('Microphone start failed', msg, 'error');
      setUseMic(false);
      setMicState('off');
    });

    return () => {
      cancelled = true;
      micControllerRef.current?.stop();
      micControllerRef.current = null;
      setMicState('off');
    };
  }, [cancelVoiceOutput, recordActivity, useMic]);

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
          body: JSON.stringify({
            path: existing.path,
            ...(activeProject ? { projectId: activeProject.id } : {}),
            ...(existing.sliced && existing.lineRange ? existing.lineRange : {}),
          }),
        });
        const data = await readJsonResponse(response);
        if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'Could not refresh ' + existing.path + '.');
        const rawLineRange = data.lineRange && typeof data.lineRange === 'object'
          ? data.lineRange as { startLine?: unknown; endLine?: unknown }
          : null;
        const lineRange = rawLineRange && typeof rawLineRange.startLine === 'number' && typeof rawLineRange.endLine === 'number'
          ? { startLine: rawLineRange.startLine, endLine: rawLineRange.endLine }
          : null;
        refreshed.push({
          path: String(data.relativePath ?? existing.path),
          content: String(data.content ?? ''),
          sourceBytes: Number(data.sourceBytes ?? 0),
          truncated: data.truncated === true,
          sliced: data.sliced === true,
          totalLines: typeof data.totalLines === 'number' ? data.totalLines : undefined,
          lineRange,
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
    const confirmed = await requestConfirm({
      title: 'Run ' + command + '?',
      message: detail + '\n\nOnly this allowlisted command will run.',
      confirmLabel: 'Run ' + script,
      tone: 'warning',
    });
    if (!confirmed) return;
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
      const outputTailLines = result.output.trim().split(/\r?\n/).slice(-4).filter(Boolean);
      recordActivity(
        result.ok ? `Validated npm run ${script}` : `Validation failed (npm run ${script})`,
        command + ' · ' + summary,
        result.ok ? 'success' : 'error',
        {
          items: [
            { label: `${command} · ${summary}`, tone: result.ok ? 'success' : 'error' },
            ...outputTailLines.map((line) => ({ label: line.slice(0, 140), tone: (result.ok ? 'normal' : 'error') as ActivityGroupItem['tone'] })),
          ],
        },
      );
      updateBuildChecklistStep('validate', result.ok ? 'done' : 'error', summary);
      const targetMsgId = lastAssistantTurnIdRef.current;
      if (targetMsgId) {
        setMessages((current) => current.map((msg) => {
          if (msg.id !== targetMsgId || !msg.actionSummary) return msg;
          const prevRuns = msg.actionSummary.validationRuns ?? [];
          return {
            ...msg,
            actionSummary: {
              ...msg.actionSummary,
              validationRuns: [...prevRuns, { script, ok: result.ok, durationMs: result.durationMs, exitCode: result.exitCode }],
            },
          };
        }));
      }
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
    if (awaitingBuildClarification || !hasBuildPlan || !attachWorkspaceFiles || workspaceFiles.length === 0 || workspaceFiles.some((file) => file.truncated || file.sliced)) return;
    setIntentSetting('build');
    setProfileSetting('implementer');
    setPatchRequestArmed(true);
    if (enableThinking) {
      setEnableThinking(false);
      recordActivity('Model thinking turned off', 'Disabled <think> tokens for clean unified diff output.');
    }
    setPrompt('Create one standard unified Git diff that implements the accepted plan in the selected files. Change only existing selected files, preserve unrelated content, verify @@ hunk line counts carefully, and output only the diff without Markdown fences or commentary. Do not claim that the patch has been applied.');
    setError(null);
    recordActivity('Patch request prepared', 'A build plan exists and the user selected complete source files.');
  };

  const handleActivityScroll = () => {
    const element = activityScrollRef.current;
    if (!element) return;
    const atBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 36;
    followActivityRef.current = atBottom;
    setShowFollowActivity(!atBottom);
  };

  const jumpToLatestActivity = () => {
    followActivityRef.current = true;
    const element = activityScrollRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: 'smooth' });
    setShowFollowActivity(false);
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

  const runInferenceTurn = async (options: {
    promptText: string;
    clearInput: boolean;
    intentOverride?: JinkyIntent;
    profileOverride?: Exclude<JinkyProfile, 'auto'>;
    patchRequestedOverride?: boolean;
    excludeHistory?: boolean;
    forceThinkingOff?: boolean;
    responseLengthOverride?: JinkyResponseLength;
    responseStyleOverride?: JinkyResponseStyle;
    forceProjectHistory?: boolean;
    attachedFilesOverride?: WorkspaceFile[];
    continueMessageId?: string;
  }) => {
    const promptText = options.promptText.trim();
    if (!promptText) return;
    const voiceCommand = normalizeVoiceCommand(promptText);
    if (voiceCommand === 'stop_voice') {
      cancelVoiceOutput();
      abortRef.current?.abort();
      setVoiceMode(false);
      setUseMic(false);
      if (options.clearInput) setPrompt('');
      setNotice('Voice mode stopped.');
      recordActivity('Voice command: stop voice', promptText);
      return;
    }
    if (voiceCommand === 'clear_memory') {
      clearConversation();
      if (options.clearInput) setPrompt('');
      recordActivity('Voice command: clear memory', promptText);
      return;
    }
    const firstToken = promptText.split(/\s+/)[0]?.toLowerCase() ?? '';
    const isDirectHelp =
      firstToken === '/help-scrape' ||
      firstToken === '/?' ||
      ((firstToken === '/lhm' || firstToken === '/fps' || firstToken === '/forge') &&
        !/(?:^|\s)--ask(?:\s|$)/i.test(promptText));
    const photosForTurn = options.clearInput ? [...attachedPhotos] : [];
    const routeToPhotoEdit = !options.patchRequestedOverride && shouldOpenPhotoEditCard(photosForTurn.length, promptText, jobMode);
    if (routeToPhotoEdit && !generating && !pendingPatch) {
      cancelVoiceOutput();
      const suggestedStrength = inferDefaultEditStrength(promptText);
      const hasFaceRef = photosForTurn.some((p) => p.role === 'face-ref');
      const userMessage: ChatMessage = {
        id: makeMessageId(),
        role: 'user',
        content: promptText,
        attachedPhotos: photosForTurn,
      };
      const assistantMessage: ChatMessage = {
        id: makeMessageId(),
        role: 'assistant',
        content: hasFaceRef
          ? 'Ready to edit your photo with the face reference attached. Check the photo roles and edit strength below, then click Edit photo (Approve & run) to run it through local ComfyUI Image Studio.'
          : 'Ready to edit your photo. Adjust the edit strength or role labels below, then click Edit photo (Approve & run) to run it through local ComfyUI Image Studio.',
        photoEdit: {
          photos: photosForTurn,
          prompt: promptText,
          strength: suggestedStrength,
        },
      };
      lastAssistantTurnIdRef.current = assistantMessage.id;
      setMessages((current) => [
        ...current.map((message) => !options.patchRequestedOverride && message.buildPlan ? { ...message, buildPlan: false } : message),
        userMessage,
        assistantMessage,
      ].slice(-MAX_SAVED_MESSAGES));
      if (options.clearInput) {
        setPrompt('');
        setAttachedPhotos([]);
        setPromptHistory((current) => [promptText, ...current.filter((item) => item !== promptText)].slice(0, 20));
      }
      setAutocompleteDismissed(false); setShowCommandsCard(false); setPatchRequestArmed(false);
      setPendingPatch(null); setMetrics(null); setError(null);
      setNotice('Photo edit ready below. Review roles and strength, then click Edit photo (Approve & run).');
      recordActivity('Photo edit card prepared', `${photosForTurn.length} photo(s) · strength ${suggestedStrength.toFixed(2)}${hasFaceRef ? ' · FaceSwap' : ''}`, 'success');
      return;
    }
    const autonomousRoute = !options.patchRequestedOverride ? resolveJinkyAutonomousRoute(jobMode, promptText) : null;
    const directCreativeJob = autonomousRoute?.directJob ?? null;
    if (autonomousRoute?.kind === 'multi-stage-dag' && !generating && !pendingPatch) {
      cancelVoiceOutput();
      const userMessage: ChatMessage = { id: makeMessageId(), role: 'user', content: promptText };
      const assistantMessage: ChatMessage = {
        id: makeMessageId(),
        role: 'assistant',
        content: 'Detected a multi-stage creative workflow. Opened the All-in-One DAG Planner below so you can inspect every step, its dependency order, executor registration, and live engine health before approving execution.',
        autonomousRoute,
        autoProposeDag: true,
      };
      lastAssistantTurnIdRef.current = assistantMessage.id;
      setMessages((current) => [
        ...current.map((message) => !options.patchRequestedOverride && message.buildPlan ? { ...message, buildPlan: false } : message),
        userMessage,
        assistantMessage,
      ].slice(-MAX_SAVED_MESSAGES));
      if (options.clearInput) {
        setPrompt('');
        setPromptHistory((current) => [promptText, ...current.filter((item) => item !== promptText)].slice(0, 20));
      }
      setAutocompleteDismissed(false); setShowCommandsCard(false); setPatchRequestArmed(false);
      setPendingPatch(null); setMetrics(null); setError(null);
      setNotice('Multi-stage DAG detected. Review the proposed stages and approve before anything runs.');
      recordActivity('Multi-stage DAG routed before inference', `${autonomousRoute.reason} · awaiting review & explicit approval.`, 'success');
      if (activeProject && activeProjectSessionId) {
        try {
          await persistProjectEvent('user.prompt', { prompt: promptText, jobMode, routedKind: 'multi-stage-dag' });
          await persistProjectEvent('assistant.response', { content: assistantMessage.content, routedKind: 'multi-stage-dag', approvalRequired: true });
          await persistProjectEvent('turn.completed', { jobMode, routedKind: 'multi-stage-dag', executionStarted: false });
        } catch (historyError) {
          recordActivity('Project route history save failed', historyError instanceof Error ? historyError.message : 'History save failed.', 'error');
        }
      }
      return;
    }
    if (directCreativeJob && !generating && !pendingPatch) {
      cancelVoiceOutput();
      const routeMeta: Record<JinkyDirectCreativeJob, { studio: string; content: string; notice: string }> = {
        'image-generation': {
          studio: 'Image Studio',
          content: 'Routed directly to Image Studio. Review the prepared image task below; generation will not start until you approve it.',
          notice: 'Image Studio selected automatically. Review and approve the task before generation.',
        },
        'render-studio-image': {
          studio: 'Jinkymark Render Studio (SD WebUI Forge)',
          content: 'Routed directly to Jinkymark Render Studio (SD WebUI Forge). Review the prepared prompt-only txt2img task below; generation will not start until you approve it.',
          notice: 'Jinkymark Render Studio selected automatically. Review and approve the task before generation.',
        },
        'gif-story-panel': {
          studio: 'GIF Maker / GIF Story (still panel)',
          content: 'Routed directly to GIF Maker / GIF Story for a single still panel PNG. Review the prepared task below; generation will not start until you approve it. Animation and export remain native GIF Maker workflows.',
          notice: 'GIF Story still-panel task prepared. Review and approve before generation.',
        },
        'music-generation': {
          studio: 'Music Studio (cached MusicGen Small)',
          content: 'Routed directly to Music Studio for one cached MusicGen Small instrumental (1–30s). Review the prepared task below; generation will not start until you approve it. Rights remain Unverified.',
          notice: 'MusicGen Small task prepared. Review and approve before generation.',
        },
      };
      const meta = routeMeta[directCreativeJob];
      const userMessage: ChatMessage = { id: makeMessageId(), role: 'user', content: promptText };
      const assistantMessage: ChatMessage = {
        id: makeMessageId(), role: 'assistant',
        content: meta.content,
        creativeTask: directCreativeJob,
        autonomousRoute: autonomousRoute ?? undefined,
      };
      lastAssistantTurnIdRef.current = assistantMessage.id;
      setMessages((current) => [
        ...current.map((message) => !options.patchRequestedOverride && message.buildPlan ? { ...message, buildPlan: false } : message),
        userMessage, assistantMessage,
      ].slice(-MAX_SAVED_MESSAGES));
      if (options.clearInput) {
        setPrompt('');
        setPromptHistory((current) => [promptText, ...current.filter((item) => item !== promptText)].slice(0, 20));
      }
      setAutocompleteDismissed(false); setShowCommandsCard(false); setPatchRequestArmed(false);
      setPendingPatch(null); setMetrics(null); setError(null);
      setNotice(meta.notice);
      recordActivity('Creative request routed before inference', `${meta.studio} · no unrelated tools selected · awaiting explicit task approval.`, 'success');
      if (activeProject && activeProjectSessionId) {
        try {
          await persistProjectEvent('user.prompt', { prompt: promptText, jobMode, routedTask: directCreativeJob });
          await persistProjectEvent('assistant.response', { content: assistantMessage.content, routedTask: directCreativeJob, approvalRequired: true });
          await persistProjectEvent('turn.completed', { jobMode, routedTask: directCreativeJob, executionStarted: false });
        } catch (historyError) {
          recordActivity('Project route history save failed', historyError instanceof Error ? historyError.message : 'History save failed.', 'error');
        }
      }
      return;
    }
    if ((!status?.ready && !isDirectHelp) || generating) return;
    cancelVoiceOutput();

    const detectedRoute = resolveIntent(intentSetting, promptText);
    const route = options.intentOverride
      ? { intent: options.intentOverride, reason: 'Requested for patch diff correction.' }
      : intentSetting === 'auto' && includeHistory && !options.excludeHistory && awaitingBuildClarification
        ? { intent: 'build' as const, reason: 'Continuing the pending build clarification.' }
        : detectedRoute;
    const attachedFiles = options.attachedFilesOverride ?? (attachWorkspaceFiles ? workspaceFiles : []);
    const profile = options.profileOverride ?? resolveProfile(profileSetting, route.intent, promptText, attachedFiles.length > 0);
    const patchRequested = options.patchRequestedOverride ?? (
      patchRequestArmed &&
      route.intent === 'build' &&
      profile === 'implementer' &&
      attachedFiles.length > 0 &&
      attachedFiles.every((file) => !file.truncated && !file.sliced)
    );
    const webSearchEnabled = !options.patchRequestedOverride && Boolean(status?.tavilyConfigured) && (useWebSearch || route.intent === 'research');
    const attachedContentLength = attachedFiles.reduce((total, file) => total + file.content.length, 0);
    if (promptText.length + attachedContentLength > 20000) {
      setError('The prompt and selected file context exceed the 20,000 character request limit. Clear the file attachment or shorten the prompt.');
      return;
    }

    const continuationTarget = options.continueMessageId
      ? messages.find((m) => m.id === options.continueMessageId && m.role === 'assistant') ?? null
      : null;
    const continuationBase = continuationTarget?.content ?? '';
    const continuationStartsInCodeBlock = Boolean(
      continuationTarget && (((continuationBase.match(/```/g) ?? []).length % 2) === 1),
    );
    const userMessage: ChatMessage = {
      id: makeMessageId(),
      role: 'user',
      content: promptText,
      ...(photosForTurn.length > 0 ? { attachedPhotos: photosForTurn } : {}),
    };
    const assistantMessage: ChatMessage = continuationTarget
      ? { ...continuationTarget, state: 'streaming', truncated: undefined }
      : { id: makeMessageId(), role: 'assistant', content: '', state: 'streaming' };
    const shouldIncludeHistory = (includeHistory || options.forceProjectHistory === true) && !options.excludeHistory;
    const priorCap = historyLimit === 'all' ? 23 : Number(historyLimit);
    const historySource = continuationTarget
      ? (() => {
        const targetIdx = messages.findIndex((m) => m.id === continuationTarget.id);
        return targetIdx >= 0 ? messages.slice(0, targetIdx + 1) : messages;
      })()
      : messages;
    const priorMessages = shouldIncludeHistory
      ? historySource
        .filter((message) => message.content.trim())
        .map((message) => ({
          role: message.role,
          content: stripVerboseHistoryForPayload(message.content),
        }))
        .filter((message) => message.content.length > 0)
        .slice(-priorCap)
      : [];
    const conversation = [...priorMessages, { role: 'user' as const, content: promptText }].slice(-24);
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
    let thinkStartedAt: number | null = null;
    let thinkEndedAt: number | null = null;
    let inInlineThink = false;
    let result = '';
    let reasoning = '';
    let finishReason: string | null = null;
    let recordedWebSearch: TurnActionSummary['webSearch'] | undefined;
    let recordedSlashCommand: TurnActionSummary['slashCommand'] | undefined;
    let recordedPatchCheck: TurnActionSummary['patchCheck'] | undefined;
    const filesReadSummary = attachedFiles.map((file) => ({
      path: file.path,
      detail: file.sliced && file.lineRange
        ? `lines ${file.lineRange.startLine}-${file.lineRange.endLine}${file.totalLines ? `/${file.totalLines}` : ''}`
        : `${file.sourceBytes.toLocaleString()} bytes`,
    }));
    const usageTotals: { promptTokens: number | null; completionTokens: number | null; totalTokens: number | null } = {
      promptTokens: null,
      completionTokens: null,
      totalTokens: null,
    };
    // Slow/stalled watchdog: uses only server-measured speed and directly observed stream silence.
    const speedWatchdog = createTokenSpeedWatchdog({ thresholdTokensPerSecond: JINKY_SLOW_TOKEN_SPEED_THRESHOLD });
    let watchdogState: TokenSpeedState = 'waiting';
    const reportSpeedState = () => {
      const assessment = speedWatchdog.assess(performance.now());
      if (assessment.state === watchdogState) return;
      const previous = watchdogState;
      watchdogState = assessment.state;
      if (assessment.state === 'slow') recordActivity('Slow generation', assessment.detail, 'error');
      else if (assessment.state === 'stalled') recordActivity('Generation stalled', assessment.detail, 'error');
      else if ((previous === 'slow' || previous === 'stalled') && (assessment.state === 'ok' || assessment.state === 'unmeasured')) {
        recordActivity('Generation speed recovered', assessment.detail, 'success');
      }
    };
    const speedWatchdogTimer = window.setInterval(reportSpeedState, 1000);
    lastAssistantTurnIdRef.current = assistantMessage.id;
    if (continuationTarget) {
      setMessages((current) => current.map((message) =>
        message.id === continuationTarget.id
          ? { ...message, state: 'streaming', truncated: undefined }
          : message,
      ));
    } else {
      setMessages((current) => [
        ...current.map((message) => !patchRequested && message.buildPlan ? { ...message, buildPlan: false } : message),
        userMessage,
        assistantMessage,
      ].slice(-MAX_SAVED_MESSAGES));
    }
    if (options.clearInput) {
      setPrompt('');
      if (photosForTurn.length > 0) setAttachedPhotos([]);
      setPromptHistory((current) => [promptText, ...current.filter((item) => item !== promptText)].slice(0, 20));
    }
    setAutocompleteDismissed(false);
    setShowCommandsCard(false);
    setPatchRequestArmed(false);
    setPendingPatch(null);
    setMetrics(null);
    setError(null);
    setNotice(null);
    setGenerating(true);
    if (autoCollapseActivity) setActivityCollapsed(false);
    setLiveTimerTick(requestStartedAt);
    setActiveTurnLive({
      messageId: assistantMessage.id,
      startedAt: requestStartedAt,
      thinkStartedAt: null,
      thinkEndedAt: null,
      stepLabel: webSearchEnabled ? 'Searching web…' : isDirectHelp ? 'Running command…' : 'Connecting to local model…',
      intent: route.intent,
      profile,
      filesRead: filesReadSummary,
    });
    if (route.intent === 'build' || patchRequested) {
      setBuildChecklistCollapsed(false);
      setBuildChecklist([
        { id: 'route', label: 'Route & specialist role', status: 'done', detail: `${route.intent} · ${profile}` },
        {
          id: 'context',
          label: 'Attach source files',
          status: attachedFiles.length > 0 ? 'done' : 'skipped',
          detail: attachedFiles.length > 0 ? `${attachedFiles.length} file${attachedFiles.length === 1 ? '' : 's'}` : 'No files attached',
        },
        { id: 'generate', label: patchRequested ? 'Generate unified diff' : 'Generate plan / reply', status: 'active' },
        { id: 'diff', label: 'Check diff (git apply --check)', status: patchRequested ? 'pending' : 'skipped' },
        { id: 'apply', label: 'Apply approved patch', status: patchRequested ? 'pending' : 'skipped' },
        { id: 'validate', label: 'Validate lint / build', status: 'pending' },
      ]);
    } else {
      setBuildChecklist(null);
    }

    if (!isDirectHelp) {
      recordActivity('Turn started', `${route.intent} · ${profile}`);
    }
    if (!isDirectHelp && attachedFiles.length > 0) {
      recordActivity(
        `Attached ${attachedFiles.length} file${attachedFiles.length === 1 ? '' : 's'}`,
        filesReadSummary.map((f) => f.path).join(', '),
        'normal',
        {
          items: filesReadSummary.map((f) => ({ label: f.path, detail: f.detail })),
        },
      );
    }
    if (!isDirectHelp && webSearchEnabled) recordActivity('Tavily web search requested', 'Searching via server-side TAVILY_API_KEY.');
    if (!isDirectHelp && patchRequested) recordActivity('Patch mode enabled', 'Requesting a unified diff for complete selected files.');

    const voiceActiveForTurn = voiceModeRef.current && !patchRequested;
    if (continuationStartsInCodeBlock) {
      thoughtFilterRef.current.startInsideCodeBlock();
    }

    try {
      if (activeProject && activeProjectSessionId) {
        await persistProjectEvent('user.prompt', {
          prompt: promptText,
          intent: route.intent,
          profile,
          jobMode,
          responseStyle: options.responseStyleOverride ?? responseStyle,
          patchRequested,
          attachedFiles: filesReadSummary.map(file => file.path),
        });
      }
      const response = await fetch('/api/jinky/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: conversation,
          ...(activeProject ? { projectId: activeProject.id } : {}),
          intent: route.intent,
          profile,
          patchRequested,
          responseLength: options.responseLengthOverride ?? responseLength,
          responseStyle: options.responseStyleOverride ?? responseStyle,
          webSearch: webSearchEnabled,
          voiceMode: voiceActiveForTurn,
          jobMode,
          enableThinking: Boolean(enableThinking && !voiceActiveForTurn && !options.forceThinkingOff),
          attachedFiles: attachedFiles.map((file) => ({
            path: file.path,
            sha256: file.sha256,
            ...(file.sliced && file.lineRange ? file.lineRange : {}),
          })),
          ...(photosForTurn.length > 0
            ? {
                attachedImages: photosForTurn.map((photo) => ({
                  dataUrl: photo.dataUrl,
                  role: photo.role,
                  name: photo.name,
                })),
              }
            : {}),
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const data = await readJsonResponse(response);
        throw new Error(typeof data.error === 'string' ? data.error : 'Inference request failed with HTTP ' + response.status + '.');
      }
      if (!response.body) throw new Error('Jinky returned no response stream.');
      if (!isDirectHelp) {
        setActiveTurnLive((prev) => prev ? { ...prev, stepLabel: 'Waiting for first token…' } : prev);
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
          panelforge_tools?: { planner?: string; reads?: Array<{ path?: unknown; elapsedMs?: unknown; chars?: unknown }> };
          choices?: Array<{ delta?: { content?: string; reasoning_content?: string }; finish_reason?: string | null }>;
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
          timings?: { prompt_n?: number; predicted_n?: number; predicted_per_second?: number };
        };
        if (payload.error) throw new Error(payload.error);
        if (payload.panelforge_tools && Array.isArray(payload.panelforge_tools.reads)) {
          const reads = payload.panelforge_tools.reads.filter((item): item is { path: string; elapsedMs: number; chars: number } =>
            Boolean(item) && typeof item.path === 'string' && typeof item.elapsedMs === 'number' && typeof item.chars === 'number',
          );
          if (reads.length > 0) {
            const items = reads.map((item) => ({ label: item.path, detail: `${item.chars.toLocaleString()} chars · ${item.elapsedMs} ms` }));
            recordActivity(`Read ${reads.length} project file${reads.length === 1 ? '' : 's'}`, 'Automatic, bounded, read-only project context before the response.', 'success', { items });
            setActiveTurnLive((prev) => prev ? {
              ...prev,
              stepLabel: `Read ${reads.length} project file${reads.length === 1 ? '' : 's'}…`,
              filesRead: [...prev.filesRead, ...reads.map((item) => ({ path: item.path, detail: `${item.chars.toLocaleString()} chars` }))],
            } : prev);
            void persistProjectEvent('tool.completed', {
              tool: 'workspace.read',
              automatic: true,
              planner: payload.panelforge_tools.planner || 'json-fallback',
              files: reads,
            }).catch(() => recordActivity('Project tool history save failed', 'Files were read, but their activity could not be saved to project history.', 'error'));
          }
        }
        if (payload.panelforge_scrape) {
          const scrapeMeta = payload.panelforge_scrape;
          const cmdLabel = scrapeMeta.command || 'slash command';
          if (scrapeMeta.error) {
            recordedSlashCommand = { command: cmdLabel, detail: scrapeMeta.error };
            recordActivity(`Ran ${cmdLabel} (failed)`, scrapeMeta.error, 'error');
          } else if (scrapeMeta.direct) {
            recordedSlashCommand = { command: cmdLabel, detail: '0 LLM tokens used' };
            recordActivity(`Ran ${cmdLabel}`, '0 LLM tokens used', 'success');
          } else {
            const detail = `${scrapeMeta.cached ? '5m cache hit' : 'live fetch'}${typeof scrapeMeta.chars === 'number' ? ' · ' + scrapeMeta.chars.toLocaleString() + ' chars' : ''}`;
            recordedSlashCommand = { command: cmdLabel, detail };
            recordActivity(
              `Ran ${cmdLabel}`,
              detail,
              'success',
              scrapeMeta.sourceUrl ? { items: [{ label: scrapeMeta.sourceUrl, detail }] } : undefined,
            );
          }
          setActiveTurnLive((prev) => prev ? { ...prev, slashCommand: recordedSlashCommand, stepLabel: `Processed ${cmdLabel}…` } : prev);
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
          recordedWebSearch = {
            query: typeof payload.panelforge_search.query === 'string' ? payload.panelforge_search.query : undefined,
            count: validSources.length,
            sources: validSources,
          };
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, sources: validSources } : message,
          ));
          setActiveTurnLive((prev) => prev ? {
            ...prev,
            webSearch: { query: recordedWebSearch?.query, count: validSources.length },
            stepLabel: 'Reading search results…',
          } : prev);
          recordActivity(
            `Searched web (${validSources.length} source${validSources.length === 1 ? '' : 's'})`,
            recordedWebSearch.query ?? 'Tavily search completed',
            validSources.length > 0 ? 'success' : 'normal',
            validSources.length > 0 ? { items: validSources.map((src) => ({ label: src.title, detail: src.url })) } : undefined,
          );
        }
        const deltaReasoning = payload.choices?.[0]?.delta?.reasoning_content;
        if (typeof deltaReasoning === 'string' && deltaReasoning.length > 0) {
          const now = performance.now();
          speedWatchdog.noteActivity(now);
          if (firstTokenAt === null) firstTokenAt = now;
          if (thinkStartedAt === null) {
            thinkStartedAt = now;
            setActiveTurnLive((prev) => prev ? { ...prev, thinkStartedAt: now, stepLabel: 'Thinking…' } : prev);
          }
          reasoning += deltaReasoning;
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, reasoning } : message,
          ));
        }
        const content = payload.choices?.[0]?.delta?.content;
        if (typeof content === 'string' && content.length > 0) {
          const now = performance.now();
          speedWatchdog.noteActivity(now);
          if (firstTokenAt === null) firstTokenAt = now;
          result += content;
          if (voiceActiveForTurn && speechQueueRef.current) {
            const speakableChunk = thoughtFilterRef.current.feed(content);
            if (speakableChunk) {
              sentenceBufferRef.current += speakableChunk;
              const { sentences, remainder } = splitCompletedSentences(sentenceBufferRef.current);
              sentenceBufferRef.current = remainder;
              for (const sentence of sentences) {
                speechQueueRef.current.enqueue(sentence, getActiveVoiceOverrides());
              }
            }
          }
          if (/<think>|<\|channel>thought\b/i.test(result) && !/<\/think>|<channel\|>/i.test(result.slice(result.search(/<think>|<\|channel>thought\b/i)))) {
            if (!inInlineThink) {
              inInlineThink = true;
              if (thinkStartedAt === null) thinkStartedAt = now;
              setActiveTurnLive((prev) => prev ? { ...prev, thinkStartedAt: thinkStartedAt ?? now, stepLabel: 'Thinking…' } : prev);
            }
          } else {
            if (inInlineThink || (thinkStartedAt !== null && thinkEndedAt === null)) {
              inInlineThink = false;
              thinkEndedAt = now;
              setActiveTurnLive((prev) => prev ? { ...prev, thinkEndedAt: now, stepLabel: patchRequested ? 'Drafting unified diff…' : 'Streaming response…' } : prev);
            } else {
              setActiveTurnLive((prev) => prev && prev.stepLabel !== 'Streaming response…' && prev.stepLabel !== 'Drafting unified diff…'
                ? { ...prev, stepLabel: patchRequested ? 'Drafting unified diff…' : 'Streaming response…' }
                : prev);
            }
          }
          const stitchedSoFar = continuationTarget ? stitchContinuationText(continuationBase, result) : result;
          setMessages((current) => current.map((message) =>
            message.id === assistantMessage.id ? { ...message, content: stitchedSoFar } : message,
          ));
        }
        const chunkFinishReason = payload.choices?.[0]?.finish_reason;
        if (typeof chunkFinishReason === 'string' && chunkFinishReason.trim()) {
          finishReason = chunkFinishReason.trim();
        }
        if (typeof payload.usage?.prompt_tokens === 'number') usageTotals.promptTokens = payload.usage.prompt_tokens;
        else if (usageTotals.promptTokens === null && typeof payload.timings?.prompt_n === 'number') usageTotals.promptTokens = payload.timings.prompt_n;
        if (typeof payload.usage?.completion_tokens === 'number') usageTotals.completionTokens = payload.usage.completion_tokens;
        else if (usageTotals.completionTokens === null && typeof payload.timings?.predicted_n === 'number') usageTotals.completionTokens = payload.timings.predicted_n;
        if (typeof payload.usage?.total_tokens === 'number') usageTotals.totalTokens = payload.usage.total_tokens;
        speedWatchdog.observeTimings(performance.now(), payload.timings);
        reportSpeedState();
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

      if (voiceActiveForTurn && speechQueueRef.current && !controller.signal.aborted) {
        const trailingChunk = thoughtFilterRef.current.flush();
        const finalSpeakText = (sentenceBufferRef.current + trailingChunk).trim();
        sentenceBufferRef.current = '';
        if (finalSpeakText) {
          speechQueueRef.current.enqueue(finalSpeakText, getActiveVoiceOverrides());
        }
      }

      const completedAt = performance.now();
      const totalTimeMs = completedAt - requestStartedAt;
      const measuredThoughtMs = thinkStartedAt !== null ? Math.max(0, (thinkEndedAt ?? completedAt) - thinkStartedAt) : undefined;
      const decodeTimeSeconds = firstTokenAt === null ? 0 : (completedAt - firstTokenAt) / 1000;
      const tokensPerSecond = usageTotals.completionTokens !== null && decodeTimeSeconds > 0
        ? usageTotals.completionTokens / decodeTimeSeconds
        : null;
      const totalUsedTokens = usageTotals.totalTokens ?? (
        usageTotals.promptTokens !== null
          ? usageTotals.promptTokens + (usageTotals.completionTokens ?? 0)
          : null
      );
      setMetrics({
        promptTokens: usageTotals.promptTokens,
        completionTokens: usageTotals.completionTokens,
        totalTokens: totalUsedTokens,
        contextSize: status?.contextTelemetry?.runtimeContextSize ?? status?.configuredContextSize ?? null,
        tokensPerSecond,
        timeToFirstTokenMs: firstTokenAt === null ? null : firstTokenAt - requestStartedAt,
        totalTimeMs,
      });
      const combinedRawResult = continuationTarget ? stitchContinuationText(continuationBase, result) : result;
      const splitFinal = splitThinkTags(combinedRawResult, reasoning);
      const cleanResult = splitFinal.content;
      const cleanReasoning = splitFinal.reasoning;
      const generatedArtifact = extractPreviewArtifact(cleanResult);
      const hasAnyCodeBlock = /```[a-zA-Z0-9_+.-]*[ \t]*\r?\n[\s\S]*?```/.test(cleanResult);
      const hasUnclosedCodeFence = ((cleanResult.match(/```/g) ?? []).length % 2) === 1;
      const looksLikeCompleteHtmlDoc = /<\/html>\s*(?:```)?\s*$/i.test(cleanResult.trim()) || (generatedArtifact !== null && /<\/html>/i.test(generatedArtifact.html) && !hasUnclosedCodeFence);
      const wasTruncated = hasUnclosedCodeFence || (finishReason === 'length' && !looksLikeCompleteHtmlDoc);
      const isWorkspaceBuildPlan = route.intent === 'build' && !patchRequested && Boolean(cleanResult.trim()) && !cleanResult.trim().endsWith('?') && (attachedFiles.length > 0 || (!generatedArtifact && !hasAnyCodeBlock));
      const proposedPatch = extractUnifiedDiffProposal(cleanResult);

      if (patchRequested && route.intent === 'build' && profile === 'implementer' && attachedFiles.length > 0 && attachedFiles.every((file) => !file.truncated && !file.sliced) && proposedPatch) {
        updateBuildChecklistStep('generate', 'done', 'Unified diff generated');
        updateBuildChecklistStep('diff', 'active', 'Running git apply --check…');
        setActiveTurnLive((prev) => prev ? { ...prev, stepLabel: 'Checking unified diff…' } : prev);
        const draft: PendingPatch = { files: attachedFiles.map((file) => ({ path: file.path, baseHash: file.sha256 })), patch: proposedPatch, state: 'checking' };
        setPendingPatch(draft);
        try {
          const previewResponse = await fetch('/api/jinky/workspace/preview-patch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ files: draft.files, patch: proposedPatch, ...(activeProject ? { projectId: activeProject.id } : {}) }),
          });
          const previewData = await readJsonResponse(previewResponse);
          if (!previewResponse.ok) throw new Error(typeof previewData.error === 'string' ? previewData.error : 'Patch review failed.');
          const changedFiles = Array.isArray(previewData.files) ? previewData.files as Array<{ path: string; baseHash: string }> : [];
          if (changedFiles.length === 0 || changedFiles.some((file) => typeof file.path !== 'string' || typeof file.baseHash !== 'string')) throw new Error('Patch review returned no valid changed-file list.');
          setPendingPatch({ ...draft, files: changedFiles, state: 'ready' });
          recordedPatchCheck = { ok: true, files: changedFiles.map((f) => f.path) };
          updateBuildChecklistStep('diff', 'done', `${changedFiles.length} file${changedFiles.length === 1 ? '' : 's'} clean`);
          recordActivity('Checked diff cleanly', changedFiles.map((file) => file.path).join(', '), 'success', {
            items: changedFiles.map((file) => ({ label: file.path, detail: 'git apply --check passed', tone: 'success' })),
          });
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : 'Patch review failed.';
          setPendingPatch({ ...draft, state: 'error', error: message });
          recordedPatchCheck = { ok: false, files: draft.files.map((f) => f.path), error: message };
          updateBuildChecklistStep('diff', 'error', message);
          recordActivity('Checked diff failed', message, 'error');
        }
      } else if (route.intent === 'build' || patchRequested) {
        updateBuildChecklistStep('generate', 'done', patchRequested ? 'No diff output' : 'Response ready');
        if (patchRequested && !proposedPatch) {
          updateBuildChecklistStep('diff', 'skipped', 'No unified diff in reply');
          updateBuildChecklistStep('apply', 'skipped');
        }
      }

      const finalElapsedMs = performance.now() - requestStartedAt;
      const actionSummary: TurnActionSummary = {
        workedMs: finalElapsedMs,
        ...(measuredThoughtMs !== undefined && cleanReasoning ? { thoughtMs: measuredThoughtMs } : {}),
        intent: route.intent,
        profile,
        jobMode,
        modelName: status?.loadedModelName ?? status?.modelName,
        ...(filesReadSummary.length > 0 ? { filesRead: filesReadSummary } : {}),
        ...(recordedWebSearch ? { webSearch: recordedWebSearch } : {}),
        ...(recordedSlashCommand ? { slashCommand: recordedSlashCommand } : {}),
        ...(recordedPatchCheck ? { patchCheck: recordedPatchCheck } : {}),
      };

      setMessages((current) => current.map((message) =>
        message.id === assistantMessage.id
          ? {
            ...message,
            content: cleanResult,
            ...(cleanReasoning ? { reasoning: cleanReasoning } : {}),
            state: undefined,
            buildPlan: isWorkspaceBuildPlan,
            awaitingBuildClarification: route.intent === 'build' && !patchRequested && cleanResult.trim().endsWith('?'),
            truncated: wasTruncated ? true : undefined,
            ...(finishReason ? { finishReason } : {}),
            actionSummary,
          }
          : message,
      ));
      if (activeProject && activeProjectSessionId) {
        try {
          await persistProjectEvent('assistant.response', {
            content: cleanResult,
            reasoning: cleanReasoning,
            intent: route.intent,
            profile,
            workedMs: finalElapsedMs,
            sources: recordedWebSearch?.sources ?? [],
          });
          await persistProjectEvent('turn.completed', {
            intent: route.intent,
            profile,
            jobMode,
            patchCheck: recordedPatchCheck ?? null,
            filesRead: filesReadSummary.map(file => file.path),
          });
        } catch (historyError) {
          const historyMessage = historyError instanceof Error ? historyError.message : 'Project history could not be saved.';
          setNotice('The response completed, but its project history could not be saved: ' + historyMessage);
          recordActivity('Project history save failed', historyMessage, 'error');
        }
      }
      recordActivity(
        `Worked for ${(finalElapsedMs / 1000).toFixed(1)}s`,
        usageTotals.completionTokens === null
          ? 'Runtime token usage was not reported.'
          : usageTotals.completionTokens.toLocaleString() + ' output tokens reported.',
        'success',
      );
      if (generatedArtifact && autoPreview) {
        setPreviewMessageId(assistantMessage.id);
        recordActivity('Live app preview opened', generatedArtifact.kindLabel + ' · ' + generatedArtifact.characterCount.toLocaleString() + ' characters', 'success');
        if (previewLayout.dockMode === 'bottom') {
          window.requestAnimationFrame(() => previewWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
        }
      }
      if (autoRunGodot && cleanResult) {
        const gdBlocks = Array.from(cleanResult.matchAll(/```([a-zA-Z0-9_+.-]*)[ \t]*\r?\n([\s\S]*?)```/g))
          .map((match, index) => ({ language: match[1] || '', code: match[2].trim(), index }))
          .filter((block) => isGdscriptLanguage(block.language) && block.code.length > 0);
        if (gdBlocks.length > 0) {
          const primaryBlock = gdBlocks.reduce((best, cur) => (cur.code.length >= best.code.length ? cur : best), gdBlocks[0]);
          const blockKey = `${assistantMessage.id}:${primaryBlock.index}`;
          const sketchTitle = inferGodotSketchTitle(primaryBlock.code, promptText);
          void runGodotQuickRunBlock(blockKey, primaryBlock.code, sketchTitle, true);
        }
      }
      if (route.intent === 'build' && !patchRequested && cleanResult.trim() && (cleanResult.trim().endsWith('?') || !generatedArtifact || attachedFiles.length > 0)) {
        const asksClarification = cleanResult.trim().endsWith('?');
        recordActivity(asksClarification ? 'Build clarification requested' : 'Build planning response received', asksClarification ? 'Answer the clarification before requesting a patch.' : 'Review this response before requesting a patch.');
      }
      if (!cleanResult && !cleanReasoning) setNotice('The local server completed without visible text output.');
      else if (!cleanResult && cleanReasoning) setNotice('The model emitted only thinking output before finishing.');
      else if (wasTruncated) {
        setNotice(finishReason === 'length'
          ? 'Jinky hit the token or context limit before finishing. Click "Continue generating" below or raise Context Size (8192 / 16384).'
          : 'Jinky stopped with an unclosed code block. Click "Continue generating" below to finish the code.');
        recordActivity('Response truncated', finishReason === 'length' ? 'Hit finish_reason=length; click Continue generating to resume.' : 'Detected unclosed code fence in reply.', 'error');
      }
      if (patchRequested && !proposedPatch) {
        setNotice('Jinky returned no unified diff. No project files were changed.');
        recordActivity('No patch draft returned', 'The response contained no unified diff; nothing was sent for patch review.');
      }
      if (autoCollapseActivity) setActivityCollapsed(true);
    } catch (cause) {
      cancelVoiceOutput();
      if (activeProject && activeProjectSessionId) {
        const eventType = controller.signal.aborted ? 'turn.interrupted' : 'turn.failed';
        void persistProjectEvent(eventType, { prompt: promptText, partialResponse: result.slice(0, 50000), error: cause instanceof Error ? cause.message : String(cause) })
          .catch(historyError => recordActivity('Project failure history save failed', historyError instanceof Error ? historyError.message : 'History save failed.', 'error'));
      }
      const failedAt = performance.now();
      const partialWorkedMs = failedAt - requestStartedAt;
      const partialThoughtMs = thinkStartedAt !== null ? Math.max(0, (thinkEndedAt ?? failedAt) - thinkStartedAt) : undefined;
      if (controller.signal.aborted) {
        setMessages((current) => current.map((message) =>
          message.id === assistantMessage.id
            ? {
              ...message,
              state: result ? 'stopped' : 'interrupted',
              actionSummary: {
                workedMs: partialWorkedMs,
                ...(partialThoughtMs !== undefined ? { thoughtMs: partialThoughtMs } : {}),
                intent: route.intent,
                profile,
                ...(filesReadSummary.length > 0 ? { filesRead: filesReadSummary } : {}),
              },
            }
            : message,
        ));
        setNotice('Generation stopped.');
        updateBuildChecklistStep('generate', 'error', 'Stopped by user');
        recordActivity(`Stopped after ${(partialWorkedMs / 1000).toFixed(1)}s`, result ? 'Partial response retained.' : 'No response text arrived before stopping.');
      } else {
        const message = cause instanceof Error ? cause.message : 'Jinky generation failed.';
        setError(message);
        setMessages((current) => current.map((item) =>
          item.id === assistantMessage.id
            ? {
              ...item,
              state: 'failed',
              actionSummary: {
                workedMs: partialWorkedMs,
                ...(partialThoughtMs !== undefined ? { thoughtMs: partialThoughtMs } : {}),
                intent: route.intent,
                profile,
              },
            }
            : item,
        ));
        updateBuildChecklistStep('generate', 'error', message);
        recordActivity('Generation failed', message, 'error');
      }
    } finally {
      window.clearInterval(speedWatchdogTimer);
      if (abortRef.current === controller) abortRef.current = null;
      setGenerating(false);
      setActiveTurnLive(null);
      void refreshStatus();
    }
  };

  runInferenceTurnRef.current = runInferenceTurn;

  const sendPrompt = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pendingPatch) {
      setError('Review or discard the current patch before starting another request.');
      return;
    }
    const expanded = expandProfileShortcodes(prompt, profileShortcodes, activeProject?.id ?? null);
    if (expanded.matches.length > 0) {
      const summary = expanded.matches.map((m) => `${m.token} (${m.scope})`).join(', ');
      recordActivity(
        `Expanded ${expanded.matches.length} profile shortcode${expanded.matches.length === 1 ? '' : 's'}`,
        expanded.truncated ? `${summary} · truncated to output limit` : summary,
      );
    }
    let outboundPrompt = expanded.text;
    if (ragEnabled && ragDocuments.length > 0) {
      const ragResult = retrieveLocalRagContext(expanded.text, ragDocuments, activeProject?.id ?? null, {
        topK: ragTopK,
        charBudget: ragCharBudget,
      });
      if (ragResult.hits.length > 0) {
        outboundPrompt = `${ragResult.contextBlock}\n\n---\n\nUser request:\n${expanded.text}`;
        const citeSummary = ragResult.hits
          .map((hit) => `${hit.docName}:${hit.lineStart}-${hit.lineEnd}`)
          .join(', ');
        recordActivity(
          `Attached ${ragResult.hits.length} local RAG excerpt${ragResult.hits.length === 1 ? '' : 's'}`,
          `${citeSummary} (${ragResult.totalChars.toLocaleString()} chars${ragResult.truncated ? ', budget-capped' : ''})`,
        );
      }
    }
    await runInferenceTurn({ promptText: outboundPrompt, clearInput: true });
  };

  const retryDiffFormatting = async () => {
    if (!pendingPatch || pendingPatch.state !== 'error' || generating || !status?.ready) return;
    if (!attachWorkspaceFiles || workspaceFiles.length === 0 || workspaceFiles.some((file) => file.truncated || file.sliced)) {
      setError('Attach complete, non-sliced source files before retrying diff formatting.');
      return;
    }
    const retryPrompt = [
      'Your previous unified Git diff failed `git apply --check`:',
      pendingPatch.error || 'Unified diff failed validation.',
      '',
      'Fix the formatting cleanly against the attached selected files and output ONLY one valid standard unified Git diff (starting directly with `diff --git a/... b/...`, `--- a/...`, `+++ b/...`, exact `@@ -start,count +start,count @@` line numbers/counts matching the attached files, no Markdown fences, no commentary).',
      '',
      'Previous failed diff:',
      pendingPatch.patch.slice(0, 6000),
    ].join('\n');
    recordActivity('Retrying unified diff formatting', 'Sent git apply error in a fresh single turn.');
    await runInferenceTurn({
      promptText: retryPrompt,
      clearInput: false,
      intentOverride: 'build',
      profileOverride: 'implementer',
      patchRequestedOverride: true,
      excludeHistory: true,
      forceThinkingOff: true,
      responseLengthOverride: 'auto',
      responseStyleOverride: 'standard',
    });
  };

  const applyReviewedPatch = async () => {
    if (!pendingPatch || pendingPatch.state !== 'ready') return;
    const changedPaths = pendingPatch.files.map((file) => file.path);
    try {
      const projectId = activeProject?.id ?? null;
      const preparedResponse = await fetch('/api/jinky/workspace/prepare-patch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: pendingPatch.files, patch: pendingPatch.patch, ...(projectId ? { projectId } : {}) }),
      });
      const prepared = await readJsonResponse(preparedResponse);
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string' || typeof prepared.patchSha256 !== 'string' || !Array.isArray(prepared.files)) {
        throw new Error(typeof prepared.error === 'string' ? prepared.error : 'The server could not prepare this patch for approval.');
      }
      const approved = await requestConfirm({
        title: 'Approve this exact, pre-validated patch?',
        message: 'The server will re-check the original file hashes before writing. This approval expires in two minutes and can be used once.',
        details: [
          ...prepared.files.map((filePath: string) => String(filePath)),
          'Patch SHA-256: ' + prepared.patchSha256,
        ],
        confirmLabel: 'Approve patch',
        tone: 'warning',
      });
      const response = await fetch('/api/jinky/workspace/apply-patch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved, ...(projectId ? { projectId } : {}) }),
      });
      const data = await readJsonResponse(response);
      if (!response.ok) throw new Error(typeof data.error === 'string' ? data.error : 'The reviewed patch could not be applied.');
      if (!approved) {
        recordActivity('User declined patch', changedPaths.join(', '), 'normal');
        if (activeProject && activeProjectSessionId) void persistProjectEvent('patch.approval_rejected', { files: changedPaths, patchSha256: prepared.patchSha256 });
        setNotice('Patch cancelled. No files were changed.');
        return;
      }
      setPendingPatch({ ...pendingPatch, state: 'applying' });
      updateBuildChecklistStep('apply', 'active', `Applying to ${changedPaths.length} file${changedPaths.length === 1 ? '' : 's'}…`);
      recordActivity('User approved patch', changedPaths.join(', '));
      const updatedFiles = Array.isArray(data.files) ? data.files as WorkspaceFile[] : [];
      if (updatedFiles.length !== pendingPatch.files.length || updatedFiles.some((file) => typeof file.path !== 'string' || typeof file.content !== 'string' || typeof file.sourceBytes !== 'number' || typeof file.truncated !== 'boolean' || typeof file.sha256 !== 'string')) throw new Error('The server applied the patch but returned an incomplete updated-file list.');
      setWorkspaceFiles((current) => current.map((file) => updatedFiles.find((updated) => updated.path === file.path) ?? file));
      setPendingPatch(null);
      setNotice(typeof data.message === 'string' ? data.message : 'The reviewed patch was applied.');
      updateBuildChecklistStep('apply', 'done', `Edited ${changedPaths.length} file${changedPaths.length === 1 ? '' : 's'}`);
      const targetMsgId = lastAssistantTurnIdRef.current;
      if (targetMsgId) {
        setMessages((current) => current.map((msg) => {
          if (msg.id !== targetMsgId || !msg.actionSummary) return msg;
          return {
            ...msg,
            actionSummary: {
              ...msg.actionSummary,
              filesEdited: changedPaths,
            },
          };
        }));
      }
      if (activeProject && activeProjectSessionId) {
        void persistProjectEvent('patch.applied', { files: changedPaths, patchSha256: prepared.patchSha256 }).catch(cause => recordActivity('Project patch history save failed', cause instanceof Error ? cause.message : 'History save failed.', 'error'));
      }
      recordActivity(`Edited ${changedPaths.length} file${changedPaths.length === 1 ? '' : 's'}`, changedPaths.join(', '), 'success', {
        items: changedPaths.map((p) => ({ label: p, detail: 'Patch applied cleanly', tone: 'success' })),
      });
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The reviewed patch could not be applied.';
      setPendingPatch({ ...pendingPatch, state: 'error', error: message });
      setError(message);
      updateBuildChecklistStep('apply', 'error', message);
      recordActivity('Patch application failed', message, 'error');
    }
  };

  const statusLabel = !status
    ? statusError?.includes('Restart Jinkymark Studio') ? 'Restart Jinkymark Studio' : 'Checking service…'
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

  const selectedModelShortName = status?.modelPath
    ? status.modelPath.split(/[\\/]/).pop() ?? status.modelPath
    : null;
  const selectedModelOption = status?.availableModels?.find((model) => model.path === status.modelPath);
  const selectedModelSupportsVision = Boolean(selectedModelOption && /qwen[\s._-]*2\.5[\s._-]*vl|qwen[\s._-]*3\.5|gemma[\s._-]*[34]/i.test(selectedModelOption.fileName));
  const voiceSummaryText = !voiceStatus
    ? 'Voice: Checking…'
    : voiceStatus.sidecarOnline
      ? voiceStatus.ttsReady
        ? `Voice: Ready (${voiceSettings.voice})`
        : 'Voice: Setup required'
      : 'Voice: Offline';

  return (
    <main className="flex-1 min-h-0 overflow-y-auto bg-[#0A0C10] p-6">
      <div className={(sideDocked ? 'max-w-[1680px]' : 'max-w-6xl') + ' mx-auto space-y-5'}>
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-2 text-red-300"><Bot className="h-5 w-5" /></div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold text-slate-100">Jinky · Local Assistant</h1>
                <button
                  type="button"
                  onClick={() => document.getElementById('jinky-project-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  title="Jump to Project Workspace & General Assistant controls below"
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#11151C] px-2 py-0.5 text-[10px] font-medium text-slate-300 hover:border-red-400/50 hover:text-white"
                >
                  <span>{activeProject ? activeProject.name : 'General Assistant'}</span>
                  <ChevronDown className="h-3 w-3 text-slate-500" />
                </button>
              </div>
              <p className="text-xs text-slate-400">Private local inference through the existing llama.cpp runtime.</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleVoiceMode}
              aria-pressed={voiceMode}
              className={'inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs whitespace-nowrap transition-colors ' + (voiceMode ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
            >
              {voiceMode ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span>{voiceSpeaking ? 'Speaking…' : voiceMode ? 'Voice Mode On' : 'Voice Mode'}</span>
            </button>
            <button
              type="button"
              onClick={() => setUseMic((current) => !current)}
              aria-pressed={useMic}
              title="Future-proof Whisper STT microphone input (CPU int8 base model)"
              className={'inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs whitespace-nowrap transition-colors ' + (useMic ? 'border-amber-500/50 bg-amber-500/15 text-amber-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
            >
              {useMic ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
              <span>
                {micState === 'recording'
                  ? 'Mic: Recording'
                  : micState === 'transcribing'
                    ? 'Mic: Transcribing'
                    : micState === 'listening'
                      ? 'Mic: Listening'
                      : 'Mic Input'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowVoiceAvatar((current) => !current)}
              aria-pressed={showVoiceAvatar}
              title="Toggle Jinky's reactive 2D wireframe voice avatar (taps speech output automatically)"
              className={'inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs whitespace-nowrap transition-colors ' + (showVoiceAvatar ? 'border-cyan-500/50 bg-cyan-500/15 text-cyan-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{showVoiceAvatar ? 'Avatar On' : 'Avatar'}</span>
            </button>
            {voiceSpeaking && (
              <button
                type="button"
                onClick={cancelVoiceOutput}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs text-red-200 hover:bg-red-500/20 whitespace-nowrap"
              >
                <Square className="h-3 w-3" /> Stop audio
              </button>
            )}
            <button onClick={clearConversation} disabled={messages.length === 0 && !generating && !voiceSpeaking} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-2 text-xs text-slate-300 disabled:opacity-40 whitespace-nowrap">
              <Trash2 className="h-3.5 w-3.5" /> Clear conversation
            </button>
          </div>
        </header>

        <section className="rounded-xl border border-slate-800 bg-[#11151C] p-3.5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-xs text-slate-400">Service status</span>
                <span className={'text-sm font-semibold ' + statusColor} role="status">{statusLabel}</span>
                {servicePanelCollapsed && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                    {selectedModelShortName && <span className="max-w-[260px] truncate text-slate-300">{selectedModelShortName}</span>}
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className={voiceStatus?.sidecarOnline ? (voiceStatus.ttsReady ? 'text-emerald-300' : 'text-amber-300') : 'text-slate-400'}>
                      {voiceSummaryText}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      ctx {launchCtxSize} · ngl {launchGpuLayers} · {launchCpuThreads}T{launchFlashAttn ? ' · FA' : ''}{launchMmprojPath ? ' · mmproj' : ''}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-[10px] text-amber-300">Review licences inside</span>
                  </div>
                )}
              </div>
              {!servicePanelCollapsed && status?.ready && !status.managedByPanelForge && <div className="mt-1 text-[11px] text-slate-500">Connected to an existing local llama.cpp service.</div>}
              {!servicePanelCollapsed && status?.ready && status.loadedModelName && <div className="mt-1 text-[11px] text-slate-500">Server-reported model: {status.loadedModelName}</div>}
              {status?.lastError && <div className="mt-1 max-w-2xl text-[11px] text-red-300">{status.lastError}</div>}
              {status?.diagnostics && !status?.ready && <div className="mt-1 max-w-2xl text-[10px] text-slate-500 break-words">{status.diagnostics}</div>}
              {statusError && <div role="alert" className="mt-1 max-w-2xl text-[11px] text-amber-300">{statusError}</div>}
              {servicePanelCollapsed && voiceCardFeedback?.tone === 'error' && (
                <div role="status" className="mt-1 text-[10px] text-red-300">{voiceCardFeedback.text}</div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setServicePanelCollapsed((current) => !current)}
                aria-expanded={!servicePanelCollapsed}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-2 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
              >
                {servicePanelCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                <span>{servicePanelCollapsed ? 'Models & Voice' : 'Collapse'}</span>
              </button>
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

          {!servicePanelCollapsed && (
            <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wide text-slate-500">
                  <span>Model file</span>
                  <InfoTooltip
                    label="Local GGUF Model Selector"
                    description="Discovers all .gguf models in your models folder. Stop Jinky before switching models so llama-server.exe loads cleanly into VRAM."
                  />
                </span>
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
                        {model.fileName}{sizeText ? ` (${sizeText})` : ''}{model.hasMmprojMatch ? ' · vision projector' : ''}
                      </option>
                    );
                  })}
                </select>
              )}
              <div className="mt-1.5 break-all text-xs text-slate-200">{status?.modelPath ?? 'Checking…'}</div>
              {selectedModelSupportsVision && !selectedModelOption?.hasMmprojMatch && (
                <div role="status" className="mt-1 rounded border border-amber-700/50 bg-amber-950/20 p-2 text-[10px] text-amber-200">
                  No compatible vision projector filename match was detected for this model. Projector discovery scans the models folder and up to three nested folder levels; you can also select a detected projector manually under Launch Profile &amp; Vision.
                </div>
              )}
              <ModelLicenseNotice models={[
                ...(status?.modelPath ? [{ name: status.modelPath, role: 'Selected local GGUF model' }] : []),
                ...(launchMmprojPath ? [{ name: launchMmprojPath, role: 'Selected vision projector (mmproj)' }] : []),
              ]} compact />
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

          <div className="rounded-md border border-slate-800 bg-[#0D1016] p-3 text-[11px] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2 text-slate-400">
                <Radio
                  className={
                    'mt-0.5 h-4 w-4 shrink-0 ' +
                    (voiceStatus?.sidecarOnline
                      ? voiceStatus.ttsReady
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                      : 'text-slate-500')
                  }
                />
                <div>
                  <div className="text-slate-200 font-medium">
                    Local Voice Sidecar (CPU · 0 GB VRAM):{' '}
                    <span
                      className={
                        voiceStatus?.sidecarOnline
                          ? voiceStatus.ttsReady
                            ? 'text-emerald-300'
                            : 'text-amber-300'
                          : 'text-slate-400'
                      }
                    >
                      {voiceStatus?.sidecarOnline
                        ? voiceStatus.ttsReady
                          ? `Ready (${voiceSettings.voice}, ${effectiveVoiceLang}, ${voiceSettings.speed.toFixed(2)}x)`
                          : !voiceStatus.modelExists || !voiceStatus.voicesExists
                            ? 'Setup required — models/voice files missing'
                            : 'Setup required — install Python voice packages'
                        : voiceStatus
                          ? 'Offline (starts automatically with Start Jinky)'
                          : 'Checking…'}
                    </span>
                  </div>
                  <div className={'mt-0.5 text-[10px] ' + (voiceStatus?.lastError ? 'text-amber-300' : 'text-slate-500')}>
                    {voiceStatus
                      ? `Kokoro ONNX: ${voiceStatus.modelExists && voiceStatus.voicesExists ? 'models/voice detected' : 'models/voice files missing'} · Whisper STT: ${voiceStatus.whisperModel} (${voiceStatus.whisperComputeType} CPU)${voiceStatus.pythonBin ? ` · Python: ${voiceStatus.pythonBin}` : ''}`
                      : 'Checking models/voice/kokoro-v1.0.onnx and voices-v1.0.bin…'}
                    {voiceStatus?.lastError ? ` · ${voiceStatus.lastError}` : ''}
                  </div>
                  {voiceCardFeedback && (
                    <div
                      role="status"
                      className={
                        'mt-1 text-[10px] ' +
                        (voiceCardFeedback.tone === 'error'
                          ? 'text-red-300'
                          : voiceCardFeedback.tone === 'success'
                            ? 'text-emerald-300'
                            : 'text-amber-200')
                      }
                    >
                      {voiceCardFeedback.text}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {voiceStatus && !voiceStatus.ttsReady && voiceStatus.modelExists && voiceStatus.voicesExists && (
                  <button
                    type="button"
                    onClick={() => void installVoicePackages()}
                    disabled={voiceInstalling || voiceBusy}
                    className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/50 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-50 whitespace-nowrap"
                  >
                    {voiceInstalling ? 'Installing Packages…' : 'Install Voice Packages'}
                  </button>
                )}
                {voiceStatus?.sidecarOnline && voiceStatus.ttsReady && (
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceCardFeedback({ tone: 'info', text: `Synthesizing test sample (${voiceSettings.voice}, ${voiceSettings.speed.toFixed(2)}x)…` });
                      speechQueueRef.current?.cancelAll();
                      speechQueueRef.current?.enqueue('Hello, Jinky local voice is ready on CPU.', getActiveVoiceOverrides());
                    }}
                    disabled={voiceBusy || voiceInstalling}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Volume2 className="h-3 w-3" /> {voiceSpeaking ? 'Speaking…' : 'Test Voice'}
                  </button>
                )}
                {voiceSpeaking && (
                  <button
                    type="button"
                    onClick={cancelVoiceOutput}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-500/50 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200 hover:bg-red-500/20 whitespace-nowrap"
                  >
                    <Square className="h-3 w-3" /> Stop
                  </button>
                )}
                {!voiceStatus?.sidecarOnline ? (
                  <button
                    type="button"
                    onClick={() => void controlVoiceSidecar('start')}
                    disabled={voiceBusy || voiceInstalling || !voiceStatus?.scriptExists}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <Play className="h-3 w-3" /> {voiceBusy ? 'Starting…' : 'Start Voice Sidecar'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void controlVoiceSidecar('stop')}
                    disabled={voiceBusy || voiceInstalling}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-[11px] text-slate-200 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    <CircleStop className="h-3 w-3" /> {voiceBusy ? 'Stopping…' : 'Stop Voice Sidecar'}
                  </button>
                )}
              </div>
            </div>

            <ModelLicenseNotice models={[
              { name: 'models/voice/kokoro-v1.0.onnx', role: 'Kokoro TTS model weights' },
              { name: 'models/voice/voices-v1.0.bin', role: 'Kokoro voice pack' },
              { name: voiceStatus?.whisperModel || 'Faster-Whisper STT model (exact revision not reported)', role: 'Whisper speech recognition model' },
              { name: voiceSettings.voice, role: 'Selected Kokoro voice preset' },
            ]} compact />
            <div className="border-t border-slate-800/80 pt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
              <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                <span>Voice ({availableVoiceOptions.length})</span>
                <select
                  aria-label="Kokoro voice preset"
                  value={voiceSettings.voice}
                  onChange={(e) => {
                    const nextVoice = e.target.value;
                    setVoiceSettings((prev) => ({ ...prev, voice: nextVoice }));
                  }}
                  className="rounded border border-slate-700 bg-[#11151C] px-2 py-1.5 text-xs text-slate-100"
                >
                  {availableVoiceOptions.map((voiceId) => (
                    <option key={voiceId} value={voiceId}>
                      {formatKokoroVoiceLabel(voiceId)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                <span>Accent / Language</span>
                <select
                  aria-label="Kokoro speech language"
                  value={voiceSettings.lang}
                  onChange={(e) => {
                    const nextLang = e.target.value;
                    setVoiceSettings((prev) => ({ ...prev, lang: nextLang }));
                  }}
                  className="rounded border border-slate-700 bg-[#11151C] px-2 py-1.5 text-xs text-slate-100"
                >
                  <option value="auto">Auto ({inferKokoroLangFromVoice(voiceSettings.voice)})</option>
                  <option value="en-gb">English (UK · en-gb)</option>
                  <option value="en-us">English (US · en-us)</option>
                  <option value="es">Spanish (es)</option>
                  <option value="fr-fr">French (fr-fr)</option>
                  <option value="it">Italian (it)</option>
                  <option value="pt-br">Portuguese (pt-br)</option>
                  <option value="ja">Japanese (ja)</option>
                  <option value="hi">Hindi (hi)</option>
                  <option value="cmn">Mandarin (cmn)</option>
                </select>
              </label>

              <label className="text-[10px] text-slate-400 flex flex-col gap-1">
                <span className="flex items-center justify-between gap-2">
                  <span>Speed</span>
                  <span className="font-mono text-slate-200 tabular-nums">{voiceSettings.speed.toFixed(2)}x</span>
                </span>
                <input
                  type="range"
                  aria-label="Speech speed"
                  min={0.7}
                  max={1.5}
                  step={0.05}
                  value={voiceSettings.speed}
                  onChange={(e) => {
                    const nextSpeed = Number(e.target.value);
                    if (Number.isFinite(nextSpeed)) {
                      setVoiceSettings((prev) => ({ ...prev, speed: Math.round(nextSpeed * 20) / 20 }));
                    }
                  }}
                  className="h-7 w-full accent-emerald-400 cursor-pointer"
                />
              </label>

              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1 text-[10px] text-slate-400 flex flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <span>Volume</span>
                    <span className="font-mono text-slate-200 tabular-nums">{Math.round(voiceSettings.volume * 100)}%</span>
                  </span>
                  <input
                    type="range"
                    aria-label="Speech volume"
                    min={0}
                    max={1}
                    step={0.05}
                    value={voiceSettings.volume}
                    onChange={(e) => {
                      const nextVolume = Number(e.target.value);
                      if (Number.isFinite(nextVolume)) {
                        setVoiceSettings((prev) => ({ ...prev, volume: Math.round(nextVolume * 20) / 20 }));
                      }
                    }}
                    className="h-7 w-full accent-emerald-400 cursor-pointer"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setVoiceSettings(DEFAULT_VOICE_UI_SETTINGS)}
                  disabled={
                    voiceSettings.voice === DEFAULT_VOICE_UI_SETTINGS.voice &&
                    voiceSettings.lang === DEFAULT_VOICE_UI_SETTINGS.lang &&
                    voiceSettings.speed === DEFAULT_VOICE_UI_SETTINGS.speed &&
                    voiceSettings.volume === DEFAULT_VOICE_UI_SETTINGS.volume
                  }
                  title="Reset voice, accent, speed (1.05x), and volume (100%) to defaults"
                  className="mb-0.5 rounded border border-slate-700 bg-[#11151C] px-2 py-1.5 text-[10px] text-slate-300 hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-md border border-slate-800 bg-[#0D1016] p-3 text-[11px] text-slate-400">
            <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
            <span>
              Configured start profile: {status?.configuredGpuLayers ?? launchGpuLayers} GPU layers, {status?.configuredContextSize ?? launchCtxSize} context, {status?.configuredCpuThreads ?? launchCpuThreads} CPU threads{status?.flashAttnEnabled ? ', flash-attn=on' : ''}{status?.mmprojPath ? `, mmproj=${status.mmprojPath.split(/[\\/]/).pop()}` : ''}. These are launch settings, not measured performance. Starting loads {formatGigabytes(status?.modelSizeBytes) ? `the ${formatGigabytes(status?.modelSizeBytes)} model` : 'the selected model'} and uses system memory and GPU resources.
              {status?.selectedModelIsQwen3 ? ' Thinking-capable model active: thinking is toggled below in the prompt bar (automatically off in Voice Mode).' : ' Thinking toggle is available below in the prompt bar (templates without thinking ignore it safely).'}
            </span>
          </div>

          <details className="rounded-md border border-slate-800 bg-[#0D1016]">
            <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-slate-200 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5">
                <span>Launch Profile &amp; Vision (<code>--mmproj</code>)</span>
                <InfoTooltip
                  label="llama-server.exe Launch Flags"
                  description="Tune context length, GPU offload layers, flash attention and the vision projector for Qwen2.5-VL, Qwen3.5, Gemma 3 or Gemma 4. Compatible projectors are detected automatically; your choices are saved when you switch tabs."
                />
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                ctx {launchCtxSize} · ngl {launchGpuLayers} · {launchCpuThreads}T{launchFlashAttn ? ' · FA' : ''}{launchMmprojPath ? ' · mmproj' : ''}
              </span>
            </summary>
            <div className="border-t border-slate-800 p-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                <span>Context Size</span>
                <select
                  value={launchCtxSize}
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onChange={(e) => setLaunchCtxSize(Number(e.target.value) as 2048 | 4096 | 8192 | 16384)}
                  className="rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-xs text-slate-100 disabled:opacity-60"
                >
                  <option value={2048}>2048 tokens (VRAM safe)</option>
                  <option value={4096}>4096 tokens (Balanced)</option>
                  <option value={8192}>8192 tokens (Long ctx)</option>
                  <option value={16384}>16384 tokens (Coding / Apps)</option>
                </select>
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                <span>GPU Offload Layers ({launchGpuLayers})</span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={launchGpuLayers}
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onChange={(e) => setLaunchGpuLayers(Number(e.target.value))}
                  className="accent-red-500 mt-1"
                />
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                <span>CPU Threads ({launchCpuThreads})</span>
                <input
                  type="range"
                  min={2}
                  max={12}
                  value={launchCpuThreads}
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onChange={(e) => setLaunchCpuThreads(Number(e.target.value))}
                  className="accent-red-500 mt-1"
                />
              </label>
              <label className="text-[11px] text-slate-400 flex flex-col gap-1">
                <span>Vision Projector (<code>--mmproj</code>)</span>
                <select
                  value={launchMmprojPath}
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onChange={(e) => setLaunchMmprojPath(e.target.value)}
                  className="rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-xs text-slate-100 disabled:opacity-60"
                >
                  <option value="">None (Text / Code only)</option>
                  {(status?.availableMmprojModels ?? []).map((mm) => (
                    <option key={mm.path} value={mm.path}>
                      {mm.fileName}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-500">
                  {status?.availableMmprojModels?.length
                    ? `${status.availableMmprojModels.length} projector file(s) detected, including supported subfolders.`
                    : 'No mmproj GGUF files detected in the Jinky models folder or its first three subfolder levels.'}
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <label className="flex items-center gap-2 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={launchFlashAttn}
                    disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                    onChange={(e) => setLaunchFlashAttn(e.target.checked)}
                    className="accent-red-500"
                  />
                  <span>Flash Attention</span>
                </label>
                <button
                  type="button"
                  disabled={busyAction !== null || Boolean(status?.processRunning) || Boolean(status?.ready)}
                  onClick={() => {
                    const lower = (status?.modelName || '').toLowerCase();
                    const recLayers = /qwen\s*3\.5/i.test(lower)
                      ? 32
                      : /qwen\s*3[-_.\s]*8b|omni[-_.\s]*coder[-_.\s]*9b|gemma[-_.\s]*4/i.test(lower)
                        ? 36
                        : /gemma[-_.\s]*3[-_.\s]*12b/i.test(lower)
                          ? 26
                          : 28;
                    const recCtx = /1[24]b|27b|32b/i.test(lower) ? 4096 : 8192;
                    setLaunchCtxSize(recCtx);
                    setLaunchGpuLayers(recLayers);
                    setLaunchCpuThreads(6);
                    setLaunchFlashAttn(true);
                    setNotice(`Applied RTX 3070 Ti optimal launch profile (ctx=${recCtx}, ngl=${recLayers}, 6T, flash-attn=on).`);
                  }}
                  className="rounded border border-slate-700 bg-[#151A25] px-2 py-1 text-[10px] font-medium text-amber-200 hover:bg-slate-800 disabled:opacity-40"
                >
                  RTX 3070 Ti Optimal
                </button>
              </div>
            </div>
          </details>
            </>
          )}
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
                {latestPreviewableMessageId && (
                  <button
                    type="button"
                    onClick={() => {
                      const artifact = previewArtifactsById.get(latestPreviewableMessageId);
                      openPreviewForMessage(latestPreviewableMessageId, artifact?.kindLabel, artifact?.characterCount);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200 hover:bg-red-500/20"
                  >
                    <AppWindow className="h-3 w-3" /> Open Preview
                  </button>
                )}
                <button type="button" onClick={clearConversation} disabled={messages.length === 0 && !generating} className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-[11px] text-slate-300 hover:bg-slate-800 disabled:opacity-40">
                  <Trash2 className="h-3 w-3" /> Clear conversation
                </button>
              </div>
            </div>

            <div ref={chatScrollRef} onScroll={handleChatScroll} className="relative h-[clamp(480px,70vh,820px)] min-h-0 overflow-y-auto rounded-md border border-slate-800 bg-[#0D1016] p-3">
              {messages.length === 0 ? (
                <div className="flex h-full items-center justify-center text-center text-xs text-slate-500">Start Jinky, then send a prompt to begin a conversation.</div>
              ) : (
                <div className="space-y-3">
                  {messages.map((message, messageIndex) => {
                    const precedingMessage = messages[messageIndex - 1];
                    const creativeBrief = precedingMessage?.role === 'user' ? precedingMessage.content : '';
                    const showCreativePlanner = message.role === 'assistant' && message.state !== 'streaming' && (Boolean(message.creativeTask) || Boolean(message.autoProposeDag) || (/\b(image|illustration|picture|artwork|music|song|soundtrack|dubstep|audio|gif|animation)\b/i.test(creativeBrief) && /\b(create|make|generate|produce|compose|draw|design|animate|build)\b/i.test(creativeBrief)));
                    const parsed = message.role === 'assistant'
                      ? splitThinkTags(message.content, message.reasoning)
                      : { reasoning: '', content: message.content };
                    const generatedCodeBlocks = message.role === 'assistant' && message.state !== 'streaming'
                      ? Array.from(parsed.content.matchAll(/```([a-zA-Z0-9_+.-]*)[ \t]*\r?\n([\s\S]*?)```/g))
                          .map((match, index) => ({ language: match[1] || 'text', code: match[2].trim(), index }))
                          .filter(block => block.code.length > 0)
                      : [];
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
                              <Eye className="h-3 w-3" /> {previewMessageId === message.id ? 'Previewing' : 'Preview Display'}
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
                      {message.role === 'assistant' && message.state === 'streaming' && activeTurnLive?.messageId === message.id && (() => {
                        const nowMs = Math.max(activeTurnLive.startedAt, liveTimerTick);
                        const workedSec = ((nowMs - activeTurnLive.startedAt) / 1000).toFixed(1);
                        const thoughtSec = activeTurnLive.thinkStartedAt !== null
                          ? (((activeTurnLive.thinkEndedAt ?? nowMs) - activeTurnLive.thinkStartedAt) / 1000).toFixed(1)
                          : null;
                        const turnStepsCollapsed = Boolean(liveTurnIdsCollapsed[message.id]);
                        return (
                          <div className="mb-2 border-b border-slate-800/80 pb-2 text-[11px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2 text-slate-300 tabular-nums">
                                <Clock className="h-3 w-3 text-red-300" />
                                <span>Worked for {workedSec}s</span>
                                {thoughtSec !== null && (
                                  <>
                                    <span className="text-slate-600" aria-hidden="true">·</span>
                                    <span className="text-slate-400">Thought for {thoughtSec}s</span>
                                  </>
                                )}
                                <span className="text-slate-600" aria-hidden="true">·</span>
                                <span className="text-amber-300">{activeTurnLive.stepLabel}</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setLiveTurnIdsCollapsed((prev) => ({ ...prev, [message.id]: !turnStepsCollapsed }))}
                                aria-expanded={!turnStepsCollapsed}
                                className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-slate-200 whitespace-nowrap shrink-0"
                              >
                                {turnStepsCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                {turnStepsCollapsed ? 'Show turn summary' : 'Collapse live'}
                              </button>
                            </div>
                            {!turnStepsCollapsed && (activeTurnLive.filesRead.length > 0 || activeTurnLive.webSearch || activeTurnLive.slashCommand) && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-400">
                                <span>Role: {activeTurnLive.intent} / {activeTurnLive.profile}</span>
                                {activeTurnLive.filesRead.length > 0 && (
                                  <span>Read {activeTurnLive.filesRead.length} file{activeTurnLive.filesRead.length === 1 ? '' : 's'}</span>
                                )}
                                {activeTurnLive.webSearch && (
                                  <span className="text-emerald-300">Searched web ({activeTurnLive.webSearch.count} sources)</span>
                                )}
                                {activeTurnLive.slashCommand && (
                                  <span>Ran {activeTurnLive.slashCommand.command}</span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                      {message.role === 'assistant' && message.state !== 'streaming' && message.actionSummary && (() => {
                        const summary = message.actionSummary;
                        const isOpen = Boolean(expandedTurnHistoryIds[message.id]);
                        const workedSec = (summary.workedMs / 1000).toFixed(1);
                        const thoughtSec = typeof summary.thoughtMs === 'number' ? (summary.thoughtMs / 1000).toFixed(1) : null;
                        const toggleOpen = () => setExpandedTurnHistoryIds((prev) => ({ ...prev, [message.id]: !isOpen }));
                        const hasActions = Boolean(
                          (summary.filesRead && summary.filesRead.length > 0) ||
                          summary.webSearch ||
                          summary.slashCommand ||
                          summary.patchCheck ||
                          (summary.filesEdited && summary.filesEdited.length > 0) ||
                          (summary.validationRuns && summary.validationRuns.length > 0),
                        );
                        return (
                          <div className="mb-2 border-b border-slate-800/80 pb-2 text-[10px]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={toggleOpen}
                                aria-expanded={isOpen}
                                className="inline-flex flex-wrap items-center gap-1.5 text-left text-slate-300 hover:text-slate-100 tabular-nums"
                              >
                                {isOpen ? <ChevronDown className="h-3 w-3 text-slate-400" /> : <ChevronRight className="h-3 w-3 text-slate-400" />}
                                <span className="font-medium text-slate-200">{hasActions ? 'Action history' : 'Turn summary'}</span>
                                <span className="text-slate-600" aria-hidden="true">·</span>
                                <span className="text-slate-400">Worked for {workedSec}s</span>
                                {thoughtSec !== null && (
                                  <>
                                    <span className="text-slate-600" aria-hidden="true">·</span>
                                    <span className="text-slate-400">Thought for {thoughtSec}s</span>
                                  </>
                                )}
                              </button>
                              <div className="flex flex-wrap items-center gap-2.5 text-[10px]">
                                {summary.filesRead && summary.filesRead.length > 0 && (
                                  <button type="button" onClick={toggleOpen} className="inline-flex items-center gap-0.5 text-slate-400 hover:text-slate-200">
                                    Read {summary.filesRead.length} file{summary.filesRead.length === 1 ? '' : 's'} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.webSearch && (
                                  <button type="button" onClick={toggleOpen} className="inline-flex items-center gap-0.5 text-emerald-300 hover:text-emerald-200">
                                    Searched web ({summary.webSearch.count}) <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.slashCommand && (
                                  <button type="button" onClick={toggleOpen} className="inline-flex items-center gap-0.5 text-slate-300 hover:text-white">
                                    Ran {summary.slashCommand.command} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.patchCheck && (
                                  <button type="button" onClick={toggleOpen} className={'inline-flex items-center gap-0.5 ' + (summary.patchCheck.ok ? 'text-emerald-300 hover:text-emerald-200' : 'text-red-300 hover:text-red-200')}>
                                    {summary.patchCheck.ok ? 'Checked diff (clean)' : 'Checked diff (failed)'} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.filesEdited && summary.filesEdited.length > 0 && (
                                  <button type="button" onClick={toggleOpen} className="inline-flex items-center gap-0.5 text-emerald-300 hover:text-emerald-200">
                                    Edited {summary.filesEdited.length} file{summary.filesEdited.length === 1 ? '' : 's'} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                )}
                                {summary.validationRuns && summary.validationRuns.map((run, idx) => (
                                  <button key={idx} type="button" onClick={toggleOpen} className={'inline-flex items-center gap-0.5 ' + (run.ok ? 'text-emerald-300 hover:text-emerald-200' : 'text-red-300 hover:text-red-200')}>
                                    {run.script === 'build' ? (run.ok ? 'Built' : 'Build failed') : (run.ok ? 'Linted' : 'Lint failed')} <ChevronRight className="h-2.5 w-2.5" />
                                  </button>
                                ))}
                              </div>
                            </div>
                            {isOpen && (
                              <div className="mt-2 space-y-1.5 border-t border-slate-800/60 pt-2 text-[10px] text-slate-400">
                                <div>Mode: {summary.intent} · Role: {summary.profile}{summary.modelName ? ` · Model: ${summary.modelName}` : ''}</div>
                                {summary.filesRead && summary.filesRead.length > 0 && (
                                  <div>
                                    <span className="text-slate-300">Files read:</span>{' '}
                                    {summary.filesRead.map((f) => `${f.path} (${f.detail})`).join(', ')}
                                  </div>
                                )}
                                {summary.webSearch && (
                                  <div>
                                    <span className="text-slate-300">Web search:</span>{' '}
                                    {summary.webSearch.query ? `"${summary.webSearch.query}" · ` : ''}{summary.webSearch.count} source{summary.webSearch.count === 1 ? '' : 's'}
                                  </div>
                                )}
                                {summary.slashCommand && (
                                  <div>
                                    <span className="text-slate-300">Slash command:</span> {summary.slashCommand.command} · {summary.slashCommand.detail}
                                  </div>
                                )}
                                {summary.patchCheck && (
                                  <div className={summary.patchCheck.ok ? 'text-emerald-300' : 'text-red-300'}>
                                    Diff check: {summary.patchCheck.ok ? `passed for ${summary.patchCheck.files.join(', ')}` : `failed — ${summary.patchCheck.error ?? 'git apply --check rejected patch'}`}
                                  </div>
                                )}
                                {summary.filesEdited && summary.filesEdited.length > 0 && (
                                  <div className="text-emerald-300">
                                    Edited files: {summary.filesEdited.join(', ')}
                                  </div>
                                )}
                                {summary.validationRuns && summary.validationRuns.map((run, idx) => (
                                  <div key={idx} className={run.ok ? 'text-emerald-300' : 'text-red-300'}>
                                    Validation (npm run {run.script}): {run.ok ? 'passed' : 'failed'} · exit {String(run.exitCode)} · {(run.durationMs / 1000).toFixed(1)}s
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })()}
                      {parsed.reasoning && (
                        <details className="mb-2 rounded border border-slate-800 bg-[#0A0C10] px-2.5 py-1.5 text-[11px] text-slate-400">
                          <summary className="cursor-pointer text-[10px] text-slate-400 hover:text-slate-200">
                            Model thinking output ({parsed.reasoning.length.toLocaleString()} chars)
                          </summary>
                          <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-[11px] leading-relaxed text-slate-400">{parsed.reasoning}</pre>
                        </details>
                      )}
                      {message.role === 'assistant' && message.state !== 'streaming' && message.buildPlan && (
                        <div className="mb-2 rounded-md border border-sky-500/30 bg-sky-500/[0.06] px-3 py-2 text-[11px] text-sky-200">
                          <div className="font-semibold">Build plan</div>
                          <p className="mt-0.5 text-slate-300">Review the plan below. To make file changes, select complete workspace files and explicitly prepare a patch request.</p>
                        </div>
                      )}
                      {message.attachedPhotos && message.attachedPhotos.length > 0 && (
                        <div className="mb-2 flex flex-wrap gap-2">
                          {message.attachedPhotos.map((photo) => (
                            <div key={photo.id} className="flex items-center gap-2 rounded-md border border-slate-700/80 bg-[#0D1016] p-1.5">
                              {photo.dataUrl ? (
                                <img src={photo.dataUrl} alt={photo.name} className="h-12 w-12 rounded object-cover border border-slate-700/60" />
                              ) : (
                                <div className="flex h-12 w-12 items-center justify-center rounded border border-slate-700/60 bg-slate-900 text-[9px] text-slate-500">Photo</div>
                              )}
                              <div className="min-w-0">
                                <div className="max-w-[140px] truncate text-[10px] text-slate-200" title={photo.name}>{photo.name}</div>
                                <div className="text-[9px] font-medium uppercase tracking-wide text-sky-300">{JINKY_PHOTO_ROLE_SHORT_LABELS[photo.role]}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {parsed.content && <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-200">{parsed.content}</pre>}
                      {message.photoEdit && (
                        <JinkyPhotoEditCard
                          initialPrompt={message.photoEdit.prompt}
                          photos={message.photoEdit.photos}
                          initialStrength={message.photoEdit.strength}
                          onUseAsBase={useEditedPhotoAsBase}
                          onActivity={recordActivity}
                        />
                      )}
                      {generatedCodeBlocks.length > 0 && (
                        <section className="mt-3 rounded-md border border-slate-700 bg-[#090C11] p-2.5" aria-label="Generated source code">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <div className="text-[11px] font-semibold text-slate-200">Generated source code</div>
                            <span className="text-[10px] text-slate-500">{generatedCodeBlocks.length} code block{generatedCodeBlocks.length === 1 ? '' : 's'}</span>
                          </div>
                          <div className="space-y-2">
                            {generatedCodeBlocks.map(block => {
                              const isGd = isGdscriptLanguage(block.language);
                              const blockKey = `${message.id}:${block.index}`;
                              const runState = godotRunStates[blockKey];
                              const blockTitle = isGd ? inferGodotSketchTitle(block.code, creativeBrief) : '';
                              return (
                              <details key={block.index} className="overflow-hidden rounded border border-slate-800" open={generatedCodeBlocks.length === 1}>
                                <summary className="flex flex-wrap cursor-pointer items-center justify-between gap-2 bg-[#111720] px-2.5 py-1.5 text-[10px] text-slate-300">
                                  <span>{block.language.toUpperCase()} · {block.code.split('\n').length} lines</span>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {isGd && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={runState?.status === 'running'}
                                          onClick={(event) => {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            void runGodotQuickRunBlock(blockKey, block.code, blockTitle, true);
                                          }}
                                          className="inline-flex items-center gap-1 rounded border border-sky-500/60 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-100 hover:bg-sky-500/25 disabled:opacity-50"
                                        >
                                          <Play className="h-2.5 w-2.5" /> {runState?.status === 'running' ? 'Checking…' : 'Run in Godot'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={runState?.status === 'running' || Boolean(runState?.openingMode)}
                                          onClick={(event) => {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            void openGodotQuickRunBlock(blockKey, block.code, blockTitle, 'godot');
                                          }}
                                          className="inline-flex items-center gap-1 rounded border border-slate-600 bg-[#0B0F15] px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                                        >
                                          <ExternalLink className="h-2.5 w-2.5" /> {runState?.openingMode === 'godot' ? 'Opening…' : 'Open in Editor'}
                                        </button>
                                        <button
                                          type="button"
                                          disabled={runState?.status === 'running' || Boolean(runState?.openingMode)}
                                          onClick={(event) => {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            void openGodotQuickRunBlock(blockKey, block.code, blockTitle, 'play');
                                          }}
                                          className="inline-flex items-center gap-1 rounded border border-emerald-500/50 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-100 hover:bg-emerald-500/25 disabled:opacity-50"
                                        >
                                          <Play className="h-2.5 w-2.5" /> Play
                                        </button>
                                        <button
                                          type="button"
                                          disabled={runState?.status === 'running' || Boolean(runState?.openingMode)}
                                          onClick={(event) => {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            void openGodotQuickRunBlock(blockKey, block.code, blockTitle, 'vscode');
                                          }}
                                          className="inline-flex items-center gap-1 rounded border border-slate-600 bg-[#0B0F15] px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                                        >
                                          <ExternalLink className="h-2.5 w-2.5" /> VS Code
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(event) => {
                                        event.preventDefault();
                                        event.stopPropagation();
                                        void navigator.clipboard?.writeText(block.code).catch(() => undefined);
                                        setNotice(`Copied ${block.language.toUpperCase()} code block.`);
                                      }}
                                      className="rounded border border-slate-700 bg-[#0B0F15] px-1.5 py-0.5 text-[10px] text-slate-200 hover:bg-slate-800"
                                    >
                                      Copy
                                    </button>
                                  </div>
                                </summary>
                                {isGd && runState && (
                                  <div className={
                                    'border-b px-2.5 py-1.5 text-[10px] ' +
                                    (runState.status === 'error'
                                      ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                                      : runState.status === 'ok'
                                        ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                                        : runState.status === 'unavailable'
                                          ? 'border-amber-500/35 bg-amber-500/10 text-amber-200'
                                          : 'border-sky-500/35 bg-sky-500/10 text-sky-200')
                                  }>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span>{runState.summary}</span>
                                      {runState.status === 'error' && (
                                        <button
                                          type="button"
                                          disabled={generating || !status?.ready || pendingPatch !== null}
                                          onClick={() => {
                                            const exactErr = (runState.errorOutput || runState.summary || 'Godot --check-only failed.').slice(0, 1800);
                                            recordActivity('Requested Godot script fix from Jinky', exactErr.split('\n')[0] || 'Godot error');
                                            void runInferenceTurn({
                                              promptText: [
                                                'Fix the Godot 4.8 GDScript error reported by `godot --headless --check-only --script res://main.gd`:',
                                                '```\n' + exactErr + '\n```',
                                                'Here is the current `main.gd`:',
                                                '```gdscript\n' + block.code + '\n```',
                                                'Return the complete, corrected `main.gd` inside a single ```gdscript code block.',
                                              ].join('\n\n'),
                                              clearInput: false,
                                              intentOverride: 'build',
                                              forceThinkingOff: true,
                                              responseLengthOverride: 'detailed',
                                            });
                                          }}
                                          className="rounded border border-rose-400/60 bg-rose-500/20 px-2 py-0.5 text-[10px] font-medium text-rose-100 hover:bg-rose-500/30 disabled:opacity-40"
                                        >
                                          Ask Jinky to fix
                                        </button>
                                      )}
                                    </div>
                                    {runState.projectDir && (
                                      <p className="mt-0.5 break-all text-[9px] text-slate-400">
                                        Project: <code>{runState.projectDir}</code>{runState.rootNodeType ? ` · Root: ${runState.rootNodeType}` : ''}
                                      </p>
                                    )}
                                    {runState.errorOutput && (
                                      <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-black/50 p-1.5 font-mono text-[9px] text-rose-200">{runState.errorOutput}</pre>
                                    )}
                                  </div>
                                )}
                                <pre className="max-h-[520px] overflow-auto whitespace-pre p-3 font-mono text-[11px] leading-relaxed text-slate-200"><code>{block.code}</code></pre>
                              </details>
                              );
                            })}
                          </div>
                          <p className="mt-2 text-[10px] text-slate-500">Source is displayed verbatim. Single-file HTML runs in Live App Preview; GDScript blocks auto-build and check in Godot 4.8 when Auto-run Godot is enabled; JSX/TSX requires a project build.</p>
                        </section>
                      )}
                      {message.role === 'assistant' && message.state !== 'streaming' && (message.truncated || (message.state === 'stopped' && parsed.content.length > 0) || (message.state === 'interrupted' && parsed.content.length > 0)) && (
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-500/35 bg-amber-500/[0.08] px-3 py-2 text-[11px] text-amber-200">
                          <span>
                            {message.truncated
                              ? 'Reply hit the token/context limit before finishing.'
                              : 'Generation stopped before finishing.'}
                          </span>
                          <button
                            type="button"
                            disabled={generating || !status?.ready}
                            onClick={() => void runInferenceTurn({
                              promptText: 'Continue exactly from where your previous response stopped. Do not repeat anything already written, and close any open code fences cleanly.',
                              clearInput: false,
                              responseLengthOverride: 'detailed',
                              forceThinkingOff: true,
                              continueMessageId: message.id,
                            })}
                            className="rounded border border-amber-400/50 bg-amber-500/20 px-2.5 py-1 text-[10px] font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-40"
                          >
                            Continue generating
                          </button>
                        </div>
                      )}
                      {showCreativePlanner && <JinkyCreativeRoutePlanner initialBrief={creativeBrief} projectId={activeProject?.id} autoPrepareTask={message.creativeTask ?? null} autoProposeDag={Boolean(message.autoProposeDag)} />}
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

              {showShortcodesPanel && (
                <JinkyProfileShortcodesPanel
                  shortcodes={profileShortcodes}
                  activeProjectId={activeProject?.id ?? null}
                  activeProjectName={activeProject?.name ?? null}
                  onChange={setProfileShortcodes}
                  onInsertToken={(token) => {
                    setPrompt((current) => (current && !/\s$/.test(current) ? `${current} ${token} ` : `${current}${token} `));
                  }}
                  onActivity={recordActivity}
                />
              )}

              {showRagPanel && (
                <JinkyLocalRagPanel
                  documents={ragDocuments}
                  enabled={ragEnabled}
                  topK={ragTopK}
                  charBudget={ragCharBudget}
                  activeProjectId={activeProject?.id ?? null}
                  activeProjectName={activeProject?.name ?? null}
                  onEnabledChange={setRagEnabled}
                  onTopKChange={setRagTopK}
                  onCharBudgetChange={setRagCharBudget}
                  onChange={setRagDocuments}
                  onActivity={recordActivity}
                />
              )}

              {showMcpPanel && (
                <div className="space-y-2.5">
                  <JinkyUnrealMcpPanel onActivity={recordActivity} onMcpRegistered={() => setMcpRefreshTick((n) => n + 1)} />
                  <JinkyMcpAdapterPanel onActivity={recordActivity} refreshTrigger={mcpRefreshTick} />
                </div>
              )}

              {showRepairPanel && (
                <JinkyRepairLoopPanel onActivity={recordActivity} />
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

              <div
                onDragEnter={(event) => {
                  if (Array.from(event.dataTransfer?.types ?? []).includes('Files')) {
                    event.preventDefault();
                    setComposerDragActive(true);
                  }
                }}
                onDragOver={(event) => {
                  if (Array.from(event.dataTransfer?.types ?? []).includes('Files')) {
                    event.preventDefault();
                    setComposerDragActive(true);
                  }
                }}
                onDragLeave={(event) => {
                  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                    setComposerDragActive(false);
                  }
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  setComposerDragActive(false);
                  if (event.dataTransfer?.files?.length) {
                    void addPhotoFiles(event.dataTransfer.files);
                  }
                }}
                className={
                  'relative rounded-xl border bg-[#0D1016] transition-colors ' +
                  (composerDragActive
                    ? 'border-sky-400 bg-sky-950/20 ring-1 ring-sky-400/50'
                    : 'border-slate-800 focus-within:border-red-500')
                }
              >
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    if (event.target.files?.length) {
                      void addPhotoFiles(event.target.files);
                    }
                    event.target.value = '';
                  }}
                />
                {composerDragActive && (
                  <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-sky-950/75 text-xs font-medium text-sky-100">
                    Drop photos to attach (PNG, JPEG, WebP · up to {MAX_JINKY_ATTACHED_PHOTOS})
                  </div>
                )}
                {attachedPhotos.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 px-3 pt-2.5 pb-2">
                    {attachedPhotos.map((photo) => (
                      <div key={photo.id} className="group relative flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#141923] p-1 pr-2">
                        <img
                          src={photo.dataUrl}
                          alt={photo.name}
                          className="h-12 w-12 rounded-md object-cover border border-slate-700/60"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="max-w-[110px] truncate text-[10px] text-slate-200" title={photo.name}>
                            {photo.name}
                          </div>
                          <select
                            value={photo.role}
                            aria-label={`Photo role for ${photo.name}`}
                            onChange={(event) => updateAttachedPhotoRole(photo.id, event.target.value as JinkyPhotoRole)}
                            className="rounded border border-slate-700 bg-[#0B0F15] px-1 py-0.5 text-[9px] text-sky-200 focus:border-sky-500 focus:outline-none"
                          >
                            <option value="base">Base</option>
                            <option value="face-ref">Face</option>
                            <option value="style-ref">Ref</option>
                            <option value="structure">Edges</option>
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeAttachedPhoto(photo.id)}
                          title={`Remove ${photo.name}`}
                          aria-label={`Remove ${photo.name}`}
                          className="ml-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-slate-700 bg-[#0B0F15] text-slate-400 hover:border-red-500/70 hover:text-red-300"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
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
                  onPaste={(event) => {
                    const files = Array.from(event.clipboardData?.files ?? []).filter((file) => file.type.startsWith('image/'));
                    if (files.length > 0) {
                      event.preventDefault();
                      void addPhotoFiles(files);
                    }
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
                    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && canSendCurrentPrompt) {
                      event.preventDefault();
                      void sendPrompt(event);
                    }
                  }}
                  maxLength={20000}
                  rows={3}
                  placeholder={attachedPhotos.length > 0
                    ? 'Describe how to edit your photo (e.g. "make her face look like the second photo", "warmer lighting")… (Ctrl+Enter to send)'
                    : 'Ask Jinky anything, drop or paste photos to edit, or type / for commands… (Ctrl+Enter to send)'}
                  className="w-full resize-y bg-transparent px-3 pt-3 pb-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/60 px-2.5 py-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={generating || attachedPhotos.length >= MAX_JINKY_ATTACHED_PHOTOS}
                      onClick={() => photoInputRef.current?.click()}
                      title="Attach photos (PNG, JPEG, WebP · up to 4) to edit, swap faces, or match references"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-[#141923] px-2.5 py-1 text-[11px] text-slate-200 hover:border-sky-500/60 hover:text-sky-200 disabled:opacity-40"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>{attachedPhotos.length > 0 ? `Add photo (${attachedPhotos.length}/${MAX_JINKY_ATTACHED_PHOTOS})` : 'Attach photos'}</span>
                    </button>
                    {attachedPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setAttachedPhotos([])}
                        className="text-[10px] text-slate-500 hover:text-slate-300"
                      >
                        Clear
                      </button>
                    )}
                    <InfoTooltip
                      label="In-Prompt Photo Upload & Roles"
                      description="Attach, drag-and-drop, or paste up to 4 PNG/JPEG/WebP photos directly inside the prompt. Mark the photo to change as Base, a face to match as Face (ComfyUI ReActorFaceSwap), a look/part reference as Ref (IP-Adapter), or pose/edges as Edges (PyraCanny). You can also ask vision questions when a --mmproj vision model is loaded."
                    />
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {voiceSpeaking && !generating && (
                      <button type="button" onClick={cancelVoiceOutput} className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/50 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-200 whitespace-nowrap shrink-0"><VolumeX className="h-3.5 w-3.5" /> Stop audio</button>
                    )}
                    {generating ? (
                      <button type="button" onClick={stopGeneration} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-[11px] text-slate-200 whitespace-nowrap shrink-0"><Square className="h-3 w-3" /> Stop</button>
                    ) : (
                      <button type="submit" disabled={!canSendCurrentPrompt} className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-red-500 disabled:opacity-45 whitespace-nowrap shrink-0"><Send className="h-3.5 w-3.5" /> {willRoutePhotoEdit ? 'Prepare edit' : 'Send prompt'}</button>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="jinky-job-mode" className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <span>Job / Tool</span>
                  <InfoTooltip label="Jinky Job Selection" description="Choose the deliverable you want. Auto Orchestrate decides whether it is a single operation or a multi-studio job. Specialist modes keep unrelated tools out of the task. Some builder routes are still limited; Jinky must disclose that rather than pretend a route ran." />
                </label>
                <select id="jinky-job-mode" value={jobMode} onChange={(event) => setJobMode(event.target.value as JinkyJobMode)} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  <option value="auto-orchestrate">Auto Orchestrate (single or multi-job)</option>
                  <option value="general-chat">General Chat</option>
                  <option value="image-generation">Image Generation</option>
                  <option value="image-editing">Image Inpaint / Masked Edit</option>
                  <option value="audio-generation">Audio / Voice (AudioDeck)</option>
                  <option value="music-generation">Music Generation (MusicGen Small)</option>
                  <option value="gif-animation">GIF / Animation</option>
                  <option value="3d-assets">3D Assets (Blender presets)</option>
                  <option value="website-builder">Website Builder (limited)</option>
                  <option value="game-builder">Game Builder (starter scope)</option>
                  <option value="project-builder">Code / Project Builder</option>
                  <option value="research">Research</option>
                </select>
                {(() => {
                  if (!routeCatalogue) return <span className="text-[10px] text-slate-500">{routeCatalogueError || 'Checking connected task routes…'}</span>;
                  const requiredRoute: Partial<Record<JinkyJobMode, [string, string]>> = {
                    'image-generation': ['image-studio', 'generate'],
                    'image-editing': ['image-studio', 'inpaint'],
                    'audio-generation': ['audio-deck', 'generate-script-row'],
                    'music-generation': ['music-studio', 'generate-local'],
                    'gif-animation': ['gif-story', 'animation'],
                    '3d-assets': ['blender', 'create-primitive-preset'],
                    'website-builder': ['website-builder', 'web-app'],
                    'game-builder': ['game-builder', 'game'],
                  };
                  if (jobMode === 'general-chat') return <span className="text-[10px] text-slate-400">No creative tools will be started.</span>;
                  if (jobMode === 'project-builder') return <span className="text-[10px] text-slate-400">Uses the separate reviewed project patch workflow.</span>;
                  if (jobMode === 'research') return <span className="text-[10px] text-slate-400">Uses the chat research route, not the creative task dispatcher.</span>;
                  if (jobMode === 'auto-orchestrate') return <span className="text-[10px] text-slate-400">{routeCatalogue.registeredExecutorCount} exact task operations registered · multi-stage dispatch still being integrated.</span>;
                  const target = requiredRoute[jobMode];
                  if (!target) return null;
                  const capability = routeCatalogue.capabilities.find(item => item.id === target[0]);
                  const operation = capability?.operations.find(item => item.id === target[1]);
                  const healthLabel = capability?.health === 'available'
                    ? 'Engine health: available.'
                    : capability?.health === 'unavailable'
                      ? 'Engine health: unavailable.'
                      : 'Engine health: not probed.';
                  return (
                    <span className={`text-[10px] ${operation?.executorRegistered && capability?.health === 'available' ? 'text-emerald-300' : 'text-amber-300'}`}>
                      {operation?.executorRegistered ? 'Task executor connected.' : 'No connected task executor for this operation yet; do not expect automatic execution.'} {healthLabel}
                    </span>
                  );
                })()}
                <label htmlFor="jinky-intent" className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <span>Task mode</span>
                  <InfoTooltip
                    label="Task Mode Routing"
                    description="Auto route picks the lightest prompt policy automatically. Choose Research for live Tavily search or Build when planning/patching workspace files."
                  />
                </label>
                <select id="jinky-intent" value={intentSetting} onChange={(event) => setIntentSetting(event.target.value as IntentSetting)} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  <option value="auto">Auto route</option>
                  <option value="question">Question</option>
                  <option value="explanation">Explanation</option>
                  <option value="research">Research</option>
                  <option value="plan">Plan only</option>
                  <option value="build">Build / edit plan</option>
                </select>
                <label htmlFor="jinky-profile" className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <span>Role</span>
                  <InfoTooltip
                    label="Specialist Role Profile"
                    description="Focuses single-model instructions—e.g. Verifier/reviewer traces code strictly without fake bugs; Implementer targets clean git unified diffs."
                  />
                </label>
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
                <label htmlFor="jinky-reply-length" className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <span>Reply</span>
                  <InfoTooltip
                    label="Reply Length Cap"
                    description="Concise caps casual chat replies around 450 tokens. Code, app, website, and game requests automatically get a generous token budget so output is not cut off mid-file."
                  />
                </label>
                <select id="jinky-reply-length" value={responseLength} onChange={(event) => setResponseLength(event.target.value as JinkyResponseLength)} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  <option value="auto">Auto length</option>
                  <option value="concise">Concise (chat ~450 tok)</option>
                  <option value="detailed">Detailed</option>
                </select>
                <label htmlFor="jinky-response-style" className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                  <span>Style</span>
                  <InfoTooltip
                    label="Response Style (Tone Only)"
                    description="Safe Direct leads immediately with plain, concise answers and clear trade-offs without filler. Step-by-step formats replies as numbered steps. Tone and structure only — never bypasses safety rules, tool allowlists, or approvals."
                  />
                </label>
                <select id="jinky-response-style" value={responseStyle} onChange={(event) => setResponseStyle(sanitizeJinkyResponseStyle(event.target.value))} disabled={generating} className="rounded-md border border-slate-800 bg-[#0D1016] px-2 py-1.5 text-[10px] text-slate-300">
                  {JINKY_RESPONSE_STYLES.map((style) => (
                    <option key={style} value={style}>{JINKY_RESPONSE_STYLE_LABELS[style]}</option>
                  ))}
                </select>
                {responseStyle === 'direct' && (
                  <span className="text-[10px] text-sky-300">Tone only · safety &amp; approvals unchanged.</span>
                )}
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
                {(() => {
                  const activeModelLabel = status?.loadedModelName ?? status?.modelName ?? '';
                  const coderModel = status?.availableModels?.find((model) => /coder/i.test(model.fileName));
                  const codingFlowActive = patchRequestArmed || resolveIntent(intentSetting, prompt).intent === 'build';
                  if (!coderModel || !activeModelLabel || /coder/i.test(activeModelLabel) || !codingFlowActive) return null;
                  return (
                    <span className="text-[10px] text-amber-300/90">
                      Tip: Non-coder model active; for unified diff patches consider switching to {coderModel.fileName}.
                    </span>
                  );
                })()}
              </div>
              {(() => {
                const activeCtx = status?.contextTelemetry?.runtimeContextSize ?? status?.configuredContextSize ?? 4096;
                const charBudget = Math.round(activeCtx * 2.8);
                const cap = historyLimit === 'all' ? 23 : Number(historyLimit);
                const historyChars = includeHistory
                  ? messages
                    .filter((m) => m.content.trim())
                    .slice(-cap)
                    .reduce((total, m) => total + stripVerboseHistoryForPayload(m.content).length, 0)
                  : 0;
                const attachedChars = attachWorkspaceFiles
                  ? workspaceFiles.reduce((total, file) => total + file.content.length, 0)
                  : 0;
                const payloadChars = prompt.trim().length + historyChars + attachedChars;
                if (payloadChars < charBudget) return null;
                return (
                  <div className="rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-[10px] text-amber-200">
                    Large request payload ({payloadChars.toLocaleString()} chars for {activeCtx.toLocaleString()}-token context). Consider lowering history, unchecking chat history, or slicing file line ranges.
                  </div>
                );
              })()}
              {prompt.includes('::') && (() => {
                const preview = expandProfileShortcodes(prompt, profileShortcodes, activeProject?.id ?? null);
                if (preview.matches.length === 0 && preview.unknownSlugs.length === 0) return null;
                return (
                  <div className="rounded border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[10px] text-sky-100">
                    {preview.matches.length > 0 && (
                      <span>
                        Will expand on send: {preview.matches.map((m) => `${m.token} (${m.scope}${m.shadowedGlobal ? ', overrides global' : ''})`).join(', ')}
                        {preview.truncated ? ' · output capped at 32,000 chars' : ''}
                        {' — text only, never overrides safety or approvals.'}
                      </span>
                    )}
                    {preview.matches.length > 0 && preview.unknownSlugs.length > 0 && ' '}
                    {preview.unknownSlugs.length > 0 && (
                      <span className="text-slate-300">
                        Unmatched (left as-is): {preview.unknownSlugs.map((s) => `::${s}`).join(', ')}
                      </span>
                    )}
                  </div>
                );
              })()}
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
                  <button
                    type="button"
                    onClick={() => setShowShortcodesPanel((current) => !current)}
                    aria-expanded={showShortcodesPanel}
                    className={'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 transition-colors ' + (showShortcodesPanel ? 'border-sky-500/50 bg-sky-500/10 text-sky-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
                    title="Manage reusable ::shortcode text snippets (global or project-scoped)"
                  >
                    <span>:: Shortcodes{profileShortcodes.length > 0 ? ` (${profileShortcodes.length})` : ''}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRagPanel((current) => !current)}
                    aria-expanded={showRagPanel}
                    className={'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 transition-colors ' + (showRagPanel || ragEnabled ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
                    title="Manage offline local knowledge documents for cited BM25-lite retrieval"
                  >
                    <span>Knowledge{ragDocuments.length > 0 ? ` (${ragDocuments.length}${ragEnabled ? ' on' : ''})` : ''}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMcpPanel((current) => !current)}
                    aria-expanded={showMcpPanel}
                    className={'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 transition-colors ' + (showMcpPanel ? 'border-sky-500/50 bg-sky-500/10 text-sky-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
                    title="Manage loopback-only local MCP servers and per-tool allowlists"
                  >
                    <span>MCP</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRepairPanel((current) => !current)}
                    aria-expanded={showRepairPanel}
                    className={'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] whitespace-nowrap shrink-0 transition-colors ' + (showRepairPanel ? 'border-amber-500/50 bg-amber-500/10 text-amber-200' : 'border-slate-700 text-slate-300 hover:bg-slate-800')}
                    title="Run allowlisted TypeScript/build checks with bounded retries and rollback"
                  >
                    <span>Repair</span>
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input type="checkbox" checked={includeHistory} onChange={(event) => setIncludeHistory(event.target.checked)} disabled={generating} />
                    Include chat history ({messages.filter((m) => m.content.trim()).length})
                  </label>
                  {includeHistory && (
                    <select
                      aria-label="History turn window"
                      value={historyLimit}
                      onChange={(event) => setHistoryLimit(event.target.value as HistoryLimit)}
                      disabled={generating}
                      className="rounded border border-slate-800 bg-[#0D1016] px-1.5 py-0.5 text-[10px] text-slate-300"
                    >
                      <option value="4">Last 4</option>
                      <option value="6">Last 6</option>
                      <option value="12">Last 12</option>
                      <option value="all">All (24 max)</option>
                    </select>
                  )}
                  {status?.tavilyConfigured && (
                    <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                      <input
                        type="checkbox"
                        checked={useWebSearch || resolveIntent(intentSetting, prompt).intent === 'research'}
                        disabled={generating || resolveIntent(intentSetting, prompt).intent === 'research'}
                        onChange={(event) => setUseWebSearch(event.target.checked)}
                      />
                      <Globe className="h-3 w-3 text-emerald-300" />
                      <span>Web search (Tavily)</span>
                      <InfoTooltip
                        label="Live Tavily Web Search"
                        description="Fetches live web search snippets via server-side TAVILY_API_KEY in .env and cites sources in Jinky's response."
                      />
                    </label>
                  )}
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={enableThinking && !voiceMode}
                      disabled={generating || voiceMode}
                      onChange={(event) => setEnableThinking(event.target.checked)}
                    />
                    <span>Model thinking (&lt;think&gt;)</span>
                    <InfoTooltip
                      label="Reasoning / Thinking Toggle (All Models)"
                      description="Available on every GGUF (native on Qwen3/3.5, OmniCoder, Gemma 4, QwQ, and DeepSeek-R1; ignored safely by non-thinking templates). Leave unchecked — and automatically off in Voice Mode — for fast direct answers and clean diffs."
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={autoPreview}
                      onChange={(event) => setAutoPreview(event.target.checked)}
                    />
                    <span>Auto-preview HTML</span>
                    <InfoTooltip
                      label="Auto-open Live App Preview"
                      description="Automatically opens single-file HTML, HTML+CSS/JS, or SVG output in the sandboxed Live App Preview panel as soon as Jinky finishes responding."
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-400">
                    <input
                      type="checkbox"
                      checked={autoRunGodot}
                      onChange={(event) => setAutoRunGodot(event.target.checked)}
                    />
                    <span>Auto-run Godot</span>
                    <InfoTooltip
                      label="Auto-build & check GDScript in Godot 4.8"
                      description="Whenever Jinky finishes a ```gdscript reply, PanelForge creates a Godot 4.8 project (project.godot with WASD/Arrow Input Maps, Main.tscn matching the script's extends node type, and main.gd), runs Godot --check-only with --log-file, and launches the game window if it passes."
                    />
                  </label>
                </div>
              </div>
            </form>

            {pendingPatch && <section className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/[0.04] p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-amber-200">Review proposed patch · {pendingPatch.files.length} file{pendingPatch.files.length === 1 ? '' : 's'}</h3>
                  <p className="mt-1 break-all text-[10px] text-slate-400">{pendingPatch.files.map((file) => file.path).join(', ')}. This exact diff has not been written; Jinkymark Studio checked it against the unchanged source files.</p>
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
                {pendingPatch.state === 'error' && (
                  <button
                    type="button"
                    onClick={() => void retryDiffFormatting()}
                    disabled={generating || !status?.ready}
                    className="rounded-md border border-amber-500/50 bg-amber-500/10 px-2.5 py-1.5 text-[10px] font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-40"
                  >
                    Ask Jinky to fix diff formatting
                  </button>
                )}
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

            {metrics && (() => {
              const ctxCeiling = metrics.contextSize ?? status?.contextTelemetry?.runtimeContextSize ?? status?.configuredContextSize ?? null;
              const usedTotal = metrics.totalTokens ?? (metrics.promptTokens !== null ? metrics.promptTokens + (metrics.completionTokens ?? 0) : null);
              const ctxSummary = formatContextUsageDisplay(usedTotal, ctxCeiling);
              const metricCards: Array<{ label: string; value: string; badgeTone?: 'warn' | 'critical'; badgeText?: string }> = [
                { label: 'Prompt tokens', value: metrics.promptTokens === null ? 'Not reported' : metrics.promptTokens.toLocaleString() },
                { label: 'Output tokens', value: metrics.completionTokens === null ? 'Not reported' : metrics.completionTokens.toLocaleString() },
                { label: 'Output speed', value: metrics.tokensPerSecond === null ? 'Not reported' : metrics.tokensPerSecond.toFixed(2) + ' tokens/s' },
                { label: 'Time to first token', value: metrics.timeToFirstTokenMs === null ? 'Unavailable' : (metrics.timeToFirstTokenMs / 1000).toFixed(2) + ' s' },
                { label: 'Total request time', value: (metrics.totalTimeMs / 1000).toFixed(2) + ' s' },
                { label: 'API charge', value: '$0 · local inference' },
                {
                  label: 'Context used',
                  value: ctxSummary.text,
                  badgeTone: ctxSummary.tone === 'normal' ? undefined : ctxSummary.tone,
                  badgeText: ctxSummary.tone === 'critical' ? 'High pressure' : ctxSummary.tone === 'warn' ? 'Near limit' : undefined,
                },
              ];
              return (
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {metricCards.map((card) => (
                    <div key={card.label} className="rounded-md border border-slate-800 bg-[#0D1016] p-2">
                      <div className="flex items-center justify-between gap-1 text-[9px] uppercase tracking-wide text-slate-500">
                        <span>{card.label}</span>
                        {card.badgeTone && card.badgeText && (
                          <span className={'rounded px-1 py-0.5 text-[8px] font-semibold uppercase ' + (card.badgeTone === 'critical' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300')}>
                            {card.badgeText}
                          </span>
                        )}
                      </div>
                      <div className={'mt-1 text-xs tabular-nums ' + (card.badgeTone === 'critical' ? 'text-red-200' : card.badgeTone === 'warn' ? 'text-amber-200' : 'text-slate-200')}>
                        {card.value}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>

          <aside className="space-y-4">
            {showVoiceAvatar && (
              <section className="rounded-xl border border-cyan-500/25 bg-[#0A101B] p-3 space-y-2" aria-label="Jinky wireframe voice avatar">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <Bot className="h-3.5 w-3.5 shrink-0 text-cyan-300" aria-hidden="true" />
                    <h2 className="text-xs font-semibold text-slate-100 whitespace-nowrap">Voice Avatar</h2>
                    <InfoTooltip
                      label="Reactive 2D Wireframe Avatar"
                      description="Animates locally on a 2D canvas using speech-band audio from Jinky's Kokoro TTS playback (or optional mic input). Shows a holographic scan wave while Jinky is thinking, supports custom portrait upload in Settings, and can undock to a floating corner HUD."
                    />
                  </div>
                  <span className={'text-[10px] font-medium whitespace-nowrap ' + (voiceSpeaking ? 'text-emerald-300' : generating ? 'text-cyan-300' : 'text-slate-400')}>
                    {voiceSpeaking ? 'Speaking' : generating ? 'Thinking' : voiceMode ? 'Ready' : 'Standby'}
                  </span>
                </div>
                <div className="h-60 w-full">
                  <WireframeVoiceAvatar
                    autoTapSpeechAudio={true}
                    isThinking={generating && !voiceSpeaking}
                    defaultMode="docked"
                    className="h-full w-full"
                  />
                </div>
              </section>
            )}
            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Activity className="h-4 w-4 shrink-0 text-red-300" />
                  <h2 className="text-sm font-semibold text-slate-100 whitespace-nowrap">Live Action Feed</h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {activity.length > 0 && !generating && (
                    <button
                      type="button"
                      onClick={() => { setActivity([]); setBuildChecklist(null); }}
                      className="text-[10px] text-slate-400 hover:text-slate-200 whitespace-nowrap"
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActivityCollapsed((current) => !current)}
                    aria-expanded={!activityCollapsed}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
                  >
                    {activityCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    {activityCollapsed ? 'Expand' : 'Collapse'}
                  </button>
                </div>
              </div>

              {(() => {
                if (activeTurnLive) {
                  const nowMs = Math.max(activeTurnLive.startedAt, liveTimerTick);
                  const workedSec = ((nowMs - activeTurnLive.startedAt) / 1000).toFixed(1);
                  const thoughtSec = activeTurnLive.thinkStartedAt !== null
                    ? (((activeTurnLive.thinkEndedAt ?? nowMs) - activeTurnLive.thinkStartedAt) / 1000).toFixed(1)
                    : null;
                  return (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px] text-amber-300 tabular-nums">
                      <span>Worked for {workedSec}s</span>
                      {thoughtSec !== null && (
                        <>
                          <span className="text-slate-600" aria-hidden="true">·</span>
                          <span className="text-slate-400">Thought for {thoughtSec}s</span>
                        </>
                      )}
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="truncate">{activeTurnLive.stepLabel}</span>
                    </div>
                  );
                }
                const lastEntry = activity[activity.length - 1];
                return (
                  <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-500">
                    <span className="truncate">{lastEntry ? lastEntry.title : 'Real session & turn events auto-scroll here.'}</span>
                    <label className="inline-flex items-center gap-1 text-[9px] text-slate-400 whitespace-nowrap shrink-0">
                      <input
                        type="checkbox"
                        checked={autoCollapseActivity}
                        onChange={(event) => setAutoCollapseActivity(event.target.checked)}
                      />
                      Auto-collapse
                    </label>
                  </div>
                );
              })()}

              {!activityCollapsed && (
                <>
                  {buildChecklist && buildChecklist.length > 0 && (
                    <div className="mt-3 rounded-md border border-slate-800 bg-[#0D1016] p-2">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setBuildChecklistCollapsed((c) => !c)}
                          aria-expanded={!buildChecklistCollapsed}
                          className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-200 hover:text-white"
                        >
                          {buildChecklistCollapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          Build step checklist
                        </button>
                        <button type="button" onClick={() => setBuildChecklist(null)} className="text-[9px] text-slate-500 hover:text-slate-300">Dismiss</button>
                      </div>
                      {!buildChecklistCollapsed && (
                        <ul className="mt-1.5 space-y-1">
                          {buildChecklist.map((step) => (
                            <li key={step.id} className="flex items-center justify-between gap-2 text-[10px]">
                              <span className={
                                step.status === 'done'
                                  ? 'text-emerald-300'
                                  : step.status === 'active'
                                    ? 'text-amber-300'
                                    : step.status === 'error'
                                      ? 'text-red-300'
                                      : step.status === 'skipped'
                                        ? 'text-slate-600 line-through'
                                        : 'text-slate-400'
                              }>
                                {step.status === 'done' ? '✓ ' : step.status === 'active' ? '▸ ' : step.status === 'error' ? '✕ ' : '· '}
                                {step.label}
                              </span>
                              {step.detail && <span className="truncate text-[9px] text-slate-500">{step.detail}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <div
                    ref={activityScrollRef}
                    onScroll={handleActivityScroll}
                    className="mt-3 max-h-[300px] space-y-2 overflow-y-auto pr-1"
                  >
                    {activity.length === 0 ? (
                      <div className="text-[11px] text-slate-500">No activity recorded yet.</div>
                    ) : activity.map((entry) => {
                      const hasItems = Boolean(entry.items && entry.items.length > 0);
                      const isExpanded = Boolean(expandedActivityIds[entry.id]);
                      return (
                        <div key={entry.id} className="border-b border-slate-800/70 pb-1.5 last:border-b-0 last:pb-0">
                          <div className="flex items-start justify-between gap-2">
                            {hasItems ? (
                              <button
                                type="button"
                                onClick={() => setExpandedActivityIds((prev) => ({ ...prev, [entry.id]: !isExpanded }))}
                                aria-expanded={isExpanded}
                                className={'inline-flex items-center gap-1 text-left text-[10px] font-medium hover:underline ' + (entry.tone === 'error' ? 'text-red-300' : entry.tone === 'success' ? 'text-emerald-300' : 'text-slate-300')}
                              >
                                {isExpanded ? <ChevronDown className="h-3 w-3 shrink-0" /> : <ChevronRight className="h-3 w-3 shrink-0" />}
                                <span>{entry.title}</span>
                              </button>
                            ) : (
                              <span className={'text-[10px] font-medium ' + (entry.tone === 'error' ? 'text-red-300' : entry.tone === 'success' ? 'text-emerald-300' : 'text-slate-300')}>
                                {entry.title}
                              </span>
                            )}
                            <time className="shrink-0 text-[9px] tabular-nums text-slate-500">{entry.time}</time>
                          </div>
                          {entry.detail && !isExpanded && (
                            <div className="mt-0.5 break-words text-[10px] text-slate-500">{entry.detail}</div>
                          )}
                          {hasItems && isExpanded && entry.items && (
                            <ul className="mt-1 space-y-0.5 pl-3 text-[10px] text-slate-400">
                              {entry.items.map((item, idx) => (
                                <li key={idx} className="break-words">
                                  <span className={item.tone === 'error' ? 'text-red-300' : item.tone === 'success' ? 'text-emerald-300' : 'text-slate-300'}>
                                    {item.label}
                                  </span>
                                  {item.detail && <span className="text-slate-500"> · {item.detail}</span>}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {showFollowActivity && (
                    <button
                      type="button"
                      onClick={jumpToLatestActivity}
                      className="mt-2 text-[10px] text-red-300 hover:text-red-200"
                    >
                      Jump to latest event
                    </button>
                  )}
                </>
              )}
            </section>

            <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4">
              <h2 className="text-sm font-semibold text-slate-100">Runtime details</h2>
              <dl className="mt-3 space-y-2 text-[10px]">
                <div><dt className="text-slate-500">Active model</dt><dd className="mt-0.5 break-all text-slate-300">{status?.loadedModelName ?? (status?.ready ? status.modelName : status?.processRunning ? 'Loading model…' : 'Not loaded')}</dd></div>
                <div><dt className="text-slate-500">Configured profile</dt><dd className="mt-0.5 text-slate-300">{status?.configuredGpuLayers ?? 28} GPU layers · {status?.contextTelemetry?.runtimeContextSize ?? status?.configuredContextSize ?? 4096} context · {status?.configuredCpuThreads ?? 6} threads</dd></div>
                {(() => {
                  let text = 'Checking…';
                  let tone: 'normal' | 'warn' | 'critical' = 'normal';
                  if (status) {
                    const effectiveCtx = status.contextTelemetry?.runtimeContextSize ?? status.configuredContextSize ?? null;
                    if (!status.ready) {
                      text = 'Unavailable (Jinky stopped)';
                    } else if (status.contextTelemetry?.slotTokensUsed !== null && status.contextTelemetry?.slotTokensUsed !== undefined) {
                      const summary = formatContextUsageDisplay(status.contextTelemetry.slotTokensUsed, effectiveCtx, status.contextTelemetry.slotProcessing ? 'slot active' : 'live slot');
                      text = summary.text;
                      tone = summary.tone;
                    } else if (status.lastUsage) {
                      const lastTotal = status.lastUsage.totalTokens ?? (status.lastUsage.promptTokens !== null ? status.lastUsage.promptTokens + (status.lastUsage.completionTokens ?? 0) : null);
                      const summary = formatContextUsageDisplay(lastTotal, effectiveCtx, 'last turn');
                      text = summary.text;
                      tone = summary.tone;
                    } else if (status.contextTelemetry?.slotAvailable && effectiveCtx) {
                      text = `${effectiveCtx.toLocaleString()} n_ctx active (send a prompt to measure)`;
                    } else {
                      text = 'Unavailable (not reported by runtime)';
                    }
                  }
                  return (
                    <div>
                      <dt className="flex items-center justify-between gap-2 text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <span>Context usage</span>
                          <InfoTooltip
                            label="Live llama.cpp Slot Occupancy"
                            description="Measured from llama-server /slots + /props against active n_ctx. Amber (>80%) and Red (>92%) warn before prompt truncation."
                          />
                        </span>
                        {tone !== 'normal' && (
                          <span className={'rounded px-1.5 py-0.5 text-[8px] font-semibold uppercase ' + (tone === 'critical' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300')}>
                            {tone === 'critical' ? 'High pressure >92%' : 'Near limit >80%'}
                          </span>
                        )}
                      </dt>
                      <dd className={'mt-0.5 tabular-nums ' + (tone === 'critical' ? 'text-red-300' : tone === 'warn' ? 'text-amber-300' : 'text-slate-300')}>
                        {text}
                      </dd>
                    </div>
                  );
                })()}
                <div><dt className="text-slate-500">Server review rules</dt><dd className="mt-0.5 text-slate-300">{status ? (status.promptRulesVersion ?? 'Pre-v1.6.54 (restart Jinkymark Studio server)') : 'Checking…'}</dd></div>
                <div><dt className="text-slate-500">Web search (Tavily)</dt><dd className={'mt-0.5 ' + (status?.tavilyConfigured ? 'text-emerald-300' : 'text-slate-400')}>{status ? (status.tavilyConfigured ? 'Configured via .env (TAVILY_API_KEY)' : 'Not configured (add TAVILY_API_KEY to .env)') : 'Checking…'}</dd></div>
                <div>
                  <dt className="text-slate-500">Voice engine (CPU)</dt>
                  <dd className={'mt-0.5 ' + (voiceStatus?.sidecarOnline ? (voiceStatus.ttsReady ? 'text-emerald-300' : 'text-amber-300') : 'text-slate-400')}>
                    {voiceStatus
                      ? voiceStatus.sidecarOnline
                        ? voiceStatus.ttsReady
                          ? `${voiceSettings.voice} (${effectiveVoiceLang}, ${voiceSettings.speed.toFixed(2)}x) · 0 GB VRAM`
                          : 'Setup required (install Python packages)'
                        : 'Offline (starts with Start Jinky)'
                      : 'Checking…'}
                  </dd>
                </div>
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

              <div className="mt-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowLineRangeOptions((current) => !current)}
                    aria-expanded={showLineRangeOptions}
                    className="text-[10px] text-slate-400 hover:text-slate-200"
                  >
                    {showLineRangeOptions ? '▾ Hide line range (save context tokens)' : '▸ Optional line range slice (save tokens)'}
                  </button>
                  <InfoTooltip
                    label="Line-Range File Slicing"
                    description="Reads only the requested line span from large files to save 4K/8K context tokens during Q&A. Load the full file before drafting unified diff patches."
                  />
                </div>
                {showLineRangeOptions && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded border border-slate-800 bg-[#0D1016] p-2">
                    <input
                      type="number"
                      min={1}
                      value={rangeStartLine}
                      onChange={(event) => setRangeStartLine(event.target.value)}
                      disabled={generating || pendingPatch !== null}
                      aria-label="Start line"
                      placeholder="From line"
                      className="w-20 rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-[10px] text-slate-200"
                    />
                    <span className="text-[10px] text-slate-500">to</span>
                    <input
                      type="number"
                      min={1}
                      value={rangeEndLine}
                      onChange={(event) => setRangeEndLine(event.target.value)}
                      disabled={generating || pendingPatch !== null}
                      aria-label="End line"
                      placeholder="To line"
                      className="w-20 rounded border border-slate-700 bg-[#11151C] px-2 py-1 text-[10px] text-slate-200"
                    />
                    {(rangeStartLine || rangeEndLine) && (
                      <button
                        type="button"
                        onClick={() => { setRangeStartLine(''); setRangeEndLine(''); }}
                        className="text-[10px] text-slate-400 hover:text-slate-200"
                      >
                        Reset
                      </button>
                    )}
                    <div className="w-full text-[9px] text-slate-500">Applies when clicking a file or Read. Sliced files save tokens for Q&amp;A; switch to full file for unified diff patches.</div>
                  </div>
                )}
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
                    <summary className="cursor-pointer break-all text-[10px] text-slate-300">
                      {file.path}
                      {file.sliced && file.lineRange ? ` · lines ${file.lineRange.startLine}-${file.lineRange.endLine}${file.totalLines ? `/${file.totalLines}` : ''}` : ''}
                      {file.truncated ? ' · truncated' : ''}
                    </summary>
                    <pre className="mt-2 max-h-32 overflow-auto whitespace-pre-wrap break-words text-[9px] leading-relaxed text-slate-400">{file.content}</pre>
                    {file.sliced && <p className="mt-1 text-[9px] text-sky-300">Line-range slice attached to save context tokens. Load the full file before drafting a patch.</p>}
                    {file.truncated && <p className="mt-1 text-[9px] text-amber-300">This preview contains only the first 12,000 characters; it cannot be a patch target.</p>}
                    <div className="mt-1 flex flex-wrap items-center gap-3">
                      {file.sliced && (
                        <button type="button" onClick={() => void readWorkspaceFile(file.path, null)} disabled={workspaceBusy || generating || pendingPatch !== null} className="text-[9px] text-sky-300 hover:text-sky-200 disabled:opacity-50">
                          Load full file
                        </button>
                      )}
                      <button onClick={() => { setWorkspaceFiles((current) => current.filter((item) => item.path !== file.path)); recordActivity('Project file removed', file.path); }} disabled={generating || pendingPatch !== null} className="text-[9px] text-red-300 disabled:opacity-50">Remove file</button>
                    </div>
                  </details>)}
                </div>
                <button onClick={preparePatchRequest} disabled={awaitingBuildClarification || !hasBuildPlan || workspaceFiles.some((file) => file.truncated || file.sliced) || !attachWorkspaceFiles || pendingPatch !== null || generating} className="mt-2 w-full rounded-md border border-amber-500/40 px-2 py-1.5 text-[10px] font-medium text-amber-200 disabled:opacity-40">Prepare patch for selected files</button>
                {!hasBuildPlan && <p className="mt-1 text-[9px] text-slate-500">A build plan or clarification must be returned before patch mode is enabled.</p>}
                {workspaceFiles.some((file) => file.truncated || file.sliced) && <p className="mt-1 text-[9px] text-slate-500">Patch drafting requires every selected file to be complete and non-sliced.</p>}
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
                  canFixWithJinky={Boolean(status?.ready && !generating && !pendingPatch)}
                  onAskJinkyToFix={(errors) => {
                    const summary = errors.slice(0, 5).map((err) => `- ${err}`).join('\n');
                    recordActivity('Requested runtime fix from Jinky', errors[0] ?? 'Preview runtime error');
                    void runInferenceTurn({
                      promptText: [
                        'Fix the runtime error(s) reported by the live preview in the HTML app you just generated:',
                        summary,
                        'Return the complete, corrected, self-contained HTML file inside a single ```html code block so the preview updates cleanly.',
                      ].join('\n\n'),
                      clearInput: false,
                      intentOverride: 'build',
                      forceThinkingOff: true,
                      responseLengthOverride: 'detailed',
                    });
                  }}
                  onClose={() => setPreviewMessageId(null)}
                />
              </div>
            </>
          )}
        </div>

        <JinkyProjectManager
          onContextChange={handleProjectContextChange}
          projectDirty={projectDirty}
          onProjectSaved={() => setProjectDirty(false)}
          onProjectActivity={() => setProjectDirty(true)}
          onContinue={async (checkpoint: JinkyProjectCheckpoint, workspaceEntries: JinkyProjectWorkspaceEntry[]) => {
            const availableFiles = workspaceEntries.filter(entry => entry.type === 'file').map(entry => entry.path);
            const preferredPaths = Array.isArray(checkpoint.state.relevantFiles)
              ? checkpoint.state.relevantFiles.filter((item): item is string => typeof item === 'string' && availableFiles.includes(item))
              : [];
            const fallbackPriority = ['README.md', 'package.json', 'index.html', 'src/App.tsx', 'src/main.tsx', 'main.py', 'pyproject.toml', 'requirements.txt'];
            const candidatePaths = [...new Set([
              ...preferredPaths,
              ...fallbackPriority.filter(filePath => availableFiles.includes(filePath)),
            ])].slice(0, 5);
            const restoredFiles: WorkspaceFile[] = [];
            let totalContextChars = 0;
            for (const filePath of candidatePaths) {
              try {
                const response = await fetch('/api/jinky/workspace/read', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ path: filePath, projectId: activeProject?.id }),
                });
                const data = await readJsonResponse(response);
                if (!response.ok || data.truncated === true || typeof data.content !== 'string') continue;
                if (totalContextChars + data.content.length > 8000) continue;
                const rawRange = data.lineRange && typeof data.lineRange === 'object'
                  ? data.lineRange as { startLine?: unknown; endLine?: unknown }
                  : null;
                const lineRange = rawRange && typeof rawRange.startLine === 'number' && typeof rawRange.endLine === 'number'
                  ? { startLine: rawRange.startLine, endLine: rawRange.endLine }
                  : null;
                restoredFiles.push({
                  path: String(data.relativePath ?? filePath),
                  content: data.content,
                  sourceBytes: Number(data.sourceBytes ?? 0),
                  truncated: false,
                  sliced: data.sliced === true,
                  totalLines: typeof data.totalLines === 'number' ? data.totalLines : undefined,
                  lineRange,
                  sha256: String(data.sha256 ?? ''),
                });
                totalContextChars += data.content.length;
              } catch {
                // One unavailable file must not prevent the remaining checkpoint recovery.
              }
            }
            setWorkspaceFolder('');
            setWorkspaceEntries(workspaceEntries);
            setWorkspaceFiles(restoredFiles);
            setWorkspaceFilePath(restoredFiles[0]?.path ?? '');
            setAttachWorkspaceFiles(restoredFiles.length > 0);
            const inventory = workspaceEntries.map(entry => (entry.type === 'directory' ? '[folder] ' : '[file] ') + entry.path).slice(0, 40);
            setIncludeHistory(true);
            const continuationPrompt = [
              'Continue this project from its latest saved checkpoint. Treat this as a handover, not proof that the current files still match the checkpoint.',
              'The current workspace inventory was checked now. Inspect the attached source files and verify relevant assets before changing anything. Preserve existing work and do not repeat completed steps.',
              activeProject?.originalBrief ? 'Original brief:\n' + activeProject.originalBrief.slice(0, 1600) : '',
              'Checkpoint summary:\n' + checkpoint.summary.slice(0, 2200),
              'Completed:\n' + (checkpoint.completed.length ? checkpoint.completed.slice(0, 15).map(item => '- ' + item.slice(0, 180)).join('\n') : '- Not recorded'),
              'Pending:\n' + (checkpoint.pending.length ? checkpoint.pending.slice(0, 15).map(item => '- ' + item.slice(0, 180)).join('\n') : '- Not recorded'),
              'Exact next action:\n' + checkpoint.nextAction.slice(0, 900),
              'Current workspace inventory:\n' + (inventory.length ? inventory.join('\n') : '(No project files found yet.)'),
              'Files attached for this resume:\n' + (restoredFiles.length ? restoredFiles.map(file => '- ' + file.path).join('\n') : '(No standard entry files were found; inspect the inventory and request only the necessary file context.)'),
            ].filter(Boolean).join('\n\n');
            setPrompt(continuationPrompt);
            recordActivity('Continue Project checkpoint restored', restoredFiles.length + ' source files attached · ' + workspaceEntries.length + ' workspace entries inspected', 'success');
            if (status?.ready) void runInferenceTurn({
              promptText: continuationPrompt,
              clearInput: true,
              intentOverride: 'build',
              profileOverride: 'planner',
              forceProjectHistory: true,
              attachedFilesOverride: restoredFiles,
            });
            else setNotice('Checkpoint and file inventory loaded. Start the local model, then send the prepared continuation prompt.');
          }}
        />

        <JinkyTaskHistoryPanel />
      </div>
      {confirmDialog}
    </main>
  );
};

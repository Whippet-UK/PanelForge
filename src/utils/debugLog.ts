export type DebugLogSubsystem =
  | 'LHM'
  | 'RTSS/PresentMon FPS'
  | 'SD WebUI Forge'
  | 'Image Studio'
  | 'Music Studio'
  | 'Jinky / llama-server'
  | 'GIF Story / ComfyUI'
  | 'FFmpeg Export'
  | 'Slash Scraper'
  | 'Workspace Patch'
  | 'Browser'
  | 'Server';

export type DebugLogSeverity = 'info' | 'warn' | 'error';

export interface DebugLogEntry {
  id: string;
  timestamp: string;
  subsystem: DebugLogSubsystem;
  severity: DebugLogSeverity;
  message: string;
  detail?: string;
}

export interface DebugLogCounts {
  info: number;
  warn: number;
  error: number;
  total: number;
}

export interface DebugLogsResponse {
  entries: DebugLogEntry[];
  maxEntries: number;
  logFileRelativePath: string;
  counts: DebugLogCounts;
}

export const DEBUG_SUBSYSTEMS: readonly DebugLogSubsystem[] = [
  'LHM',
  'RTSS/PresentMon FPS',
  'SD WebUI Forge',
  'Image Studio',
  'Music Studio',
  'Jinky / llama-server',
  'GIF Story / ComfyUI',
  'FFmpeg Export',
  'Slash Scraper',
  'Workspace Patch',
  'Browser',
  'Server',
];

export const DEBUG_LOG_UPDATED_EVENT = 'panelforge:debug-log-updated';
export const DEBUG_LOG_LOCAL_BUFFER_EVENT = 'panelforge:debug-log-local-entry';

/** LHM sensor warnings and errors remain in workspace feeds and are hidden from the Debug Log. */
export function isHiddenDebugLogEntry(entry: Pick<DebugLogEntry, 'subsystem' | 'severity'>): boolean {
  return entry.subsystem === 'LHM' && (entry.severity === 'warn' || entry.severity === 'error');
}

export function filterVisibleDebugLogEntries(entries: DebugLogEntry[]): DebugLogEntry[] {
  return entries.filter((entry) => !isHiddenDebugLogEntry(entry));
}

export function redactClientSensitiveText(input: string): string {
  if (!input) return '';
  return input
    .replace(/\btvly-[A-Za-z0-9_-]{6,}/gi, 'tvly-[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}/g, 'AIza[REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}/g, 'sk-[REDACTED]')
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{12,}/g, '[REDACTED_TOKEN]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{12,}/g, '[REDACTED_TOKEN]')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/-]{8,}/gi, '$1[REDACTED]')
    .replace(
      /\b(TAVILY_API_KEY|GEMINI_API_KEY|API_KEY|AUTHORIZATION|X-API-KEY|SECRET|PASSWORD|TOKEN)\b(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s"'`,;]+)/gi,
      '$1$2[REDACTED]',
    )
    .replace(/([?&](?:api_key|apikey|tavilyApiKey|token|key|secret)=)[^&\s]+/gi, '$1[REDACTED]');
}

const recentReportTimestamps = new Map<string, number>();

export async function reportClientDebugLog(params: {
  subsystem?: DebugLogSubsystem;
  severity?: DebugLogSeverity;
  message: string;
  detail?: string;
}): Promise<void> {
  const subsystem: DebugLogSubsystem = params.subsystem ?? 'Browser';
  const severity: DebugLogSeverity = params.severity ?? 'error';
  const cleanMessage = redactClientSensitiveText(params.message).trim().slice(0, 500);
  if (!cleanMessage) return;
  const cleanDetail = typeof params.detail === 'string' && params.detail.trim()
    ? redactClientSensitiveText(params.detail).trim().slice(0, 1500)
    : undefined;

  const dedupeKey = `${subsystem}|${severity}|${cleanMessage}`;
  const now = Date.now();
  const prevAt = recentReportTimestamps.get(dedupeKey) ?? 0;
  if (now - prevAt < 4000) return;
  recentReportTimestamps.set(dedupeKey, now);
  if (recentReportTimestamps.size > 100) {
    const firstKey = recentReportTimestamps.keys().next().value;
    if (firstKey) recentReportTimestamps.delete(firstKey);
  }

  const localEntry: DebugLogEntry = {
    id: `local-${now}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date(now).toISOString(),
    subsystem,
    severity,
    message: cleanMessage,
    ...(cleanDetail ? { detail: cleanDetail } : {}),
  };

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<DebugLogEntry>(DEBUG_LOG_LOCAL_BUFFER_EVENT, { detail: localEntry }));
  }

  try {
    const response = await fetch('/api/debug/client-error', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        subsystem,
        severity,
        message: cleanMessage,
        detail: cleanDetail,
      }),
    });
    if (response.ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(DEBUG_LOG_UPDATED_EVENT));
    }
  } catch {
    // non-fatal when server is unreachable; local browser entry remains in memory
  }
}

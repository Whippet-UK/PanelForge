export type WorkspaceViewId =
  | 'sensor-panel'
  | 'image-studio'
  | 'music-studio'
  | 'voice-generator'
  | 'audio-deck'
  | 'jinky'
  | 'gifstory'
  | 'video-studio'
  | 'stream-inject'
  | 'assets'
  | 'system-hub';

export type ShellTheme = 'dark' | 'light';

export interface WorkspaceTabMeta {
  id: WorkspaceViewId;
  label: string;
  description: string;
}

export const DEFAULT_WORKSPACE_TABS: readonly WorkspaceTabMeta[] = [
  { id: 'sensor-panel', label: 'Sensor Panel', description: 'Live hardware panel Designer, Sensors, Gauge Studio, Vector & Textures, Font Studio, and PC Bridge.' },
  { id: 'image-studio', label: 'Image Studio', description: 'Local ComfyUI + Vision image generation, inpainting, and cutouts.' },
  { id: 'music-studio', label: 'Music Studio', description: 'Local music generation, SFX, stem separation, and track library.' },
  { id: 'voice-generator', label: 'Voice Generator', description: 'Local Bark + XTTS v2 speech generation, hybrid sentence timeline, and searchable voice database.' },
  { id: 'audio-deck', label: 'AudioDeck', description: 'Multi-speaker narration, dialogue script studio, and audio timeline.' },
  { id: 'jinky', label: 'Jinky', description: 'On-device GGUF assistant, project workspaces, Git preflight, and Creative Route Planner.' },
  { id: 'gifstory', label: 'GIF Maker', description: 'AI storyboard and frame animation studio backed by ComfyUI and FFmpeg.' },
  { id: 'video-studio', label: 'Video Studio', description: 'Phase 19 local ComfyUI Wan video studio with 2-axis VRAM (8–32 GB) & Quality/Length presets, GPU detection, and FFmpeg multi-segment chaining.' },
  { id: 'stream-inject', label: 'StreamInject', description: 'Visual 16:9 / 9:16 broadcast compositor with physics motion, Dual PiP, chroma key, captions, auto-ducked BGM, and headless FFmpeg MP4 export.' },
  { id: 'assets', label: 'Assets', description: 'Unified Creative Asset Library: browse, preview, tag, verify SHA-256, check dependencies, and send assets across studios.' },
  { id: 'system-hub', label: 'System Hub', description: 'Host metrics, VRAMGuard 5s cooldown, Prometheus /api/metrics, OpenAPI explorer, and shell settings.' },
];

export const NAV_TAB_ORDER_KEY = 'panelforge.navTabOrder.v1';
export const SHELL_THEME_KEY = 'panelforge.shellTheme.v1';
export const JOB_PROGRESS_EVENT = 'panelforge:job-progress';
export const NAV_TAB_ORDER_EVENT = 'panelforge:nav-tab-order-changed';
export const SHELL_THEME_EVENT = 'panelforge:shell-theme-changed';

export interface JobProgressPayload {
  workspace: WorkspaceViewId;
  active: boolean;
  percent?: number | null;
  step?: number | null;
  totalSteps?: number | null;
  label?: string | null;
}

export function normalizeNavTabOrder(stored: unknown): WorkspaceViewId[] {
  const validIds = DEFAULT_WORKSPACE_TABS.map((t) => t.id);
  const validSet = new Set<WorkspaceViewId>(validIds);
  if (!Array.isArray(stored)) return [...validIds];
  const seen = new Set<WorkspaceViewId>();
  const ordered: WorkspaceViewId[] = [];
  for (const item of stored) {
    if (typeof item === 'string' && validSet.has(item as WorkspaceViewId) && !seen.has(item as WorkspaceViewId)) {
      const id = item as WorkspaceViewId;
      seen.add(id);
      ordered.push(id);
    }
  }
  for (const id of validIds) {
    if (!seen.has(id)) ordered.push(id);
  }
  return ordered;
}

export function loadNavTabOrder(): WorkspaceViewId[] {
  if (typeof window === 'undefined') return DEFAULT_WORKSPACE_TABS.map((t) => t.id);
  try {
    const raw = window.localStorage.getItem(NAV_TAB_ORDER_KEY);
    if (!raw) return DEFAULT_WORKSPACE_TABS.map((t) => t.id);
    return normalizeNavTabOrder(JSON.parse(raw));
  } catch {
    return DEFAULT_WORKSPACE_TABS.map((t) => t.id);
  }
}

export function saveNavTabOrder(order: WorkspaceViewId[]): WorkspaceViewId[] {
  const normalized = normalizeNavTabOrder(order);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(NAV_TAB_ORDER_KEY, JSON.stringify(normalized));
      window.dispatchEvent(new CustomEvent<WorkspaceViewId[]>(NAV_TAB_ORDER_EVENT, { detail: normalized }));
    } catch {
      // Ignore storage quota errors cleanly.
    }
  }
  return normalized;
}

export function resetNavTabOrder(): WorkspaceViewId[] {
  return saveNavTabOrder(DEFAULT_WORKSPACE_TABS.map((t) => t.id));
}

export function loadShellTheme(): ShellTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const stored = window.localStorage.getItem(SHELL_THEME_KEY);
    return stored === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function saveShellTheme(theme: ShellTheme): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SHELL_THEME_KEY, theme);
      document.documentElement.classList.toggle('pf-light', theme === 'light');
      window.dispatchEvent(new CustomEvent<ShellTheme>(SHELL_THEME_EVENT, { detail: theme }));
    } catch {
      // Ignore storage errors cleanly.
    }
  }
}

export function emitJobProgress(payload: JobProgressPayload): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<JobProgressPayload>(JOB_PROGRESS_EVENT, { detail: payload }));
  }
}

export function formatJobProgressBadge(progress?: JobProgressPayload | null): string | null {
  if (!progress || !progress.active) return null;
  const pct = typeof progress.percent === 'number' && Number.isFinite(progress.percent)
    ? `${Math.max(0, Math.min(100, Math.round(progress.percent)))}%`
    : null;
  const steps = typeof progress.step === 'number' && typeof progress.totalSteps === 'number' && progress.totalSteps > 0
    ? `${progress.step}/${progress.totalSteps}`
    : null;
  if (pct && steps) return `${pct} (${steps})`;
  if (pct) return pct;
  if (steps) return steps;
  return 'Running';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index += 1;
  }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

export function formatUptime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Unavailable';
  const s = Math.floor(seconds);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

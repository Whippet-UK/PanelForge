import { DEFAULT_SETTINGS, type Anchor, type AvatarMode, type AvatarSettings } from './types';

const SETTINGS_KEY = 'panelforge.wireframeAvatar.settings.v1';
const IMAGE_KEY = 'panelforge.wireframeAvatar.image.v1';
const MODE_KEY = 'panelforge.wireframeAvatar.mode.v1';

function clamp(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
}

function readAnchor(raw: unknown, fallback: Anchor): Anchor {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Anchor, unknown>>;
  return {
    x: clamp(o.x, 0, 1, fallback.x),
    y: clamp(o.y, 0, 1, fallback.y),
    r: clamp(o.r, 0.02, 0.35, fallback.r),
  };
}

export function cloneDefaults(): AvatarSettings {
  return {
    ...DEFAULT_SETTINGS,
    mouth: { ...DEFAULT_SETTINGS.mouth },
    leftEye: { ...DEFAULT_SETTINGS.leftEye },
    rightEye: { ...DEFAULT_SETTINGS.rightEye },
  };
}

export function loadSettings(): AvatarSettings {
  const base = cloneDefaults();
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return base;
    const o = JSON.parse(raw) as Record<string, unknown>;
    return {
      mouth: readAnchor(o.mouth, base.mouth),
      leftEye: readAnchor(o.leftEye, base.leftEye),
      rightEye: readAnchor(o.rightEye, base.rightEye),
      sensitivity: clamp(o.sensitivity, 0.25, 4, base.sensitivity),
      jaw: clamp(o.jaw, 0.2, 1.6, base.jaw),
      glow: clamp(o.glow, 0, 1.5, base.glow),
      vignette: clamp(o.vignette, 0, 1, base.vignette),
      screenBlend: typeof o.screenBlend === 'boolean' ? o.screenBlend : base.screenBlend,
    };
  } catch {
    return base;
  }
}

export function saveSettings(settings: AvatarSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable or full: settings stay in memory only */
  }
}

export function clearSettings(): void {
  try {
    window.localStorage.removeItem(SETTINGS_KEY);
  } catch {
    /* ignore */
  }
}

export function loadCustomImage(): string | null {
  try {
    return window.localStorage.getItem(IMAGE_KEY);
  } catch {
    return null;
  }
}

/** Returns false when the browser refused the write (quota). */
export function saveCustomImage(dataUrl: string | null): boolean {
  try {
    if (dataUrl === null) window.localStorage.removeItem(IMAGE_KEY);
    else window.localStorage.setItem(IMAGE_KEY, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export function loadMode(fallback: AvatarMode): AvatarMode {
  try {
    const v = window.localStorage.getItem(MODE_KEY);
    return v === 'docked' || v === 'floating' ? v : fallback;
  } catch {
    return fallback;
  }
}

export function saveMode(mode: AvatarMode): void {
  try {
    window.localStorage.setItem(MODE_KEY, mode);
  } catch {
    /* ignore */
  }
}

import { redactSensitiveText } from './cua-redaction.ts';

export interface CuaAccessibilitySnapshot {
  source: 'dom' | 'uia' | 'unavailable';
  activeWindowTitle: string | null;
  summaryText: string;
  elementCount: number;
}

export interface CuaAccessibilityAdapter {
  readonly available: boolean;
  readonly providerName: string;
  readonly unavailableReason: string | null;
  inspect(signal?: AbortSignal): Promise<CuaAccessibilitySnapshot>;
}

export function sanitizeAccessibilitySnapshot(snapshot: CuaAccessibilitySnapshot): CuaAccessibilitySnapshot {
  return {
    source: snapshot.source,
    activeWindowTitle: snapshot.activeWindowTitle ? redactSensitiveText(snapshot.activeWindowTitle, 200) : null,
    summaryText: redactSensitiveText(snapshot.summaryText, 1_200),
    elementCount: Math.max(0, Math.min(500, Math.round(snapshot.elementCount))),
  };
}

export function createUnavailableAccessibilityAdapter(
  reason = 'No OS accessibility tree adapter is installed or active.',
): CuaAccessibilityAdapter {
  return {
    available: false,
    providerName: 'unavailable',
    unavailableReason: reason,
    async inspect() {
      return { source: 'unavailable', activeWindowTitle: null, summaryText: '', elementCount: 0 };
    },
  };
}

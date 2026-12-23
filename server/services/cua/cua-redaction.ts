export interface CuaRedactionRegion {
  label: string;
  monitorId: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CuaRedactionPolicy {
  blockedWindowPatterns: readonly RegExp[];
  blockedRegions: readonly CuaRedactionRegion[];
}

export interface CuaRedactionDecision {
  allowedToTransmit: boolean;
  blockedReason: string | null;
  appliedRegions: CuaRedactionRegion[];
}

export const DEFAULT_BLOCKED_WINDOW_PATTERNS: readonly RegExp[] = [
  /\b(1password|bitwarden|keepass|lastpass|dashlane|nordpass|proton ?pass)\b/i,
  /\b(credential manager|keychain|authenticator|password)\b/i,
  /\b(online banking|bank account|paypal|stripe dashboard|wallet)\b/i,
  /\b(incognito|inprivate|private browsing)\b/i,
  /\b(windows security|user account control|sign in|login)\b/i,
];

export function createDefaultCuaRedactionPolicy(
  extraPatterns: readonly RegExp[] = [],
  blockedRegions: readonly CuaRedactionRegion[] = [],
): CuaRedactionPolicy {
  for (const region of blockedRegions) {
    if (
      !Number.isFinite(region.x) || !Number.isFinite(region.y) ||
      !Number.isFinite(region.width) || !Number.isFinite(region.height) ||
      region.x < 0 || region.y < 0 || region.width <= 0 || region.height <= 0 ||
      region.x + region.width > 1.0001 || region.y + region.height > 1.0001
    ) {
      throw new Error(`Invalid CUA redaction region "${region.label}".`);
    }
  }
  return {
    blockedWindowPatterns: [...DEFAULT_BLOCKED_WINDOW_PATTERNS, ...extraPatterns],
    blockedRegions: [...blockedRegions],
  };
}

/**
 * Evaluate whether a captured screen frame may be forwarded to a vision model.
 * Sensitive apps/windows are blocked entirely before transmission; explicit
 * monitor regions are returned so the capture/masking layer can redact them.
 */
export function evaluateCuaRedaction(
  activeWindowTitle: string | null,
  monitorId: string,
  policy: CuaRedactionPolicy = createDefaultCuaRedactionPolicy(),
): CuaRedactionDecision {
  if (typeof activeWindowTitle === 'string' && activeWindowTitle.trim()) {
    for (const pattern of policy.blockedWindowPatterns) {
      if (pattern.test(activeWindowTitle)) {
        return {
          allowedToTransmit: false,
          blockedReason: 'Active window matches a sensitive-content redaction rule and was blocked before transmission.',
          appliedRegions: [],
        };
      }
    }
  }
  const appliedRegions = policy.blockedRegions.filter(region => region.monitorId === monitorId || region.monitorId === '*');
  return {
    allowedToTransmit: true,
    blockedReason: null,
    appliedRegions,
  };
}

/** Strip common secret-looking tokens from accessibility/DOM text snippets before logging or model dispatch. */
export function redactSensitiveText(input: string, maxChars = 1_200): string {
  const truncated = input.slice(0, maxChars);
  return truncated
    .replace(/\b(AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,})\b/g, '[REDACTED_TOKEN]')
    .replace(/(password|secret|api[_-]?key|token)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]');
}

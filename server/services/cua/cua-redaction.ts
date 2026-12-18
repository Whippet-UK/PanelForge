export interface CuaRect { x: number; y: number; width: number; height: number; }
export interface CuaRedactionResult<T> { value: T; redactedRegions: number; redactedTextItems: number; }

const SENSITIVE_TEXT = /\b(password|passcode|secret|api[_ -]?key|token|recovery code|credit card|account number)\b\s*[:=]?\s*[^\s,;]*/gi;
const TOKEN_PATTERNS = /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{12,}\b|\bgithub_pat_[A-Za-z0-9_]{12,}\b|\bAIza[0-9A-Za-z_-]{16,}\b|\bsk-[A-Za-z0-9_-]{16,}\b/g;

export function redactCuaText(value: string): { text: string; redactions: number } {
  let redactions = 0;
  const text = value.replace(SENSITIVE_TEXT, () => { redactions++; return '[REDACTED SENSITIVE TEXT]'; })
    .replace(TOKEN_PATTERNS, () => { redactions++; return '[REDACTED TOKEN]'; });
  return { text, redactions };
}

export function validateCuaRedactionRects(rects: readonly CuaRect[], width: number, height: number): CuaRect[] {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error('Screen dimensions are invalid.');
  return rects.slice(0, 100).filter(rect =>
    [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) &&
    rect.width > 0 && rect.height > 0 && rect.x >= 0 && rect.y >= 0 &&
    rect.x + rect.width <= width && rect.y + rect.height <= height,
  );
}

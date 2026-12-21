/**
 * Static safety and syntax validator for user- or Jinky-proposed custom game.js edits (Phase 23).
 * Ensures edited scripts remain strictly offline, sandbox-safe, and free of network/storage escapes.
 */

export const MAX_CUSTOM_GAME_JS_BYTES = 128 * 1024;

export interface GameJsValidationResult {
  valid: boolean;
  code: string;
  errors: string[];
}

const FORBIDDEN_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bfetch\s*\(/, reason: 'Network fetch() calls are not allowed in offline game exports.' },
  { pattern: /\bXMLHttpRequest\b/, reason: 'XMLHttpRequest is not allowed in offline game exports.' },
  { pattern: /\bWebSocket\b/, reason: 'WebSocket connections are not allowed in offline game exports.' },
  { pattern: /\bEventSource\b/, reason: 'EventSource connections are not allowed in offline game exports.' },
  { pattern: /\beval\s*\(/, reason: 'eval() is not allowed.' },
  { pattern: /\bnew\s+Function\b/, reason: 'Dynamic Function() construction is not allowed.' },
  { pattern: /\bdocument\.cookie\b/, reason: 'document.cookie access is not allowed.' },
  { pattern: /\b(?:localStorage|sessionStorage)\b/, reason: 'Browser storage access is not allowed inside sandboxed games.' },
  { pattern: /\bwindow\.(?:parent|top)\b|\bparent\.postMessage\b|\btop\.postMessage\b/, reason: 'Frame-escape references are not allowed.' },
  { pattern: /https?:\/\//i, reason: 'External http(s) URLs are not allowed in offline game exports.' },
  { pattern: /<\/script>/i, reason: 'Closing </script> tags are not allowed inside game.js.' },
];

export function stripMarkdownCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:js|javascript)?\s*\n([\s\S]*?)\n```$/i.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

export function validateCustomGameJs(raw: unknown): GameJsValidationResult {
  if (typeof raw !== 'string') {
    return { valid: false, code: '', errors: ['Custom game.js must be text.'] };
  }
  const code = stripMarkdownCodeFence(raw);
  const errors: string[] = [];
  if (!code.trim()) {
    return { valid: false, code: '', errors: ['Custom game.js cannot be empty.'] };
  }
  const bytes = new TextEncoder().encode(code).length;
  if (bytes > MAX_CUSTOM_GAME_JS_BYTES) {
    errors.push(`Custom game.js exceeds the ${MAX_CUSTOM_GAME_JS_BYTES / 1024} KB limit.`);
  }
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.pattern.test(code)) errors.push(rule.reason);
  }
  if (errors.length === 0) {
    try {
      // Syntax-only parse check without executing the script body.
      // eslint-disable-next-line no-new-func
      new Function(code);
    } catch (cause) {
      errors.push(`JavaScript syntax error: ${cause instanceof Error ? cause.message : 'invalid syntax'}`);
    }
  }
  return { valid: errors.length === 0, code, errors };
}

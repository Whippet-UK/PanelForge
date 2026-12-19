import { describeCuaActionSignature, type CuaValidatedAction } from './cua-action-schema.ts';

export const CUA_MAX_STUCK_REPEATS = 3;
export const CUA_MOUSE_INTERRUPT_DISTANCE_PX = 24;

export interface CuaSafetyDecision {
  allowed: boolean;
  confirmRequired: boolean;
  reasons: string[];
}

const HIGH_IMPACT_TEXT_PATTERNS: readonly RegExp[] = [
  /\b(delete|remove|erase|wipe|format|uninstall|destroy|drop table)\b/i,
  /\b(purchase|buy|checkout|pay|payment|transfer|wire|send money|invoice)\b/i,
  /\b(publish|deploy|release|push --force|force push|merge pull request)\b/i,
  /\b(password|credential|secret|api[_ -]?key|token|registry|regedit|sudo|admin|uac)\b/i,
  /\b(install|execute|run script|powershell|cmd\.exe|terminal)\b/i,
];

const HIGH_IMPACT_KEY_COMBOS = new Set([
  'alt+f4',
  'ctrl+alt+delete',
  'control+alt+delete',
  'ctrl+shift+delete',
  'win+r',
  'meta+r',
  'cmd+q',
  'ctrl+w',
]);

/**
 * Evaluate whether a validated CUA action requires explicit user confirmation
 * before execution. Fails safe: high-impact keywords and risky hotkeys always require confirmation.
 */
export function evaluateCuaActionSafety(
  action: CuaValidatedAction,
  accessibilityContext = '',
): CuaSafetyDecision {
  const reasons: string[] = [];
  if (action.type === 'done' || action.type === 'fail' || action.type === 'wait') {
    return { allowed: true, confirmRequired: false, reasons: [] };
  }
  const combinedText = [
    action.rationale,
    action.type === 'type' ? action.text : '',
    accessibilityContext.slice(0, 600),
  ].join(' ');
  for (const pattern of HIGH_IMPACT_TEXT_PATTERNS) {
    if (pattern.test(combinedText)) {
      reasons.push(`Action references high-impact intent (${pattern.source}).`);
      break;
    }
  }
  if (action.type === 'press_key') {
    const combo = action.keys.map(key => key.toLowerCase()).join('+');
    if (HIGH_IMPACT_KEY_COMBOS.has(combo)) {
      reasons.push(`Key combination "${action.keys.join('+')}" requires explicit confirmation.`);
    }
  }
  return {
    allowed: true,
    confirmRequired: reasons.length > 0,
    reasons,
  };
}

/**
 * Tracks consecutive identical (screenState, actionSignature) pairs or consecutive
 * failures and stops the loop once CUA_MAX_STUCK_REPEATS is reached.
 */
export class CuaStuckLoopDetector {
  private lastSignature: string | null = null;
  private repeatCount = 0;
  private consecutiveFailures = 0;

  recordStep(stateHash: string, action: CuaValidatedAction, failed: boolean): { stuck: boolean; reason: string | null } {
    if (failed) {
      this.consecutiveFailures += 1;
      if (this.consecutiveFailures >= CUA_MAX_STUCK_REPEATS) {
        return {
          stuck: true,
          reason: `Stopped after ${this.consecutiveFailures} consecutive CUA action failures.`,
        };
      }
    } else {
      this.consecutiveFailures = 0;
    }
    const signature = `${stateHash}|${describeCuaActionSignature(action)}`;
    if (signature === this.lastSignature) {
      this.repeatCount += 1;
    } else {
      this.lastSignature = signature;
      this.repeatCount = 1;
    }
    if (this.repeatCount >= CUA_MAX_STUCK_REPEATS) {
      return {
        stuck: true,
        reason: `Stopped after repeating the same state/action ${this.repeatCount} times.`,
      };
    }
    return { stuck: false, reason: null };
  }

  reset(): void {
    this.lastSignature = null;
    this.repeatCount = 0;
    this.consecutiveFailures = 0;
  }
}

/**
 * Returns true if the user moved the pointer further than the interruption threshold
 * away from the agent's last expected cursor position.
 */
export function isUserMouseInterrupted(
  expectedPoint: { logicalX: number; logicalY: number } | null,
  currentPoint: { logicalX: number; logicalY: number } | null,
  thresholdPx = CUA_MOUSE_INTERRUPT_DISTANCE_PX,
): boolean {
  if (!expectedPoint || !currentPoint) return false;
  const dx = currentPoint.logicalX - expectedPoint.logicalX;
  const dy = currentPoint.logicalY - expectedPoint.logicalY;
  return Math.hypot(dx, dy) > thresholdPx;
}

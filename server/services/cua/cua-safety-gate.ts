import type { CuaAction } from './cua-action-schema.ts';

const HIGH_IMPACT = /\b(send|submit|delete|remove|purchase|buy|pay|publish|deploy|merge|install|overwrite|share|upload|transfer|grant|revoke|permission|security|account|billing|checkout|confirm|save changes)\b/i;
const SENSITIVE_FIELD = /\b(password|passcode|secret|api key|token|recovery code|credit card|bank account|security answer)\b/i;
const SECRET_VALUE = /(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{20,}|\\b(?:password|passcode|secret|api[_ -]?key|token|recovery code|credit card|bank account)\\s*[:=]\\s*[^\\s,;]+)/i;

export interface CuaSafetyDecision {
  allowed: boolean;
  confirmationRequired: boolean;
  reason: string;
  risk: 'low' | 'high' | 'blocked';
}

export function assessCuaAction(action: CuaAction, context: { targetLabel?: string; appName?: string; sensitiveRegion?: boolean; targetVerified?: boolean } = {}): CuaSafetyDecision {
  if (context.sensitiveRegion || (context.targetLabel && SENSITIVE_FIELD.test(context.targetLabel))) {
    return { allowed: false, confirmationRequired: false, reason: 'Sensitive credential or payment regions are excluded from model-driven interaction.', risk: 'blocked' };
  }
  if (action.type === 'type' && SECRET_VALUE.test(action.text)) {
    return { allowed: false, confirmationRequired: false, reason: 'Secret-like values cannot be typed by the autonomous CUA agent.', risk: 'blocked' };
  }
  const label = [context.targetLabel, context.appName].filter(Boolean).join(' ');
  if (action.type === 'type' && !context.targetVerified) return { allowed: false, confirmationRequired: false, reason: 'Typing is blocked because the focused field could not be independently identified.', risk: 'blocked' };
  if ((action.type === 'click' || action.type === 'double_click' || action.type === 'right_click') && !context.targetVerified) {
    return { allowed: true, confirmationRequired: true, reason: 'The click target could not be independently identified by accessibility metadata.', risk: 'high' };
  }
  if (action.type === 'click' || action.type === 'double_click' || action.type === 'right_click') {
    if (HIGH_IMPACT.test(label)) return { allowed: true, confirmationRequired: true, reason: 'The target appears to perform a high-impact action.', risk: 'high' };
  }
  if (action.type === 'press_key' && ['ENTER','DELETE','BACKSPACE','CTRL+V','CTRL+Z','CTRL+Y'].includes(action.key.toUpperCase())) {
    return { allowed: true, confirmationRequired: true, reason: 'Clipboard or undo/redo actions can change application data.', risk: 'high' };
  }
  return { allowed: true, confirmationRequired: false, reason: 'No high-impact target was identified from the available context.', risk: 'low' };
}

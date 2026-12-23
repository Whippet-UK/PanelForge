/**
 * Safe response-style profiles for Jinky chat.
 * Shapes tone and structure ONLY — never disables safety boundaries,
 * tool allowlists, truthfulness rules, or approval gates.
 */

export const JINKY_RESPONSE_STYLES = ['standard', 'direct', 'step-by-step'] as const;
export type JinkyResponseStyle = (typeof JINKY_RESPONSE_STYLES)[number];

export const DEFAULT_JINKY_RESPONSE_STYLE: JinkyResponseStyle = 'standard';

export const JINKY_RESPONSE_STYLE_LABELS: Record<JinkyResponseStyle, string> = {
  standard: 'Standard',
  direct: 'Safe Direct (tone only)',
  'step-by-step': 'Step-by-step',
};

export const JINKY_RESPONSE_STYLE_DESCRIPTIONS: Record<JinkyResponseStyle, string> = {
  standard: 'Balanced phrasing using your selected task mode and role.',
  direct: 'Leads immediately with a plain, direct answer and clear trade-offs without filler. Never bypasses safety rules, tool allowlists, or approvals.',
  'step-by-step': 'Organises answers into clear, numbered steps while preserving all safety rules, tool allowlists, and approvals.',
};

export function sanitizeJinkyResponseStyle(value: unknown): JinkyResponseStyle {
  if (typeof value !== 'string') return DEFAULT_JINKY_RESPONSE_STYLE;
  return (JINKY_RESPONSE_STYLES as readonly string[]).includes(value)
    ? (value as JinkyResponseStyle)
    : DEFAULT_JINKY_RESPONSE_STYLE;
}

export function getJinkyResponseStyleDirective(style: JinkyResponseStyle): string {
  if (style === 'direct') {
    return 'Response style preference: SAFE DIRECT. Lead immediately with the plain, direct answer, recommendation, or trade-off without filler, hedging, or boilerplate framing. Tone and structure only: never bypass safety boundaries, approval gates, tool allowlists, or truthfulness rules.';
  }
  if (style === 'step-by-step') {
    return 'Response style preference: STEP-BY-STEP. Present your answer as clear, numbered, easy-to-follow steps while preserving all safety boundaries, approval gates, tool allowlists, and truthfulness rules.';
  }
  return '';
}

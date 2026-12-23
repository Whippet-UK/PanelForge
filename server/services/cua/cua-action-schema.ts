export const CUA_ACTION_TYPES = [
  'click',
  'double_click',
  'right_click',
  'type',
  'press_key',
  'scroll',
  'wait',
  'done',
  'fail',
] as const;

export type CuaActionType = (typeof CUA_ACTION_TYPES)[number];

export interface CuaNormalizedPoint {
  x: number;
  y: number;
}

export type CuaValidatedAction =
  | { type: 'click' | 'double_click' | 'right_click'; point: CuaNormalizedPoint; monitorId: string; rationale: string }
  | { type: 'type'; text: string; rationale: string }
  | { type: 'press_key'; keys: string[]; rationale: string }
  | { type: 'scroll'; point: CuaNormalizedPoint; monitorId: string; deltaX: number; deltaY: number; rationale: string }
  | { type: 'wait'; durationMs: number; rationale: string }
  | { type: 'done'; summary: string; rationale: string }
  | { type: 'fail'; reason: string; rationale: string };

const MAX_RATIONALE_CHARS = 300;
const MAX_TYPE_CHARS = 2_000;
const MAX_SUMMARY_CHARS = 500;
const MAX_WAIT_MS = 30_000;
const MAX_SCROLL_DELTA = 2_400;
const MONITOR_ID_PATTERN = /^[a-zA-Z0-9._-]{1,64}$/;
const SAFE_KEY_PATTERN = /^(?:[a-zA-Z0-9]|F(?:[1-9]|1[0-2])|Enter|Tab|Escape|Backspace|Delete|Insert|Home|End|PageUp|PageDown|ArrowUp|ArrowDown|ArrowLeft|ArrowRight|Space|Shift|Control|Ctrl|Alt|Meta|Win|Cmd|Super)$/;

const ALLOWED_KEYS_BY_TYPE: Record<CuaActionType, Set<string>> = {
  click: new Set(['type', 'x', 'y', 'monitorId', 'rationale']),
  double_click: new Set(['type', 'x', 'y', 'monitorId', 'rationale']),
  right_click: new Set(['type', 'x', 'y', 'monitorId', 'rationale']),
  type: new Set(['type', 'text', 'rationale']),
  press_key: new Set(['type', 'keys', 'rationale']),
  scroll: new Set(['type', 'x', 'y', 'monitorId', 'deltaX', 'deltaY', 'rationale']),
  wait: new Set(['type', 'durationMs', 'rationale']),
  done: new Set(['type', 'summary', 'rationale']),
  fail: new Set(['type', 'reason', 'rationale']),
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null));
}

function validateRationale(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('CUA action requires a concise non-empty rationale.');
  }
  const clean = value.trim();
  if (clean.length > MAX_RATIONALE_CHARS) {
    throw new Error(`CUA action rationale must be at most ${MAX_RATIONALE_CHARS} characters (hidden chain-of-thought is not permitted).`);
  }
  return clean;
}

function validatePoint(record: Record<string, unknown>): { point: CuaNormalizedPoint; monitorId: string } {
  const { x, y } = record;
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || x > 1) {
    throw new Error('CUA coordinate x must be a finite normalized value between 0 and 1.');
  }
  if (typeof y !== 'number' || !Number.isFinite(y) || y < 0 || y > 1) {
    throw new Error('CUA coordinate y must be a finite normalized value between 0 and 1.');
  }
  const monitorId = record.monitorId === undefined ? 'primary' : record.monitorId;
  if (typeof monitorId !== 'string' || !MONITOR_ID_PATTERN.test(monitorId)) {
    throw new Error('CUA monitorId must be a safe identifier.');
  }
  return { point: { x, y }, monitorId };
}

/**
 * Independently validate every proposed CUA action before any safety check or
 * input executor runs. Rejects unknown fields, out-of-range coordinates,
 * unsupported key names, and oversized text/wait values.
 */
export function validateCuaAction(value: unknown): CuaValidatedAction {
  if (!isPlainRecord(value)) {
    throw new Error('CUA action must be a plain object.');
  }
  const actionType = value.type;
  if (typeof actionType !== 'string' || !(CUA_ACTION_TYPES as readonly string[]).includes(actionType)) {
    throw new Error(`Unsupported CUA action type "${String(actionType)}".`);
  }
  const typed = actionType as CuaActionType;
  const allowedKeys = ALLOWED_KEYS_BY_TYPE[typed];
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      throw new Error(`CUA action "${typed}" does not permit field "${key}".`);
    }
  }
  const rationale = validateRationale(value.rationale);

  switch (typed) {
    case 'click':
    case 'double_click':
    case 'right_click': {
      const { point, monitorId } = validatePoint(value);
      return { type: typed, point, monitorId, rationale };
    }
    case 'type': {
      if (typeof value.text !== 'string' || value.text.length < 1 || value.text.length > MAX_TYPE_CHARS) {
        throw new Error(`CUA type action text must contain 1–${MAX_TYPE_CHARS} characters.`);
      }
      return { type: 'type', text: value.text, rationale };
    }
    case 'press_key': {
      if (!Array.isArray(value.keys) || value.keys.length < 1 || value.keys.length > 4) {
        throw new Error('CUA press_key action requires 1–4 keys.');
      }
      const keys = value.keys.map(item => {
        if (typeof item !== 'string' || !SAFE_KEY_PATTERN.test(item)) {
          throw new Error(`CUA key "${String(item)}" is not in the supported key allowlist.`);
        }
        return item;
      });
      return { type: 'press_key', keys, rationale };
    }
    case 'scroll': {
      const { point, monitorId } = validatePoint(value);
      const deltaX = value.deltaX === undefined ? 0 : value.deltaX;
      const deltaY = value.deltaY === undefined ? 0 : value.deltaY;
      if (typeof deltaX !== 'number' || !Number.isFinite(deltaX) || Math.abs(deltaX) > MAX_SCROLL_DELTA) {
        throw new Error(`CUA scroll deltaX must be between -${MAX_SCROLL_DELTA} and ${MAX_SCROLL_DELTA}.`);
      }
      if (typeof deltaY !== 'number' || !Number.isFinite(deltaY) || Math.abs(deltaY) > MAX_SCROLL_DELTA) {
        throw new Error(`CUA scroll deltaY must be between -${MAX_SCROLL_DELTA} and ${MAX_SCROLL_DELTA}.`);
      }
      return { type: 'scroll', point, monitorId, deltaX: Math.round(deltaX), deltaY: Math.round(deltaY), rationale };
    }
    case 'wait': {
      if (typeof value.durationMs !== 'number' || !Number.isFinite(value.durationMs) || value.durationMs < 50 || value.durationMs > MAX_WAIT_MS) {
        throw new Error(`CUA wait durationMs must be between 50 and ${MAX_WAIT_MS}.`);
      }
      return { type: 'wait', durationMs: Math.round(value.durationMs), rationale };
    }
    case 'done': {
      if (typeof value.summary !== 'string' || !value.summary.trim() || value.summary.length > MAX_SUMMARY_CHARS) {
        throw new Error(`CUA done summary must contain 1–${MAX_SUMMARY_CHARS} characters.`);
      }
      return { type: 'done', summary: value.summary.trim(), rationale };
    }
    case 'fail': {
      if (typeof value.reason !== 'string' || !value.reason.trim() || value.reason.length > MAX_SUMMARY_CHARS) {
        throw new Error(`CUA fail reason must contain 1–${MAX_SUMMARY_CHARS} characters.`);
      }
      return { type: 'fail', reason: value.reason.trim(), rationale };
    }
  }
}

export function describeCuaActionSignature(action: CuaValidatedAction): string {
  switch (action.type) {
    case 'click':
    case 'double_click':
    case 'right_click':
      return `${action.type}:${action.monitorId}:${action.point.x.toFixed(3)},${action.point.y.toFixed(3)}`;
    case 'scroll':
      return `scroll:${action.monitorId}:${action.point.x.toFixed(3)},${action.point.y.toFixed(3)}:${action.deltaX},${action.deltaY}`;
    case 'type':
      return `type:${action.text.slice(0, 64)}`;
    case 'press_key':
      return `press_key:${action.keys.join('+')}`;
    case 'wait':
      return `wait:${action.durationMs}`;
    case 'done':
      return `done:${action.summary.slice(0, 64)}`;
    case 'fail':
      return `fail:${action.reason.slice(0, 64)}`;
  }
}

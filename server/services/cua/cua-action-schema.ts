export type CuaAction =
  | { type: 'click' | 'double_click' | 'right_click'; x: number; y: number; monitorId?: string; targetLabel?: string }
  | { type: 'type'; text: string }
  | { type: 'press_key'; key: string }
  | { type: 'scroll'; x: number; y: number; deltaX?: number; deltaY: number; monitorId?: string }
  | { type: 'wait'; milliseconds: number }
  | { type: 'done'; summary: string }
  | { type: 'fail'; reason: string };

const ACTION_KEYS: Record<CuaAction['type'], Set<string>> = {
  click: new Set(['type','x','y','monitorId','targetLabel']),
  double_click: new Set(['type','x','y','monitorId','targetLabel']),
  right_click: new Set(['type','x','y','monitorId','targetLabel']),
  type: new Set(['type','text']),
  press_key: new Set(['type','key']),
  scroll: new Set(['type','x','y','deltaX','deltaY','monitorId']),
  wait: new Set(['type','milliseconds']),
  done: new Set(['type','summary']),
  fail: new Set(['type','reason']),
};
const SAFE_KEYS = new Set(['ENTER','ESC','TAB','SPACE','BACKSPACE','DELETE','HOME','END','PAGEUP','PAGEDOWN','ARROWUP','ARROWDOWN','ARROWLEFT','ARROWRIGHT','CTRL+L','CTRL+F','CTRL+C','CTRL+V','CTRL+Z','CTRL+Y','ALT+TAB','SHIFT+TAB']);

export function validateCuaAction(value: unknown): CuaAction {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('CUA action must be a JSON object.');
  const item = value as Record<string, unknown>;
  const type = item.type;
  if (typeof type !== 'string' || !Object.hasOwn(ACTION_KEYS, type)) throw new Error('Unsupported CUA action type.');
  if (Object.keys(item).some(key => !ACTION_KEYS[type as CuaAction['type']].has(key))) throw new Error('CUA action contains unsupported fields.');
  const coordinate = (key: 'x' | 'y') => { const value = item[key]; return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1; };
  if (type === 'click' || type === 'double_click' || type === 'right_click') {
    if (!coordinate('x') || !coordinate('y')) throw new Error('Click coordinates must be normalized to the 0–1 range.');
    if (item.monitorId !== undefined && (typeof item.monitorId !== 'string' || item.monitorId.length > 80)) throw new Error('Invalid monitor identifier.');
    if (item.targetLabel !== undefined && (typeof item.targetLabel !== 'string' || item.targetLabel.length > 160)) throw new Error('Invalid click target label.');
  } else if (type === 'type') {
    if (typeof item.text !== 'string' || !item.text.length || item.text.length > 2000) throw new Error('Typed text must contain 1–2000 characters.');
  } else if (type === 'press_key') {
    if (typeof item.key !== 'string' || !SAFE_KEYS.has(item.key.toUpperCase())) throw new Error('The requested key or key combination is not allowed.');
  } else if (type === 'scroll') {
    if (!coordinate('x') || !coordinate('y') || typeof item.deltaY !== 'number' || !Number.isFinite(item.deltaY) || Math.abs(item.deltaY) > 1200) throw new Error('Scroll coordinates or vertical delta are invalid.');
    if (item.deltaX !== undefined && (typeof item.deltaX !== 'number' || !Number.isFinite(item.deltaX) || Math.abs(item.deltaX) > 1200)) throw new Error('Horizontal scroll delta is invalid.');
  } else if (type === 'wait') {
    if (typeof item.milliseconds !== 'number' || !Number.isInteger(item.milliseconds) || item.milliseconds < 100 || item.milliseconds > 10000) throw new Error('CUA waits must be between 100 ms and 10 seconds.');
  } else if (type === 'done') {
    if (typeof item.summary !== 'string' || !item.summary.trim() || item.summary.length > 500) throw new Error('Completion summary must contain 1–500 characters.');
  } else if (type === 'fail') {
    if (typeof item.reason !== 'string' || !item.reason.trim() || item.reason.length > 500) throw new Error('Failure reason must contain 1–500 characters.');
  }
  return JSON.parse(JSON.stringify(item)) as CuaAction;
}

import type { CuaAction } from './cua-action-schema.ts';
import type { CuaPoint } from './cua-coordinate-normalizer.ts';

export interface CuaInputProvider {
  click(point: CuaPoint, button: 'left' | 'right', doubleClick: boolean, signal?: AbortSignal): Promise<void>;
  type(text: string, signal?: AbortSignal): Promise<void>;
  pressKey(key: string, signal?: AbortSignal): Promise<void>;
  scroll(point: CuaPoint, deltaX: number, deltaY: number, signal?: AbortSignal): Promise<void>;
  wait(milliseconds: number, signal?: AbortSignal): Promise<void>;
}
export async function executeCuaAction(action: CuaAction, input: CuaInputProvider, point?: CuaPoint, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) throw new Error('CUA action was interrupted.');
  if (['click', 'double_click', 'right_click', 'scroll'].includes(action.type) && !point) throw new Error('Coordinate-based CUA action requires a normalized target point.');
  switch (action.type) {
    case 'click': await input.click(point!, 'left', false, signal); return;
    case 'double_click': await input.click(point!, 'left', true, signal); return;
    case 'right_click': await input.click(point!, 'right', false, signal); return;
    case 'type': await input.type(action.text, signal); return;
    case 'press_key': await input.pressKey(action.key.toUpperCase(), signal); return;
    case 'scroll': await input.scroll(point!, action.deltaX ?? 0, action.deltaY, signal); return;
    case 'wait': await input.wait(action.milliseconds, signal); return;
    case 'done':
    case 'fail': return;
  }
}

import type { CuaCapturedFrame } from './cua-screen-capture.ts';
import type { CuaAction } from './cua-action-schema.ts';
import type { CuaAccessibilityNode } from './cua-accessibility.ts';

export interface CuaVisionObservation {
  summary: string;
  action: unknown;
  targetLabel?: string;
  confidence: number;
  sensitiveRegion?: boolean;
}
export interface CuaVisionProvider {
  observe(input: { frames: readonly CuaCapturedFrame[]; accessibility: readonly CuaAccessibilityNode[]; userGoal: string }, signal?: AbortSignal): Promise<CuaVisionObservation>;
}
export type { CuaAction };

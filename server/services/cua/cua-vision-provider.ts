import type { CuaFrameSnapshot } from './cua-screen-analysis.ts';
import type { CuaAccessibilitySnapshot } from './cua-accessibility.ts';
import type { CuaRedactionRegion } from './cua-redaction.ts';

export interface CuaVisionRequest {
  goal: string;
  step: number;
  maxSteps: number;
  recentFrames: readonly CuaFrameSnapshot[];
  redactionRegions: readonly CuaRedactionRegion[];
  accessibility: CuaAccessibilitySnapshot | null;
  signal?: AbortSignal;
}

export interface CuaVisionProvider {
  readonly available: boolean;
  readonly providerName: string;
  readonly unavailableReason: string | null;
  /** Must return raw untrusted proposal; CUA orchestrator validates schema independently. */
  proposeNextAction(request: CuaVisionRequest): Promise<unknown>;
}

export function createUnavailableVisionProvider(
  reason = 'No CUA vision-action model provider is configured. External providers are never called silently.',
): CuaVisionProvider {
  return {
    available: false,
    providerName: 'unavailable',
    unavailableReason: reason,
    async proposeNextAction() {
      throw new Error(reason);
    },
  };
}

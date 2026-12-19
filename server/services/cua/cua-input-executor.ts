import type { CuaValidatedAction } from './cua-action-schema.ts';
import type { CuaResolvedPoint } from './cua-coordinate-normalizer.ts';

export interface CuaExecutionResult {
  executed: boolean;
  dryRun: boolean;
  detail: string;
}

export interface CuaInputExecutor {
  readonly available: boolean;
  readonly dryRun: boolean;
  readonly providerName: string;
  readonly unavailableReason: string | null;
  execute(
    action: CuaValidatedAction,
    resolvedPoint: CuaResolvedPoint | null,
    signal?: AbortSignal,
  ): Promise<CuaExecutionResult>;
}

/**
 * Default truthful fallback when no native OS input adapter is installed or approved.
 */
export function createUnavailableInputExecutor(
  reason = 'No native OS input-control package is installed or approved. CUA cannot move the cursor or inject keystrokes.',
): CuaInputExecutor {
  return {
    available: false,
    dryRun: false,
    providerName: 'unavailable',
    unavailableReason: reason,
    async execute() {
      throw new Error(reason);
    },
  };
}

/**
 * Explicitly labelled dry-run executor for automated tests and plan verification.
 * Never performs any OS-level mouse or keyboard input.
 */
export function createDryRunInputExecutor(): CuaInputExecutor {
  return {
    available: true,
    dryRun: true,
    providerName: 'dry-run',
    unavailableReason: null,
    async execute(action, resolvedPoint) {
      const target = resolvedPoint ? ` @ (${resolvedPoint.logicalX}, ${resolvedPoint.logicalY}) [${resolvedPoint.monitorId}]` : '';
      return {
        executed: false,
        dryRun: true,
        detail: `Dry-run validated "${action.type}"${target}. No OS input was sent.`,
      };
    },
  };
}

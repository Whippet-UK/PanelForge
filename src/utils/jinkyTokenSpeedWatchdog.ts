/**
 * Jinky token-speed stall watchdog (Phase 23).
 *
 * Truthful-telemetry rule: this module never estimates speed. A speed is "measured" only when the
 * llama.cpp server itself reports it for the current response (`timings.predicted_per_second` with a
 * `timings.predicted_n` token count). When the provider reports nothing, the state is `unmeasured`
 * and no number is shown. A stall is a directly observed fact (no stream activity for a period) and
 * never carries a speed value.
 */

/** Default slow-generation threshold from the Phase 23 requirement (measured tokens per second). */
export const JINKY_SLOW_TOKEN_SPEED_THRESHOLD = 10;

export type TokenSpeedState = 'waiting' | 'unmeasured' | 'ok' | 'slow' | 'stalled';

export interface TokenSpeedWatchdogOptions {
  /** Speeds strictly below this are slow. Default 10 tokens/s. */
  thresholdTokensPerSecond?: number;
  /** Ignore provider speeds until this many tokens exist (early readings are noisy). Default 16. */
  minTokens?: number;
  /** Consecutive slow provider readings required before reporting `slow`. Default 3. */
  consecutiveSlowSamples?: number;
  /** Milliseconds without any stream activity, once streaming has started, that count as a stall. Default 20000. */
  stallAfterMs?: number;
}

export interface TokenSpeedAssessment {
  state: TokenSpeedState;
  /** Latest provider-measured speed, or null when none has been reported. Always null when stalled. */
  measuredTokensPerSecond: number | null;
  detail: string;
}

export interface ProviderTimings {
  predicted_n?: unknown;
  predicted_per_second?: unknown;
}

export interface TokenSpeedWatchdog {
  /** Record a stream event that proves the response is progressing (content or reasoning chunk). */
  noteActivity(atMs: number): void;
  /** Record provider timings carried by a stream chunk. Non-finite or missing values are ignored. */
  observeTimings(atMs: number, timings: ProviderTimings | null | undefined): void;
  /** Evaluate the current state; pass the current clock so a silent stream can be detected. */
  assess(nowMs: number): TokenSpeedAssessment;
  reset(): void;
}

const finitePositive = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

export function createTokenSpeedWatchdog(options: TokenSpeedWatchdogOptions = {}): TokenSpeedWatchdog {
  const threshold = finitePositive(options.thresholdTokensPerSecond) ?? JINKY_SLOW_TOKEN_SPEED_THRESHOLD;
  const minTokens = finitePositive(options.minTokens) ?? 16;
  const requiredSlow = Math.max(1, Math.floor(finitePositive(options.consecutiveSlowSamples) ?? 3));
  const stallAfterMs = finitePositive(options.stallAfterMs) ?? 20_000;

  let lastActivityAt: number | null = null;
  let lastPredictedN = -1;
  let latestSpeed: number | null = null;
  let consecutiveSlow = 0;

  return {
    noteActivity(atMs) {
      if (!Number.isFinite(atMs)) return;
      lastActivityAt = lastActivityAt === null ? atMs : Math.max(lastActivityAt, atMs);
    },
    observeTimings(atMs, timings) {
      if (!timings || !Number.isFinite(atMs)) return;
      const predictedN = finitePositive(timings.predicted_n);
      const speed = finitePositive(timings.predicted_per_second);
      // A new provider token count is itself proof of progress.
      if (predictedN !== null && predictedN > lastPredictedN) {
        lastPredictedN = predictedN;
        lastActivityAt = lastActivityAt === null ? atMs : Math.max(lastActivityAt, atMs);
      }
      if (speed === null || predictedN === null || predictedN < minTokens) return;
      latestSpeed = speed;
      consecutiveSlow = speed < threshold ? consecutiveSlow + 1 : 0;
    },
    assess(nowMs) {
      if (lastActivityAt === null) {
        return { state: 'waiting', measuredTokensPerSecond: null, detail: 'No response data has arrived yet.' };
      }
      const silentMs = nowMs - lastActivityAt;
      if (Number.isFinite(silentMs) && silentMs >= stallAfterMs) {
        return {
          state: 'stalled',
          measuredTokensPerSecond: null,
          detail: `No response data for ${Math.round(silentMs / 1000)} s. This is a directly observed gap, not a speed measurement.`,
        };
      }
      if (latestSpeed === null) {
        return { state: 'unmeasured', measuredTokensPerSecond: null, detail: 'The model server has not reported a measured speed for this response yet.' };
      }
      if (consecutiveSlow >= requiredSlow) {
        return {
          state: 'slow',
          measuredTokensPerSecond: latestSpeed,
          detail: `Server-measured ${latestSpeed.toFixed(1)} tokens/s, below ${threshold} tokens/s for ${consecutiveSlow} consecutive readings.`,
        };
      }
      return { state: 'ok', measuredTokensPerSecond: latestSpeed, detail: `Server-measured ${latestSpeed.toFixed(1)} tokens/s.` };
    },
    reset() {
      lastActivityAt = null;
      lastPredictedN = -1;
      latestSpeed = null;
      consecutiveSlow = 0;
    },
  };
}

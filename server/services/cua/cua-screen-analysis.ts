import { createHash } from 'node:crypto';

export const CUA_MAX_ROLLING_FRAMES = 3;

export interface CuaFrameSnapshot {
  frameId: string;
  monitorId: string;
  capturedAt: string;
  width: number;
  height: number;
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  bytes: Buffer;
  sha256: string;
  activeWindowTitle: string | null;
}

export function computeFrameSha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Lightweight deterministic byte-difference ratio between two equal-or-unequal frame buffers.
 * Used for smart waits and stuck-state checks without claiming computer-vision semantics.
 */
export function computeFrameDiffRatio(previous: Buffer, next: Buffer): number {
  if (previous.length === 0 && next.length === 0) return 0;
  if (previous.equals(next)) return 0;
  const minLen = Math.min(previous.length, next.length);
  const maxLen = Math.max(previous.length, next.length);
  if (maxLen === 0) return 0;
  const stride = Math.max(1, Math.floor(minLen / 4096));
  let sampled = 0;
  let changed = 0;
  for (let i = 0; i < minLen; i += stride) {
    sampled += 1;
    if (previous[i] !== next[i]) changed += 1;
  }
  const lengthDelta = (maxLen - minLen) / maxLen;
  const sampleDelta = sampled > 0 ? changed / sampled : 0;
  return Number(Math.min(1, Math.max(lengthDelta, sampleDelta)).toFixed(4));
}

/** Keeps strictly the latest 2–3 captured frames for rolling CUA context. */
export class CuaRollingFrameBuffer {
  private readonly maxFrames: number;
  private frames: CuaFrameSnapshot[] = [];

  constructor(maxFrames = CUA_MAX_ROLLING_FRAMES) {
    this.maxFrames = Math.max(1, Math.min(CUA_MAX_ROLLING_FRAMES, Math.floor(maxFrames)));
  }

  push(frame: CuaFrameSnapshot): void {
    this.frames.push(frame);
    if (this.frames.length > this.maxFrames) {
      this.frames = this.frames.slice(this.frames.length - this.maxFrames);
    }
  }

  latest(): CuaFrameSnapshot | null {
    return this.frames.length ? this.frames[this.frames.length - 1] : null;
  }

  all(): readonly CuaFrameSnapshot[] {
    return [...this.frames];
  }

  clear(): void {
    this.frames = [];
  }
}

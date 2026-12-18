import { createHash } from 'node:crypto';
import type { CuaCapturedFrame } from './cua-screen-capture.ts';

export interface CuaFrameSignature { frameId: string; sha256: string; sampledBytes: number; changed: boolean | null; }
export function summarizeFrameChange(frame: CuaCapturedFrame, previous?: CuaCapturedFrame): CuaFrameSignature {
  const bytes = Buffer.from(frame.imageBase64, 'base64');
  const digest = createHash('sha256').update(bytes).digest('hex');
  if (!previous) return { frameId: frame.id, sha256: digest, sampledBytes: bytes.length, changed: null };
  const previousBytes = Buffer.from(previous.imageBase64, 'base64');
  const changed = bytes.length !== previousBytes.length || digest !== createHash('sha256').update(previousBytes).digest('hex');
  return { frameId: frame.id, sha256: digest, sampledBytes: bytes.length, changed };
}

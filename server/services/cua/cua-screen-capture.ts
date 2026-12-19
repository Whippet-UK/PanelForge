import type { CuaMonitorDescriptor } from './cua-coordinate-normalizer.ts';
import type { CuaFrameSnapshot } from './cua-screen-analysis.ts';

export interface CuaScreenCaptureAdapter {
  readonly available: boolean;
  readonly providerName: string;
  readonly unavailableReason: string | null;
  listMonitors(): Promise<CuaMonitorDescriptor[]>;
  captureFrame(monitorId: string, signal?: AbortSignal): Promise<CuaFrameSnapshot>;
  getPointerPosition?(): Promise<{ logicalX: number; logicalY: number } | null>;
}

/**
 * Default truthful fallback when no native screen-capture driver
 * (e.g. an explicitly approved Windows capture package) is installed.
 */
export function createUnavailableScreenCaptureAdapter(
  reason = 'No native screen-capture package is installed or approved. CUA cannot capture desktop frames in this environment.',
): CuaScreenCaptureAdapter {
  return {
    available: false,
    providerName: 'unavailable',
    unavailableReason: reason,
    async listMonitors() {
      return [];
    },
    async captureFrame() {
      throw new Error(reason);
    },
    async getPointerPosition() {
      return null;
    },
  };
}

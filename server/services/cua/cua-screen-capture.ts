export interface CuaDisplayBounds { x: number; y: number; width: number; height: number; scaleFactor: number; }
export interface CuaCapturedFrame {
  id: string;
  capturedAt: string;
  monitorId: string;
  bounds: CuaDisplayBounds;
  imageBase64: string;
  /** True only after sensitive screen regions have been masked on-device. */
  redactionApplied: boolean;
  redactedRegions: number;
}
export interface CuaScreenCaptureProvider {
  listDisplays(signal?: AbortSignal): Promise<Array<{ id: string; bounds: CuaDisplayBounds }>>;
  capture(monitorId: string, signal?: AbortSignal): Promise<CuaCapturedFrame>;
}

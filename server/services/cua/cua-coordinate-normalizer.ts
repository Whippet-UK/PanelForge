import type { CuaNormalizedPoint } from './cua-action-schema.ts';

export interface CuaMonitorDescriptor {
  id: string;
  /** Logical virtual-desktop origin (may be negative on left/top secondary monitors). */
  originX: number;
  originY: number;
  logicalWidth: number;
  logicalHeight: number;
  /** DPI scale factor (e.g. 1.0, 1.25, 1.5, 2.0). */
  scaleFactor: number;
  primary: boolean;
}

export interface CuaResolvedPoint {
  monitorId: string;
  logicalX: number;
  logicalY: number;
  physicalX: number;
  physicalY: number;
  scaleFactor: number;
}

export function validateMonitorDescriptor(monitor: CuaMonitorDescriptor): void {
  if (!monitor.id || typeof monitor.id !== 'string') {
    throw new Error('Monitor descriptor requires a valid id.');
  }
  if (!Number.isFinite(monitor.originX) || !Number.isFinite(monitor.originY)) {
    throw new Error('Monitor origin coordinates must be finite numbers.');
  }
  if (!Number.isFinite(monitor.logicalWidth) || monitor.logicalWidth < 1 || !Number.isFinite(monitor.logicalHeight) || monitor.logicalHeight < 1) {
    throw new Error('Monitor logical dimensions must be positive.');
  }
  if (!Number.isFinite(monitor.scaleFactor) || monitor.scaleFactor <= 0 || monitor.scaleFactor > 6) {
    throw new Error('Monitor scaleFactor must be between 0 (exclusive) and 6.');
  }
}

export function findMonitor(monitors: readonly CuaMonitorDescriptor[], monitorId: string): CuaMonitorDescriptor {
  if (!monitors.length) throw new Error('No monitor descriptors are available.');
  const target = monitorId === 'primary'
    ? monitors.find(item => item.primary) ?? monitors[0]
    : monitors.find(item => item.id === monitorId);
  if (!target) {
    throw new Error(`Unknown CUA target monitor "${monitorId}".`);
  }
  validateMonitorDescriptor(target);
  return target;
}

/**
 * Convert a normalized [0, 1] coordinate into clamped logical and physical
 * desktop coordinates for the selected monitor and DPI scale factor.
 */
export function denormalizeCuaPoint(
  point: CuaNormalizedPoint,
  monitors: readonly CuaMonitorDescriptor[],
  monitorId = 'primary',
): CuaResolvedPoint {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) {
    throw new Error('Normalized CUA coordinates must be finite values within [0, 1].');
  }
  const monitor = findMonitor(monitors, monitorId);
  const localLogicalX = Math.min(monitor.logicalWidth - 1, Math.max(0, Math.round(point.x * (monitor.logicalWidth - 1))));
  const localLogicalY = Math.min(monitor.logicalHeight - 1, Math.max(0, Math.round(point.y * (monitor.logicalHeight - 1))));
  const logicalX = Math.round(monitor.originX + localLogicalX);
  const logicalY = Math.round(monitor.originY + localLogicalY);
  const physicalX = Math.round(logicalX * monitor.scaleFactor);
  const physicalY = Math.round(logicalY * monitor.scaleFactor);
  return {
    monitorId: monitor.id,
    logicalX,
    logicalY,
    physicalX,
    physicalY,
    scaleFactor: monitor.scaleFactor,
  };
}

/**
 * Convert a logical virtual-desktop coordinate back into normalized [0, 1] space
 * on its containing monitor (used for mouse-movement interruption & audit markers).
 */
export function normalizeCuaPoint(
  logicalX: number,
  logicalY: number,
  monitor: CuaMonitorDescriptor,
): CuaNormalizedPoint {
  validateMonitorDescriptor(monitor);
  const clampedX = Math.min(monitor.logicalWidth - 1, Math.max(0, logicalX - monitor.originX));
  const clampedY = Math.min(monitor.logicalHeight - 1, Math.max(0, logicalY - monitor.originY));
  return {
    x: monitor.logicalWidth > 1 ? Number((clampedX / (monitor.logicalWidth - 1)).toFixed(6)) : 0,
    y: monitor.logicalHeight > 1 ? Number((clampedY / (monitor.logicalHeight - 1)).toFixed(6)) : 0,
  };
}

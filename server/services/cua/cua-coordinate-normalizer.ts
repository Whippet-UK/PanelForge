/** Bounds are physical virtual-desktop pixels after OS DPI scaling; scaleFactor is retained for diagnostics and is not applied twice. */
export interface CuaMonitor {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  scaleFactor: number;
}
export interface CuaPoint { x: number; y: number; monitorId: string; }

export function normalizeCuaPoint(point: { x: number; y: number; monitorId?: string }, monitors: readonly CuaMonitor[]): CuaPoint {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) throw new Error('Normalized CUA point is outside the 0–1 range.');
  const monitor = point.monitorId ? monitors.find(item => item.id === point.monitorId) : monitors[0];
  if (!monitor) throw new Error('The selected display is not available.');
  if (![monitor.x, monitor.y, monitor.width, monitor.height, monitor.scaleFactor].every(Number.isFinite) ||
      monitor.width <= 0 || monitor.height <= 0 || monitor.scaleFactor <= 0) throw new Error('Display geometry is invalid.');
  return {
    x: Math.round(monitor.x + point.x * monitor.width),
    y: Math.round(monitor.y + point.y * monitor.height),
    monitorId: monitor.id,
  };
}

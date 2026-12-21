/**
 * Live Telemetry Matrix — pure layout, persistence and freshness logic (Phase 23).
 *
 * The matrix is a user-arranged grid of tiles, each bound to one real sensor id.
 * This module holds no React and no timers so it can be unit-tested directly.
 *
 * Truthful-telemetry rules (AGENTS.md):
 *  - A tile never shows a number unless a real reading exists for its sensor.
 *  - A reading older than MATRIX_STALE_AFTER_MS is labelled stale and its value is withheld
 *    from the "live" presentation; it is never refreshed, interpolated or estimated.
 *  - Sparkline points come only from the reading's recorded history. Nothing is synthesised.
 */

export type MatrixTileSize = 'compact' | 'wide';
export type MatrixLayoutMode = 'grid' | 'canvas';

export const CANVAS_DEFAULT_TILE_W = 210;
export const CANVAS_DEFAULT_WIDE_W = 432;
export const CANVAS_DEFAULT_TILE_H = 148;
export const CANVAS_MIN_TILE_W = 160;
export const CANVAS_MIN_TILE_H = 124;
export const CANVAS_MAX_X = 2400;
export const CANVAS_MAX_Y = 2400;
export const CANVAS_MAX_W = 640;
export const CANVAS_MAX_H = 420;
export const CANVAS_GAP = 12;

export interface MatrixTile {
  sensorId: string;
  size: MatrixTileSize;
  x?: number;
  y?: number;
  w?: number;
  h?: number;
}

export interface MatrixLayout {
  version: 1;
  mode?: MatrixLayoutMode;
  tiles: MatrixTile[];
}

export const TELEMETRY_MATRIX_STORAGE_KEY = 'panelforge.telemetryMatrix.v1';
export const MATRIX_MAX_TILES = 24;
/** Matches the stale-reading rule already used by the Power & Electricity estimator. */
export const MATRIX_STALE_AFTER_MS = 10_000;
const MAX_SENSOR_ID_LENGTH = 200;

/** Default tiles. Every id here must exist in SENSOR_DEFINITIONS (enforced by a unit test). */
export const DEFAULT_MATRIX_SENSOR_IDS: readonly string[] = [
  'cpu.package_temp',
  'cpu.load_total',
  'cpu.package_power',
  'gpu.core_temp',
  'gpu.load',
  'gpu.vram_used',
  'gpu.power',
  'ram.used_pct',
];

export function createDefaultMatrixLayout(): MatrixLayout {
  return {
    version: 1,
    tiles: DEFAULT_MATRIX_SENSOR_IDS.map((sensorId) => ({ sensorId, size: 'compact' as const })),
  };
}

function isValidSensorId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_SENSOR_ID_LENGTH;
}

/**
 * Coerces untrusted stored data into a valid layout. Unknown shapes fall back to the default
 * layout. An explicitly empty (but well-formed) layout is kept, because a user may remove every
 * tile on purpose. Sensor ids are NOT checked against the live catalogue: a discovered sensor
 * may be temporarily absent, and its tile then honestly shows "unavailable".
 */
export function normalizeMatrixLayout(raw: unknown): MatrixLayout {
  if (!raw || typeof raw !== 'object' || (raw as { version?: unknown }).version !== 1) {
    return createDefaultMatrixLayout();
  }
  const rawTiles = (raw as { tiles?: unknown }).tiles;
  if (!Array.isArray(rawTiles)) return createDefaultMatrixLayout();

  const rawMode = (raw as { mode?: unknown }).mode;
  const mode: MatrixLayoutMode | undefined = rawMode === 'canvas' ? 'canvas' : undefined;

  const seen = new Set<string>();
  const tiles: MatrixTile[] = [];
  for (const item of rawTiles) {
    if (tiles.length >= MATRIX_MAX_TILES) break;
    if (!item || typeof item !== 'object') continue;
    const { sensorId, size, x, y, w, h } = item as {
      sensorId?: unknown;
      size?: unknown;
      x?: unknown;
      y?: unknown;
      w?: unknown;
      h?: unknown;
    };
    if (!isValidSensorId(sensorId) || seen.has(sensorId)) continue;
    seen.add(sensorId);
    const tile: MatrixTile = { sensorId, size: size === 'wide' ? 'wide' : 'compact' };
    if (typeof x === 'number' && Number.isFinite(x)) tile.x = Math.round(Math.max(0, Math.min(CANVAS_MAX_X, x)));
    if (typeof y === 'number' && Number.isFinite(y)) tile.y = Math.round(Math.max(0, Math.min(CANVAS_MAX_Y, y)));
    if (typeof w === 'number' && Number.isFinite(w)) tile.w = Math.round(Math.max(CANVAS_MIN_TILE_W, Math.min(CANVAS_MAX_W, w)));
    if (typeof h === 'number' && Number.isFinite(h)) tile.h = Math.round(Math.max(CANVAS_MIN_TILE_H, Math.min(CANVAS_MAX_H, h)));
    tiles.push(tile);
  }
  return mode ? { version: 1, mode, tiles } : { version: 1, tiles };
}

/** Moves a tile; indices are clamped. Returns the same object when nothing changes. */
export function moveMatrixTile(layout: MatrixLayout, fromIndex: number, toIndex: number): MatrixLayout {
  const count = layout.tiles.length;
  if (!Number.isInteger(fromIndex) || !Number.isInteger(toIndex)) return layout;
  if (fromIndex < 0 || fromIndex >= count) return layout;
  const target = Math.max(0, Math.min(count - 1, toIndex));
  if (target === fromIndex) return layout;
  const tiles = layout.tiles.slice();
  const [moved] = tiles.splice(fromIndex, 1);
  tiles.splice(target, 0, moved);
  return { ...layout, tiles };
}

/** Keyboard-friendly relative move (delta -1 = earlier, +1 = later). */
export function moveMatrixTileBy(layout: MatrixLayout, sensorId: string, delta: number): MatrixLayout {
  const index = layout.tiles.findIndex((tile) => tile.sensorId === sensorId);
  if (index < 0) return layout;
  return moveMatrixTile(layout, index, index + delta);
}

export function addMatrixTile(layout: MatrixLayout, sensorId: string): MatrixLayout {
  if (!isValidSensorId(sensorId)) return layout;
  if (layout.tiles.length >= MATRIX_MAX_TILES) return layout;
  if (layout.tiles.some((tile) => tile.sensorId === sensorId)) return layout;
  return { ...layout, tiles: [...layout.tiles, { sensorId, size: 'compact' }] };
}

export function removeMatrixTile(layout: MatrixLayout, sensorId: string): MatrixLayout {
  if (!layout.tiles.some((tile) => tile.sensorId === sensorId)) return layout;
  return { ...layout, tiles: layout.tiles.filter((tile) => tile.sensorId !== sensorId) };
}

export function setMatrixTileSize(layout: MatrixLayout, sensorId: string, size: MatrixTileSize): MatrixLayout {
  const index = layout.tiles.findIndex((tile) => tile.sensorId === sensorId);
  if (index < 0 || layout.tiles[index].size === size) return layout;
  const tiles = layout.tiles.slice();
  tiles[index] = { ...tiles[index], size };
  return { ...layout, tiles };
}

/** Assigns non-overlapping default canvas coordinates to any tile missing x/y/w/h. */
export function ensureCanvasPositions(layout: MatrixLayout, columns = 4): MatrixLayout {
  const safeCols = Math.max(1, Math.min(6, Math.floor(columns)));
  let changed = false;
  const tiles = layout.tiles.map((tile, index) => {
    const hasCoords =
      typeof tile.x === 'number' && Number.isFinite(tile.x) &&
      typeof tile.y === 'number' && Number.isFinite(tile.y) &&
      typeof tile.w === 'number' && Number.isFinite(tile.w) &&
      typeof tile.h === 'number' && Number.isFinite(tile.h);
    if (hasCoords) return tile;
    changed = true;
    const col = index % safeCols;
    const row = Math.floor(index / safeCols);
    const defaultW = tile.size === 'wide' ? CANVAS_DEFAULT_WIDE_W : CANVAS_DEFAULT_TILE_W;
    return {
      ...tile,
      x: typeof tile.x === 'number' && Number.isFinite(tile.x) ? tile.x : col * (CANVAS_DEFAULT_TILE_W + CANVAS_GAP) + CANVAS_GAP,
      y: typeof tile.y === 'number' && Number.isFinite(tile.y) ? tile.y : row * (CANVAS_DEFAULT_TILE_H + CANVAS_GAP) + CANVAS_GAP,
      w: typeof tile.w === 'number' && Number.isFinite(tile.w) ? tile.w : defaultW,
      h: typeof tile.h === 'number' && Number.isFinite(tile.h) ? tile.h : CANVAS_DEFAULT_TILE_H,
    };
  });
  return changed ? { ...layout, tiles } : layout;
}

export function setMatrixLayoutMode(layout: MatrixLayout, mode: MatrixLayoutMode): MatrixLayout {
  const current: MatrixLayoutMode = layout.mode === 'canvas' ? 'canvas' : 'grid';
  if (current === mode) return layout;
  if (mode === 'canvas') {
    return { ...ensureCanvasPositions(layout), mode: 'canvas' };
  }
  const next: MatrixLayout = { version: 1, tiles: layout.tiles };
  return next;
}

export function setMatrixTilePosition(layout: MatrixLayout, sensorId: string, x: number, y: number): MatrixLayout {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return layout;
  const index = layout.tiles.findIndex((tile) => tile.sensorId === sensorId);
  if (index < 0) return layout;
  const nextX = Math.round(Math.max(0, Math.min(CANVAS_MAX_X, x)));
  const nextY = Math.round(Math.max(0, Math.min(CANVAS_MAX_Y, y)));
  const cur = layout.tiles[index];
  if (cur.x === nextX && cur.y === nextY) return layout;
  const tiles = layout.tiles.slice();
  tiles[index] = { ...cur, x: nextX, y: nextY };
  return { ...layout, tiles };
}

export function setMatrixTileDimensions(layout: MatrixLayout, sensorId: string, w: number, h: number): MatrixLayout {
  if (!Number.isFinite(w) || !Number.isFinite(h)) return layout;
  const index = layout.tiles.findIndex((tile) => tile.sensorId === sensorId);
  if (index < 0) return layout;
  const nextW = Math.round(Math.max(CANVAS_MIN_TILE_W, Math.min(CANVAS_MAX_W, w)));
  const nextH = Math.round(Math.max(CANVAS_MIN_TILE_H, Math.min(CANVAS_MAX_H, h)));
  const cur = layout.tiles[index];
  if (cur.w === nextW && cur.h === nextH) return layout;
  const tiles = layout.tiles.slice();
  tiles[index] = { ...cur, w: nextW, h: nextH };
  return { ...layout, tiles };
}

export function resetCanvasPositions(layout: MatrixLayout): MatrixLayout {
  const stripped: MatrixLayout = {
    ...layout,
    tiles: layout.tiles.map(({ sensorId, size }) => ({ sensorId, size })),
  };
  return ensureCanvasPositions(stripped);
}

/** True when the layout differs from the shipped default (used to enable the Reset button). */
export function isDefaultMatrixLayout(layout: MatrixLayout): boolean {
  if (layout.mode === 'canvas') return false;
  const def = createDefaultMatrixLayout();
  return (
    layout.tiles.length === def.tiles.length &&
    layout.tiles.every(
      (tile, i) =>
        tile.sensorId === def.tiles[i].sensorId &&
        tile.size === def.tiles[i].size &&
        tile.x === undefined &&
        tile.y === undefined &&
        tile.w === undefined &&
        tile.h === undefined,
    )
  );
}

/** Minimal Storage surface so persistence can be tested without a browser. */
export interface MatrixStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function defaultStorage(): MatrixStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch {
    // Storage can be blocked; fall through to null.
  }
  return null;
}

export function loadMatrixLayout(storage: MatrixStorageLike | null = defaultStorage()): MatrixLayout {
  if (!storage) return createDefaultMatrixLayout();
  try {
    const raw = storage.getItem(TELEMETRY_MATRIX_STORAGE_KEY);
    if (!raw) return createDefaultMatrixLayout();
    return normalizeMatrixLayout(JSON.parse(raw));
  } catch {
    return createDefaultMatrixLayout();
  }
}

/** Returns true only when the write actually succeeded, so the UI never claims a save that failed. */
export function saveMatrixLayout(layout: MatrixLayout, storage: MatrixStorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(TELEMETRY_MATRIX_STORAGE_KEY, JSON.stringify(normalizeMatrixLayout(layout)));
    return true;
  } catch {
    return false;
  }
}

export type MatrixTileFreshness = 'live' | 'stale' | 'unavailable';

export interface MatrixTileState {
  freshness: MatrixTileFreshness;
  /** Age of the reading in ms, or null when there is no reading. Never negative. */
  ageMs: number | null;
}

/**
 * Classifies a tile from a real reading. `now` should be the telemetry snapshot timestamp so the
 * age matches what the Sensors table shows. No reading => unavailable, with no age and no value.
 */
export function getMatrixTileState(
  reading: { updatedAt: number } | undefined | null,
  now: number,
  staleAfterMs: number = MATRIX_STALE_AFTER_MS,
): MatrixTileState {
  if (!reading || !Number.isFinite(reading.updatedAt) || !Number.isFinite(now)) {
    return { freshness: 'unavailable', ageMs: null };
  }
  const ageMs = Math.max(0, now - reading.updatedAt);
  return { freshness: ageMs > staleAfterMs ? 'stale' : 'live', ageMs };
}

/** Last N finite points of a reading's own recorded history. Never pads or invents points. */
export function getMatrixSparklineValues(history: readonly number[] | undefined | null, maxPoints = 40): number[] {
  if (!history || history.length === 0) return [];
  const cap = Math.max(2, Math.floor(maxPoints));
  return history.filter((v) => Number.isFinite(v)).slice(-cap);
}

/** SVG polyline `points` string for the given values, or '' when fewer than two real points exist. */
export function buildSparklinePoints(values: readonly number[], width: number, height: number, padding = 2): string {
  if (values.length < 2 || width <= 0 || height <= 0) return '';
  let lo = Infinity;
  let hi = -Infinity;
  for (const v of values) {
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const span = hi - lo;
  const innerW = Math.max(1, width - padding * 2);
  const innerH = Math.max(1, height - padding * 2);
  return values
    .map((v, i) => {
      const x = padding + (i / (values.length - 1)) * innerW;
      const y = span === 0 ? padding + innerH / 2 : padding + (1 - (v - lo) / span) * innerH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

/** Short human-readable age, e.g. "3.2s". */
export function formatMatrixAge(ageMs: number | null): string {
  if (ageMs === null || !Number.isFinite(ageMs)) return 'no reading';
  return `${(ageMs / 1000).toFixed(1)}s`;
}

/** Structural subset of SensorThresholdRule so this module stays free of app imports. */
export interface MatrixAlertRuleLike {
  enabled: boolean;
  warnAbove?: number;
  critAbove?: number;
  warnBelow?: number;
  critBelow?: number;
}

/**
 * One-line summary of a user alert rule for a tile, e.g. "W≥80 · C≥90". Returns null when there is
 * no rule, it is disabled, or it has no finite bound, so a tile never implies an alert that is off.
 */
export function formatAlertRuleSummary(rule: MatrixAlertRuleLike | undefined | null): string | null {
  if (!rule || !rule.enabled) return null;
  const parts: string[] = [];
  const add = (prefix: string, value: number | undefined) => {
    if (typeof value === 'number' && Number.isFinite(value)) parts.push(`${prefix}${value}`);
  };
  add('W≥', rule.warnAbove);
  add('C≥', rule.critAbove);
  add('W≤', rule.warnBelow);
  add('C≤', rule.critBelow);
  return parts.length > 0 ? parts.join(' · ') : null;
}


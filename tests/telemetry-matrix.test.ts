import assert from 'node:assert/strict';
import test from 'node:test';
import { SENSOR_DEFINITIONS } from '../src/engine/telemetryEngine.ts';
import {
  DEFAULT_MATRIX_SENSOR_IDS,
  MATRIX_MAX_TILES,
  MATRIX_STALE_AFTER_MS,
  TELEMETRY_MATRIX_STORAGE_KEY,
  addMatrixTile,
  buildSparklinePoints,
  createDefaultMatrixLayout,
  formatAlertRuleSummary,
  formatMatrixAge,
  getMatrixSparklineValues,
  getMatrixTileState,
  isDefaultMatrixLayout,
  loadMatrixLayout,
  moveMatrixTile,
  moveMatrixTileBy,
  normalizeMatrixLayout,
  removeMatrixTile,
  CANVAS_MAX_X,
  CANVAS_MIN_TILE_H,
  CANVAS_MIN_TILE_W,
  resetCanvasPositions,
  saveMatrixLayout,
  setMatrixLayoutMode,
  setMatrixTileDimensions,
  setMatrixTilePosition,
  setMatrixTileSize,
  type MatrixStorageLike,
} from '../src/utils/telemetryMatrix.ts';

function memoryStorage(initial: Record<string, string> = {}): MatrixStorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

const ids = (layout: { tiles: Array<{ sensorId: string }> }) => layout.tiles.map((t) => t.sensorId);

test('default matrix only references sensors that exist in the built-in catalogue', () => {
  const known = new Set(SENSOR_DEFINITIONS.map((s) => s.id));
  for (const id of DEFAULT_MATRIX_SENSOR_IDS) assert.ok(known.has(id), `unknown default sensor ${id}`);
  assert.equal(new Set(DEFAULT_MATRIX_SENSOR_IDS).size, DEFAULT_MATRIX_SENSOR_IDS.length);
  assert.ok(isDefaultMatrixLayout(createDefaultMatrixLayout()));
});

test('normalize rejects unknown shapes, drops duplicates/bad entries, keeps deliberate empty layouts', () => {
  assert.ok(isDefaultMatrixLayout(normalizeMatrixLayout(null)));
  assert.ok(isDefaultMatrixLayout(normalizeMatrixLayout('nope')));
  assert.ok(isDefaultMatrixLayout(normalizeMatrixLayout({ version: 2, tiles: [] })));
  assert.ok(isDefaultMatrixLayout(normalizeMatrixLayout({ version: 1, tiles: 'x' })));

  const cleaned = normalizeMatrixLayout({
    version: 1,
    tiles: [
      { sensorId: 'a', size: 'wide' },
      { sensorId: 'a', size: 'compact' },
      { sensorId: '', size: 'compact' },
      { sensorId: 42 },
      null,
      { sensorId: 'b', size: 'huge' },
    ],
  });
  assert.deepEqual(cleaned.tiles, [
    { sensorId: 'a', size: 'wide' },
    { sensorId: 'b', size: 'compact' },
  ]);

  assert.deepEqual(normalizeMatrixLayout({ version: 1, tiles: [] }).tiles, []);
});

test('normalize enforces the tile cap and sensor id length', () => {
  const many = Array.from({ length: MATRIX_MAX_TILES + 10 }, (_, i) => ({ sensorId: `s${i}`, size: 'compact' }));
  assert.equal(normalizeMatrixLayout({ version: 1, tiles: many }).tiles.length, MATRIX_MAX_TILES);
  assert.equal(normalizeMatrixLayout({ version: 1, tiles: [{ sensorId: 'x'.repeat(201) }] }).tiles.length, 0);
});

test('moveMatrixTile reorders, clamps and is a no-op for invalid input', () => {
  const layout = normalizeMatrixLayout({ version: 1, tiles: ['a', 'b', 'c', 'd'].map((sensorId) => ({ sensorId, size: 'compact' })) });
  assert.deepEqual(ids(moveMatrixTile(layout, 0, 2)), ['b', 'c', 'a', 'd']);
  assert.deepEqual(ids(moveMatrixTile(layout, 3, 0)), ['d', 'a', 'b', 'c']);
  assert.deepEqual(ids(moveMatrixTile(layout, 1, 99)), ['a', 'c', 'd', 'b']);
  assert.deepEqual(ids(moveMatrixTile(layout, 2, -5)), ['c', 'a', 'b', 'd']);
  assert.equal(moveMatrixTile(layout, 1, 1), layout);
  assert.equal(moveMatrixTile(layout, -1, 0), layout);
  assert.equal(moveMatrixTile(layout, 9, 0), layout);
  assert.equal(moveMatrixTile(layout, 0.5, 1), layout);
  assert.deepEqual(ids(layout), ['a', 'b', 'c', 'd'], 'input layout is not mutated');
});

test('moveMatrixTileBy supports keyboard moves and stops at the edges', () => {
  const layout = normalizeMatrixLayout({ version: 1, tiles: ['a', 'b', 'c'].map((sensorId) => ({ sensorId, size: 'compact' })) });
  assert.deepEqual(ids(moveMatrixTileBy(layout, 'b', -1)), ['b', 'a', 'c']);
  assert.deepEqual(ids(moveMatrixTileBy(layout, 'b', 1)), ['a', 'c', 'b']);
  assert.equal(moveMatrixTileBy(layout, 'a', -1), layout);
  assert.equal(moveMatrixTileBy(layout, 'c', 1), layout);
  assert.equal(moveMatrixTileBy(layout, 'missing', 1), layout);
});

test('add, remove and resize tiles without duplicates or overflow', () => {
  let layout = normalizeMatrixLayout({ version: 1, tiles: [{ sensorId: 'a', size: 'compact' }] });
  layout = addMatrixTile(layout, 'b');
  assert.deepEqual(ids(layout), ['a', 'b']);
  assert.equal(addMatrixTile(layout, 'a'), layout, 'duplicate add is a no-op');
  assert.equal(addMatrixTile(layout, ''), layout, 'blank id is a no-op');

  layout = setMatrixTileSize(layout, 'b', 'wide');
  assert.equal(layout.tiles[1].size, 'wide');
  assert.equal(setMatrixTileSize(layout, 'b', 'wide'), layout);
  assert.equal(setMatrixTileSize(layout, 'zzz', 'wide'), layout);

  layout = removeMatrixTile(layout, 'a');
  assert.deepEqual(ids(layout), ['b']);
  assert.equal(removeMatrixTile(layout, 'a'), layout);

  let full = normalizeMatrixLayout({ version: 1, tiles: [] });
  for (let i = 0; i < MATRIX_MAX_TILES + 5; i += 1) full = addMatrixTile(full, `s${i}`);
  assert.equal(full.tiles.length, MATRIX_MAX_TILES);
});

test('persistence round-trips, falls back safely and reports failed writes honestly', () => {
  const storage = memoryStorage();
  assert.ok(isDefaultMatrixLayout(loadMatrixLayout(storage)), 'empty storage => default');

  const edited = moveMatrixTile(createDefaultMatrixLayout(), 0, 3);
  assert.equal(saveMatrixLayout(edited, storage), true);
  assert.deepEqual(loadMatrixLayout(storage), edited);

  assert.ok(isDefaultMatrixLayout(loadMatrixLayout(memoryStorage({ [TELEMETRY_MATRIX_STORAGE_KEY]: '{not json' }))));

  const throwing: MatrixStorageLike = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('quota');
    },
  };
  assert.ok(isDefaultMatrixLayout(loadMatrixLayout(throwing)));
  assert.equal(saveMatrixLayout(edited, throwing), false);
  assert.equal(saveMatrixLayout(edited, null), false);
});

test('tile freshness: no reading is unavailable; old readings are stale; ages never go negative', () => {
  const now = 1_000_000;
  assert.deepEqual(getMatrixTileState(undefined, now), { freshness: 'unavailable', ageMs: null });
  assert.deepEqual(getMatrixTileState(null, now), { freshness: 'unavailable', ageMs: null });
  assert.deepEqual(getMatrixTileState({ updatedAt: Number.NaN }, now), { freshness: 'unavailable', ageMs: null });
  assert.deepEqual(getMatrixTileState({ updatedAt: now - 2_500 }, now), { freshness: 'live', ageMs: 2_500 });
  assert.equal(getMatrixTileState({ updatedAt: now - MATRIX_STALE_AFTER_MS }, now).freshness, 'live', 'boundary is still live');
  assert.equal(getMatrixTileState({ updatedAt: now - MATRIX_STALE_AFTER_MS - 1 }, now).freshness, 'stale');
  assert.equal(getMatrixTileState({ updatedAt: now + 500 }, now).ageMs, 0);
});

test('sparkline uses only real history and never fabricates points', () => {
  assert.deepEqual(getMatrixSparklineValues(undefined), []);
  assert.deepEqual(getMatrixSparklineValues([]), []);
  assert.deepEqual(getMatrixSparklineValues([1, Number.NaN, 2, Infinity, 3]), [1, 2, 3]);
  assert.deepEqual(getMatrixSparklineValues([1, 2, 3, 4, 5], 3), [3, 4, 5]);

  assert.equal(buildSparklinePoints([], 100, 20), '');
  assert.equal(buildSparklinePoints([5], 100, 20), '', 'one real point draws nothing');
  assert.equal(buildSparklinePoints([1, 2], 0, 20), '');

  const rising = buildSparklinePoints([0, 10], 100, 20, 0).split(' ');
  assert.equal(rising[0], '0.0,20.0');
  assert.equal(rising[1], '100.0,0.0');

  const flat = buildSparklinePoints([7, 7, 7], 100, 20, 0).split(' ');
  assert.equal(flat.length, 3);
  assert.ok(flat.every((p) => p.endsWith(',10.0')), 'flat history draws a centred line, not NaN');
  assert.ok(!buildSparklinePoints([1, 3, 2], 80, 16).includes('NaN'));
});

test('formatMatrixAge is explicit when there is no reading', () => {
  assert.equal(formatMatrixAge(null), 'no reading');
  assert.equal(formatMatrixAge(3_240), '3.2s');
  assert.equal(formatMatrixAge(Number.NaN), 'no reading');
});

test('alert rule summary shows only active, finite bounds', () => {
  assert.equal(formatAlertRuleSummary(undefined), null);
  assert.equal(formatAlertRuleSummary(null), null);
  assert.equal(formatAlertRuleSummary({ enabled: false, warnAbove: 80 }), null, 'disabled rule shows nothing');
  assert.equal(formatAlertRuleSummary({ enabled: true }), null, 'rule with no bounds shows nothing');
  assert.equal(formatAlertRuleSummary({ enabled: true, warnAbove: 80, critAbove: 90 }), 'W≥80 · C≥90');
  assert.equal(formatAlertRuleSummary({ enabled: true, warnBelow: 11.5, critBelow: 10.8 }), 'W≤11.5 · C≤10.8');
  assert.equal(formatAlertRuleSummary({ enabled: true, warnAbove: Number.NaN, critAbove: 70 }), 'C≥70');
});

test('free-form canvas mode assigns positions, clamps drags/resizes, persists, and resets cleanly', () => {
  const base = createDefaultMatrixLayout();
  assert.equal(base.mode, undefined);

  const canvas = setMatrixLayoutMode(base, 'canvas');
  assert.equal(canvas.mode, 'canvas');
  assert.equal(isDefaultMatrixLayout(canvas), false);
  for (const tile of canvas.tiles) {
    assert.equal(typeof tile.x, 'number');
    assert.equal(typeof tile.y, 'number');
    assert.equal(typeof tile.w, 'number');
    assert.equal(typeof tile.h, 'number');
  }

  const moved = setMatrixTilePosition(canvas, 'cpu.package_temp', -50, CANVAS_MAX_X + 500);
  assert.equal(moved.tiles[0].x, 0);
  assert.equal(moved.tiles[0].y, CANVAS_MAX_X);

  const resized = setMatrixTileDimensions(moved, 'cpu.package_temp', 10, 9999);
  assert.equal(resized.tiles[0].w, CANVAS_MIN_TILE_W);
  assert.equal(resized.tiles[0].h, 420);

  const storage = memoryStorage();
  assert.equal(saveMatrixLayout(resized, storage), true);
  const loaded = loadMatrixLayout(storage);
  assert.equal(loaded.mode, 'canvas');
  assert.equal(loaded.tiles[0].x, 0);
  assert.equal(loaded.tiles[0].w, CANVAS_MIN_TILE_W);

  const tidied = resetCanvasPositions(resized);
  assert.ok((tidied.tiles[0].x ?? 0) > 0);
  const backToGrid = setMatrixLayoutMode(tidied, 'grid');
  assert.equal(backToGrid.mode, undefined);
});


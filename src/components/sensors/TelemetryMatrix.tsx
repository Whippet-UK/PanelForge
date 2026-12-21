import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Move,
  Plus,
  RotateCcw,
  X,
} from 'lucide-react';
import type { SensorDefinition, SensorThresholdRule, TelemetrySnapshot } from '../../types/telemetry';
import { InfoTooltip } from '../help/InfoTooltip';
import { pushWorkspaceActivity } from '../../utils/liveActivityLog';
import {
  CANVAS_DEFAULT_TILE_H,
  CANVAS_DEFAULT_TILE_W,
  CANVAS_DEFAULT_WIDE_W,
  MATRIX_MAX_TILES,
  MATRIX_STALE_AFTER_MS,
  addMatrixTile,
  buildSparklinePoints,
  createDefaultMatrixLayout,
  ensureCanvasPositions,
  formatAlertRuleSummary,
  formatMatrixAge,
  getMatrixSparklineValues,
  getMatrixTileState,
  isDefaultMatrixLayout,
  loadMatrixLayout,
  moveMatrixTile,
  moveMatrixTileBy,
  removeMatrixTile,
  resetCanvasPositions,
  saveMatrixLayout,
  setMatrixLayoutMode,
  setMatrixTileDimensions,
  setMatrixTilePosition,
  setMatrixTileSize,
  type MatrixLayout,
  type MatrixTileFreshness,
} from '../../utils/telemetryMatrix';

interface TelemetryMatrixProps {
  telemetry: TelemetrySnapshot;
  /** Built-in plus discovered sensor definitions (same list the Sensors table uses). */
  sensors: SensorDefinition[];
  /** Existing user alert rules; tiles display them but never keep a separate rule store. */
  alertRules: SensorThresholdRule[];
  /** Opens the existing alert rule form for this sensor. */
  onEditAlert: (sensorId: string) => void;
}

const SPARK_W = 120;
const SPARK_H = 26;

const statusRim: Record<string, string> = {
  critical: 'border-red-500/60',
  warning: 'border-amber-500/50',
  nominal: 'border-slate-700',
};

export const TelemetryMatrix: React.FC<TelemetryMatrixProps> = ({ telemetry, sensors, alertRules, onEditAlert }) => {
  const [layout, setLayout] = useState<MatrixLayout>(() => loadMatrixLayout());
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [addId, setAddId] = useState('');
  const [canvasInteraction, setCanvasInteraction] = useState<{
    kind: 'move' | 'resize';
    sensorId: string;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    originW: number;
    originH: number;
  } | null>(null);
  const lastFreshness = useRef<Map<string, MatrixTileFreshness>>(new Map());
  const isCanvas = layout.mode === 'canvas';

  const sensorById = useMemo(() => new Map(sensors.map((s) => [s.id, s])), [sensors]);
  const labelFor = useCallback((id: string) => sensorById.get(id)?.shortLabel ?? id, [sensorById]);

  const ruleBySensor = useMemo(() => new Map(alertRules.map((r) => [r.sensorId, r])), [alertRules]);

  const placedIds = useMemo(() => new Set(layout.tiles.map((t) => t.sensorId)), [layout.tiles]);
  const addable = useMemo(() => sensors.filter((s) => !placedIds.has(s.id)), [sensors, placedIds]);

  /** Applies a layout change, persists it, and records what really happened in the Live Action Feed. */
  const commit = useCallback(
    (next: MatrixLayout, title: string, detail?: string) => {
      if (next === layout) return;
      setLayout(next);
      const saved = saveMatrixLayout(next);
      setSaveFailed(!saved);
      setAnnouncement(title);
      pushWorkspaceActivity({
        scope: 'sensors',
        source: 'Matrix',
        tone: saved ? 'success' : 'warn',
        title,
        detail: saved ? detail : `${detail ? `${detail} · ` : ''}Layout could not be saved to browser storage and will reset on reload.`,
      });
    },
    [layout],
  );

  // Log real freshness transitions (live <-> stale/unavailable) once per change, not every poll.
  useEffect(() => {
    const previous = lastFreshness.current;
    const next = new Map<string, MatrixTileFreshness>();
    const wentDown: string[] = [];
    const recovered: string[] = [];
    for (const tile of layout.tiles) {
      const state = getMatrixTileState(telemetry.readings[tile.sensorId], telemetry.timestamp);
      next.set(tile.sensorId, state.freshness);
      const before = previous.get(tile.sensorId);
      if (before === undefined) continue;
      if (before === 'live' && state.freshness !== 'live') wentDown.push(labelFor(tile.sensorId));
      if (before !== 'live' && state.freshness === 'live') recovered.push(labelFor(tile.sensorId));
    }
    lastFreshness.current = next;
    if (wentDown.length > 0) {
      pushWorkspaceActivity({
        scope: 'sensors',
        source: 'Matrix',
        tone: 'warn',
        title: `${wentDown.length} matrix tile${wentDown.length === 1 ? '' : 's'} lost a live reading`,
        detail: wentDown.join(', '),
        mirrorToDebugBar: false,
      });
    }
    if (recovered.length > 0) {
      pushWorkspaceActivity({
        scope: 'sensors',
        source: 'Matrix',
        tone: 'success',
        title: `${recovered.length} matrix tile${recovered.length === 1 ? '' : 's'} receiving live readings again`,
        detail: recovered.join(', '),
      });
    }
  }, [layout.tiles, telemetry.readings, telemetry.timestamp, labelFor]);

  const handleDrop = (targetIndex: number) => {
    if (dragIndex === null) return;
    const moved = layout.tiles[dragIndex];
    const next = moveMatrixTile(layout, dragIndex, targetIndex);
    setDragIndex(null);
    setOverIndex(null);
    if (moved && next !== layout) {
      commit(next, `Moved matrix tile ${labelFor(moved.sensorId)}`, `Position ${dragIndex + 1} → ${targetIndex + 1}`);
    }
  };

  const handleKeyMove = (event: React.KeyboardEvent, sensorId: string) => {
    if (!event.altKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (isCanvas) {
      const tile = layout.tiles.find((t) => t.sensorId === sensorId);
      if (!tile) return;
      const step = event.shiftKey ? 40 : 16;
      const dx = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const dy = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      const next = setMatrixTilePosition(layout, sensorId, (tile.x ?? 0) + dx, (tile.y ?? 0) + dy);
      commit(next, `Repositioned matrix tile ${labelFor(sensorId)}`, `x=${next.tiles.find((t) => t.sensorId === sensorId)?.x ?? 0}, y=${next.tiles.find((t) => t.sensorId === sensorId)?.y ?? 0}`);
      return;
    }
    const delta = event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 1;
    const next = moveMatrixTileBy(layout, sensorId, delta);
    commit(next, `Moved matrix tile ${labelFor(sensorId)}`, delta < 0 ? 'One position earlier' : 'One position later');
  };

  useEffect(() => {
    if (!canvasInteraction) return;
    const onMove = (e: PointerEvent) => {
      const dx = e.clientX - canvasInteraction.startClientX;
      const dy = e.clientY - canvasInteraction.startClientY;
      setLayout((prev) =>
        canvasInteraction.kind === 'move'
          ? setMatrixTilePosition(prev, canvasInteraction.sensorId, canvasInteraction.originX + dx, canvasInteraction.originY + dy)
          : setMatrixTileDimensions(prev, canvasInteraction.sensorId, canvasInteraction.originW + dx, canvasInteraction.originH + dy),
      );
    };
    const onUp = () => {
      const current = canvasInteraction;
      setCanvasInteraction(null);
      setLayout((latest) => {
        const saved = saveMatrixLayout(latest);
        setSaveFailed(!saved);
        const tile = latest.tiles.find((t) => t.sensorId === current.sensorId);
        pushWorkspaceActivity({
          scope: 'sensors',
          source: 'Matrix',
          tone: saved ? 'success' : 'warn',
          title: current.kind === 'move' ? `Moved canvas tile ${labelFor(current.sensorId)}` : `Resized canvas tile ${labelFor(current.sensorId)}`,
          detail: tile ? (current.kind === 'move' ? `x=${tile.x ?? 0}, y=${tile.y ?? 0}` : `${tile.w ?? CANVAS_DEFAULT_TILE_W}×${tile.h ?? CANVAS_DEFAULT_TILE_H}px`) : undefined,
        });
        return latest;
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [canvasInteraction, labelFor]);

  const canvasHeight = useMemo(() => {
    if (!isCanvas) return 0;
    let maxBottom = 420;
    for (const tile of layout.tiles) {
      const bottom = (tile.y ?? 0) + (tile.h ?? CANVAS_DEFAULT_TILE_H) + 32;
      if (bottom > maxBottom) maxBottom = bottom;
    }
    return Math.min(2600, maxBottom);
  }, [isCanvas, layout.tiles]);

  const customised = !isDefaultMatrixLayout(layout);

  return (
    <section
      aria-label="Live Telemetry Matrix"
      className="rounded-lg border border-slate-800 bg-[#11151C]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <LayoutGrid className="h-4 w-4 text-red-400" aria-hidden="true" />
            <span>Live Telemetry Matrix</span>
            <InfoTooltip
              label="Live Telemetry Matrix"
              description="A grid of live sensor tiles you arrange yourself. The bell on a tile shows and edits that sensor's alert rule (the same rules as Live Threshold Alert Rules below). Drag a tile by its grip, or focus a tile and press Alt + arrow keys, or use the arrow buttons. Tiles show only real readings: if a sensor has no reading the tile says Unavailable, and a reading older than 10 seconds is marked Stale and its number is hidden. Your layout is saved in this browser."
            />
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Drag tiles to arrange them. Numbers appear only while the sensor is reporting live; nothing is estimated.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Telemetry matrix layout mode" className="inline-flex overflow-hidden rounded-md border border-slate-700 bg-[#0A0C10]">
            <button
              type="button"
              onClick={() => commit(setMatrixLayoutMode(layout, 'grid'), 'Switched Live Telemetry Matrix to Grid mode')}
              aria-pressed={!isCanvas}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium ${!isCanvas ? 'bg-red-600/20 text-red-200' : 'text-slate-400 hover:text-slate-200'}`}
            >
              <LayoutGrid className="h-3 w-3" aria-hidden="true" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              onClick={() => commit(setMatrixLayoutMode(layout, 'canvas'), 'Switched Live Telemetry Matrix to Free-form Canvas mode')}
              aria-pressed={isCanvas}
              className={`inline-flex items-center gap-1 border-l border-slate-700 px-2 py-1 text-[11px] font-medium ${isCanvas ? 'bg-red-600/20 text-red-200' : 'text-slate-400 hover:text-slate-200'}`}
            >
              <Move className="h-3 w-3" aria-hidden="true" />
              <span>Canvas</span>
            </button>
          </div>
          {isCanvas && (
            <button
              type="button"
              onClick={() => commit(resetCanvasPositions(layout), 'Tidy canvas tile positions')}
              className="rounded-md border border-slate-700 bg-[#161B24] px-2 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-[#1E2532]"
            >
              Tidy grid
            </button>
          )}
          <label className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <span className="sr-only">Add sensor tile</span>
            <select
              value={addId}
              onChange={(e) => setAddId(e.target.value)}
              disabled={layout.tiles.length >= MATRIX_MAX_TILES || addable.length === 0}
              className="max-w-[220px] rounded-md border border-slate-800 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100 disabled:opacity-50"
            >
              <option value="">Add a sensor…</option>
              {addable.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!addId}
            onClick={() => {
              const added = addMatrixTile(layout, addId);
              const next = isCanvas ? ensureCanvasPositions(added) : added;
              commit(next, `Added matrix tile ${labelFor(addId)}`, `${next.tiles.length} of ${MATRIX_MAX_TILES} tiles`);
              setAddId('');
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E2532] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add</span>
          </button>
          <button
            type="button"
            disabled={!customised}
            onClick={() => commit(createDefaultMatrixLayout(), 'Reset Live Telemetry Matrix to the default layout')}
            className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-[#161B24] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1E2532] disabled:cursor-not-allowed disabled:opacity-40"
            title="Restore the default tiles, order and sizes"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset layout</span>
          </button>
        </div>
      </div>

      {saveFailed && (
        <p role="alert" className="border-b border-amber-500/30 bg-amber-950/30 px-4 py-2 text-[11px] text-amber-300">
          This layout could not be saved to browser storage, so it will reset when the page reloads.
        </p>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>

      {layout.tiles.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-slate-400">
          The matrix is empty. Use “Add a sensor…” to place a tile, or Reset layout for the defaults.
        </p>
      ) : (
        <ul
          className={
            isCanvas
              ? 'relative overflow-auto border-t border-slate-800/50 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px]'
              : 'grid grid-cols-2 gap-3 p-4 md:grid-cols-4'
          }
          style={isCanvas ? { height: `${canvasHeight}px` } : undefined}
          aria-label="Telemetry tiles"
        >
          {layout.tiles.map((tile, index) => {
            const def = sensorById.get(tile.sensorId);
            const reading = telemetry.readings[tile.sensorId];
            const state = getMatrixTileState(reading, telemetry.timestamp);
            const isLive = state.freshness === 'live';
            const spark = isLive ? getMatrixSparklineValues(reading?.history) : [];
            const sparkPoints = buildSparklinePoints(spark, SPARK_W, SPARK_H);
            const label = def?.label ?? tile.sensorId;
            const unit = def?.unit ?? '';
            const decimals = def?.decimals ?? 1;
            const alertSummary = formatAlertRuleSummary(ruleBySensor.get(tile.sensorId));
            const rim = isLive && reading ? statusRim[reading.status] ?? statusRim.nominal : 'border-slate-800';
            const isOver = !isCanvas && overIndex === index && dragIndex !== null && dragIndex !== index;
            const tileW = tile.w ?? (tile.size === 'wide' ? CANVAS_DEFAULT_WIDE_W : CANVAS_DEFAULT_TILE_W);
            const tileH = tile.h ?? CANVAS_DEFAULT_TILE_H;

            return (
              <li
                key={tile.sensorId}
                draggable={!isCanvas}
                tabIndex={0}
                aria-label={`${label}. ${
                  isLive && reading
                    ? `${reading.value.toFixed(decimals)} ${unit}, live`
                    : state.freshness === 'stale'
                      ? 'stale reading, value hidden'
                      : 'unavailable'
                }. Press Alt and an arrow key to move this tile.`}
                style={
                  isCanvas
                    ? {
                        position: 'absolute',
                        left: `${tile.x ?? 12}px`,
                        top: `${tile.y ?? 12}px`,
                        width: `${tileW}px`,
                        height: `${tileH}px`,
                      }
                    : undefined
                }
                onKeyDown={(e) => handleKeyMove(e, tile.sensorId)}
                onDragStart={(e) => {
                  if (isCanvas) return;
                  setDragIndex(index);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', tile.sensorId);
                }}
                onDragOver={(e) => {
                  if (isCanvas || dragIndex === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (overIndex !== index) setOverIndex(index);
                }}
                onDragLeave={() => setOverIndex((cur) => (cur === index ? null : cur))}
                onDrop={(e) => {
                  if (isCanvas) return;
                  e.preventDefault();
                  handleDrop(index);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setOverIndex(null);
                }}
                className={`${!isCanvas && tile.size === 'wide' ? 'col-span-2' : ''} group flex flex-col justify-between rounded-lg border bg-[#0D1016] p-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-red-500/60 ${rim} ${
                  dragIndex === index ? 'opacity-40' : ''
                } ${isOver ? 'ring-2 ring-red-500/70' : ''} ${canvasInteraction?.sensorId === tile.sensorId ? 'z-20 ring-2 ring-sky-500/60 select-none' : ''}`}
              >
                <div className="flex items-start justify-between gap-1">
                  <div
                    className={`flex min-w-0 items-center gap-1 ${isCanvas ? 'cursor-move touch-none' : ''}`}
                    onPointerDown={(e) => {
                      if (!isCanvas || e.button !== 0) return;
                      e.preventDefault();
                      setCanvasInteraction({
                        kind: 'move',
                        sensorId: tile.sensorId,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        originX: tile.x ?? 12,
                        originY: tile.y ?? 12,
                        originW: tileW,
                        originH: tileH,
                      });
                    }}
                  >
                    <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-600 group-hover:text-slate-400" aria-hidden="true" />
                    <span className="truncate text-[11px] font-medium text-slate-300" title={label}>
                      {def?.shortLabel ?? tile.sensorId}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      onClick={() => commit(moveMatrixTileBy(layout, tile.sensorId, -1), `Moved matrix tile ${labelFor(tile.sensorId)}`, 'One position earlier')}
                      disabled={index === 0}
                      aria-label={`Move ${label} earlier`}
                      title="Move earlier"
                      className="rounded p-0.5 text-slate-500 hover:text-slate-200 disabled:opacity-30"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => commit(moveMatrixTileBy(layout, tile.sensorId, 1), `Moved matrix tile ${labelFor(tile.sensorId)}`, 'One position later')}
                      disabled={index === layout.tiles.length - 1}
                      aria-label={`Move ${label} later`}
                      title="Move later"
                      className="rounded p-0.5 text-slate-500 hover:text-slate-200 disabled:opacity-30"
                    >
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditAlert(tile.sensorId)}
                      aria-label={`${alertSummary ? 'Edit' : 'Set'} alert rule for ${label}`}
                      title={alertSummary ? `Edit alert rule (${alertSummary})` : 'Set an alert rule'}
                      className={`rounded p-0.5 hover:text-amber-300 ${alertSummary ? 'text-amber-400' : 'text-slate-500'}`}
                    >
                      <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const size = tile.size === 'wide' ? 'compact' : 'wide';
                        commit(setMatrixTileSize(layout, tile.sensorId, size), `Resized matrix tile ${labelFor(tile.sensorId)}`, `Now ${size}`);
                      }}
                      aria-label={tile.size === 'wide' ? `Make ${label} compact` : `Make ${label} wide`}
                      title={tile.size === 'wide' ? 'Make compact' : 'Make wide'}
                      className="rounded p-0.5 text-slate-500 hover:text-slate-200"
                    >
                      {tile.size === 'wide' ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" /> : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => commit(removeMatrixTile(layout, tile.sensorId), `Removed matrix tile ${labelFor(tile.sensorId)}`, `${layout.tiles.length - 1} tiles remain`)}
                      aria-label={`Remove ${label} from the matrix`}
                      title="Remove tile"
                      className="rounded p-0.5 text-slate-500 hover:text-red-400"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-2 font-mono tabular-nums">
                  {isLive && reading ? (
                    <span className="text-xl font-semibold text-slate-100">
                      {reading.value.toFixed(decimals)}
                      <span className="ml-1 text-xs font-normal text-slate-400">{unit}</span>
                    </span>
                  ) : (
                    <span className="text-xl font-semibold text-slate-600">—</span>
                  )}
                </div>

                <div className="mt-1 h-[26px]">
                  {sparkPoints ? (
                    <svg viewBox={`0 0 ${SPARK_W} ${SPARK_H}`} className="h-full w-full" preserveAspectRatio="none" role="img" aria-label={`${label} recent readings`}>
                      <polyline points={sparkPoints} fill="none" stroke="currentColor" strokeWidth="1.5" className="text-red-400" vectorEffect="non-scaling-stroke" />
                    </svg>
                  ) : null}
                </div>

                <div className="mt-1 flex items-center justify-between text-[10px]">
                  <span
                    className={`rounded-full border px-1.5 py-0.5 font-semibold uppercase ${
                      isLive
                        ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300'
                        : state.freshness === 'stale'
                          ? 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                    }`}
                  >
                    {isLive ? 'Live' : state.freshness === 'stale' ? 'Stale' : 'Unavailable'}
                  </span>
                  <span className="text-slate-500" title={reading ? `Received ${new Date(reading.updatedAt).toLocaleString()}` : 'No live reading received'}>
                    {state.freshness === 'stale'
                      ? `last reading ${formatMatrixAge(state.ageMs)} ago (> ${MATRIX_STALE_AFTER_MS / 1000}s)`
                      : isLive
                        ? `${reading?.source} · ${formatMatrixAge(state.ageMs)}`
                        : 'no reading'}
                  </span>
                </div>
                {alertSummary && (
                  <p className="mt-1 truncate text-[10px] text-amber-300/80" title="Active alert rule for this sensor">
                    Alert {alertSummary}
                  </p>
                )}
                {isCanvas && (
                  <button
                    type="button"
                    aria-label={`Resize ${label} tile`}
                    title="Drag to resize tile"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setCanvasInteraction({
                        kind: 'resize',
                        sensorId: tile.sensorId,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        originX: tile.x ?? 12,
                        originY: tile.y ?? 12,
                        originW: tileW,
                        originH: tileH,
                      });
                    }}
                    className="absolute bottom-0.5 right-0.5 h-3.5 w-3.5 cursor-nwse-resize rounded-br touch-none text-slate-600 hover:text-sky-300"
                  >
                    <svg viewBox="0 0 12 12" className="h-full w-full" aria-hidden="true">
                      <path d="M11 3L3 11M11 7L7 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { GripHorizontal, Maximize2, Minimize2, Settings2, X, Zap } from 'lucide-react';
import {
  POWER_FLOATING_KEY,
  formatPowerMoney,
  formatPowerMoneyLive,
  type PowerCostSummary,
  type TariffSettings,
} from '../../utils/powerCost';

interface FloatingPowerState {
  x: number;
  y: number;
  expanded: boolean;
}

interface FloatingPowerDisplayProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  summary: PowerCostSummary;
  settings: TariffSettings;
}

function clampPos(x: number, y: number, expanded: boolean): { x: number; y: number } {
  const w = expanded ? 316 : 268;
  const h = expanded ? 280 : 176;
  const maxX = Math.max(8, (typeof window !== 'undefined' ? window.innerWidth : 1280) - w - 8);
  const maxY = Math.max(8, (typeof window !== 'undefined' ? window.innerHeight : 720) - h - 8);
  return {
    x: Math.max(8, Math.min(maxX, x)),
    y: Math.max(8, Math.min(maxY, y)),
  };
}

function loadInitialFloatingState(): FloatingPowerState {
  const fallback: FloatingPowerState = {
    x: typeof window !== 'undefined' ? Math.max(16, window.innerWidth - 300) : 900,
    y: 72,
    expanded: false,
  };
  try {
    const raw = window.localStorage.getItem(POWER_FLOATING_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<FloatingPowerState>;
    const expanded = Boolean(parsed.expanded);
    const clamped = clampPos(
      typeof parsed.x === 'number' && Number.isFinite(parsed.x) ? parsed.x : fallback.x,
      typeof parsed.y === 'number' && Number.isFinite(parsed.y) ? parsed.y : fallback.y,
      expanded,
    );
    return { ...clamped, expanded };
  } catch {
    return fallback;
  }
}

export const FloatingPowerDisplay: React.FC<FloatingPowerDisplayProps> = ({
  open,
  onClose,
  onOpenSettings,
  summary,
  settings,
}) => {
  const [state, setState] = useState<FloatingPowerState>(loadInitialFloatingState);
  const dragRef = useRef<{ startX: number; startY: number; originX: number; originY: number } | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(POWER_FLOATING_KEY, JSON.stringify(state));
    } catch {
      // ignore quota issues
    }
  }, [state]);

  useEffect(() => {
    const handleResize = () => {
      setState((prev) => ({
        ...prev,
        ...clampPos(prev.x, prev.y, prev.expanded),
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const next = clampPos(
        drag.originX + (event.clientX - drag.startX),
        drag.originY + (event.clientY - drag.startY),
        state.expanded,
      );
      setState((prev) => ({ ...prev, x: next.x, y: next.y }));
    };
    const handleUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [open, state.expanded]);

  if (!open) return null;

  const scheduleLabel =
    settings.nightSchedule === 'flat-day'
      ? 'Flat day rate'
      : settings.nightSchedule === '0030-0730'
        ? 'Night 00:30–07:30'
        : settings.nightSchedule === '2230-0530'
          ? 'Night 22:30–05:30'
          : 'Schedule unset';

  return (
    <aside
      aria-label="Floating live Power & Electricity display"
      style={{ left: `${state.x}px`, top: `${state.y}px` }}
      className={`fixed z-[70] rounded-xl border border-amber-500/35 bg-[#0D1016]/95 shadow-2xl shadow-black/60 backdrop-blur-md select-none ${
        state.expanded ? 'w-[316px]' : 'w-[268px]'
      }`}
    >
      {/* Draggable header bar */}
      <div
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          dragRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            originX: state.x,
            originY: state.y,
          };
        }}
        title="Drag to reposition across any workspace tab"
        className="flex items-center justify-between gap-2 rounded-t-xl border-b border-slate-800 bg-[#11151C]/95 px-2.5 py-2 cursor-grab active:cursor-grabbing"
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <Zap className={`w-3.5 h-3.5 shrink-0 ${summary.hasPower ? 'text-amber-400' : 'text-slate-500'}`} />
          <span className="text-[11px] font-semibold text-slate-100 truncate">Power &amp; Electricity</span>
          <span
            className={`rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase ${
              summary.hasPower
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
            }`}
          >
            {summary.hasPower ? 'Live' : 'Wait'}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setState((prev) => ({ ...prev, expanded: !prev.expanded, ...clampPos(prev.x, prev.y, !prev.expanded) }))}
            title={state.expanded ? 'Compact view' : 'Expand breakdown'}
            aria-label={state.expanded ? 'Compact view' : 'Expand breakdown'}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            {state.expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            title="Open Power & Electricity tariff settings"
            aria-label="Open Power & Electricity tariff settings"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
          >
            <Settings2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            title="Close floating display"
            aria-label="Close floating display"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-red-300 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Live metrics body */}
      <div className="p-2.5 space-y-2">
        <div className="flex items-baseline justify-between gap-2 rounded-lg border border-slate-800 bg-[#0A0C10] px-2.5 py-2">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">Live draw</div>
            <div className="text-[10px] text-slate-500">
              {Number.isFinite(summary.cpuWatts) ? `CPU ${summary.cpuWatts!.toFixed(0)}W` : 'CPU —'}
              {' · '}
              {Number.isFinite(summary.gpuWatts) ? `GPU ${summary.gpuWatts!.toFixed(0)}W` : 'GPU —'}
            </div>
          </div>
          <div className="text-lg font-bold font-mono text-amber-300 tabular-nums">
            {summary.hasPower ? `${summary.livePowerW.toFixed(1)} W` : '—'}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10px]">
          <div className="rounded-lg border border-slate-800 bg-[#0A0C10] px-2 py-1.5">
            <div className="text-slate-400">Electric used today</div>
            <div className="font-mono font-semibold text-slate-100 tabular-nums">
              {summary.today.kwh.toFixed(4)} kWh
            </div>
            <div className="font-mono text-amber-300 tabular-nums">
              {summary.today.unpricedKwh > 0 && settings.nightSchedule === 'unselected'
                ? 'Select tariff'
                : formatPowerMoneyLive(summary.today.usageCostPence)}
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0A0C10] px-2 py-1.5">
            <div className="text-slate-400">Total today</div>
            <div className="font-mono font-semibold text-emerald-300 tabular-nums">
              {summary.today.tariffReady ? formatPowerMoney(summary.today.totalCostPence) : '—'}
            </div>
            <div className="text-slate-500 truncate">incl. standing</div>
          </div>
        </div>

        <div className="rounded-lg border border-emerald-500/20 bg-emerald-950/15 px-2.5 py-1.5 space-y-1 text-[10px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">Total electric used</span>
            <span className="font-mono font-semibold text-slate-100 tabular-nums">
              {summary.total.kwh.toFixed(4)} kWh
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-300">Electric used cost</span>
            <span className="font-mono font-semibold text-amber-300 tabular-nums">
              {summary.total.unpricedKwh > 0 && summary.total.dayKwh === 0 && summary.total.nightKwh === 0
                ? 'Unpriced'
                : formatPowerMoneyLive(summary.total.usageCostPence)}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-slate-800/80 pt-1">
            <span className="text-slate-300">Total cost ({summary.total.dayCount}d)</span>
            <span className="font-mono font-bold text-emerald-300 tabular-nums">
              {summary.total.tariffReady ? formatPowerMoney(summary.total.totalCostPence) : '—'}
            </span>
          </div>
        </div>

        {state.expanded && (
          <div className="rounded-lg border border-slate-800 bg-[#0A0C10] px-2.5 py-2 space-y-1 text-[10px]">
            <div className="flex justify-between text-slate-400">
              <span>Tariff schedule</span>
              <span className="text-slate-200">{scheduleLabel}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Day rate total</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {summary.total.dayKwh.toFixed(4)} kWh · {formatPowerMoneyLive(summary.total.dayKwh * settings.dayRatePence)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Night rate total</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {summary.total.nightKwh.toFixed(4)} kWh · {formatPowerMoneyLive(summary.total.nightKwh * settings.nightRatePence)}
              </span>
            </div>
            {summary.total.unpricedKwh > 0 && (
              <div className="flex justify-between text-amber-300">
                <span>Unpriced energy</span>
                <span className="font-mono tabular-nums">{summary.total.unpricedKwh.toFixed(4)} kWh</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-400">Standing charges ({summary.total.dayCount}d)</span>
              <span className="font-mono text-slate-200 tabular-nums">
                {formatPowerMoney(summary.total.standingChargePence)}
              </span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

import { useState } from 'react';
import { Activity, Clock3, PictureInPicture2, PoundSterling, RotateCcw, Zap } from 'lucide-react';
import {
  formatPowerMoney,
  formatPowerMoneyLive,
  type NightSchedule,
  type PowerCostSummary,
  type TariffSettings,
} from '../../utils/powerCost';

interface PowerCostPanelProps {
  summary: PowerCostSummary;
  settings: TariffSettings;
  onUpdateSettings: (next: TariffSettings) => void;
  onResetUsage: () => void;
  floatingOpen: boolean;
  onToggleFloating: () => void;
}

export function PowerCostPanel({
  summary,
  settings,
  onUpdateSettings,
  onResetUsage,
  floatingOpen,
  onToggleFloating,
}: PowerCostPanelProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const updateNumber = (key: 'dayRatePence' | 'nightRatePence' | 'standingChargePence', value: string) => {
    const parsed = Number(value);
    onUpdateSettings({ ...settings, [key]: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0 });
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-slate-100 font-semibold">
            <Zap className="w-4 h-4 text-amber-400" /> Power &amp; Electricity
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Estimated electricity usage and cost from live CPU/GPU power telemetry — tracked across all tabs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleFloating}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              floatingOpen
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
                : 'border-slate-700 bg-[#0A0C10] text-slate-200 hover:bg-slate-800'
            }`}
            title="Show or hide a draggable live Power & Electricity overlay visible on every tab"
          >
            <PictureInPicture2 className="w-3.5 h-3.5 text-amber-400" />
            <span>{floatingOpen ? 'Hide Draggable Display' : 'Open Draggable Display'}</span>
          </button>
          <span
            className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
              summary.hasPower
                ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                : 'border-amber-500/40 bg-amber-950/30 text-amber-300'
            }`}
          >
            {summary.hasPower ? 'LIVE POWER INPUT' : 'WAITING FOR POWER SENSORS'}
          </span>
        </div>
      </div>

      {/* Live + Today + Cumulative Total Cost cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
          <div className="text-[11px] text-slate-400">Current measured components</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-100 tabular-nums">
            {summary.hasPower ? `${summary.livePowerW.toFixed(1)} W` : '—'}
          </div>
          <div className="text-[10px] text-slate-500">{summary.powerLabel}</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
          <div className="text-[11px] text-slate-400">Electric used today</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-100 tabular-nums">
            {summary.today.kwh.toFixed(4)} kWh
          </div>
          <div className="text-[10px] text-slate-500">Tracked while Jinkymark Studio is open</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
          <div className="text-[11px] text-slate-400">Electric used cost today</div>
          <div className="mt-1 text-xl font-semibold font-mono text-amber-300 tabular-nums">
            {summary.today.unpricedKwh > 0 && summary.today.dayKwh === 0 && summary.today.nightKwh === 0
              ? 'Unpriced'
              : formatPowerMoneyLive(summary.today.usageCostPence)}
          </div>
          <div className="text-[10px] text-slate-500">
            {summary.today.unpricedKwh > 0
              ? `${summary.today.unpricedKwh.toFixed(4)} kWh awaiting schedule`
              : 'Usage only (excludes standing charge)'}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
          <div className="text-[11px] text-slate-400">Total cost today</div>
          <div className="mt-1 text-xl font-semibold font-mono text-emerald-300 tabular-nums">
            {summary.today.tariffReady ? formatPowerMoney(summary.today.totalCostPence) : '—'}
          </div>
          <div className="text-[10px] text-slate-500">
            {summary.today.tariffReady ? 'Usage + daily standing charge' : 'Select schedule to calculate total'}
          </div>
        </div>
      </div>

      {/* All-Time Total Tracked Electricity & Cost strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-lg border border-amber-500/20 bg-amber-950/10 p-3">
        <div>
          <div className="text-[11px] text-slate-400">Total electric used ({summary.total.dayCount} day{summary.total.dayCount === 1 ? '' : 's'})</div>
          <div className="mt-0.5 text-lg font-semibold font-mono text-slate-100 tabular-nums">
            {summary.total.kwh.toFixed(4)} kWh
          </div>
          <div className="text-[10px] text-slate-500">Cumulative tracked energy (retained &amp; archived)</div>
        </div>
        <div>
          <div className="text-[11px] text-slate-400">Total cost for electric used</div>
          <div className="mt-0.5 text-lg font-semibold font-mono text-amber-300 tabular-nums">
            {summary.total.unpricedKwh > 0 && summary.total.dayKwh === 0 && summary.total.nightKwh === 0
              ? 'Unpriced'
              : formatPowerMoneyLive(summary.total.usageCostPence)}
          </div>
          <div className="text-[10px] text-slate-500">
            {summary.total.unpricedKwh > 0
              ? `Priced portion only (${summary.total.unpricedKwh.toFixed(4)} kWh unpriced)`
              : 'All tracked electricity used (no standing charges)'}
          </div>
        </div>
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[11px] text-slate-400">Total cost incl. standing charges</div>
            <div className="mt-0.5 text-lg font-semibold font-mono text-emerald-300 tabular-nums">
              {summary.total.tariffReady ? formatPowerMoney(summary.total.totalCostPence) : '—'}
            </div>
            <div className="text-[10px] text-slate-500">
              {summary.total.tariffReady
                ? `Usage + ${summary.total.dayCount} × ${formatPowerMoney(settings.standingChargePence)}/day`
                : 'Select schedule to include all usage'}
            </div>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              title="Reset tracked electricity history"
              className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[10px] text-slate-400 hover:border-red-500/40 hover:text-red-300 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          ) : (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onResetUsage();
                  setConfirmReset(false);
                }}
                className="rounded border border-red-500/50 bg-red-950/60 px-2 py-1 text-[10px] font-semibold text-red-200 hover:bg-red-900/60 cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded border border-slate-700 bg-[#0A0C10] px-2 py-1 text-[10px] text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
            <PoundSterling className="w-3.5 h-3.5" /> Your tariff (editable)
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-[10px] text-slate-400">
              Day p/kWh
              <input
                type="number"
                min="0"
                step="0.01"
                value={settings.dayRatePence}
                onChange={(e) => updateNumber('dayRatePence', e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100"
              />
            </label>
            <label className="text-[10px] text-slate-400">
              Night p/kWh
              <input
                type="number"
                min="0"
                step="0.01"
                value={settings.nightRatePence}
                onChange={(e) => updateNumber('nightRatePence', e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100"
              />
            </label>
            <label className="text-[10px] text-slate-400">
              Standing p/day
              <input
                type="number"
                min="0"
                step="0.01"
                value={settings.standingChargePence}
                onChange={(e) => updateNumber('standingChargePence', e.target.value)}
                className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100"
              />
            </label>
          </div>
          <label className="block text-[10px] text-slate-400">
            Tariff schedule
            <select
              value={settings.nightSchedule}
              onChange={(e) => onUpdateSettings({ ...settings, nightSchedule: e.target.value as NightSchedule })}
              className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100"
            >
              <option value="unselected">Choose your active tariff schedule…</option>
              <option value="flat-day">Flat / single day rate (no night window)</option>
              <option value="0030-0730">Night rate: 00:30 – 07:30</option>
              <option value="2230-0530">Night rate: 22:30 – 05:30</option>
            </select>
          </label>
        </div>

        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-2">
            <Clock3 className="w-3.5 h-3.5" /> Usage breakdown (Today / Total)
          </div>
          <div className="flex justify-between text-xs gap-2">
            <span className="text-slate-400">Day-rate energy</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {summary.today.dayKwh.toFixed(4)} kWh ({formatPowerMoneyLive(summary.today.dayKwh * settings.dayRatePence)})
              {' / '}
              {summary.total.dayKwh.toFixed(4)} kWh ({formatPowerMoneyLive(summary.total.dayKwh * settings.dayRatePence)})
            </span>
          </div>
          <div className="flex justify-between text-xs gap-2">
            <span className="text-slate-400">Night-rate energy</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {summary.today.nightKwh.toFixed(4)} kWh ({formatPowerMoneyLive(summary.today.nightKwh * settings.nightRatePence)})
              {' / '}
              {summary.total.nightKwh.toFixed(4)} kWh ({formatPowerMoneyLive(summary.total.nightKwh * settings.nightRatePence)})
            </span>
          </div>
          {summary.total.unpricedKwh > 0 && (
            <div className="flex justify-between text-xs gap-2">
              <span className="text-amber-300">Energy awaiting schedule selection</span>
              <span className="font-mono text-amber-300 tabular-nums">
                {summary.today.unpricedKwh.toFixed(4)} kWh / {summary.total.unpricedKwh.toFixed(4)} kWh
              </span>
            </div>
          )}
          <div className="flex justify-between text-xs gap-2">
            <span className="text-slate-400">Standing charges</span>
            <span className="font-mono text-slate-200 tabular-nums">
              {formatPowerMoney(settings.standingChargePence)}/day · {formatPowerMoney(summary.total.standingChargePence)} total
            </span>
          </div>
          <p className="text-[10px] text-slate-500">
            Choose the tariff schedule that applies to you. Energy observed before selecting a schedule remains unpriced. Usage is integrated continuously while Jinkymark Studio is open (across every tab) from live CPU/GPU component wattage. It is not whole-PC wall-meter data; other components and PSU conversion losses are excluded. Sampling gaps over 30 seconds are ignored. History is stored locally in this browser.
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2 text-[10px] text-slate-500">
        <Activity className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        Cost estimates are based only on time observed while Jinkymark Studio is open and sensors are reporting. They are not a replacement for your electricity meter or supplier bill.
      </div>
    </section>
  );
}

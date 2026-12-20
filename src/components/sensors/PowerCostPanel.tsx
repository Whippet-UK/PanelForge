import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Clock3, PoundSterling, Zap } from 'lucide-react';
import type { TelemetrySnapshot } from '../../types/telemetry';

type NightSchedule = '0030-0730' | '2230-0530' | 'unselected';
interface TariffSettings {
  dayRatePence: number;
  nightRatePence: number;
  standingChargePence: number;
  nightSchedule: NightSchedule;
}
interface DailyUsage { date: string; kwh: number; dayKwh: number; nightKwh: number; unpricedKwh: number; }
interface UsageStore { days: DailyUsage[]; }
const SETTINGS_KEY = 'panelforge.power-cost.settings.v1';
const USAGE_KEY = 'panelforge.power-cost.usage.v1';
// User-specific starter values; users can edit these in the panel and the choices persist locally.\nconst DEFAULT_SETTINGS: TariffSettings = {
  dayRatePence: 32.23,
  nightRatePence: 14.04,
  standingChargePence: 52.48,
  nightSchedule: 'unselected',
};

function readJson<T extends object>(key: string, fallback: T): T {
  try {
    const value = window.localStorage.getItem(key);
    return value ? { ...fallback, ...JSON.parse(value) } : fallback;
  } catch { return fallback; }
}
function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function isNightRate(date: Date, schedule: NightSchedule): boolean {
  const minute = date.getHours() * 60 + date.getMinutes();
  const [start, end] = schedule === '0030-0730' ? [30, 450] : [1350, 330];
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}
function money(pence: number): string { return `£${(pence / 100).toFixed(2)}`; }

export function PowerCostPanel({ telemetry }: { telemetry: TelemetrySnapshot }) {
  const [settings, setSettings] = useState<TariffSettings>(() => readJson(SETTINGS_KEY, DEFAULT_SETTINGS));
  const [usage, setUsage] = useState<UsageStore>(() => readJson(USAGE_KEY, { days: [] }));
  const previous = useRef<{ at: number; watts: number } | null>(null);

  const cpuReading = telemetry.readings['cpu.package_power'];
  const gpuReading = telemetry.readings['gpu.power'];
  const cpuWatts = cpuReading && telemetry.timestamp - cpuReading.updatedAt <= 10_000 ? cpuReading.value : undefined;
  const gpuWatts = gpuReading && telemetry.timestamp - gpuReading.updatedAt <= 10_000 ? gpuReading.value : undefined;
  const livePower = (Number.isFinite(cpuWatts) ? cpuWatts! : 0) + (Number.isFinite(gpuWatts) ? gpuWatts! : 0);
  const hasPower = Number.isFinite(cpuWatts) || Number.isFinite(gpuWatts);
  const powerLabel = Number.isFinite(cpuWatts) && Number.isFinite(gpuWatts)
    ? 'CPU + GPU package power'
    : Number.isFinite(cpuWatts) ? 'CPU package power only' : 'GPU board/package power only';

  useEffect(() => {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }, [settings]);
  useEffect(() => {
    window.localStorage.setItem(USAGE_KEY, JSON.stringify({ days: usage.days.slice(-31) }));
  }, [usage]);

  useEffect(() => {
    if (!hasPower || livePower < 0 || !Number.isFinite(telemetry.timestamp) || telemetry.timestamp <= 0) {
      previous.current = null;
      return;
    }
    const at = telemetry.timestamp;
    const prev = previous.current;
    previous.current = { at, watts: livePower };
    if (!prev || at <= prev.at) return;
    const elapsedMs = at - prev.at;
    // Ignore long gaps: interpolating across a paused/unavailable sensor stream would invent consumption.
    if (elapsedMs > 30_000) return;
    const averageWatts = (prev.watts + livePower) / 2;
    const kwh = averageWatts * (elapsedMs / 3_600_000);
    if (!Number.isFinite(kwh) || kwh <= 0) return;
    const midpoint = new Date(prev.at + elapsedMs / 2);
    const date = localDateKey(midpoint);
    const scheduleSelected = settings.nightSchedule !== 'unselected';
    const night = scheduleSelected && isNightRate(midpoint, settings.nightSchedule as Exclude<NightSchedule, 'unselected'>);
    setUsage((current) => {
      const existing = current.days.find((item) => item.date === date);
      const next: DailyUsage = {
        date,
        kwh: (existing?.kwh ?? 0) + kwh,
        dayKwh: (existing?.dayKwh ?? 0) + (night ? 0 : kwh),
        nightKwh: (existing?.nightKwh ?? 0) + (night ? kwh : 0),
        unpricedKwh: (existing?.unpricedKwh ?? 0) + (scheduleSelected ? 0 : kwh),
      };
      return { days: [...current.days.filter((item) => item.date !== date), next].sort((a, b) => a.date.localeCompare(b.date)).slice(-31) };
    });
  }, [telemetry.timestamp, livePower, hasPower, settings.nightSchedule]);

  const today = usage.days.find((item) => item.date === localDateKey(new Date()));
  const dayKwh = today?.dayKwh ?? 0;
  const nightKwh = today?.nightKwh ?? 0;
  const unpricedKwh = today?.unpricedKwh ?? 0;
  const usageCostPence = dayKwh * settings.dayRatePence + nightKwh * settings.nightRatePence;
  const tariffReady = settings.nightSchedule !== 'unselected' && unpricedKwh < 0.0000001;
  const totalCostPence = usageCostPence + settings.standingChargePence;
  const last30 = useMemo(() => usage.days.reduce((sum, item) => sum + item.kwh, 0), [usage.days]);

  const updateNumber = (key: 'dayRatePence' | 'nightRatePence' | 'standingChargePence', value: string) => {
    const parsed = Number(value);
    setSettings((current) => ({ ...current, [key]: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0 }));
  };

  return (
    <section className="rounded-xl border border-slate-800 bg-[#11151C] p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-slate-100 font-semibold"><Zap className="w-4 h-4 text-amber-400" /> Power &amp; Electricity</div>
          <p className="mt-1 text-[11px] text-slate-400">Estimated electricity cost from live CPU/GPU power telemetry.</p>
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${hasPower ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300' : 'border-amber-500/40 bg-amber-950/30 text-amber-300'}`}>
          {hasPower ? 'LIVE POWER INPUT' : 'WAITING FOR POWER SENSORS'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
          <div className="text-[11px] text-slate-400">Current measured components</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-100">{hasPower ? `${livePower.toFixed(1)} W` : '—'}</div>
          <div className="text-[10px] text-slate-500">{powerLabel}</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
          <div className="text-[11px] text-slate-400">Energy today</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-100">{(today?.kwh ?? 0).toFixed(4)} kWh</div>
          <div className="text-[10px] text-slate-500">Tracked while PanelForge is running</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
          <div className="text-[11px] text-slate-400">Usage cost today</div>
          <div className="mt-1 text-xl font-semibold font-mono text-slate-100">{unpricedKwh > 0 ? 'Partial' : money(usageCostPence)}</div>
          <div className="text-[10px] text-slate-500">{unpricedKwh > 0 ? 'Select schedule; some energy is unpriced' : 'Excludes standing charge'}</div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3">
          <div className="text-[11px] text-slate-400">Estimated total today</div>
          <div className="mt-1 text-xl font-semibold font-mono text-emerald-300">{tariffReady ? money(totalCostPence) : '—'}</div>
          <div className="text-[10px] text-slate-500">{tariffReady ? 'Usage + daily standing charge' : 'Select schedule to calculate total'}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-2"><PoundSterling className="w-3.5 h-3.5" /> Your tariff (editable)</div>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-[10px] text-slate-400">Day p/kWh<input type="number" min="0" step="0.01" value={settings.dayRatePence} onChange={(e) => updateNumber('dayRatePence', e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100" /></label>
            <label className="text-[10px] text-slate-400">Night p/kWh<input type="number" min="0" step="0.01" value={settings.nightRatePence} onChange={(e) => updateNumber('nightRatePence', e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100" /></label>
            <label className="text-[10px] text-slate-400">Standing p/day<input type="number" min="0" step="0.01" value={settings.standingChargePence} onChange={(e) => updateNumber('standingChargePence', e.target.value)} className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100" /></label>
          </div>
          <label className="block text-[10px] text-slate-400">Night-rate schedule
            <select value={settings.nightSchedule} onChange={(e) => setSettings((current) => ({ ...current, nightSchedule: e.target.value as NightSchedule }))} className="mt-1 w-full rounded border border-slate-700 bg-[#0A0C10] px-2 py-1.5 text-xs text-slate-100">
              <option value="unselected">Choose your active night-rate window…</option>
              <option value="0030-0730">00:30 – 07:30</option>
              <option value="2230-0530">22:30 – 05:30</option>
            </select>
          </label>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0A0C10] p-3 space-y-2">
          <div className="text-xs font-semibold text-slate-200 flex items-center gap-2"><Clock3 className="w-3.5 h-3.5" /> Usage breakdown</div>
          <div className="flex justify-between text-xs"><span className="text-slate-400">Day-rate energy</span><span className="font-mono text-slate-200">{dayKwh.toFixed(4)} kWh · {money(dayKwh * settings.dayRatePence)}</span></div>
          <div className="flex justify-between text-xs"><span className="text-slate-400">Night-rate energy</span><span className="font-mono text-slate-200">{nightKwh.toFixed(4)} kWh · {money(nightKwh * settings.nightRatePence)}</span></div>
          {unpricedKwh > 0 && <div className="flex justify-between text-xs"><span className="text-amber-300">Energy awaiting schedule selection</span><span className="font-mono text-amber-300">{unpricedKwh.toFixed(4)} kWh</span></div>}
          <div className="flex justify-between text-xs"><span className="text-slate-400">Standing charge</span><span className="font-mono text-slate-200">{money(settings.standingChargePence)}</span></div>
          <div className="border-t border-slate-800 pt-2 flex justify-between text-xs"><span className="text-slate-400">Tracked energy (last 31 days)</span><span className="font-mono text-slate-200">{last30.toFixed(3)} kWh</span></div>
          <p className="text-[10px] text-slate-500">Choose the night-rate window that currently applies. Energy observed before selecting a schedule remains unpriced. Usage is integrated from live CPU/GPU component wattage. It is not whole-PC wall-meter data; other components and PSU conversion losses are excluded. Sampling gaps over 30 seconds are ignored. History is stored locally in this browser.</p>
        </div>
      </div>
      <div className="flex items-start gap-2 text-[10px] text-slate-500"><Activity className="w-3.5 h-3.5 shrink-0 mt-0.5" /> Cost estimates are based only on time observed while PanelForge is open and sensors are reporting. They are not a replacement for your electricity meter or supplier bill.</div>
    </section>
  );
}

import type { TelemetrySnapshot } from '../types/telemetry';

export type NightSchedule = '0030-0730' | '2230-0530' | 'flat-day' | 'unselected';

export interface TariffSettings {
  dayRatePence: number;
  nightRatePence: number;
  standingChargePence: number;
  nightSchedule: NightSchedule;
}

export interface DailyUsage {
  date: string;
  kwh: number;
  dayKwh: number;
  nightKwh: number;
  unpricedKwh: number;
}

export interface ArchivedUsageTotals {
  kwh: number;
  dayKwh: number;
  nightKwh: number;
  unpricedKwh: number;
  dayCount: number;
}

export interface UsageStore {
  days: DailyUsage[];
  archivedTotals?: ArchivedUsageTotals;
}

export interface PowerBucketSummary {
  kwh: number;
  dayKwh: number;
  nightKwh: number;
  unpricedKwh: number;
  usageCostPence: number;
  standingChargePence: number;
  totalCostPence: number;
  tariffReady: boolean;
}

export interface PowerCostSummary {
  cpuWatts: number | undefined;
  gpuWatts: number | undefined;
  livePowerW: number;
  hasPower: boolean;
  powerLabel: string;
  today: PowerBucketSummary;
  total: PowerBucketSummary & { dayCount: number };
}

export const POWER_SETTINGS_KEY = 'panelforge.power-cost.settings.v1';
export const POWER_USAGE_KEY = 'panelforge.power-cost.usage.v1';
export const POWER_FLOATING_KEY = 'panelforge.power-cost.floating.v1';
const MAX_STORED_DAYS = 365;

// User-specific starter values; users can edit these in the panel and choices persist locally.
export const DEFAULT_TARIFF_SETTINGS: TariffSettings = {
  dayRatePence: 32.23,
  nightRatePence: 14.04,
  standingChargePence: 52.48,
  nightSchedule: 'unselected',
};

export function readPowerJson<T extends object>(key: string, fallback: T): T {
  try {
    const value = window.localStorage.getItem(key);
    return value ? { ...fallback, ...JSON.parse(value) } : fallback;
  } catch {
    return fallback;
  }
}

export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function isNightRateWindow(date: Date, schedule: Exclude<NightSchedule, 'unselected' | 'flat-day'>): boolean {
  const minute = date.getHours() * 60 + date.getMinutes();
  const [start, end] = schedule === '0030-0730' ? [30, 450] : [1350, 330];
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

export function formatPowerMoney(pence: number): string {
  if (!Number.isFinite(pence)) return '£0.00';
  return `£${(pence / 100).toFixed(2)}`;
}

/** Shows 4 decimals when non-zero usage is under £0.01 so live accumulation stays visible. */
export function formatPowerMoneyLive(pence: number): string {
  if (!Number.isFinite(pence)) return '£0.00';
  const pounds = pence / 100;
  if (pounds > 0 && pounds < 0.01) return `£${pounds.toFixed(4)}`;
  return `£${pounds.toFixed(2)}`;
}

export function integratePowerSample(
  current: UsageStore,
  prevSample: { at: number; watts: number } | null,
  nextAt: number,
  nextWatts: number,
  settings: TariffSettings,
): UsageStore {
  if (!prevSample || !Number.isFinite(nextAt) || !Number.isFinite(nextWatts) || nextWatts < 0 || nextAt <= prevSample.at) {
    return current;
  }
  const elapsedMs = nextAt - prevSample.at;
  // Ignore long gaps: interpolating across a paused/unavailable sensor stream would invent consumption.
  if (elapsedMs > 30_000) return current;
  const averageWatts = (prevSample.watts + nextWatts) / 2;
  // Convert watt-milliseconds to kilowatt-hours (1 kW = 1000 W, 1 h = 3,600,000 ms).
  const kwh = averageWatts * (elapsedMs / 3_600_000_000);
  if (!Number.isFinite(kwh) || kwh <= 0) return current;

  const midpoint = new Date(prevSample.at + elapsedMs / 2);
  const date = localDateKey(midpoint);
  const scheduleSelected = settings.nightSchedule !== 'unselected';
  const night =
    settings.nightSchedule === '0030-0730' || settings.nightSchedule === '2230-0530'
      ? isNightRateWindow(midpoint, settings.nightSchedule)
      : false;

  const existing = current.days.find((item) => item.date === date);
  const updatedDay: DailyUsage = {
    date,
    kwh: (existing?.kwh ?? 0) + kwh,
    dayKwh: (existing?.dayKwh ?? 0) + (night ? 0 : kwh),
    nightKwh: (existing?.nightKwh ?? 0) + (night ? kwh : 0),
    unpricedKwh: (existing?.unpricedKwh ?? 0) + (scheduleSelected ? 0 : kwh),
  };

  const sorted = [...current.days.filter((item) => item.date !== date), updatedDay].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  if (sorted.length <= MAX_STORED_DAYS) {
    return {
      days: sorted,
      ...(current.archivedTotals ? { archivedTotals: current.archivedTotals } : {}),
    };
  }

  const overflow = sorted.slice(0, sorted.length - MAX_STORED_DAYS);
  const retained = sorted.slice(-MAX_STORED_DAYS);
  const prevArchive = current.archivedTotals ?? {
    kwh: 0,
    dayKwh: 0,
    nightKwh: 0,
    unpricedKwh: 0,
    dayCount: 0,
  };
  const archivedTotals: ArchivedUsageTotals = overflow.reduce(
    (acc, item) => ({
      kwh: acc.kwh + item.kwh,
      dayKwh: acc.dayKwh + item.dayKwh,
      nightKwh: acc.nightKwh + item.nightKwh,
      unpricedKwh: acc.unpricedKwh + item.unpricedKwh,
      dayCount: acc.dayCount + 1,
    }),
    prevArchive,
  );
  return { days: retained, archivedTotals };
}

export function computePowerCostSummary(
  settings: TariffSettings,
  usage: UsageStore,
  telemetry: TelemetrySnapshot,
  nowDate: Date = new Date(),
): PowerCostSummary {
  const cpuReading = telemetry.readings['cpu.package_power'];
  const gpuReading = telemetry.readings['gpu.power'];
  const cpuWatts = cpuReading && telemetry.timestamp - cpuReading.updatedAt <= 10_000 ? cpuReading.value : undefined;
  const gpuWatts = gpuReading && telemetry.timestamp - gpuReading.updatedAt <= 10_000 ? gpuReading.value : undefined;
  const livePowerW = (Number.isFinite(cpuWatts) ? cpuWatts! : 0) + (Number.isFinite(gpuWatts) ? gpuWatts! : 0);
  const hasPower = Number.isFinite(cpuWatts) || Number.isFinite(gpuWatts);
  const powerLabel =
    Number.isFinite(cpuWatts) && Number.isFinite(gpuWatts)
      ? 'CPU + GPU package power'
      : Number.isFinite(cpuWatts)
        ? 'CPU package power only'
        : Number.isFinite(gpuWatts)
          ? 'GPU board/package power only'
          : 'Waiting for CPU/GPU power sensors';

  const todayKey = localDateKey(nowDate);
  const todayRow = usage.days.find((item) => item.date === todayKey);
  const todayDayKwh = todayRow?.dayKwh ?? 0;
  const todayNightKwh = todayRow?.nightKwh ?? 0;
  const todayUnpricedKwh = todayRow?.unpricedKwh ?? 0;
  const todayKwh = todayRow?.kwh ?? 0;
  const todayUsageCostPence = todayDayKwh * settings.dayRatePence + todayNightKwh * settings.nightRatePence;
  const todayTariffReady = settings.nightSchedule !== 'unselected' && todayUnpricedKwh < 0.0000001;

  const archived = usage.archivedTotals ?? {
    kwh: 0,
    dayKwh: 0,
    nightKwh: 0,
    unpricedKwh: 0,
    dayCount: 0,
  };
  const totalKwh = usage.days.reduce((sum, item) => sum + item.kwh, archived.kwh);
  const totalDayKwh = usage.days.reduce((sum, item) => sum + item.dayKwh, archived.dayKwh);
  const totalNightKwh = usage.days.reduce((sum, item) => sum + item.nightKwh, archived.nightKwh);
  const totalUnpricedKwh = usage.days.reduce((sum, item) => sum + item.unpricedKwh, archived.unpricedKwh);
  const totalDayCount = usage.days.length + archived.dayCount;
  const totalUsageCostPence = totalDayKwh * settings.dayRatePence + totalNightKwh * settings.nightRatePence;
  const totalStandingChargePence = totalDayCount * settings.standingChargePence;
  const totalTariffReady = settings.nightSchedule !== 'unselected' && totalUnpricedKwh < 0.0000001;

  return {
    cpuWatts,
    gpuWatts,
    livePowerW,
    hasPower,
    powerLabel,
    today: {
      kwh: todayKwh,
      dayKwh: todayDayKwh,
      nightKwh: todayNightKwh,
      unpricedKwh: todayUnpricedKwh,
      usageCostPence: todayUsageCostPence,
      standingChargePence: settings.standingChargePence,
      totalCostPence: todayUsageCostPence + settings.standingChargePence,
      tariffReady: todayTariffReady,
    },
    total: {
      kwh: totalKwh,
      dayKwh: totalDayKwh,
      nightKwh: totalNightKwh,
      unpricedKwh: totalUnpricedKwh,
      dayCount: totalDayCount,
      usageCostPence: totalUsageCostPence,
      standingChargePence: totalStandingChargePence,
      totalCostPence: totalUsageCostPence + totalStandingChargePence,
      tariffReady: totalTariffReady,
    },
  };
}

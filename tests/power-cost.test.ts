import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePowerCostSummary,
  formatPowerMoneyLive,
  integratePowerSample,
  localDateKey,
  type TariffSettings,
  type UsageStore,
} from '../src/utils/powerCost.ts';
import type { TelemetrySnapshot } from '../src/types/telemetry.ts';

function makeSnapshot(at: number, cpuWatts?: number, gpuWatts?: number): TelemetrySnapshot {
  const readings: TelemetrySnapshot['readings'] = {};
  if (cpuWatts !== undefined) {
    readings['cpu.package_power'] = {
      id: 'cpu.package_power',
      value: cpuWatts,
      min: cpuWatts,
      max: cpuWatts,
      avg: cpuWatts,
      samples: 1,
      status: 'nominal',
      source: 'live',
      history: [],
      updatedAt: at,
    };
  }
  if (gpuWatts !== undefined) {
    readings['gpu.power'] = {
      id: 'gpu.power',
      value: gpuWatts,
      min: gpuWatts,
      max: gpuWatts,
      avg: gpuWatts,
      samples: 1,
      status: 'nominal',
      source: 'live',
      history: [],
      updatedAt: at,
    };
  }
  return {
    timestamp: at,
    source: 'http',
    bridgeConnected: true,
    readings,
    liveSensorIds: Object.keys(readings),
    discoveredSensors: [],
    hardwareInfo: {
      cpuModel: 'Test CPU',
      gpuModel: 'Test GPU',
      motherboard: 'Test Board',
      memorySpec: '32 GB',
      psuSpec: '850W',
    },
  };
}

const FLAT_SETTINGS: TariffSettings = {
  dayRatePence: 30,
  nightRatePence: 10,
  standingChargePence: 50,
  nightSchedule: 'flat-day',
};

test('integratePowerSample integrates watt-milliseconds into kWh and ignores gaps over 30s', () => {
  const t0 = new Date(2026, 11, 21, 14, 0, 0).getTime();
  const t1 = t0 + 18_000; // 18s -> 0.005 h at 400 W = 0.002 kWh
  let store: UsageStore = { days: [] };
  store = integratePowerSample(store, { at: t0, watts: 400 }, t1, 400, FLAT_SETTINGS);
  assert.equal(store.days.length, 1);
  assert.ok(Math.abs(store.days[0].kwh - 0.002) < 1e-9);
  assert.ok(Math.abs(store.days[0].dayKwh - 0.002) < 1e-9);
  assert.equal(store.days[0].nightKwh, 0);
  assert.equal(store.days[0].unpricedKwh, 0);

  // Gap > 30s must be ignored
  const afterGap = integratePowerSample(store, { at: t1, watts: 400 }, t1 + 31_000, 400, FLAT_SETTINGS);
  assert.deepEqual(afterGap, store);
});

test('integratePowerSample marks unselected schedule energy as unpriced', () => {
  const unselected: TariffSettings = { ...FLAT_SETTINGS, nightSchedule: 'unselected' };
  const t0 = new Date(2026, 11, 21, 10, 0, 0).getTime();
  const t1 = t0 + 10_000;
  const store = integratePowerSample({ days: [] }, { at: t0, watts: 360 }, t1, 360, unselected);
  assert.equal(store.days.length, 1);
  assert.ok(Math.abs(store.days[0].unpricedKwh - 0.001) < 1e-9);

  const summary = computePowerCostSummary(unselected, store, makeSnapshot(t1, 120, 240), new Date(t1));
  assert.equal(summary.today.tariffReady, false);
  assert.equal(summary.total.tariffReady, false);
});

test('computePowerCostSummary separates usage-only electric cost from standing charges across today and all-time total', () => {
  const today = new Date(2026, 11, 21, 15, 0, 0);
  const yesterday = new Date(2026, 11, 20, 15, 0, 0);
  const store: UsageStore = {
    days: [
      { date: localDateKey(yesterday), kwh: 2.0, dayKwh: 1.0, nightKwh: 1.0, unpricedKwh: 0 },
      { date: localDateKey(today), kwh: 1.0, dayKwh: 1.0, nightKwh: 0, unpricedKwh: 0 },
    ],
    archivedTotals: {
      kwh: 3.0,
      dayKwh: 2.0,
      nightKwh: 1.0,
      unpricedKwh: 0,
      dayCount: 2,
    },
  };
  const summary = computePowerCostSummary(FLAT_SETTINGS, store, makeSnapshot(today.getTime(), 95, 255), today);
  assert.equal(summary.hasPower, true);
  assert.equal(summary.livePowerW, 350);
  // Today: 1.0 kWh * 30p = 30p usage, + 50p standing = 80p total
  assert.equal(summary.today.usageCostPence, 30);
  assert.equal(summary.today.standingChargePence, 50);
  assert.equal(summary.today.totalCostPence, 80);
  // Total: 4 days (2 stored + 2 archived), 4 dayKwh * 30p + 2 nightKwh * 10p = 140p usage, + 4*50p = 340p total
  assert.equal(summary.total.dayCount, 4);
  assert.equal(summary.total.kwh, 6.0);
  assert.equal(summary.total.usageCostPence, 140);
  assert.equal(summary.total.standingChargePence, 200);
  assert.equal(summary.total.totalCostPence, 340);
  assert.equal(summary.total.tariffReady, true);
});

test('integratePowerSample archives days past 365 into archivedTotals without losing cumulative cost', () => {
  const days = Array.from({ length: 365 }, (_, index) => {
    const d = new Date(2025, 0, 1 + index, 12, 0, 0);
    return { date: localDateKey(d), kwh: 1, dayKwh: 1, nightKwh: 0, unpricedKwh: 0 };
  });
  const nextDate = new Date(2026, 1, 1, 12, 0, 0);
  const store = integratePowerSample(
    { days },
    { at: nextDate.getTime() - 10_000, watts: 360 },
    nextDate.getTime(),
    360,
    FLAT_SETTINGS,
  );
  assert.equal(store.days.length, 365);
  assert.equal(store.archivedTotals?.dayCount, 1);
  assert.equal(store.archivedTotals?.kwh, 1);
  const summary = computePowerCostSummary(FLAT_SETTINGS, store, makeSnapshot(nextDate.getTime(), 100, 260), nextDate);
  assert.equal(summary.total.dayCount, 366);
  assert.ok(Math.abs(summary.total.kwh - 365.001) < 1e-9);
});

test('formatPowerMoneyLive shows 4 decimals for small non-zero usage and 2 decimals normally', () => {
  assert.equal(formatPowerMoneyLive(0), '£0.00');
  assert.equal(formatPowerMoneyLive(0.1234), '£0.0012');
  assert.equal(formatPowerMoneyLive(125), '£1.25');
});

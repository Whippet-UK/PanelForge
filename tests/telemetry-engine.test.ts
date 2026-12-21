import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSensorStatus,
  extractBridgeValues,
  extractDiscoveredBridgeSensors,
  SENSOR_DEFINITIONS,
} from '../src/engine/telemetryEngine.ts';
import { filterVisibleDebugLogEntries, isHiddenDebugLogEntry } from '../src/utils/debugLog.ts';

test('default CPU utilisation thresholds do not generate noisy warnings during local generation', () => {
  const cpuLoad = SENSOR_DEFINITIONS.find(sensor => sensor.id === 'cpu.load_total');
  assert.ok(cpuLoad);
  assert.equal(cpuLoad.disableDefaultAlerts, true);
  assert.equal(evaluateSensorStatus(cpuLoad, 100), 'nominal');
});

test('discovered LHM CPU load readings stay visible but do not raise default threshold alerts', () => {
  const payload = {
    Text: 'Computer',
    Children: [{
      Text: 'CPU',
      Children: [{
        Text: 'Load',
        Children: [{ Text: 'CPU Total', Value: '99 %' }],
      }],
    }],
  };
  const discovered = extractDiscoveredBridgeSensors(payload);
  const cpuLoad = discovered.definitions.find(sensor => /cpu\.load\.cpu\.total/i.test(sensor.id));
  assert.ok(cpuLoad);
  assert.equal(discovered.values[cpuLoad.id], 99);
  assert.equal(cpuLoad.disableDefaultAlerts, true);
  assert.equal(evaluateSensorStatus(cpuLoad, 99), 'nominal');
});

test('CPU temperature safety thresholds remain active', () => {
  const payload = {
    Text: 'Computer',
    Children: [{
      Text: 'CPU',
      Children: [{
        Text: 'Temperatures',
        Children: [{ Text: 'CPU Package', Value: '96 °C' }],
      }],
    }],
  };
  const discovered = extractDiscoveredBridgeSensors(payload);
  const cpuTemperature = discovered.definitions.find(sensor => /cpu\.temperatures\.cpu\.package/i.test(sensor.id));
  assert.ok(cpuTemperature);
  assert.equal(cpuTemperature.disableDefaultAlerts, undefined);
  assert.equal(cpuTemperature.warnThreshold, 80);
  assert.equal(cpuTemperature.critThreshold, 93);
  assert.equal(evaluateSensorStatus(cpuTemperature, 85), 'warning');
  assert.equal(evaluateSensorStatus(cpuTemperature, 96), 'critical');
});

test('LHM GPU Memory Used and Free parse thousands separators, MiB/MB units, and prefer exact dedicated entries over shared memory', () => {
  const payload = {
    Text: 'Computer',
    Children: [{
      Text: 'NVIDIA GeForce RTX 3070 Ti',
      Children: [{
        Text: 'Data',
        Children: [
          { Text: 'D3D Shared Memory Used', Value: '1,024.0 MB' },
          { Text: 'GPU Memory Used', Value: '5,120.0 MB', RawValue: 5120 },
          { Text: 'GPU Memory Free', Value: '3,072.0 MiB' },
          { Text: 'GPU Memory Total', Value: '8,192.0 MB' },
        ],
      }],
    }],
  };
  const values = extractBridgeValues(payload, {
    'gpu.vram_used': 'GPU Memory Used',
    'gpu.vram_free': 'GPU Memory Free',
  });
  assert.equal(values['gpu.vram_used'], 5);
  assert.equal(values['gpu.vram_free'], 3);
});

test('LHM GPU Memory Free derives cleanly from GPU Memory Total minus Used when LHM omits Free', () => {
  const payload = {
    Text: 'Computer',
    Children: [{
      Text: 'AMD Radeon RX',
      Children: [{
        Text: 'Data',
        Children: [
          { Text: 'GPU Memory Used', Value: '6.5 GB' },
          { Text: 'GPU Memory Total', Value: '16.0 GB' },
        ],
      }],
    }],
  };
  const values = extractBridgeValues(payload, {
    'gpu.vram_used': 'GPU Memory Used',
    'gpu.vram_free': 'GPU Memory Free',
  });
  assert.equal(values['gpu.vram_used'], 6.5);
  assert.equal(values['gpu.vram_free'], 9.5);
});

test('Debug Log hides LHM sensor warnings and errors while preserving LHM info and other subsystems', () => {
  const entries = [
    { id: '1', timestamp: '2026-12-21T00:00:00.000Z', subsystem: 'LHM' as const, severity: 'warn' as const, message: '[sensors] WARNING threshold triggered' },
    { id: '2', timestamp: '2026-12-21T00:00:01.000Z', subsystem: 'LHM' as const, severity: 'error' as const, message: '[sensors] CRITICAL threshold triggered' },
    { id: '3', timestamp: '2026-12-21T00:00:02.000Z', subsystem: 'LHM' as const, severity: 'info' as const, message: 'LibreHardwareMonitor feed connected' },
    { id: '4', timestamp: '2026-12-21T00:00:03.000Z', subsystem: 'RTSS/PresentMon FPS' as const, severity: 'error' as const, message: 'PresentMon failed' },
    { id: '5', timestamp: '2026-12-21T00:00:04.000Z', subsystem: 'SD WebUI Forge' as const, severity: 'warn' as const, message: 'Forge offline' },
  ];
  assert.equal(isHiddenDebugLogEntry(entries[0]), true);
  assert.equal(isHiddenDebugLogEntry(entries[1]), true);
  assert.equal(isHiddenDebugLogEntry(entries[2]), false);
  const visible = filterVisibleDebugLogEntries(entries);
  assert.deepEqual(visible.map(entry => entry.id), ['3', '4', '5']);
});

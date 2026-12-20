import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateSensorStatus,
  extractDiscoveredBridgeSensors,
  SENSOR_DEFINITIONS,
} from '../src/engine/telemetryEngine.ts';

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

import { SENSOR_DEFINITIONS } from '../engine/telemetryEngine';
import { PanelTemplate, PanelWidget } from '../types/panel';

const ACCENTS: Record<string, string> = {
  CPU: '#F05252',
  GPU: '#F59E0B',
  Motherboard: '#22D3EE',
  'System Memory': '#22D3EE',
  DIMM: '#A78BFA',
  'Cooling & Fans': '#34D399',
  'Power & Rails': '#A78BFA',
  'Storage & SMART': '#60A5FA',
  Network: '#F472B6',
  Other: '#A3E635',
};

function sensorCard(id: string, sensorId: string, x: number, y: number, width: number, height: number, dense = false, overrides: Partial<PanelWidget> = {}): PanelWidget {
  const def = SENSOR_DEFINITIONS.find((sensor) => sensor.id === sensorId);
  const accent = ACCENTS[def?.category ?? 'Other'] ?? '#EF4444';
  return {
    id,
    type: dense ? 'sensor_value' : 'sensor_bar',
    name: overrides.name ?? def?.label ?? 'Unbound sensor',
    x, y, width, height,
    zIndex: 10,
    visible: true,
    locked: false,
    sensorId,
    showUnit: true,
    showLabel: true,
    customLabel: overrides.customLabel ?? def?.shortLabel ?? 'BIND SENSOR',
    fontFamily: 'mono',
    fontSize: dense ? 31 : 42,
    fontWeight: '700',
    textAlign: 'left',
    textColor: '#F8FAFC',
    labelColor: '#94A3B8',
    accentColor: accent,
    warningColor: '#F59E0B',
    criticalColor: '#FF2D55',
    backgroundColor: 'rgba(10,13,19,0.86)',
    borderColor: `${accent}99`,
    borderWidth: 1,
    borderGlowColor: accent,
    borderGlowSize: dense ? 2 : 5,
    borderRadius: 8,
    opacity: 1,
    barOrientation: 'horizontal',
    ...overrides,
  };
}

function headerWidget(id: string, title: string): PanelWidget {
  return {
    id,
    type: 'text_label',
    name: title,
    x: 44,
    y: 28,
    width: 2472,
    height: 44,
    zIndex: 20,
    visible: true,
    locked: false,
    sensorId: 'cpu.package_temp',
    showUnit: false,
    showLabel: false,
    fontFamily: 'display',
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'left',
    textColor: '#F8FAFC',
    labelColor: '#94A3B8',
    accentColor: '#EF4444',
    warningColor: '#F59E0B',
    criticalColor: '#FF2D55',
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    opacity: 1,
    staticText: title,
  };
}

const featuredSensorIds = [
  'cpu.package_temp', 'cpu.load_total', 'cpu.core_clocks_avg', 'cpu.package_power',
  'gpu.core_temp', 'gpu.load', 'gpu.core_clock', 'gpu.power',
  'ram.used_pct', 'ram.used_gb', 'ram.free_gb', 'ram.dimm_temp',
  'gpu.vram_used_pct', 'gpu.vram_used', 'gpu.vram_free', 'gpu.vram_temp',
  'fan.pump_rpm', 'fan.cpu_rpm', 'drive.nvme0_temp', 'net.down_mbps', 'net.up_mbps',
];

const compactCols = 4;
const compactWidth = 596;
const compactHeight = 224;
const compactGapX = 20;
const compactGapY = 20;

const redesignedWidgets = [headerWidget('cc-memory-header', 'CRIMSON CARBON  /  QHD LIVE HARDWARE ARRAY'), ...featuredSensorIds.map((sensorId, index) => {
  const col = index % compactCols;
  const row = Math.floor(index / compactCols);
  return sensorCard(
    `cc-memory-${sensorId.replace(/[^a-z0-9]+/gi, '-')}`,
    sensorId,
    44 + col * (compactWidth + compactGapX),
    98 + row * (compactHeight + compactGapY),
    compactWidth,
    compactHeight,
  );
})];

const denseCols = 5;
const denseWidth = 480;
const denseHeight = 146;
const denseGapX = 20;
const denseGapY = 16;

const fullSensorWidgets = [headerWidget('cc-full-header', 'CRIMSON CARBON  /  COMPLETE BUILT-IN SENSOR GRID'), ...SENSOR_DEFINITIONS.map((def, index) => {
  const col = index % denseCols;
  const row = Math.floor(index / denseCols);
  return sensorCard(
    `cc-full-${def.id.replace(/[^a-z0-9]+/gi, '-')}`,
    def.id,
    44 + col * (denseWidth + denseGapX),
    88 + row * (denseHeight + denseGapY),
    denseWidth,
    denseHeight,
    true,
  );
})];

function telemetryCard(id: string, title: string, sensorId: string, x: number, y: number, width: number, height: number, options: Partial<PanelWidget> = {}): PanelWidget {
  return sensorCard(id, sensorId, x, y, width, height, true, {
    type: 'sensor_value', name: title, customLabel: title.toUpperCase(),
    fontSize: height < 115 ? 23 : 29, backgroundColor: 'rgba(10,13,19,0.88)',
    borderColor: 'rgba(255,255,255,0.16)', borderGlowSize: 0, ...options,
  });
}

const telemetryWidgets: PanelWidget[] = [
  headerWidget('cc-telemetry-title', 'CRIMSON CARBON  /  FULL SYSTEM TELEMETRY'),
  ...[
    ['CPU TEMPERATURE', 'cpu.package_temp'], ['CPU VOLTAGE', 'cpu.vcore'], ['CPU POWER', 'cpu.package_power'],
    ['CPU LOAD', 'cpu.load_total'], ['CPU CLOCK', 'cpu.core_clocks_avg'], ['AIO COOLANT', 'coolant.temp'],
    ['AIO PUMP SPEED', 'fan.pump_rpm'], ['RADIATOR FAN', 'fan.cpu_rpm'],
  ].map(([title, sensorId], i) => telemetryCard(`cc-left-${i}`, title, sensorId, 40, 104 + i * 158, 520, 132)),
  ...[
    ['GPU TEMPERATURE', 'gpu.core_temp'], ['GPU VOLTAGE', 'gpu.core_voltage'], ['GPU POWER', 'gpu.power'],
    ['GPU LOAD', 'gpu.load'], ['GPU CLOCK', 'gpu.core_clock'], ['VRAM TEMPERATURE', 'gpu.vram_temp'],
    ['VRAM ALLOCATED', 'gpu.vram_used_pct'], ['GPU FAN SPEED', 'gpu.fan_rpm'],
  ].map(([title, sensorId], i) => telemetryCard(`cc-right-${i}`, title, sensorId, 2000, 104 + i * 158, 520, 132,
    title === 'GPU CLOCK' ? { customUnit: 'GHz', valueScale: 1 / 1000, decimals: 2 } : {})),
  telemetryCard('cc-center-clock', 'Local Date & Time', 'cpu.package_temp', 590, 88, 1370, 82, { type: 'datetime', clockDisplay: 'datetime', showLabel: false, fontSize: 38 }),
  ...[
    ['Download · KB/s', 'net.down_mbps', 'KB/s'], ['Download · Mbps', 'net.down_mbps', 'Mbps'], ['Download · MB/s', 'net.down_mbps', 'MB/s'],
    ['Upload · KB/s', 'net.up_mbps', 'KB/s'], ['Upload · Mbps', 'net.up_mbps', 'Mbps'], ['Upload · MB/s', 'net.up_mbps', 'MB/s'],
  ].map(([title, sensorId, unit], i) => telemetryCard(`cc-network-${i}`, title, sensorId, 590 + i * 229, 202, 218, 104,
    { networkDisplayUnit: unit as PanelWidget['networkDisplayUnit'], customUnit: unit, decimals: unit === 'Mbps' ? 1 : 1 })),
  telemetryCard('cc-fps', 'Frames Per Second', 'gpu.fps', 590, 324, 674, 104),
  telemetryCard('cc-frametime', 'Frame Time', 'gpu.frametime', 1286, 324, 674, 104),
  ...[
    ['PSU +12V', 'psu.v12'], ['PSU +5V', 'psu.v5'], ['PSU +3.3V', 'psu.v33'], ['TOTAL POWER', 'psu.total_system_power'],
  ].map(([title, sensorId], i) => telemetryCard(`cc-psu-${i}`, title, sensorId, 590 + i * 343, 446, 330, 102)),
  ...Array.from({ length: 4 }, (_, driveIndex) => {
    const x = 590 + driveIndex * 343;
    const driveName = ['DRIVE 1 · OS', 'DRIVE 2 · GAMES', 'DRIVE 3', 'DRIVE 4'][driveIndex];
    const knownIds = driveIndex === 0
      ? ['drive.nvme0_health', 'drive.nvme0_temp', 'drive.nvme0_used']
      : driveIndex === 1 ? ['drive.nvme1_health', 'drive.nvme1_temp'] : [];
    const slots = [
      ['Health', knownIds[0] ?? ''], ['Temperature', knownIds[1] ?? ''], ['Used', knownIds[2] ?? ''],
      ['Free', ''], ['Read', ''], ['Write', ''],
    ];
    return [{
        ...headerWidget(`cc-drive-header-${driveIndex}`, driveName), x, y: 570, width: 330, height: 38, fontSize: 20,
      },
      ...slots.map(([metric, sensorId], row) => telemetryCard(
        `cc-drive-${driveIndex}-${row}`, `${driveName} ${metric}`, sensorId, x, 616 + row * 118, 330, 100,
        { customLabel: `${driveName} · ${metric}` },
      ))];
  }).flat(),
];

export const CRIMSON_CARBON_SENSOR_TEMPLATES: PanelTemplate[] = [
  {
    id: 'template-crimson-carbon-memory-redesign-1440p',
    name: 'Crimson Carbon 1440p — Memory Redesign',
    description: 'A cleaner QHD sensor wall with dedicated memory utilization, used, and free panels alongside the core CPU, GPU, cooling, storage, and network readings.',
    width: 2560,
    height: 1440,
    backgroundColor: '#080A0F',
    backgroundFit: 'fill',
    widgets: redesignedWidgets,
    updatedAt: Date.now(),
    isBuiltIn: true,
  },
  {
    id: 'template-crimson-carbon-all-sensors-1440p',
    name: 'Crimson Carbon 1440p — Full Sensor Grid',
    description: 'A dense five-column QHD panel with a separate live readout slot for every built-in Jinkymark Studio sensor, including memory utilization, used, and free.',
    width: 2560,
    height: 1440,
    backgroundColor: '#080A0F',
    backgroundFit: 'fill',
    widgets: fullSensorWidgets,
    updatedAt: Date.now(),
    isBuiltIn: true,
  },
  {
    id: 'template-crimson-carbon-full-system-telemetry-1440p',
    name: 'Crimson Carbon 1440p — Full System Telemetry',
    description: '53 telemetry widgets with left CPU, center date/network/FPS/storage/PSU, and right GPU zones, plus section titles. Network has separate KB/s, Mbps, and MB/s widgets. Unavailable drive readings are marked for live sensor binding.',
    width: 2560,
    height: 1440,
    backgroundColor: '#080A0F',
    backgroundFit: 'fill',
    widgets: telemetryWidgets,
    updatedAt: Date.now(),
    isBuiltIn: true,
  },
];

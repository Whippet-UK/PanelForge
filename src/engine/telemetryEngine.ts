import {
  SensorDefinition,
  SensorReading,
  SensorStatus,
  TelemetrySnapshot,
} from '../types/telemetry';

export const SENSOR_DEFINITIONS: SensorDefinition[] = [
  // CPU
  {
    id: 'cpu.package_temp',
    label: 'CPU Package Temperature',
    shortLabel: 'CPU TEMP',
    category: 'CPU',
    unit: '°C',
    decimals: 0,
    min: 20,
    max: 105,
    warnThreshold: 80,
    critThreshold: 93,
    description: 'Primary CPU package die temperature reading.',
  },
  {
    id: 'cpu.core_max_temp',
    label: 'CPU Core Max Temperature',
    shortLabel: 'CORE MAX',
    category: 'CPU',
    unit: '°C',
    decimals: 0,
    min: 20,
    max: 105,
    warnThreshold: 82,
    critThreshold: 95,
    description: 'Hottest individual physical core on the CPU die.',
  },
  {
    id: 'cpu.load_total',
    label: 'CPU Total Utilization',
    shortLabel: 'CPU LOAD',
    category: 'CPU',
    unit: '%',
    decimals: 0,
    min: 0,
    max: 100,
    warnThreshold: 85,
    critThreshold: 97,
    // Heavy generation workloads can legitimately saturate the CPU; keep the reading visible without raising default app-error alerts.
    disableDefaultAlerts: true,
    description: 'Aggregate utilization across all logical processors. High load is expected during demanding local generation tasks.',
  },
  {
    id: 'cpu.core_clocks_avg',
    label: 'CPU Effective Clock',
    shortLabel: 'CPU CLK',
    category: 'CPU',
    unit: 'GHz',
    decimals: 2,
    min: 1.5,
    max: 6.0,
    warnThreshold: 5.7,
    critThreshold: 5.95,
    description: 'Average effective clock speed across active CPU cores.',
  },
  {
    id: 'cpu.package_power',
    label: 'CPU Package Power',
    shortLabel: 'CPU PWR',
    category: 'CPU',
    unit: 'W',
    decimals: 0,
    min: 15,
    max: 260,
    warnThreshold: 210,
    critThreshold: 245,
    description: 'Total electrical power consumed by CPU cores and uncore.',
  },
  {
    id: 'cpu.vcore',
    label: 'CPU Core Voltage (Vcore)',
    shortLabel: 'VCORE',
    category: 'CPU',
    unit: 'V',
    decimals: 3,
    min: 0.7,
    max: 1.55,
    warnThreshold: 1.42,
    critThreshold: 1.49,
    description: 'Core supply voltage delivered by motherboard VRM.',
  },

  // GPU
  {
    id: 'gpu.core_temp',
    label: 'GPU Core Temperature',
    shortLabel: 'GPU TEMP',
    category: 'GPU',
    unit: '°C',
    decimals: 0,
    min: 25,
    max: 95,
    warnThreshold: 78,
    critThreshold: 87,
    description: 'Primary graphics processor die temperature.',
  },
  {
    id: 'gpu.hotspot_temp',
    label: 'GPU Hot Spot Temperature',
    shortLabel: 'GPU HOTSPOT',
    category: 'GPU',
    unit: '°C',
    decimals: 0,
    min: 28,
    max: 110,
    warnThreshold: 92,
    critThreshold: 102,
    description: 'Peak thermal sensor across the GPU silicon die.',
  },
  {
    id: 'gpu.vram_temp',
    label: 'GPU Memory Junction Temp',
    shortLabel: 'VRAM TEMP',
    category: 'GPU',
    unit: '°C',
    decimals: 0,
    min: 30,
    max: 110,
    warnThreshold: 92,
    critThreshold: 102,
    description: 'GDDR6X / VRAM thermal junction reading.',
  },
  {
    id: 'gpu.load',
    label: 'GPU Core Utilization',
    shortLabel: 'GPU LOAD',
    category: 'GPU',
    unit: '%',
    decimals: 0,
    min: 0,
    max: 100,
    warnThreshold: 92,
    critThreshold: 99,
    description: '3D / Compute shader core utilization percentage.',
  },
  {
    id: 'gpu.vram_used_pct',
    label: 'GPU VRAM Usage',
    shortLabel: 'VRAM USE',
    category: 'GPU',
    unit: '%',
    decimals: 0,
    min: 0,
    max: 100,
    warnThreshold: 88,
    critThreshold: 96,
    description: 'Dedicated graphics memory allocation percentage.',
  },
  {
    id: 'gpu.vram_used',
    label: 'GPU Memory Used (VRAM)',
    shortLabel: 'GPU MEM USED',
    category: 'GPU',
    unit: 'GB',
    decimals: 2,
    min: 0,
    max: 24,
    warnThreshold: 7.2,
    critThreshold: 7.8,
    description: 'Dedicated graphics memory currently used (LibreHardwareMonitor: GPU Memory Used).',
  },
  {
    id: 'gpu.vram_free',
    label: 'GPU Memory Free (VRAM)',
    shortLabel: 'GPU MEM FREE',
    category: 'GPU',
    unit: 'GB',
    decimals: 2,
    min: 0,
    max: 24,
    warnThreshold: 1.5,
    critThreshold: 0.6,
    invertThreshold: true,
    description: 'Dedicated graphics memory currently free (LibreHardwareMonitor: GPU Memory Free).',
  },
  {
    id: 'gpu.core_clock',
    label: 'GPU Core Clock',
    shortLabel: 'GPU CLK',
    category: 'GPU',
    unit: 'MHz',
    decimals: 0,
    min: 210,
    max: 3000,
    warnThreshold: 2880,
    critThreshold: 2980,
    description: 'Live graphics core boost frequency.',
  },
  {
    id: 'gpu.core_voltage',
    label: 'GPU Core Voltage',
    shortLabel: 'GPU VOLT',
    category: 'GPU',
    unit: 'V',
    decimals: 3,
    min: 0.5,
    max: 1.3,
    warnThreshold: 1.15,
    critThreshold: 1.25,
    description: 'Live graphics core voltage reported by the GPU telemetry provider.',
  },
  {
    id: 'gpu.power',
    label: 'GPU Board Power',
    shortLabel: 'GPU PWR',
    category: 'GPU',
    unit: 'W',
    decimals: 0,
    min: 20,
    max: 480,
    warnThreshold: 420,
    critThreshold: 455,
    description: 'Total graphics card board power draw.',
  },
  {
    id: 'gpu.fan_rpm',
    label: 'GPU Fan Speed',
    shortLabel: 'GPU FAN',
    category: 'GPU',
    unit: 'RPM',
    decimals: 0,
    min: 0,
    max: 3400,
    warnThreshold: 2800,
    critThreshold: 3200,
    description: 'Primary graphics shroud cooling fan speed.',
  },
  {
    id: 'gpu.fps',
    label: 'Frame Rate (RTSS / PresentMon)',
    shortLabel: 'FPS',
    category: 'GPU',
    unit: 'FPS',
    decimals: 0,
    min: 0,
    max: 240,
    warnThreshold: 235,
    critThreshold: 240,
    description: 'Real-time application frame rate from RivaTuner Statistics Server (RTSS) shared memory or PresentMon capture.',
  },
  {
    id: 'gpu.frametime',
    label: 'Frame Time',
    shortLabel: 'FRAMETIME',
    category: 'GPU',
    unit: 'ms',
    decimals: 1,
    min: 2,
    max: 50,
    warnThreshold: 18,
    critThreshold: 33,
    description: 'Real-time frame interval in milliseconds from RTSS shared memory or PresentMon.',
  },

  // Motherboard & RAM
  {
    id: 'mobo.vrm_temp',
    label: 'VRM MOS Temperature',
    shortLabel: 'VRM TEMP',
    category: 'Motherboard',
    unit: '°C',
    decimals: 0,
    min: 25,
    max: 115,
    warnThreshold: 82,
    critThreshold: 98,
    description: 'CPU power-stage MOSFET VRM temperature.',
  },
  {
    id: 'mobo.board_temp',
    label: 'Motherboard System Temp',
    shortLabel: 'MOBO TEMP',
    category: 'Motherboard',
    unit: '°C',
    decimals: 0,
    min: 20,
    max: 75,
    warnThreshold: 55,
    critThreshold: 65,
    description: 'Ambient PCB sensor near PCIe and socket zones.',
  },
  {
    id: 'mobo.chipset_temp',
    label: 'PCH / Chipset Temperature',
    shortLabel: 'CHIPSET',
    category: 'Motherboard',
    unit: '°C',
    decimals: 0,
    min: 25,
    max: 90,
    warnThreshold: 70,
    critThreshold: 82,
    description: 'Motherboard platform controller hub temperature.',
  },
  {
    id: 'ram.used_pct',
    label: 'System Memory Utilization',
    shortLabel: 'SYS MEM %',
    category: 'System Memory',
    unit: '%',
    decimals: 0,
    min: 0,
    max: 100,
    warnThreshold: 85,
    critThreshold: 95,
    description: 'Committed physical DDR5 system memory percentage.',
  },
  {
    id: 'ram.used_gb',
    label: 'System Memory Used',
    shortLabel: 'SYS USED',
    category: 'System Memory',
    unit: 'GB',
    decimals: 1,
    min: 0,
    max: 64,
    warnThreshold: 54,
    critThreshold: 61,
    description: 'Physical RAM allocated out of 64.0 GB installed.',
  },
  {
    id: 'ram.free_gb',
    label: 'System Memory Free',
    shortLabel: 'SYS FREE',
    category: 'System Memory',
    unit: 'GB',
    decimals: 1,
    min: 0,
    max: 256,
    warnThreshold: 8,
    critThreshold: 3,
    invertThreshold: true,
    description: 'Physical system memory currently available to Windows.',
  },
  {
    id: 'ram.dimm_temp',
    label: 'DIMM Temperature',
    shortLabel: 'DIMM TEMP',
    category: 'DIMM',
    unit: '°C',
    decimals: 0,
    min: 22,
    max: 75,
    warnThreshold: 52,
    critThreshold: 62,
    description: 'DDR5 PMIC / SPD thermal sensor reading.',
  },

  // Cooling & Fans
  {
    id: 'coolant.temp',
    label: 'AIO Liquid Coolant Temp',
    shortLabel: 'AIO LIQUID',
    category: 'Cooling & Fans',
    unit: '°C',
    decimals: 1,
    min: 20,
    max: 60,
    warnThreshold: 44,
    critThreshold: 52,
    description: 'Closed-loop liquid cooler coolant temperature.',
  },
  {
    id: 'fan.pump_rpm',
    label: 'AIO Pump Speed',
    shortLabel: 'PUMP RPM',
    category: 'Cooling & Fans',
    unit: 'RPM',
    decimals: 0,
    min: 800,
    max: 3400,
    warnThreshold: 3200,
    critThreshold: 3350,
    description: 'Liquid cooler impeller pump tachometer.',
  },
  {
    id: 'fan.cpu_rpm',
    label: 'CPU Radiator Fan Speed',
    shortLabel: 'RAD FAN',
    category: 'Cooling & Fans',
    unit: 'RPM',
    decimals: 0,
    min: 400,
    max: 2400,
    warnThreshold: 2100,
    critThreshold: 2350,
    description: 'Radiator push fan tachometer.',
  },
  {
    id: 'fan.case_1_rpm',
    label: 'Chassis Intake Fans',
    shortLabel: 'INTAKE',
    category: 'Cooling & Fans',
    unit: 'RPM',
    decimals: 0,
    min: 400,
    max: 2000,
    warnThreshold: 1750,
    critThreshold: 1950,
    description: 'Front mesh intake fan header RPM.',
  },

  // Power & Rails
  {
    id: 'psu.v12',
    label: 'PSU +12V Rail',
    shortLabel: '+12V RAIL',
    category: 'Power & Rails',
    unit: 'V',
    decimals: 3,
    min: 11.2,
    max: 12.6,
    warnThreshold: 11.65,
    critThreshold: 11.45,
    invertThreshold: true,
    nominalCenter: 12.0,
    nominalTolerance: 0.35,
    description: 'ATX +12V main power rail stability (spec ±5%: 11.40V–12.60V).',
  },
  {
    id: 'psu.v5',
    label: 'PSU +5V Rail',
    shortLabel: '+5V RAIL',
    category: 'Power & Rails',
    unit: 'V',
    decimals: 3,
    min: 4.7,
    max: 5.25,
    warnThreshold: 4.82,
    critThreshold: 4.75,
    invertThreshold: true,
    nominalCenter: 5.0,
    nominalTolerance: 0.18,
    description: 'ATX +5V logic and USB delivery rail.',
  },
  {
    id: 'psu.v33',
    label: 'PSU +3.3V Rail',
    shortLabel: '+3.3V RAIL',
    category: 'Power & Rails',
    unit: 'V',
    decimals: 3,
    min: 3.1,
    max: 3.47,
    warnThreshold: 3.19,
    critThreshold: 3.14,
    invertThreshold: true,
    nominalCenter: 3.3,
    nominalTolerance: 0.11,
    description: 'ATX +3.3V motherboard & M.2 slot rail.',
  },
  {
    id: 'psu.total_system_power',
    label: 'Total System Draw',
    shortLabel: 'SYS PWR',
    category: 'Power & Rails',
    unit: 'W',
    decimals: 0,
    min: 40,
    max: 850,
    warnThreshold: 680,
    critThreshold: 790,
    description: 'Combined CPU, GPU, board, and peripheral DC draw.',
  },

  // Storage & SMART
  {
    id: 'drive.nvme0_temp',
    label: 'NVMe 0 (OS) Temperature',
    shortLabel: 'NVME0 TEMP',
    category: 'Storage & SMART',
    unit: '°C',
    decimals: 0,
    min: 25,
    max: 85,
    warnThreshold: 66,
    critThreshold: 76,
    description: 'Primary Gen4 OS NVMe controller/NAND temperature.',
  },
  {
    id: 'drive.nvme0_health',
    label: 'NVMe 0 SMART Health',
    shortLabel: 'NVME0 HLTH',
    category: 'Storage & SMART',
    unit: '%',
    decimals: 0,
    min: 0,
    max: 100,
    warnThreshold: 80,
    critThreshold: 50,
    invertThreshold: true,
    description: 'Remaining SSD endurance from SMART Percentage Used.',
  },
  {
    id: 'drive.nvme0_used',
    label: 'NVMe 0 Capacity Used',
    shortLabel: 'NVME0 USED',
    category: 'Storage & SMART',
    unit: '%',
    decimals: 0,
    min: 0,
    max: 100,
    warnThreshold: 85,
    critThreshold: 95,
    description: 'C: System partition capacity utilization.',
  },
  {
    id: 'drive.nvme1_temp',
    label: 'NVMe 1 (Games) Temperature',
    shortLabel: 'NVME1 TEMP',
    category: 'Storage & SMART',
    unit: '°C',
    decimals: 0,
    min: 25,
    max: 85,
    warnThreshold: 66,
    critThreshold: 76,
    description: 'Secondary 4TB NVMe drive temperature.',
  },
  {
    id: 'drive.nvme1_health',
    label: 'NVMe 1 SMART Health',
    shortLabel: 'NVME1 HLTH',
    category: 'Storage & SMART',
    unit: '%',
    decimals: 0,
    min: 0,
    max: 100,
    warnThreshold: 80,
    critThreshold: 50,
    invertThreshold: true,
    description: 'Secondary NVMe endurance status.',
  },
  {
    id: 'drive.hdd0_temp',
    label: 'SATA HDD Archive Temp',
    shortLabel: 'HDD0 TEMP',
    category: 'Storage & SMART',
    unit: '°C',
    decimals: 0,
    min: 22,
    max: 65,
    warnThreshold: 48,
    critThreshold: 55,
    description: 'Mechanical 3.5" archive drive spindle temperature.',
  },

  // Network
  {
    id: 'net.down_mbps',
    label: 'Download Rate',
    shortLabel: 'DOWNLOAD',
    category: 'Network',
    unit: 'Mbps',
    decimals: 1,
    min: 0,
    max: 1000,
    warnThreshold: 850,
    critThreshold: 970,
    description: '2.5GbE NIC inbound throughput.',
  },
  {
    id: 'net.up_mbps',
    label: 'Upload Rate',
    shortLabel: 'UPLOAD',
    category: 'Network',
    unit: 'Mbps',
    decimals: 1,
    min: 0,
    max: 1000,
    warnThreshold: 850,
    critThreshold: 970,
    description: '2.5GbE NIC outbound throughput.',
  },
  {
    id: 'net.down_total_gb',
    label: 'Network Data Downloaded',
    shortLabel: 'DOWN TOTAL',
    category: 'Network',
    unit: 'GB',
    decimals: 1,
    min: 0,
    max: 100000,
    warnThreshold: 85000,
    critThreshold: 97000,
    disableDefaultAlerts: true,
    description: 'Cumulative data downloaded by the selected network adapter, as reported by LibreHardwareMonitor.',
  },
  {
    id: 'net.up_total_gb',
    label: 'Network Data Uploaded',
    shortLabel: 'UP TOTAL',
    category: 'Network',
    unit: 'GB',
    decimals: 1,
    min: 0,
    max: 100000,
    warnThreshold: 85000,
    critThreshold: 97000,
    disableDefaultAlerts: true,
    description: 'Cumulative data uploaded by the selected network adapter, as reported by LibreHardwareMonitor.',
  },
];

export const SENSOR_MAP: Record<string, SensorDefinition> = Object.fromEntries(
  SENSOR_DEFINITIONS.map((s) => [s.id, s])
);

const LIVE_SENSOR_FALLBACK_LABELS: Record<string, string[]> = {
  'cpu.package_temp': ['Core (Tctl/Tdie)', 'CPU Package'],
  'cpu.core_max_temp': ['CCD1 (Tdie)', 'Core Max'],
  'cpu.package_power': ['Package', 'CPU Package'],
  'cpu.vcore': ['Core (SVI2 TFN)'],
  'gpu.load': ['GPU Core', 'GPU Utilization', 'D3D 3D'],
  'gpu.core_voltage': ['GPU Core Voltage', 'GPU Voltage'],
  'gpu.power': ['GPU Package'],
  'gpu.vram_temp': ['GPU Memory Junction'],
  'gpu.vram_used_pct': ['GPU Memory', 'GPU Memory Utilization'],
  'gpu.vram_used': ['GPU Memory Used', 'GPU Dedicated Memory Used', 'D3D Dedicated Memory Used'],
  'gpu.vram_free': ['GPU Memory Free', 'GPU Dedicated Memory Free'],
  'ram.used_gb': ['Memory Used'],
  'ram.free_gb': ['Memory Available'],
  'fan.pump_rpm': ['Fan #6'],
  'fan.cpu_rpm': ['Fan #2'],
  'psu.v33': ['+3.3V'],
  'net.down_mbps': ['Ethernet 2 / Throughput / Download Speed'],
  'net.up_mbps': ['Ethernet 2 / Throughput / Upload Speed'],
  'net.down_total_gb': ['Ethernet 2 / Data / Data Downloaded'],
  'net.up_total_gb': ['Ethernet 2 / Data / Data Uploaded'],
};

export function evaluateSensorStatus(def: SensorDefinition, value: number): SensorStatus {
  if (def.disableDefaultAlerts) {
    return 'nominal';
  }
  if (def.nominalCenter !== undefined && def.nominalTolerance !== undefined) {
    const dev = Math.abs(value - def.nominalCenter);
    if (dev >= def.nominalTolerance * 1.45) return 'critical';
    if (dev >= def.nominalTolerance) return 'warning';
    return 'nominal';
  }
  if (def.invertThreshold) {
    if (value <= def.critThreshold) return 'critical';
    if (value <= def.warnThreshold) return 'warning';
    return 'nominal';
  }
  if (value >= def.critThreshold) return 'critical';
  if (value >= def.warnThreshold) return 'warning';
  return 'nominal';
}

export function createInitialSnapshot(): TelemetrySnapshot {
  return {
    readings: {},
    timestamp: Date.now(),
    source: 'none',
    bridgeConnected: false,
    liveSensorIds: [],
    discoveredSensors: [],
    hardwareInfo: { cpuModel: 'Not reported', gpuModel: 'Not reported', motherboard: 'Not reported by sensor source', memorySpec: 'Not reported by sensor source', psuSpec: 'Not reported by sensor source' },
  };
}

/** Builds telemetry only from finite values received from a live sensor source. */
export function evaluateCustomRuleStatus(
  rule: import('../types/telemetry').SensorThresholdRule | undefined,
  value: number,
): import('../types/telemetry').SensorStatus | null {
  if (!rule || !rule.enabled || !Number.isFinite(value)) return null;
  if (typeof rule.critAbove === 'number' && Number.isFinite(rule.critAbove) && value >= rule.critAbove) {
    return 'critical';
  }
  if (typeof rule.critBelow === 'number' && Number.isFinite(rule.critBelow) && value <= rule.critBelow) {
    return 'critical';
  }
  if (typeof rule.warnAbove === 'number' && Number.isFinite(rule.warnAbove) && value >= rule.warnAbove) {
    return 'warning';
  }
  if (typeof rule.warnBelow === 'number' && Number.isFinite(rule.warnBelow) && value <= rule.warnBelow) {
    return 'warning';
  }
  return 'nominal';
}

export function updateLiveTelemetrySnapshot(
  previous: TelemetrySnapshot,
  liveValues: Record<string, number>,
  discoveredSensors: SensorDefinition[],
  source: 'websocket' | 'http' | 'presentmon' | 'rtss' | 'mixed',
  hardwareInfo: Partial<TelemetrySnapshot['hardwareInfo']> = {},
  alertRules: import('../types/telemetry').SensorThresholdRule[] = [],
): TelemetrySnapshot {
  const now = Date.now();
  const definitions = new Map([...SENSOR_DEFINITIONS, ...discoveredSensors].map((definition) => [definition.id, definition]));
  const rulesBySensor = new Map(
    alertRules.filter((r) => r.enabled).map((rule) => [rule.sensorId, rule]),
  );
  const readings: Record<string, SensorReading> = {};
  const liveSensorIds: string[] = [];

  for (const [id, value] of Object.entries(liveValues)) {
    const definition = definitions.get(id);
    if (!definition || !Number.isFinite(value)) continue;
    const rounded = Number(value.toFixed(definition.decimals));
    const old = previous.readings[id];
    const samples = (old?.samples ?? 0) + 1;
    const ruleStatus = evaluateCustomRuleStatus(rulesBySensor.get(id), rounded);
    readings[id] = {
      id, value: rounded,
      min: old ? Math.min(old.min, rounded) : rounded,
      max: old ? Math.max(old.max, rounded) : rounded,
      avg: old ? Number(((old.avg * old.samples + rounded) / samples).toFixed(definition.decimals)) : rounded,
      samples,
      history: [...(old?.history ?? []).slice(-35), rounded],
      historyPoints: [...(old?.historyPoints ?? []).slice(-599), { value: rounded, timestamp: now }],
      status: ruleStatus ?? evaluateSensorStatus(definition, rounded),
      updatedAt: now,
      source: 'live',
    };
    liveSensorIds.push(id);
  }

  const hasLiveValues = liveSensorIds.length > 0;
  return {
    readings, timestamp: now, source: hasLiveValues ? source : 'none',
    bridgeConnected: hasLiveValues, liveSensorIds,
    discoveredSensors: hasLiveValues ? discoveredSensors : [],
    hardwareInfo: { ...previous.hardwareInfo, ...hardwareInfo },
  };
}
/**
 * Parses either a flat dictionary { "cpu.package_temp": 64, ... }
 * or LibreHardwareMonitor / OpenHardwareMonitor tree JSON.
 */
export function extractBridgeValues(
  payload: unknown,
  sensorMap: Record<string, string>
): Record<string, number> {
  const result: Record<string, number> = {};
  if (!payload || typeof payload !== 'object') return result;

  // Case 1: Direct sensor dictionary { sensors: { "cpu.package_temp": 68 } } or flat object
  const maybeObj = payload as Record<string, unknown>;
  const directSource =
    maybeObj.sensors && typeof maybeObj.sensors === 'object'
      ? (maybeObj.sensors as Record<string, unknown>)
      : maybeObj;

  for (const def of SENSOR_DEFINITIONS) {
    const val = directSource[def.id];
    if (typeof val === 'number' && !Number.isNaN(val)) {
      result[def.id] = val;
    }
  }

  // Case 2: LibreHardwareMonitor / OpenHardwareMonitor recursive Children tree
  const flatLabels: Array<{ text: string; path: string; value: number; unit: string }> = [];
  const walkLhm = (node: unknown, parents: string[] = []) => {
    if (!node || typeof node !== 'object') return;
    const n = node as Record<string, unknown>;
    const text = typeof n.Text === 'string' ? n.Text : '';
    const path = text ? [...parents, text] : parents;
    const parsedReading = parseBridgeNodeReading(n);
    if (text && parsedReading) {
      flatLabels.push({
        text: text.toLowerCase(),
        path: path.join(' / ').toLowerCase(),
        value: parsedReading.value,
        unit: parsedReading.unit.toLowerCase(),
      });
    }
    if (Array.isArray(n.Children)) {
      for (const child of n.Children) walkLhm(child, path);
    }
  };
  walkLhm(payload);

  if (flatLabels.length > 0) {
    const preferredSectionForUnit = (unit?: string): RegExp | null => {
      const normalized = (unit ?? '').replace(/[\s°]/g, '').toLowerCase();
      if (normalized === '%') return /\/load\//i;
      if (normalized === 'c' || normalized === 'f') return /\/temperatures?\//i;
      if (normalized === 'mhz' || normalized === 'ghz') return /\/clocks?\//i;
      if (normalized === 'w') return /\/powers?\//i;
      if (normalized === 'v') return /\/voltages?\//i;
      if (normalized === 'rpm') return /\/fans?\//i;
      if (normalized === 'gb' || normalized === 'gib' || normalized === 'mb' || normalized === 'mib') return /\/(?:smalldata|data)\//i;
      if (normalized === 'mbps') return /\/throughput\//i;
      return null;
    };

    const pickCompatibleMatch = (
      label: string,
      targetUnit: string | undefined,
      avoidSharedMemory: boolean,
      sensorId?: string,
    ): number | null => {
      const candidates = flatLabels.filter((item) => item.path.includes(label));
      if (candidates.length === 0) return null;
      const sectionPattern = preferredSectionForUnit(targetUnit);
      const isGpuSensor = Boolean(sensorId && sensorId.startsWith('gpu.'));
      const isGpuLoad = sensorId === 'gpu.load';
      const scored = candidates
        .map((item) => {
          const value = normalizeBridgeUnit(item.value, item.unit, targetUnit);
          if (value === null) return null;
          const isExactText = item.text === label;
          const hasMatchingUnit = Boolean(item.unit);
          const matchesSection = sectionPattern ? sectionPattern.test(item.path) : false;
          const isSharedMemory = avoidSharedMemory && /\bshared\b/i.test(item.path);
          const isDiscreteGpu = /\b(?:geforce|rtx|gtx|quadro|titan|radeon\s+rx|radeon\s+pro|intel\s+arc)\b/i.test(item.path);
          const isIntegratedGpu = /\b(?:uhd\s+graphics|iris\s+xe|radeon\(tm\)\s+graphics|amd\s+radeon\s+graphics|vega\s+\d+)\b/i.test(item.path) && !isDiscreteGpu;
          const isGenericGpu = /\bgpu|nvidia|geforce|radeon|intel arc\b/i.test(item.path);
          const isSecondaryGpuNode = /\b(?:memory\s+controller|video\s+engine|bus|d3d\s+(?:copy|decode|encode|vr|security))\b/i.test(item.text);
          if (sensorId === 'gpu.vram_used_pct' && isSecondaryGpuNode) return null;
          const isSecondaryGpuLoad = isGpuLoad && isSecondaryGpuNode;
          const priority =
            (isExactText ? 6 : 0) +
            (matchesSection ? 6 : 0) +
            (hasMatchingUnit ? 4 : 0) +
            (isGpuSensor && isDiscreteGpu ? 5 : 0) +
            (isGenericGpu ? 2 : 0) -
            (isGpuSensor && isIntegratedGpu ? 5 : 0) -
            (isSharedMemory ? 12 : 0) -
            (isSecondaryGpuLoad ? 8 : 0);
          return { value, priority };
        })
        .filter((entry): entry is { value: number; priority: number } => entry !== null)
        .sort((a, b) => b.priority - a.priority);
      return scored.length > 0 ? scored[0].value : null;
    };

    for (const [sensorId, matchLabel] of Object.entries(sensorMap)) {
      if (result[sensorId] !== undefined) continue;
      const needle = matchLabel.trim().toLowerCase();
      const def = SENSOR_MAP[sensorId];
      const labelsToTry = [...(needle ? [needle] : []), ...(LIVE_SENSOR_FALLBACK_LABELS[sensorId] ?? []).map((label) => label.toLowerCase())];
      const avoidSharedMemory = sensorId === 'gpu.vram_used' || sensorId === 'gpu.vram_free' || sensorId === 'gpu.vram_used_pct';
      for (const label of labelsToTry) {
        const matched = pickCompatibleMatch(label, def?.unit, avoidSharedMemory, sensorId);
        if (matched !== null) {
          result[sensorId] = matched;
          break;
        }
      }
    }

    // Derive missing GPU Memory Free, Used, or Usage % strictly from real live LHM GPU Memory Total when available.
    const vramTotalGb =
      pickCompatibleMatch('gpu memory total', 'GB', true, 'gpu.vram_used')
      ?? pickCompatibleMatch('gpu dedicated memory total', 'GB', true, 'gpu.vram_used');
    if (vramTotalGb !== null && vramTotalGb > 0) {
      if (result['gpu.vram_free'] === undefined && result['gpu.vram_used'] !== undefined) {
        result['gpu.vram_free'] = Math.max(0, vramTotalGb - result['gpu.vram_used']);
      } else if (result['gpu.vram_used'] === undefined && result['gpu.vram_free'] !== undefined) {
        result['gpu.vram_used'] = Math.max(0, vramTotalGb - result['gpu.vram_free']);
      }
      if (result['gpu.vram_used_pct'] === undefined && result['gpu.vram_used'] !== undefined) {
        result['gpu.vram_used_pct'] = Math.max(0, Math.min(100, (result['gpu.vram_used'] / vramTotalGb) * 100));
      }
    }
  }

  return result;
}

function parseBridgeNumericString(raw: string): { value: number; unit: string } | null {
  const trimmed = raw.trim();
  if (!trimmed || /^(?:n\/?a|nan|inf|-inf|-|—)$/i.test(trimmed)) return null;
  const match = trimmed.match(/^(-?\d[\d\s.,]*(?:e[+-]?\d+)?)\s*(.*)$/i);
  if (!match) return null;
  let numStr = match[1].replace(/[\s\u00a0]/g, '');
  const hasComma = numStr.includes(',');
  const hasDot = numStr.includes('.');
  if (hasComma && hasDot) {
    if (numStr.lastIndexOf(',') > numStr.lastIndexOf('.')) {
      // European format: 1.234,5
      numStr = numStr.replace(/\./g, '').replace(',', '.');
    } else {
      // US/UK format: 5,120.0
      numStr = numStr.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = numStr.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      numStr = `${parts[0]}.${parts[1]}`;
    } else {
      numStr = numStr.replace(/,/g, '');
    }
  }
  const parsed = Number(numStr);
  // Reject non-finite values and float32 max sentinel values reported by unresponsive sensors.
  if (!Number.isFinite(parsed) || Math.abs(parsed) >= 1e30) return null;
  return { value: parsed, unit: (match[2] ?? '').trim() };
}

function parseBridgeNodeReading(node: Record<string, unknown>): { value: number; unit: string } | null {
  const rawField = node.RawValue;
  const valueField = node.Value;
  const parsedValue = typeof valueField === 'string' || typeof valueField === 'number'
    ? parseBridgeNumericString(String(valueField))
    : null;
  const parsedRaw = typeof rawField === 'string' || typeof rawField === 'number'
    ? parseBridgeNumericString(String(rawField))
    : null;
  if (parsedRaw && parsedValue) {
    return {
      value: parsedRaw.value,
      unit: parsedRaw.unit || parsedValue.unit,
    };
  }
  return parsedRaw ?? parsedValue;
}

export function extractDiscoveredBridgeSensors(payload: unknown): { definitions: SensorDefinition[]; values: Record<string, number> } {
  const entries: Array<{ text: string; path: string; value: number; unit: string }> = [];
  const walk = (node: unknown, parents: string[] = []) => {
    if (!node || typeof node !== 'object') return;
    const item = node as Record<string, unknown>;
    const text = typeof item.Text === 'string' ? item.Text.trim() : '';
    const path = text ? [...parents, text] : parents;
    const parsedReading = parseBridgeNodeReading(item);
    if (text && parsedReading) {
      entries.push({ text, path: path.join(' / '), value: parsedReading.value, unit: parsedReading.unit });
    }
    if (Array.isArray(item.Children)) item.Children.forEach((child) => walk(child, path));
  };
  walk(payload);

  const occurrenceCounts = new Map<string, number>();
  const occurrenceEntries = entries.map((entry) => {
    const normalizedId = entry.path.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '');
    const occurrence = (occurrenceCounts.get(normalizedId) ?? 0) + 1;
    occurrenceCounts.set(normalizedId, occurrence);
    return { ...entry, occurrence };
  });
  const storageRoots = Array.from(new Set(occurrenceEntries.flatMap((entry) => {
    if (!/free space|total space|data read|data written|read rate|write rate|throughput/i.test(entry.path)) return [];
    const parts = entry.path.split(/\s*\/\s*/).filter(Boolean);
    const sectionIndex = parts.findIndex((part) => /^(data|throughput)$/i.test(part));
    return sectionIndex > 0 ? [parts.slice(0, sectionIndex).join(' / ').toLowerCase()] : [];
  })));

  const definitions: SensorDefinition[] = [];
  const values: Record<string, number> = {};
  for (const entry of occurrenceEntries) {
    const baseId = `lhm.${entry.path.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '')}`;
    const id = `${baseId}${entry.occurrence > 1 ? `.instance-${entry.occurrence}` : ''}`;
    const unit = entry.unit || '';
    const pathLower = entry.path.toLowerCase();
    const category: SensorDefinition['category'] = /cpu|processor|ryzen|intel core/.test(pathLower) ? 'CPU'
      : /gpu|nvidia|geforce|radeon|graphics/.test(pathLower) ? 'GPU'
        : /dimm|spd/.test(pathLower) ? 'DIMM'
          : /memory|ram/.test(pathLower) ? 'System Memory'
            : /motherboard|mainboard|chipset|pch|vrm/.test(pathLower) ? 'Motherboard'
              : /fan|pump|cool|liquid/.test(pathLower) ? 'Cooling & Fans'
                : /network|ethernet|wi-?fi|nic/.test(pathLower) ? 'Network'
                  : /nvme|drive|disk|storage|ssd|hdd|free space|total space|data read|data written|read rate|write rate|throughput/.test(pathLower) || storageRoots.some((root) => pathLower.startsWith(`${root} /`)) ? 'Storage & SMART'
                    : /power|voltage|vrm|psu|battery/.test(pathLower) ? 'Power & Rails'
                      : 'Other';
    const unitKey = unit.toLowerCase().replace(/[\s°]/g, '');
    const max = unitKey === '%' ? 100
      : unitKey === 'c' ? 125
        : unitKey === 'f' ? 260
          : unitKey === 'rpm' ? 20000
            : unitKey === 'mhz' ? 12000
              : unitKey === 'ghz' ? 20
                : unitKey === 'w' ? 2500
                  : unitKey === 'v' ? 50
                    : unitKey === 'gb' || unitKey === 'gib' ? 4096
                      : unitKey === 'tb' || unitKey === 'tib' ? 16
                        : unitKey === 'mb' || unitKey === 'mib' ? 1048576
                          : unitKey === 'kb/s' || unitKey === 'kib/s' || unitKey === 'kbps' ? 1000000
                            : unitKey === 'mb/s' || unitKey === 'mib/s' || unitKey === 'mbps' ? 2500
                              : unitKey === 'gb/s' || unitKey === 'gib/s' || unitKey === 'gbps' ? 20
                                : unitKey === 'b/s' ? 100000000
                                  : 100;
    const isCpuUtilization = category === 'CPU' && unitKey === '%' && /load|utilization|usage/i.test(pathLower);
    const isCpuTemperature = category === 'CPU' && unitKey === 'c' && /temp|tctl|tdie/i.test(pathLower);
    const cpuTemperatureWarn = /package|tctl|tdie/i.test(pathLower) ? 80 : 82;
    const cpuTemperatureCritical = /package|tctl|tdie/i.test(pathLower) ? 93 : 95;
    const shouldDisableDefaultAlerts =
      isCpuUtilization ||
      (!isCpuTemperature &&
        unitKey !== 'c' &&
        unitKey !== 'f' &&
        !(unitKey === '%' && !/free|space|level|throughput/i.test(pathLower)));
    const decimals = unitKey === 'v' ? 3 : unitKey === 'c' || unitKey === 'f' || unitKey === 'w' || unitKey === 'mhz' ? 1 : unitKey === '%' || unitKey === 'rpm' ? 0 : 2;
    const pathParts = entry.path.split(/\s*\/\s*/).filter(Boolean);
    const sectionIndex = pathParts.findIndex((part) => /^(data|throughput|temperatures|levels|factors|load)$/i.test(part));
    const deviceName = sectionIndex > 0 ? pathParts[sectionIndex - 1] : '';
    const isDriveMetric = category === 'Storage & SMART';
    const deviceSuffix = entry.occurrence > 1 ? ` (#${entry.occurrence})` : '';
    const displayLabel = isDriveMetric && deviceName ? `${entry.text} — ${deviceName}${deviceSuffix}` : entry.text;
    definitions.push({
      id,
      label: displayLabel,
      shortLabel: displayLabel.slice(0, 22).toUpperCase(),
      category,
      unit,
      decimals,
      min: 0,
      max,
      warnThreshold: isCpuTemperature ? cpuTemperatureWarn : max * 0.85,
      critThreshold: isCpuTemperature ? cpuTemperatureCritical : max * 0.97,
      ...(shouldDisableDefaultAlerts ? { disableDefaultAlerts: true } : {}),
      description: `Live LibreHardwareMonitor reading from ${entry.path}${entry.occurrence > 1 ? ` [instance ${entry.occurrence}]` : ''}.`,
    });
    values[id] = entry.value;
  }

  const driveCapacity = new Map<string, { deviceName: string; total?: number; free?: number; unit: string; occurrence: number }>();
  for (const entry of occurrenceEntries) {
    if (!/^(free space|total space)$/i.test(entry.text)) continue;
    const parts = entry.path.split(/\s*\/\s*/).filter(Boolean);
    const dataIndex = parts.findIndex((part) => /^data$/i.test(part));
    if (dataIndex <= 0) continue;
    const devicePath = parts.slice(0, dataIndex).join(' / ');
    const deviceName = parts[dataIndex - 1];
    const deviceInstanceKey = `${devicePath}#${entry.occurrence}`;
    const capacity = driveCapacity.get(deviceInstanceKey) ?? { deviceName, unit: entry.unit, occurrence: entry.occurrence };
    if (/^free space$/i.test(entry.text)) capacity.free = entry.value;
    else capacity.total = entry.value;
    driveCapacity.set(deviceInstanceKey, capacity);
  }
  for (const [deviceInstanceKey, capacity] of driveCapacity) {
    if (capacity.total === undefined || capacity.free === undefined) continue;
    const devicePath = deviceInstanceKey.slice(0, deviceInstanceKey.lastIndexOf('#'));
    const value = Math.max(0, capacity.total - capacity.free);
    const baseId = `lhm.${devicePath.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '')}.data.used.space`;
    const id = `${baseId}${capacity.occurrence > 1 ? `.instance-${capacity.occurrence}` : ''}`;
    const decimals = /^(?:gb|gib|tb|tib)$/i.test(capacity.unit) ? 1 : 0;
    definitions.push({
      id,
      label: `Used Space — ${capacity.deviceName}${capacity.occurrence > 1 ? ` (#${capacity.occurrence})` : ''}`,
      shortLabel: `USED ${capacity.deviceName}`.slice(0, 22).toUpperCase(),
      category: 'Storage & SMART',
      unit: capacity.unit,
      decimals,
      min: 0,
      max: Math.max(capacity.total, 1),
      warnThreshold: capacity.total * 0.85,
      critThreshold: capacity.total * 0.95,
      disableDefaultAlerts: true,
      description: `Derived from Total Space minus Free Space for ${devicePath}${capacity.occurrence > 1 ? ` [instance ${capacity.occurrence}]` : ''}.`,
    });
    values[id] = value;
  }
  return { definitions, values };
}

function normalizeBridgeUnit(value: number, sourceUnit: string, targetUnit?: string): number | null {
  if (!targetUnit) return value;
  const rawSource = sourceUnit.replace(/\s+/g, '').replace('°', '');
  const source = rawSource.toLowerCase();
  const target = targetUnit.replace(/\s+/g, '').replace('°', '').toLowerCase();
  if (!source || source === target) return value;
  if (target === 'ghz' && source === 'mhz') return value / 1000;
  if (target === 'mhz' && source === 'ghz') return value * 1000;
  if (target === 'gb') {
    if (['gib', 'gb'].includes(source)) return value;
    if (['mib', 'mb'].includes(source)) return value / 1024;
    if (['kib', 'kb'].includes(source)) return value / (1024 * 1024);
    if (['tib', 'tb'].includes(source)) return value * 1024;
  }
  if (target === 'mbps') {
    if (source === 'b/s') return (value * 8) / 1_000_000;
    if (rawSource === 'KB/s') return (value * 8 * 1000) / 1_000_000;
    if (rawSource === 'KiB/s') return (value * 8 * 1024) / 1_000_000;
    if (rawSource === 'MB/s') return (value * 8 * 1_000_000) / 1_000_000;
    if (rawSource === 'MiB/s') return (value * 8 * 1024 * 1024) / 1_000_000;
    if (rawSource === 'GB/s') return (value * 8 * 1_000_000_000) / 1_000_000;
    if (rawSource === 'GiB/s') return (value * 8 * 1024 * 1024 * 1024) / 1_000_000;
    if (rawSource === 'kb/s' || source === 'kbit/s' || source === 'kbps') return value / 1000;
    if (rawSource === 'mb/s' || source === 'mbit/s' || source === 'mbps') return value;
    if (rawSource === 'gb/s' || source === 'gbit/s' || source === 'gbps') return value * 1000;
  }
  return null;
}

export function extractBridgeHardwareInfo(payload: unknown): Partial<TelemetrySnapshot['hardwareInfo']> {
  const labels: string[] = [];
  const visit = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    const n = node as Record<string, unknown>;
    if (typeof n.Text === 'string') labels.push(n.Text.trim());
    if (Array.isArray(n.Children)) n.Children.forEach(visit);
  };
  visit(payload);

  const pick = (pattern: RegExp) => labels.find((label) => pattern.test(label));
  const result: Partial<TelemetrySnapshot['hardwareInfo']> = {};
  const cpuModel = pick(/\b(?:AMD\s+Ryzen|Intel\s+.*\b(?:Core|Xeon))\b/i);
  const gpuModel = pick(/\b(?:NVIDIA\s+GeForce|AMD\s+Radeon|Intel\s+Arc)\b/i);
  const motherboard = pick(/\b(?:TUF|ROG|CROSSHAIR|AORUS|PROART|PRIME|B[3456]50|X[3456]70|Z[67]90)\b/i);
  const memorySpec = pick(/\bDDR[345](?:\s*[- ]?\s*\d{4,5})?\b/i);
  if (cpuModel) result.cpuModel = cpuModel;
  if (gpuModel) result.gpuModel = gpuModel;
  if (motherboard) result.motherboard = motherboard;
  if (memorySpec) result.memorySpec = memorySpec;
  return result;
}

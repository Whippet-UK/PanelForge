export type SensorCategory =
  | 'CPU'
  | 'GPU'
  | 'Motherboard'
  | 'System Memory'
  | 'DIMM'
  | 'Cooling & Fans'
  | 'Power & Rails'
  | 'Storage & SMART'
  | 'Network'
  | 'Other';

export type SensorStatus = 'nominal' | 'warning' | 'critical';

export interface SensorDefinition {
  id: string;
  label: string;
  shortLabel: string;
  category: SensorCategory;
  unit: string;
  decimals: number;
  min: number;
  max: number;
  warnThreshold: number;
  critThreshold: number;
  /** If true, lower values trigger warning/critical (e.g. drive health %, rail undervolt) */
  invertThreshold?: boolean;
  /** For voltage rails with a nominal target center */
  nominalCenter?: number;
  nominalTolerance?: number;
  /** If true, built-in warnThreshold/critThreshold alerts are skipped unless a custom user rule is set */
  disableDefaultAlerts?: boolean;
  description: string;
}

export interface SensorReading {
  id: string;
  value: number;
  min: number;
  max: number;
  avg: number;
  samples: number;
  history: number[];
  historyPoints?: Array<{ value: number; timestamp: number }>;
  status: SensorStatus;
  updatedAt: number;
  source: 'live';
}

export interface TelemetrySnapshot {
  readings: Record<string, SensorReading>;
  timestamp: number;
  source: 'none' | 'websocket' | 'http' | 'presentmon' | 'rtss' | 'mixed';
  bridgeConnected: boolean;
  liveSensorIds: string[];
  discoveredSensors: SensorDefinition[];
  hardwareInfo: {
    cpuModel: string;
    gpuModel: string;
    motherboard: string;
    memorySpec: string;
    psuSpec: string;
  };
}

export type FpsProvider = 'rtss' | 'presentmon';

export interface RtssAppSample {
  processId: number;
  name: string;
  fullPath: string;
  fps: number | null;
  frameTimeMs: number | null;
  active: boolean;
  foreground: boolean;
  dwFlags: number;
}

export interface RtssStatus {
  supported: boolean;
  running: boolean;
  version: string | null;
  selectedProcessId: number | null;
  activeProcessId: number | null;
  activeProcessName: string | null;
  fps: number | null;
  frameTimeMs: number | null;
  sampleAt: number | null;
  apps: RtssAppSample[];
  lastError: string | null;
}

export interface PresentMonStatus {
  available: boolean;
  active: boolean;
  processId: number | null;
  processName: string | null;
  startedAt: number | null;
  fps: number | null;
  frameTimeMs: number | null;
  sampleAt: number | null;
  lastError: string | null;
}

export interface FpsTelemetryStatus {
  provider: FpsProvider;
  available: boolean;
  active: boolean;
  processId: number | null;
  processName: string | null;
  fps: number | null;
  frameTimeMs: number | null;
  sampleAt: number | null;
  lastError: string | null;
  rtss: RtssStatus;
  presentMon: PresentMonStatus;
}

export type BridgeProtocol = 'websocket' | 'http';

export interface BridgeConfig {
  enabled: boolean;
  protocol: BridgeProtocol;
  url: string;
  pollIntervalMs: number;
  sensorMap: Record<string, string>;
}

export interface SensorThresholdRule {
  sensorId: string;
  enabled: boolean;
  warnAbove?: number;
  critAbove?: number;
  warnBelow?: number;
  critBelow?: number;
}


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
  source: 'none' | 'websocket' | 'http' | 'presentmon' | 'mixed';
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

export type BridgeProtocol = 'websocket' | 'http';

export interface BridgeConfig {
  enabled: boolean;
  protocol: BridgeProtocol;
  url: string;
  pollIntervalMs: number;
  sensorMap: Record<string, string>;
}

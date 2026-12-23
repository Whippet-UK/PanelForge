import { CustomFontRecord, CustomGaugePack, PanelTemplate } from '../types/panel';
import { BridgeConfig, SensorThresholdRule } from '../types/telemetry';

const DB_NAME = 'panelforge_studio_db';
const DB_VERSION = 2;
const STORE_TEMPLATES = 'templates';
const STORE_GAUGES = 'gauge_packs';
const STORE_FONTS = 'custom_fonts';
const LOCAL_ACTIVE_TEMPLATE_KEY = 'panelforge_active_template_id';
const LOCAL_LIVE_TEMPLATE_KEY = 'panelforge_live_template_id';
const LOCAL_BRIDGE_CONFIG_KEY = 'panelforge_bridge_config';
const LOCAL_ACTIVE_GOOGLE_FONTS_KEY = 'panelforge_active_google_fonts';
const LOCAL_ALERT_RULES_KEY = 'panelforge_alert_rules';
const LOCAL_UPLOADED_ASSETS_KEY = 'panelforge.uploadedDesignAssets.v1';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TEMPLATES)) {
        db.createObjectStore(STORE_TEMPLATES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_GAUGES)) {
        db.createObjectStore(STORE_GAUGES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FONTS)) {
        db.createObjectStore(STORE_FONTS, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadSavedTemplates(): Promise<PanelTemplate[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_TEMPLATES, 'readonly');
      const store = tx.objectStore(STORE_TEMPLATES);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as PanelTemplate[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveTemplateToDB(template: PanelTemplate): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
    const store = tx.objectStore(STORE_TEMPLATES);
    store.put(template);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteTemplateFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_TEMPLATES, 'readwrite');
    const store = tx.objectStore(STORE_TEMPLATES);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSavedGaugePacks(): Promise<CustomGaugePack[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_GAUGES, 'readonly');
      const store = tx.objectStore(STORE_GAUGES);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as CustomGaugePack[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveGaugePackToDB(pack: CustomGaugePack): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GAUGES, 'readwrite');
    const store = tx.objectStore(STORE_GAUGES);
    store.put(pack);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteGaugePackFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_GAUGES, 'readwrite');
    const store = tx.objectStore(STORE_GAUGES);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadUploadedFontsFromDB(): Promise<CustomFontRecord[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_FONTS, 'readonly');
      const store = tx.objectStore(STORE_FONTS);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as CustomFontRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveUploadedFontToDB(font: CustomFontRecord): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FONTS, 'readwrite');
    const store = tx.objectStore(STORE_FONTS);
    store.put(font);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteUploadedFontFromDB(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_FONTS, 'readwrite');
    const store = tx.objectStore(STORE_FONTS);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export function loadActiveGoogleFontIds(): string[] | null {
  try {
    const raw = localStorage.getItem(LOCAL_ACTIVE_GOOGLE_FONTS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

export function saveActiveGoogleFontIds(ids: string[]): void {
  try {
    localStorage.setItem(LOCAL_ACTIVE_GOOGLE_FONTS_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export function getStoredActiveTemplateId(): string | null {
  try {
    return localStorage.getItem(LOCAL_ACTIVE_TEMPLATE_KEY);
  } catch {
    return null;
  }
}

export function setStoredActiveTemplateId(id: string): void {
  try {
    localStorage.setItem(LOCAL_ACTIVE_TEMPLATE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

export function getStoredLiveTemplateId(): string | null {
  try {
    return localStorage.getItem(LOCAL_LIVE_TEMPLATE_KEY);
  } catch {
    return null;
  }
}

export function setStoredLiveTemplateId(id: string): void {
  try {
    localStorage.setItem(LOCAL_LIVE_TEMPLATE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

/** Keeps Designer editing and Live Display selection independent when deleting a project. */
export function resolveProjectSelectionAfterDelete(
  remainingTemplates: Array<{ id: string }>,
  deletedId: string,
  activeTemplateId: string,
  liveTemplateId: string,
): { nextActiveTemplateId: string; nextLiveTemplateId: string } {
  const fallbackId = remainingTemplates[0]?.id ?? '';
  const hasActive = remainingTemplates.some((t) => t.id === activeTemplateId);
  const hasLive = remainingTemplates.some((t) => t.id === liveTemplateId);
  return {
    nextActiveTemplateId: activeTemplateId === deletedId || !hasActive ? fallbackId : activeTemplateId,
    nextLiveTemplateId: liveTemplateId === deletedId || !hasLive ? fallbackId : liveTemplateId,
  };
}

export function loadBridgeConfig(): BridgeConfig {
  const defaults: BridgeConfig = {
    enabled: true,
    protocol: 'http',
    url: '/api/telemetry/librehardwaremonitor',
    pollIntervalMs: 1000,
    sensorMap: {
      'cpu.package_temp': 'Core (Tctl/Tdie)',
      'cpu.core_max_temp': 'CCD1 (Tdie)',
      'cpu.load_total': 'CPU Total',
      'cpu.core_clocks_avg': 'Cores (Average Effective)',
      'cpu.package_power': 'Package',
      'cpu.vcore': 'Core (SVI2 TFN)',
      'gpu.core_temp': 'GPU Core',
      'gpu.hotspot_temp': 'GPU Hot Spot',
      'gpu.vram_temp': 'GPU Memory Junction',
      'gpu.load': 'GPU Core',
      'gpu.vram_used_pct': 'GPU Memory',
      'gpu.vram_used': 'GPU Memory Used',
      'gpu.vram_free': 'GPU Memory Free',
      'gpu.core_clock': 'GPU Core',
      'gpu.core_voltage': 'GPU Core Voltage',
      'gpu.power': 'GPU Package',
      'gpu.fan_rpm': 'GPU Fan',
      'ram.used_pct': 'Memory',
      'ram.used_gb': 'Memory Used',
      'ram.free_gb': 'Memory Available',
      'ram.dimm_temp': 'DIMM',
      'coolant.temp': 'Coolant',
      'fan.pump_rpm': 'Fan #6',
      'fan.cpu_rpm': 'Fan #2',
      'psu.v33': '+3.3V',
      'net.down_mbps': 'Ethernet 2 / Throughput / Download Speed',
      'net.up_mbps': 'Ethernet 2 / Throughput / Upload Speed',
      'net.down_total_gb': 'Ethernet 2 / Data / Data Downloaded',
      'net.up_total_gb': 'Ethernet 2 / Data / Data Uploaded',
    },
  };
  try {
    const raw = localStorage.getItem(LOCAL_BRIDGE_CONFIG_KEY);
    if (!raw) return defaults;
    const stored = JSON.parse(raw) as Partial<BridgeConfig>;
    const legacyLhmUrl = stored.url === 'http://localhost:8085/data.json'
      || stored.url === 'http://127.0.0.1:8085/data.json';
    const savedSensorMap = { ...defaults.sensorMap, ...(stored.sensorMap ?? {}) };
    const legacyDefaults: Record<string, [string, string]> = {
      'cpu.package_power': ['CPU Package Power', 'Package'],
      'gpu.load': ['GPU Core Load', 'GPU Core'],
      'gpu.power': ['GPU Power', 'GPU Board Power'],
      'cpu.core_clocks_avg': ['CPU CLK', 'Cores (Average Effective)'],
      'net.down_mbps': ['Ethernet Download Rate (Mbps)', 'Ethernet 2 / Throughput / Download Speed'],
      'net.up_mbps': ['Ethernet Upload Rate (Mbps)', 'Ethernet 2 / Throughput / Upload Speed'],
      'net.down_total_gb': ['Ethernet Download Total (GB)', 'Ethernet 2 / Data / Data Downloaded'],
      'net.up_total_gb': ['Ethernet Upload Total (GB)', 'Ethernet 2 / Data / Data Uploaded'],
      'fan.pump_rpm': ['AIO Pump Speed', 'Fan #6'],
      'fan.cpu_rpm': ['Radiator Fan Speed', 'Fan #2'],
      'gpu.vram_used': ['VRAM Used', 'GPU Memory Used'],
      'gpu.vram_free': ['VRAM Free', 'GPU Memory Free'],
    };
    for (const [sensorId, [oldLabel, newLabel]] of Object.entries(legacyDefaults)) {
      const isOldGpuPowerMapping = sensorId === 'gpu.power'
        && ['GPU Power', 'GPU Board Power'].includes(savedSensorMap[sensorId]);
      if (savedSensorMap[sensorId] === oldLabel || isOldGpuPowerMapping) {
        savedSensorMap[sensorId] = sensorId === 'gpu.power' ? 'GPU Package' : newLabel;
      }
    }
    return {
      ...defaults,
      ...stored,
      ...(legacyLhmUrl ? { enabled: true, url: defaults.url } : {}),
      sensorMap: savedSensorMap,
    };
  } catch {
    return defaults;
  }
}

export function saveBridgeConfig(config: BridgeConfig): void {
  try {
    localStorage.setItem(LOCAL_BRIDGE_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function loadAlertRules(): SensorThresholdRule[] {
  try {
    const raw = localStorage.getItem(LOCAL_ALERT_RULES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SensorThresholdRule =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SensorThresholdRule).sensorId === 'string' &&
        (item as SensorThresholdRule).sensorId.trim().length > 0 &&
        typeof (item as SensorThresholdRule).enabled === 'boolean',
    );
  } catch {
    return [];
  }
}

export function saveAlertRules(rules: SensorThresholdRule[]): void {
  try {
    localStorage.setItem(LOCAL_ALERT_RULES_KEY, JSON.stringify(rules));
  } catch {
    // ignore
  }
}

export interface UploadedDesignAsset {
  id: string;
  name: string;
  kind: 'bezel' | 'frame' | 'decal';
  dataUrl: string;
}

export interface WorkspaceBundleV1 {
  format: 'panelforge-workspace-v1';
  exportedAt: string;
  activeTemplateId: string;
  liveTemplateId?: string;
  activeGoogleFontIds: string[];
  bridgeConfig: BridgeConfig;
  alertRules: SensorThresholdRule[];
  templates: PanelTemplate[];
  gaugePacks: CustomGaugePack[];
  uploadedFonts: CustomFontRecord[];
  uploadedAssets?: UploadedDesignAsset[];
}

export function buildWorkspaceBundle(input: {
  activeTemplateId: string;
  liveTemplateId?: string;
  activeGoogleFontIds: string[];
  bridgeConfig: BridgeConfig;
  alertRules: SensorThresholdRule[];
  templates: PanelTemplate[];
  gaugePacks: CustomGaugePack[];
  fonts: CustomFontRecord[];
}): WorkspaceBundleV1 {
  let uploadedAssets: UploadedDesignAsset[] = [];
  try {
    const rawAssets = localStorage.getItem(LOCAL_UPLOADED_ASSETS_KEY);
    if (rawAssets) {
      const parsed = JSON.parse(rawAssets);
      if (Array.isArray(parsed)) uploadedAssets = parsed;
    }
  } catch {
    uploadedAssets = [];
  }

  return {
    format: 'panelforge-workspace-v1',
    exportedAt: new Date().toISOString(),
    activeTemplateId: input.activeTemplateId,
    ...(input.liveTemplateId ? { liveTemplateId: input.liveTemplateId } : {}),
    activeGoogleFontIds: input.activeGoogleFontIds,
    bridgeConfig: input.bridgeConfig,
    alertRules: input.alertRules,
    templates: input.templates.filter((t) => !t.isBuiltIn),
    gaugePacks: input.gaugePacks.filter((g) => g.sourceType !== 'builtin'),
    uploadedFonts: input.fonts.filter((f) => f.source === 'upload'),
    ...(uploadedAssets.length > 0 ? { uploadedAssets } : {}),
  };
}

export function parseWorkspaceBundle(rawText: string): WorkspaceBundleV1 {
  const parsed = JSON.parse(rawText) as Partial<WorkspaceBundleV1>;
  if (!parsed || typeof parsed !== 'object' || parsed.format !== 'panelforge-workspace-v1') {
    throw new Error('Selected file is not a valid Jinkymark Studio workspace bundle (panelforge-workspace-v1).');
  }
  if (!Array.isArray(parsed.templates) || !Array.isArray(parsed.gaugePacks) || !Array.isArray(parsed.uploadedFonts)) {
    throw new Error('Workspace bundle is missing templates, gauge packs, or uploaded fonts arrays.');
  }
  const templates = parsed.templates.filter(
    (t): t is PanelTemplate =>
      Boolean(t) &&
      typeof t.id === 'string' &&
      typeof t.name === 'string' &&
      typeof t.width === 'number' &&
      typeof t.height === 'number' &&
      Array.isArray(t.widgets),
  );
  const gaugePacks = parsed.gaugePacks.filter(
    (g): g is CustomGaugePack =>
      Boolean(g) &&
      typeof g.id === 'string' &&
      typeof g.name === 'string' &&
      Array.isArray(g.frames),
  );
  const uploadedFonts = parsed.uploadedFonts.filter(
    (f): f is CustomFontRecord =>
      Boolean(f) &&
      typeof f.id === 'string' &&
      typeof f.name === 'string' &&
      typeof f.family === 'string',
  );
  const alertRules = Array.isArray(parsed.alertRules)
    ? parsed.alertRules.filter(
        (r): r is SensorThresholdRule =>
          Boolean(r) &&
          typeof r.sensorId === 'string' &&
          r.sensorId.trim().length > 0 &&
          typeof r.enabled === 'boolean',
      )
    : [];
  const uploadedAssets = Array.isArray(parsed.uploadedAssets)
    ? parsed.uploadedAssets.filter(
        (a): a is UploadedDesignAsset =>
          Boolean(a) &&
          typeof a.id === 'string' &&
          typeof a.name === 'string' &&
          typeof a.dataUrl === 'string' &&
          (a.kind === 'bezel' || a.kind === 'frame' || a.kind === 'decal'),
      )
    : [];
  return {
    format: 'panelforge-workspace-v1',
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    activeTemplateId: typeof parsed.activeTemplateId === 'string' ? parsed.activeTemplateId : '',
    ...(typeof parsed.liveTemplateId === 'string' && parsed.liveTemplateId ? { liveTemplateId: parsed.liveTemplateId } : {}),
    activeGoogleFontIds: Array.isArray(parsed.activeGoogleFontIds)
      ? parsed.activeGoogleFontIds.filter((id): id is string => typeof id === 'string')
      : [],
    bridgeConfig:
      parsed.bridgeConfig && typeof parsed.bridgeConfig === 'object' && typeof parsed.bridgeConfig.url === 'string'
        ? parsed.bridgeConfig
        : loadBridgeConfig(),
    alertRules,
    templates,
    gaugePacks,
    uploadedFonts,
    ...(uploadedAssets.length > 0 ? { uploadedAssets } : {}),
  };
}


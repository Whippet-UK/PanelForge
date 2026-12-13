import { CustomFontRecord, CustomGaugePack, PanelTemplate } from '../types/panel';
import { BridgeConfig } from '../types/telemetry';

const DB_NAME = 'panelforge_studio_db';
const DB_VERSION = 2;
const STORE_TEMPLATES = 'templates';
const STORE_GAUGES = 'gauge_packs';
const STORE_FONTS = 'custom_fonts';
const LOCAL_ACTIVE_TEMPLATE_KEY = 'panelforge_active_template_id';
const LOCAL_BRIDGE_CONFIG_KEY = 'panelforge_bridge_config';
const LOCAL_ACTIVE_GOOGLE_FONTS_KEY = 'panelforge_active_google_fonts';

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

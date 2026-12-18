import os from 'node:os';

export interface ClientDisplayProfile {
  width: number;
  height: number;
  devicePixelRatio: number;
}

export interface JinkyHardwareProfile {
  measuredAt: string;
  platform: string;
  architecture: string;
  cpu: { model: string | null; logicalCores: number; availableParallelism: number };
  memory: { totalBytes: number; freeBytes: number; usedBytes: number };
  gpu: { name: string | null; vramTotalMb: number | null; vramFreeMb: number | null; source: 'unavailable' | 'comfyui' | 'librehardwaremonitor' | 'combined' };
  display: ClientDisplayProfile | null;
}

/** Returns only measurements exposed by the current Node host and validated client display data. */
export function getJinkyHardwareProfile(display?: unknown): JinkyHardwareProfile {
  const cpus = os.cpus();
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  let safeDisplay: ClientDisplayProfile | null = null;
  if (display && typeof display === 'object' && !Array.isArray(display)) {
    const candidate = display as Record<string, unknown>;
    const width = Number(candidate.width);
    const height = Number(candidate.height);
    const devicePixelRatio = Number(candidate.devicePixelRatio);
    if (Number.isInteger(width) && width >= 320 && width <= 16384 &&
        Number.isInteger(height) && height >= 240 && height <= 16384 &&
        Number.isFinite(devicePixelRatio) && devicePixelRatio >= 0.5 && devicePixelRatio <= 8) {
      safeDisplay = { width, height, devicePixelRatio };
    }
  }
  return {
    measuredAt: new Date().toISOString(),
    platform: os.platform(),
    architecture: os.arch(),
    cpu: {
      model: cpus[0]?.model?.trim() || null,
      logicalCores: cpus.length,
      availableParallelism: typeof os.availableParallelism === 'function' ? os.availableParallelism() : cpus.length,
    },
    memory: { totalBytes, freeBytes, usedBytes: Math.max(0, totalBytes - freeBytes) },
    // GPU/VRAM is deliberately unavailable until a live, authoritative provider is connected.
    gpu: { name: null, vramTotalMb: null, vramFreeMb: null, source: 'unavailable' },
    display: safeDisplay,
  };
}

interface LhmNode { Text?: unknown; Value?: unknown; Children?: unknown; }

function parseLhmMegabytes(value: unknown): number | null {
  if (typeof value === 'number') return null; // LHM numeric units are ambiguous; require an explicit MB/GB/KB suffix.
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^([0-9]+(?:\.[0-9]+)?)\s*(MiB|GiB|KiB|MB|GB|KB)?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  const unit = (match[2] || 'MB').toUpperCase();
  const mb = unit === 'GB' || unit === 'GIB' ? amount * 1024 : unit === 'KB' || unit === 'KIB' ? amount / 1024 : amount;
  return Number.isFinite(mb) && mb >= 0 ? mb : null;
}

/** Parse only GPU-scoped LHM sensors; generic system memory is never treated as VRAM. */
export function parseLhmGpuTelemetry(payload: unknown): JinkyHardwareProfile['gpu'] {
  let name: string | null = null;
  let total: number | null = null;
  let free: number | null = null;
  let used: number | null = null;
  const visit = (node: unknown, inGpuTree = false): void => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) return;
    const item = node as LhmNode;
    const text = typeof item.Text === 'string' ? item.Text : '';
    const gpuNode = inGpuTree || /\b(?:NVIDIA|GeForce|RTX|GTX|Radeon|AMD|Intel Arc|GPU|Graphics)\b/i.test(text);
    if (gpuNode && !name && /\b(?:NVIDIA|GeForce|RTX|GTX|Radeon|AMD|Intel Arc)\b/i.test(text)) name = text.slice(0, 160);
    if (gpuNode) {
      if (/\b(?:GPU )?(?:Dedicated )?(?:Memory )?Total\b|\bVRAM Total\b/i.test(text)) total = parseLhmMegabytes(item.Value) ?? total;
      else if (/\b(?:GPU )?(?:Dedicated )?(?:Memory )?Free\b|\bVRAM Free\b/i.test(text)) free = parseLhmMegabytes(item.Value) ?? free;
      else if (/\b(?:GPU )?(?:Dedicated )?(?:Memory )?Used\b|\bVRAM Used\b/i.test(text)) used = parseLhmMegabytes(item.Value) ?? used;
    }
    if (Array.isArray(item.Children)) for (const child of item.Children) visit(child, gpuNode);
  };
  visit(payload);
  if (free === null && total !== null && used !== null && used <= total) free = total - used;
  if (name === null && total === null && free === null) return { name: null, vramTotalMb: null, vramFreeMb: null, source: 'unavailable' };
  return { name, vramTotalMb: total === null ? null : Math.round(total), vramFreeMb: free === null ? null : Math.round(free), source: 'librehardwaremonitor' };
}

/** Supplements the Node host profile with bounded local LHM GPU/VRAM measurements when available. */
export async function getJinkyHardwareProfileWithTelemetry(display?: unknown): Promise<JinkyHardwareProfile> {
  const baseline = getJinkyHardwareProfile(display);
  try {
    const response = await fetch('http://127.0.0.1:8085/data.json', {
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return baseline;
    const declaredLength = Number(response.headers.get('content-length'));
    if (Number.isFinite(declaredLength) && declaredLength > 5 * 1024 * 1024) return baseline;
    const raw = await response.text();
    if (raw.length > 5 * 1024 * 1024) return baseline;
    const telemetry = parseLhmGpuTelemetry(JSON.parse(raw));
    return { ...baseline, measuredAt: new Date().toISOString(), gpu: telemetry };
  } catch {
    return baseline;
  }
}

import os from 'node:os';
import { inspectComfyUi, type ComfyUiInspectionOptions } from './jinky-studio-adapters.ts';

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
  gpu: { name: string | null; vramTotalMb: number | null; vramFreeMb: number | null; source: 'unavailable' | 'comfyui' };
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


/** Add live GPU/VRAM measurements from the configured ComfyUI host when available. */
export async function getJinkyHardwareProfileWithGpu(
  display?: unknown,
  options: ComfyUiInspectionOptions = {},
): Promise<JinkyHardwareProfile> {
  const base = getJinkyHardwareProfile(display);
  try {
    const inspection = await inspectComfyUi(options);
    return {
      ...base,
      gpu: inspection.gpu
        ? { ...inspection.gpu, source: 'comfyui' }
        : base.gpu,
    };
  } catch (error) {
    if (options.signal?.aborted) throw error;
    // CPU/RAM are still valid host measurements; an unavailable GPU remains unknown.
    return base;
  }
}

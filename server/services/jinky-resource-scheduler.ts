import type { CreativeCapability } from './jinky-capability-registry.ts';
import type { JinkyHardwareProfile } from './jinky-hardware-profile.ts';

export type JinkyResourceDemand = NonNullable<CreativeCapability['resourceDemand']>;
export interface JinkyResourceAssessment {
  status: 'ready' | 'insufficient' | 'unknown';
  availableRamMb: number;
  requiredRamMb: number | null;
  availableVramMb: number | null;
  requiredVramMb: number | null;
  reasons: string[];
  warnings: string[];
}

const MB = 1024 * 1024;
const RAM_RESERVE_MB = 512;
const VRAM_RESERVE_MB = 256;
const GPU_QUEUE_TIMEOUT_MS = 10 * 60 * 1000;

/** Compare declared demand with measured host values; unknown telemetry is never invented. */
export function assessJinkyResourceDemand(
  demand: JinkyResourceDemand | undefined,
  profile: JinkyHardwareProfile,
): JinkyResourceAssessment {
  const availableRamMb = Math.floor(profile.memory.freeBytes / MB);
  const requiredRamMb = typeof demand?.estimatedRamMb === 'number' && demand.estimatedRamMb > 0
    ? Math.ceil(demand.estimatedRamMb + RAM_RESERVE_MB) : null;
  const availableVramMb = profile.gpu.vramFreeMb;
  const requiredVramMb = typeof demand?.estimatedVramMb === 'number' && demand.estimatedVramMb > 0
    ? Math.ceil(demand.estimatedVramMb + VRAM_RESERVE_MB) : null;
  const reasons: string[] = [];
  const warnings: string[] = [];
  let status: JinkyResourceAssessment['status'] = 'ready';

  if (requiredRamMb !== null && availableRamMb < requiredRamMb) {
    status = 'insufficient';
    reasons.push(`Insufficient free system RAM: ${availableRamMb} MB available; ${requiredRamMb} MB required including reserve.`);
  }
  if (requiredVramMb !== null) {
    if (availableVramMb === null) {
      if (status !== 'insufficient') status = 'unknown';
      warnings.push('GPU/VRAM telemetry is unavailable; engine health alone cannot confirm memory headroom.');
    } else if (availableVramMb < requiredVramMb) {
      status = 'insufficient';
      reasons.push(`Insufficient free GPU VRAM: ${availableVramMb} MB available; ${requiredVramMb} MB required including reserve.`);
    }
  }
  if (demand?.exclusiveGpu && requiredVramMb === null) {
    if (status !== 'insufficient') status = 'unknown';
    warnings.push('This capability requires exclusive GPU scheduling, but no VRAM estimate is registered.');
  }
  return { status, availableRamMb, requiredRamMb, availableVramMb, requiredVramMb, reasons, warnings };
}

interface GpuWaiter {
  resolve: (release: () => void) => void;
  reject: (error: Error) => void;
  signal?: AbortSignal;
  onAbort: () => void;
  timer: ReturnType<typeof setTimeout>;
}

let gpuLeaseActive = false;
const gpuWaiters: GpuWaiter[] = [];

function abortError(): Error {
  const error = new Error('Task was cancelled while waiting for the exclusive GPU slot.');
  error.name = 'AbortError';
  return error;
}

function makeRelease(): () => void {
  let released = false;
  return () => {
    if (released) return;
    released = true;
    while (gpuWaiters.length > 0) {
      const waiter = gpuWaiters.shift()!;
      clearTimeout(waiter.timer);
      waiter.signal?.removeEventListener('abort', waiter.onAbort);
      if (waiter.signal?.aborted) {
        waiter.reject(abortError());
        continue;
      }
      waiter.resolve(makeRelease());
      return;
    }
    gpuLeaseActive = false;
  };
}

/** FIFO, cancellation-aware lease for exclusive GPU work across concurrent task plans. */
export async function acquireJinkyResourceLease(
  demand: JinkyResourceDemand | undefined,
  signal?: AbortSignal,
  onWait?: () => void,
): Promise<() => void> {
  if (!demand?.exclusiveGpu) return () => undefined;
  if (signal?.aborted) throw abortError();
  if (!gpuLeaseActive && gpuWaiters.length === 0) {
    gpuLeaseActive = true;
    return makeRelease();
  }
  onWait?.();
  return new Promise<() => void>((resolve, reject) => {
    let waiter: GpuWaiter;
    const onAbort = () => {
      const index = gpuWaiters.indexOf(waiter);
      if (index >= 0) gpuWaiters.splice(index, 1);
      clearTimeout(waiter.timer);
      signal?.removeEventListener('abort', onAbort);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      const index = gpuWaiters.indexOf(waiter);
      if (index >= 0) gpuWaiters.splice(index, 1);
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Timed out waiting for the exclusive GPU resource slot.'));
    }, GPU_QUEUE_TIMEOUT_MS);
    waiter = { resolve, reject, signal, onAbort, timer };
    gpuWaiters.push(waiter);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
  });
}

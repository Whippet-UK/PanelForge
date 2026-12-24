import { getJinkyHardwareProfile, type JinkyHardwareProfile } from './jinky-hardware-profile.ts';

export interface JinkyResourceDemand {
  estimatedRamMb: number | null;
  estimatedVramMb: number | null;
  exclusiveGpu: boolean;
  sequentialOnly: boolean;
}

export interface JinkyResourceAssessment {
  status: 'ready' | 'warning' | 'blocked';
  measuredAt: string;
  availableRamMb: number | null;
  usableRamMb: number | null;
  requiredRamMb: number | null;
  availableVramMb: number | null;
  requiredVramMb: number | null;
  warnings: string[];
  blockers: string[];
  canOverride: boolean;
}

export interface JinkyResourceAssessmentOptions {
  profile?: JinkyHardwareProfile;
  minimumFreeRamMb?: number;
  reserveFraction?: number;
  maxMeasurementAgeMs?: number;
  now?: number;
}

/**
 * Compare declared sequential peak demand with fresh host measurements.
 * Unknown GPU/VRAM stays unknown: it warns, but is never fabricated or treated
 * as free capacity. This is a preflight guard, not a reservation or guarantee.
 */
export function assessJinkyTaskResources(
  demand: JinkyResourceDemand,
  options: JinkyResourceAssessmentOptions = {},
): JinkyResourceAssessment {
  const profile = options.profile ?? getJinkyHardwareProfile();
  const warnings: string[] = [];
  const blockers: string[] = [];
  const hardBlockers: string[] = [];
  const now = options.now ?? Date.now();
  const measuredAt = Date.parse(profile.measuredAt);
  const maxAge = options.maxMeasurementAgeMs ?? 60_000;
  const fresh = Number.isFinite(measuredAt) && measuredAt <= now + 5_000 && now - measuredAt <= maxAge;

  if (!fresh) warnings.push('Hardware measurements are stale or have an invalid timestamp; capacity cannot be confirmed.');
  if (!demand.sequentialOnly) {
    const msg = 'The task plan is not marked sequential-only; parallel resource demand is not supported.';
    blockers.push(msg);
    hardBlockers.push(msg);
  }
  if (demand.estimatedRamMb !== null && (!Number.isFinite(demand.estimatedRamMb) || demand.estimatedRamMb < 0)) {
    const msg = 'The declared RAM demand is invalid.';
    blockers.push(msg);
    hardBlockers.push(msg);
  }
  if (demand.estimatedVramMb !== null && (!Number.isFinite(demand.estimatedVramMb) || demand.estimatedVramMb < 0)) {
    const msg = 'The declared VRAM demand is invalid.';
    blockers.push(msg);
    hardBlockers.push(msg);
  }

  const totalRamMb = Number.isFinite(profile.memory.totalBytes) && profile.memory.totalBytes > 0
    ? profile.memory.totalBytes / 1024 / 1024 : null;
  const freeRamMb = Number.isFinite(profile.memory.freeBytes) && profile.memory.freeBytes >= 0
    ? profile.memory.freeBytes / 1024 / 1024 : null;
  const reserveMb = options.minimumFreeRamMb ?? 1536;
  const reserveFraction = options.reserveFraction ?? 0.12;
  const safetyReserveMb = totalRamMb === null ? reserveMb : Math.max(reserveMb, totalRamMb * reserveFraction);
  const usableRamMb = fresh && freeRamMb !== null ? Math.max(0, freeRamMb - safetyReserveMb) : null;

  if (demand.estimatedRamMb === null) warnings.push('RAM demand is not declared; this task cannot be checked against a known estimate.');
  else if (usableRamMb === null) warnings.push('Fresh host RAM measurements are unavailable; RAM capacity cannot be confirmed.');
  else if (demand.estimatedRamMb > usableRamMb) {
    blockers.push(`Task requires ${Math.ceil(demand.estimatedRamMb)} MB RAM, but only ${Math.floor(usableRamMb)} MB is available above the safety reserve.`);
  }

  const freeVramMb = profile.gpu.vramFreeMb;
  if (demand.estimatedVramMb !== null && demand.estimatedVramMb > 0) {
    if (!fresh || freeVramMb === null || !Number.isFinite(freeVramMb) || freeVramMb < 0) {
      warnings.push('GPU/VRAM capacity is unknown; no VRAM headroom is assumed. The task remains sequential and requires its engine health check.');
    } else if (demand.estimatedVramMb > freeVramMb) {
      blockers.push(`Task requires ${Math.ceil(demand.estimatedVramMb)} MB VRAM, but the measured free amount is ${Math.floor(freeVramMb)} MB.`);
    }
  } else if (demand.exclusiveGpu) {
    warnings.push('The task declares exclusive GPU use, but no VRAM estimate is available.');
  }

  if (!fresh && blockers.length === 0) warnings.push('Resource preflight is advisory because current measurements are stale.');
  return {
    status: blockers.length ? 'blocked' : warnings.length ? 'warning' : 'ready',
    measuredAt: profile.measuredAt,
    availableRamMb: !fresh || freeRamMb === null ? null : Math.floor(freeRamMb),
    usableRamMb: usableRamMb === null ? null : Math.floor(usableRamMb),
    requiredRamMb: demand.estimatedRamMb,
    availableVramMb: fresh && freeVramMb !== null && Number.isFinite(freeVramMb) ? Math.floor(freeVramMb) : null,
    requiredVramMb: demand.estimatedVramMb,
    warnings: [...new Set(warnings)],
    blockers,
    canOverride: blockers.length > 0 && hardBlockers.length === 0,
  };
}


interface ExclusiveGpuWaiter {
  resolve: (release: () => void) => void;
  reject: (error: Error) => void;
  signal?: AbortSignal;
  onAbort: () => void;
  timer: ReturnType<typeof setTimeout>;
}

const EXCLUSIVE_GPU_QUEUE_TIMEOUT_MS = 10 * 60 * 1000;
let exclusiveGpuActive = false;
const exclusiveGpuQueue: ExclusiveGpuWaiter[] = [];

function gpuWaitAbortError(): Error {
  const error = new Error('Task was cancelled while waiting for the exclusive GPU slot.');
  error.name = 'AbortError';
  return error;
}

function createGpuRelease(): () => void {
  let released = false;
  return () => {
    if (released) return;
    released = true;
    while (exclusiveGpuQueue.length > 0) {
      const waiter = exclusiveGpuQueue.shift()!;
      clearTimeout(waiter.timer);
      waiter.signal?.removeEventListener('abort', waiter.onAbort);
      if (waiter.signal?.aborted) {
        waiter.reject(gpuWaitAbortError());
        continue;
      }
      waiter.resolve(createGpuRelease());
      return;
    }
    exclusiveGpuActive = false;
  };
}

/**
 * Process-wide FIFO lease for exclusive GPU nodes. It serializes competing task
 * plans within this PanelForge server process; it is not a cross-process lock.
 */
export async function acquireJinkyExclusiveGpuLease(
  demand: { exclusiveGpu?: boolean } | undefined,
  signal?: AbortSignal,
  onWait?: () => void,
): Promise<() => void> {
  if (!demand?.exclusiveGpu) return () => undefined;
  if (signal?.aborted) throw gpuWaitAbortError();
  if (!exclusiveGpuActive && exclusiveGpuQueue.length === 0) {
    exclusiveGpuActive = true;
    return createGpuRelease();
  }
  onWait?.();
  return new Promise<() => void>((resolve, reject) => {
    let waiter: ExclusiveGpuWaiter;
    const onAbort = () => {
      const index = exclusiveGpuQueue.indexOf(waiter);
      if (index >= 0) exclusiveGpuQueue.splice(index, 1);
      clearTimeout(waiter.timer);
      signal?.removeEventListener('abort', onAbort);
      reject(gpuWaitAbortError());
    };
    const timer = setTimeout(() => {
      const index = exclusiveGpuQueue.indexOf(waiter);
      if (index >= 0) exclusiveGpuQueue.splice(index, 1);
      signal?.removeEventListener('abort', onAbort);
      const error = new Error('Timed out waiting for the exclusive GPU resource slot.');
      error.name = 'TimeoutError';
      reject(error);
    }, EXCLUSIVE_GPU_QUEUE_TIMEOUT_MS);
    waiter = { resolve, reject, signal, onAbort, timer };
    exclusiveGpuQueue.push(waiter);
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) onAbort();
  });
}

/**
 * Truthful in-process snapshot of the FIFO exclusive GPU lease queue.
 * Never reports GPU hardware headroom or cross-process lock state.
 */
export function getJinkyResourceSchedulerSnapshot(): {
  exclusiveGpuActive: boolean;
  exclusiveGpuQueueDepth: number;
  queueTimeoutMs: number;
  note: string;
} {
  return {
    exclusiveGpuActive,
    exclusiveGpuQueueDepth: exclusiveGpuQueue.length,
    queueTimeoutMs: EXCLUSIVE_GPU_QUEUE_TIMEOUT_MS,
    note: 'Process-wide FIFO lease state for exclusive GPU task plans inside this server process.',
  };
}

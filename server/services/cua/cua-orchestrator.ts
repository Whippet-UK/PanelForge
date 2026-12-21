import { randomUUID } from 'node:crypto';
import {
  CUA_ACTION_TYPES,
  validateCuaAction,
  type CuaValidatedAction,
} from './cua-action-schema.ts';
import {
  createUnavailableAccessibilityAdapter,
  sanitizeAccessibilitySnapshot,
  type CuaAccessibilityAdapter,
} from './cua-accessibility.ts';
import { listCuaAuditEntries, recordCuaAuditEntry, type CuaAuditEntry } from './cua-audit.ts';
import { denormalizeCuaPoint, type CuaResolvedPoint } from './cua-coordinate-normalizer.ts';
import {
  createDryRunInputExecutor,
  createUnavailableInputExecutor,
  type CuaInputExecutor,
} from './cua-input-executor.ts';
import {
  createDefaultCuaRedactionPolicy,
  evaluateCuaRedaction,
  redactSensitiveText,
  type CuaRedactionPolicy,
} from './cua-redaction.ts';
import {
  CUA_MAX_STUCK_REPEATS,
  CUA_MOUSE_INTERRUPT_DISTANCE_PX,
  CuaStuckLoopDetector,
  evaluateCuaActionSafety,
  isUserMouseInterrupted,
} from './cua-safety-gate.ts';
import {
  computeFrameDiffRatio,
  computeFrameSha256,
  CUA_MAX_ROLLING_FRAMES,
  CuaRollingFrameBuffer,
} from './cua-screen-analysis.ts';
import {
  createUnavailableScreenCaptureAdapter,
  type CuaScreenCaptureAdapter,
} from './cua-screen-capture.ts';
import {
  applyRedactionRegionsWithSharp,
  createNativeInputExecutor,
  createNativeScreenCaptureAdapter,
  probeCuaNativePackages,
  startNativeEmergencyStopHook,
  type CuaPackageProbeResult,
} from './cua-native-drivers.ts';
import {
  createUnavailableVisionProvider,
  resolveConfiguredCuaVisionProvider,
  type CuaVisionProvider,
} from './cua-vision-provider.ts';

export const CUA_DEFAULT_MAX_STEPS = 12;
export const CUA_MAX_STEPS = 25;

export interface CuaSessionConfig {
  goal: string;
  monitorId?: string;
  maxSteps?: number;
  signal?: AbortSignal;
  redactionPolicy?: CuaRedactionPolicy;
  capture?: CuaScreenCaptureAdapter;
  input?: CuaInputExecutor;
  accessibility?: CuaAccessibilityAdapter;
  vision?: CuaVisionProvider;
  /** Explicit user confirmation callback for high-impact actions; failing/omitting declines safely. */
  confirmHighImpact?: (action: CuaValidatedAction, reasons: string[]) => Promise<boolean>;
  /** Optional smart-wait sleep hook (defaults to setTimeout). */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

export interface CuaSessionResult {
  sessionId: string;
  status: 'completed' | 'failed' | 'stopped' | 'unavailable' | 'blocked';
  stepsExecuted: number;
  summary: string;
  auditEntries: CuaAuditEntry[];
}

export interface CuaActiveSessionSnapshot {
  sessionId: string;
  goal: string;
  startedAt: string;
  currentStep: number;
  maxSteps: number;
  mode: 'dry-run' | 'live';
  lastAction: string | null;
}

export interface CuaPendingConfirmation {
  id: string;
  sessionId: string;
  step: number;
  actionType: string;
  rationale: string;
  preview: string;
  reasons: string[];
  requestedAt: string;
  expiresAt: string;
}

export interface CuaRuntimeStatus {
  checkedAt: string;
  mode: 'core-safeguards-only' | 'ready';
  nativePackagesInstalled: boolean;
  platform: string;
  hasGuiDisplay: boolean;
  packages: CuaPackageProbeResult[];
  activeSession: CuaActiveSessionSnapshot | null;
  pendingConfirmations: CuaPendingConfirmation[];
  drivers: {
    screenCapture: { available: boolean; provider: string; reason: string | null };
    inputControl: { available: boolean; dryRun: boolean; provider: string; reason: string | null };
    accessibility: { available: boolean; provider: string; reason: string | null };
    visionProvider: { available: boolean; provider: string; reason: string | null };
  };
  safeguards: {
    allowedActions: readonly string[];
    maxSteps: number;
    maxRollingFrames: number;
    stuckLoopThreshold: number;
    mouseInterruptThresholdPx: number;
    explicitHighImpactConfirmation: true;
    redactionBeforeTransmit: true;
    noHiddenChainOfThought: true;
  };
  auditEntryCount: number;
  approvalNote: string;
}

const defaultCapture = createUnavailableScreenCaptureAdapter();
const defaultInput = createUnavailableInputExecutor();
const defaultAccessibility = createUnavailableAccessibilityAdapter();
const defaultVision = createUnavailableVisionProvider();

const CUA_HIGH_IMPACT_TIMEOUT_MS = 60_000;

let activeSessionState: {
  snapshot: CuaActiveSessionSnapshot;
  abortController: AbortController;
} | null = null;

const pendingConfirmations = new Map<string, {
  entry: CuaPendingConfirmation;
  resolve: (approved: boolean) => void;
  cleanup: () => void;
}>();

function summarizeActionForConfirmation(action: CuaValidatedAction): string {
  switch (action.type) {
    case 'click':
    case 'double_click':
    case 'right_click':
      return `${action.type} at (${action.point.x.toFixed(2)}, ${action.point.y.toFixed(2)}) on ${action.monitorId}`;
    case 'scroll':
      return `scroll (${action.deltaX}, ${action.deltaY}) at (${action.point.x.toFixed(2)}, ${action.point.y.toFixed(2)}) on ${action.monitorId}`;
    case 'type':
      return `type ${action.text.length} char(s): "${redactSensitiveText(action.text).slice(0, 80)}"`;
    case 'press_key':
      return `press_key: ${action.keys.join('+')}`;
    case 'wait':
      return `wait ${action.durationMs}ms`;
    case 'done':
      return `done: ${action.summary.slice(0, 80)}`;
    case 'fail':
      return `fail: ${action.reason.slice(0, 80)}`;
  }
}

export function listPendingCuaConfirmations(): CuaPendingConfirmation[] {
  return Array.from(pendingConfirmations.values(), item => ({ ...item.entry, reasons: [...item.entry.reasons] }));
}

export function resolvePendingCuaConfirmation(
  id: string,
  approved: boolean,
): { resolved: boolean; id: string; approved: boolean } {
  const pending = pendingConfirmations.get(id);
  if (!pending) {
    return { resolved: false, id, approved };
  }
  pendingConfirmations.delete(id);
  pending.cleanup();
  pending.resolve(Boolean(approved));
  return { resolved: true, id, approved: Boolean(approved) };
}

function declineAllPendingCuaConfirmations(): void {
  for (const [id, pending] of Array.from(pendingConfirmations.entries())) {
    pendingConfirmations.delete(id);
    pending.cleanup();
    pending.resolve(false);
  }
}

export function requestCuaHighImpactConfirmation(options: {
  sessionId: string;
  step: number;
  action: CuaValidatedAction;
  reasons: readonly string[];
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<boolean> {
  if (options.signal?.aborted) {
    return Promise.resolve(false);
  }
  const id = randomUUID();
  const now = Date.now();
  const timeoutMs = Math.max(50, Math.min(300_000, Math.round(options.timeoutMs ?? CUA_HIGH_IMPACT_TIMEOUT_MS)));
  const entry: CuaPendingConfirmation = {
    id,
    sessionId: options.sessionId,
    step: options.step,
    actionType: options.action.type,
    rationale: redactSensitiveText(options.action.rationale).slice(0, 240),
    preview: summarizeActionForConfirmation(options.action),
    reasons: options.reasons.map(r => redactSensitiveText(String(r)).slice(0, 200)),
    requestedAt: new Date(now).toISOString(),
    expiresAt: new Date(now + timeoutMs).toISOString(),
  };

  return new Promise<boolean>(resolve => {
    const onAbort = () => {
      resolvePendingCuaConfirmation(id, false);
    };
    const timer = setTimeout(() => {
      resolvePendingCuaConfirmation(id, false);
    }, timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });
    pendingConfirmations.set(id, { entry, resolve, cleanup });
  });
}

export function getActiveCuaSession(): CuaActiveSessionSnapshot | null {
  return activeSessionState ? { ...activeSessionState.snapshot } : null;
}

export function stopActiveCuaSession(): { stopped: boolean; sessionId: string | null } {
  declineAllPendingCuaConfirmations();
  if (!activeSessionState) {
    return { stopped: false, sessionId: null };
  }
  const { snapshot, abortController } = activeSessionState;
  abortController.abort();
  return { stopped: true, sessionId: snapshot.sessionId };
}

export function getCuaRuntimeStatus(overrides?: {
  capture?: CuaScreenCaptureAdapter;
  input?: CuaInputExecutor;
  accessibility?: CuaAccessibilityAdapter;
  vision?: CuaVisionProvider;
  packages?: CuaPackageProbeResult[];
  hasGuiDisplay?: boolean;
}): CuaRuntimeStatus {
  const capture = overrides?.capture ?? defaultCapture;
  const input = overrides?.input ?? defaultInput;
  const accessibility = overrides?.accessibility ?? defaultAccessibility;
  const vision = overrides?.vision ?? defaultVision;
  const packages = overrides?.packages ?? [];
  const allInstalled = packages.length > 0 && packages.every(p => p.installed);
  const allReady = capture.available && input.available && vision.available && !input.dryRun;
  return {
    checkedAt: new Date().toISOString(),
    mode: allReady ? 'ready' : 'core-safeguards-only',
    nativePackagesInstalled: allInstalled,
    platform: process.platform,
    hasGuiDisplay: overrides?.hasGuiDisplay ?? (process.platform === 'win32' || process.platform === 'darwin' || Boolean(process.env.DISPLAY || process.env.WAYLAND_DISPLAY)),
    packages,
    activeSession: getActiveCuaSession(),
    pendingConfirmations: listPendingCuaConfirmations(),
    drivers: {
      screenCapture: { available: capture.available, provider: capture.providerName, reason: capture.unavailableReason },
      inputControl: { available: input.available, dryRun: input.dryRun, provider: input.providerName, reason: input.unavailableReason },
      accessibility: { available: accessibility.available, provider: accessibility.providerName, reason: accessibility.unavailableReason },
      visionProvider: { available: vision.available, provider: vision.providerName, reason: vision.unavailableReason },
    },
    safeguards: {
      allowedActions: CUA_ACTION_TYPES,
      maxSteps: CUA_MAX_STEPS,
      maxRollingFrames: CUA_MAX_ROLLING_FRAMES,
      stuckLoopThreshold: CUA_MAX_STUCK_REPEATS,
      mouseInterruptThresholdPx: CUA_MOUSE_INTERRUPT_DISTANCE_PX,
      explicitHighImpactConfirmation: true,
      redactionBeforeTransmit: true,
      noHiddenChainOfThought: true,
    },
    auditEntryCount: listCuaAuditEntries(200).length,
    approvalNote: 'Direct PanelForge studio APIs are always preferred over OS mouse/keyboard automation. Live desktop control is wired behind explicit session consent and per-action high-impact confirmation; it stays unavailable until run on a Windows GUI desktop with CUA_VISION_PROVIDER explicitly configured.',
  };
}

export async function getCuaRuntimeStatusAsync(forceRefresh = false): Promise<CuaRuntimeStatus> {
  const probe = await probeCuaNativePackages(forceRefresh);
  const capture = createNativeScreenCaptureAdapter(probe);
  const input = createNativeInputExecutor(probe);
  const vision = resolveConfiguredCuaVisionProvider();
  return getCuaRuntimeStatus({
    capture,
    input,
    accessibility: defaultAccessibility,
    vision,
    packages: probe.packages,
    hasGuiDisplay: probe.hasGuiDisplay,
  });
}

function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new Error('CUA wait aborted.')); return; }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('CUA wait aborted.'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Bounded CUA session orchestrator enforcing every Phase 23 §22.5 safeguard:
 * emergency stop, mouse-movement interruption, redaction before vision dispatch,
 * independent action schema validation, multi-monitor DPI coordinate resolution,
 * explicit confirmation for high-impact actions, 3-repeat stuck-loop stop,
 * rolling 3-frame context buffer, and concise timestamped audit records.
 */
export async function runCuaSession(config: CuaSessionConfig): Promise<CuaSessionResult> {
  const sessionId = randomUUID();
  const goal = typeof config.goal === 'string' ? config.goal.trim().slice(0, 1_000) : '';
  if (!goal) {
    throw new Error('CUA session requires a non-empty goal.');
  }
  const capture = config.capture ?? defaultCapture;
  const input = config.input ?? defaultInput;
  const accessibility = config.accessibility ?? defaultAccessibility;
  const vision = config.vision ?? defaultVision;
  const redactionPolicy = config.redactionPolicy ?? createDefaultCuaRedactionPolicy();
  const sleep = config.sleep ?? defaultSleep;
  const monitorId = config.monitorId || 'primary';
  const maxSteps = Math.max(1, Math.min(CUA_MAX_STEPS, Math.round(config.maxSteps ?? CUA_DEFAULT_MAX_STEPS)));

  if (!capture.available || !input.available || !vision.available) {
    const reasons = [
      !capture.available ? capture.unavailableReason : null,
      !input.available ? input.unavailableReason : null,
      !vision.available ? vision.unavailableReason : null,
    ].filter(Boolean).join(' ');
    const entry = recordCuaAuditEntry({
      sessionId,
      step: 0,
      actionType: 'fail',
      rationale: 'Preflight driver check',
      outcome: 'blocked',
      detail: reasons || 'One or more required CUA drivers are unavailable.',
      redacted: false,
      frameSha256: null,
      marker: null,
    });
    return {
      sessionId,
      status: 'unavailable',
      stepsExecuted: 0,
      summary: entry.detail,
      auditEntries: [entry],
    };
  }

  const monitors = await capture.listMonitors();
  const frames = new CuaRollingFrameBuffer(CUA_MAX_ROLLING_FRAMES);
  const stuckDetector = new CuaStuckLoopDetector();
  const sessionAudit: CuaAuditEntry[] = [];
  const internalAbort = new AbortController();
  const onExternalAbort = () => internalAbort.abort();
  if (config.signal?.aborted) {
    internalAbort.abort();
  } else {
    config.signal?.addEventListener('abort', onExternalAbort, { once: true });
  }

  const sessionSnapshot: CuaActiveSessionSnapshot = {
    sessionId,
    goal,
    startedAt: new Date().toISOString(),
    currentStep: 0,
    maxSteps,
    mode: input.dryRun ? 'dry-run' : 'live',
    lastAction: null,
  };
  activeSessionState = { snapshot: sessionSnapshot, abortController: internalAbort };
  const probe = input.dryRun ? null : await probeCuaNativePackages();
  const interruptHandle = probe
    ? await startNativeEmergencyStopHook(probe, () => internalAbort.abort())
    : { active: false, reason: null, stop() {} };

  let expectedPointer: { logicalX: number; logicalY: number } | null = null;
  let stepsExecuted = 0;

  try {
  for (let step = 1; step <= maxSteps; step++) {
    sessionSnapshot.currentStep = step;
    if (internalAbort.signal.aborted) {
      const entry = recordCuaAuditEntry({
        sessionId,
        step,
        actionType: 'emergency_stop',
        rationale: 'Emergency stop signal received',
        outcome: 'stopped',
        detail: 'Session halted immediately via emergency stop.',
        redacted: false,
        frameSha256: frames.latest()?.sha256 ?? null,
        marker: null,
      });
      sessionAudit.push(entry);
      return { sessionId, status: 'stopped', stepsExecuted, summary: entry.detail, auditEntries: sessionAudit };
    }

    if (capture.getPointerPosition && expectedPointer) {
      const currentPointer = await capture.getPointerPosition();
      if (isUserMouseInterrupted(expectedPointer, currentPointer)) {
        const entry = recordCuaAuditEntry({
          sessionId,
          step,
          actionType: 'user_interrupted',
          rationale: 'User mouse movement detected',
          outcome: 'stopped',
          detail: 'Session yielded control immediately because the user moved the pointer.',
          redacted: false,
          frameSha256: frames.latest()?.sha256 ?? null,
          marker: null,
        });
        sessionAudit.push(entry);
        return { sessionId, status: 'stopped', stepsExecuted, summary: entry.detail, auditEntries: sessionAudit };
      }
    }

    const previousFrame = frames.latest();
    const rawFrame = await capture.captureFrame(monitorId, internalAbort.signal);
    const a11yRaw = accessibility.available ? await accessibility.inspect(internalAbort.signal) : null;
    const a11y = a11yRaw ? sanitizeAccessibilitySnapshot(a11yRaw) : null;
    const activeWindow = rawFrame.activeWindowTitle ?? a11y?.activeWindowTitle ?? null;

    const redaction = evaluateCuaRedaction(activeWindow, rawFrame.monitorId, redactionPolicy);
    if (!redaction.allowedToTransmit) {
      const entry = recordCuaAuditEntry({
        sessionId,
        step,
        actionType: 'redaction_blocked',
        rationale: 'Sensitive-window redaction gate',
        outcome: 'blocked',
        detail: redaction.blockedReason || 'Blocked sensitive frame before vision dispatch.',
        redacted: true,
        frameSha256: rawFrame.sha256,
        marker: null,
      });
      sessionAudit.push(entry);
      return { sessionId, status: 'blocked', stepsExecuted, summary: entry.detail, auditEntries: sessionAudit };
    }

    const frame = redaction.appliedRegions.length > 0 && !input.dryRun
      ? { ...rawFrame, bytes: await applyRedactionRegionsWithSharp(rawFrame.bytes, rawFrame.width, rawFrame.height, redaction.appliedRegions) }
      : rawFrame;

    frames.push(frame);
    const rawProposal = await vision.proposeNextAction({
      goal,
      step,
      maxSteps,
      recentFrames: frames.all(),
      redactionRegions: redaction.appliedRegions,
      accessibility: a11y,
      signal: internalAbort.signal,
    });

    let action: CuaValidatedAction;
    try {
      action = validateCuaAction(rawProposal);
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Invalid CUA action schema.';
      const entry = recordCuaAuditEntry({
        sessionId,
        step,
        actionType: 'fail',
        rationale: 'Independent action validation failed',
        outcome: 'blocked',
        detail,
        redacted: redaction.appliedRegions.length > 0,
        frameSha256: frame.sha256,
        marker: null,
      });
      sessionAudit.push(entry);
      const stuck = stuckDetector.recordStep(frame.sha256, { type: 'fail', reason: detail, rationale: 'schema' }, true);
      if (stuck.stuck) {
        return { sessionId, status: 'failed', stepsExecuted, summary: stuck.reason || detail, auditEntries: sessionAudit };
      }
      continue;
    }

    if (action.type === 'done') {
      const entry = recordCuaAuditEntry({
        sessionId,
        step,
        actionType: 'done',
        rationale: action.rationale,
        outcome: input.dryRun ? 'dry_run' : 'executed',
        detail: action.summary,
        redacted: redaction.appliedRegions.length > 0,
        frameSha256: frame.sha256,
        marker: null,
      });
      sessionAudit.push(entry);
      return { sessionId, status: 'completed', stepsExecuted, summary: action.summary, auditEntries: sessionAudit };
    }

    if (action.type === 'fail') {
      const entry = recordCuaAuditEntry({
        sessionId,
        step,
        actionType: 'fail',
        rationale: action.rationale,
        outcome: 'failed',
        detail: action.reason,
        redacted: redaction.appliedRegions.length > 0,
        frameSha256: frame.sha256,
        marker: null,
      });
      sessionAudit.push(entry);
      return { sessionId, status: 'failed', stepsExecuted, summary: action.reason, auditEntries: sessionAudit };
    }

    const stuckCheck = stuckDetector.recordStep(frame.sha256, action, false);
    if (stuckCheck.stuck) {
      const entry = recordCuaAuditEntry({
        sessionId,
        step,
        actionType: 'stuck_loop',
        rationale: 'Stuck-loop protection triggered',
        outcome: 'stopped',
        detail: stuckCheck.reason || 'Repeated identical action detected.',
        redacted: redaction.appliedRegions.length > 0,
        frameSha256: frame.sha256,
        marker: null,
      });
      sessionAudit.push(entry);
      return { sessionId, status: 'stopped', stepsExecuted, summary: entry.detail, auditEntries: sessionAudit };
    }

    const safety = evaluateCuaActionSafety(action, a11y?.summaryText ?? '');
    if (safety.confirmRequired) {
      const approved = config.confirmHighImpact ? await config.confirmHighImpact(action, safety.reasons) : false;
      if (!approved) {
        const entry = recordCuaAuditEntry({
          sessionId,
          step,
          actionType: action.type,
          rationale: action.rationale,
          outcome: 'declined',
          detail: `High-impact action declined or lacked explicit confirmation: ${safety.reasons.join(' ')}`,
          redacted: redaction.appliedRegions.length > 0,
          frameSha256: frame.sha256,
          marker: null,
        });
        sessionAudit.push(entry);
        return { sessionId, status: 'stopped', stepsExecuted, summary: entry.detail, auditEntries: sessionAudit };
      }
    }

    let resolvedPoint: CuaResolvedPoint | null = null;
    if ('point' in action) {
      resolvedPoint = denormalizeCuaPoint(action.point, monitors, action.monitorId);
      expectedPointer = { logicalX: resolvedPoint.logicalX, logicalY: resolvedPoint.logicalY };
    }

    if (action.type === 'wait') {
      const diffNote = previousFrame
        ? ` Frame diff ratio before wait: ${computeFrameDiffRatio(previousFrame.bytes, frame.bytes)}.`
        : '';
      await sleep(action.durationMs, internalAbort.signal);
      stepsExecuted += 1;
      sessionAudit.push(recordCuaAuditEntry({
        sessionId,
        step,
        actionType: 'wait',
        rationale: action.rationale,
        outcome: input.dryRun ? 'dry_run' : 'executed',
        detail: `Waited ${action.durationMs}ms.${diffNote}`,
        redacted: redaction.appliedRegions.length > 0,
        frameSha256: frame.sha256,
        marker: null,
      }));
      continue;
    }

    const execution = await input.execute(action, resolvedPoint, internalAbort.signal);
    sessionSnapshot.lastAction = `${action.type}${resolvedPoint ? ` (${resolvedPoint.logicalX}, ${resolvedPoint.logicalY})` : ''}`;
    stepsExecuted += 1;
    sessionAudit.push(recordCuaAuditEntry({
      sessionId,
      step,
      actionType: action.type,
      rationale: action.rationale,
      outcome: execution.dryRun ? 'dry_run' : 'executed',
      detail: execution.detail,
      redacted: redaction.appliedRegions.length > 0,
      frameSha256: frame.sha256,
      marker: resolvedPoint && 'point' in action
        ? {
            label: action.type,
            normalizedX: action.point.x,
            normalizedY: action.point.y,
            monitorId: resolvedPoint.monitorId,
          }
        : null,
    }));
  }

  return {
    sessionId,
    status: 'stopped',
    stepsExecuted,
    summary: `Reached maximum CUA step limit (${maxSteps}).`,
    auditEntries: sessionAudit,
  };
  } finally {
    config.signal?.removeEventListener('abort', onExternalAbort);
    interruptHandle.stop();
    if (activeSessionState?.snapshot.sessionId === sessionId) {
      activeSessionState = null;
    }
  }
}

/**
 * Runs a bounded local-only dry-run verification through every CUA safeguard
 * (schema validation, multi-monitor DPI click marker, redaction policy check,
 * rolling frame buffer, and timestamped audit log) without capturing the OS
 * screen, moving the pointer, pressing keys, or contacting any external API.
 */
export async function runCuaDryRunPreview(options?: {
  goal?: string;
  windowTitle?: string;
  x?: number;
  y?: number;
}): Promise<CuaSessionResult> {
  const goal = (options?.goal?.trim() || 'Verify CUA safeguards in dry-run mode').slice(0, 300);
  const windowTitle = (options?.windowTitle?.trim() || 'PanelForge Studio').slice(0, 120);
  const x = typeof options?.x === 'number' && Number.isFinite(options.x) ? Math.min(1, Math.max(0, options.x)) : 0.5;
  const y = typeof options?.y === 'number' && Number.isFinite(options.y) ? Math.min(1, Math.max(0, options.y)) : 0.5;
  const syntheticBytes = Buffer.from(`panelforge-dry-run:${goal}:${windowTitle}`);
  let step = 0;

  return runCuaSession({
    goal,
    maxSteps: 3,
    capture: {
      available: true,
      providerName: 'synthetic-dry-run',
      unavailableReason: null,
      listMonitors: async () => [
        { id: 'primary', originX: 0, originY: 0, logicalWidth: 1920, logicalHeight: 1080, scaleFactor: 1, primary: true },
      ],
      captureFrame: async (monitorId) => ({
        frameId: randomUUID(),
        monitorId,
        capturedAt: new Date().toISOString(),
        width: 1920,
        height: 1080,
        mimeType: 'image/png',
        bytes: syntheticBytes,
        sha256: computeFrameSha256(syntheticBytes),
        activeWindowTitle: windowTitle,
      }),
    },
    input: createDryRunInputExecutor(),
    vision: {
      available: true,
      providerName: 'synthetic-safeguard-check',
      unavailableReason: null,
      proposeNextAction: async () => {
        step += 1;
        if (step === 1) {
          return {
            type: 'click',
            x,
            y,
            monitorId: 'primary',
            rationale: 'Dry-run click marker check (no OS input executed)',
          };
        }
        return {
          type: 'done',
          summary: 'Dry-run safeguard check completed without OS capture, OS input, or external API calls.',
          rationale: 'Dry-run finished cleanly',
        };
      },
    },
  });
}

/**
 * Starts a real live Windows/desktop CUA session using the lazy-loaded native
 * drivers (`screenshot-desktop` + `sharp`, `@nut-tree-fork/nut-js`, `uiohook-napi`)
 * and the explicitly configured vision provider (`local-openai` or `gemini`).
 * Always requires explicit `confirmLiveControl: true`, rejects concurrent runs,
 * wires every high-impact action to the interactive confirmation queue, and
 * fails closed when any driver or vision provider is unavailable.
 */
export async function runLiveCuaSession(options: {
  goal: string;
  monitorId?: string;
  maxSteps?: number;
  confirmLiveControl: boolean;
  signal?: AbortSignal;
}): Promise<CuaSessionResult> {
  if (options.confirmLiveControl !== true) {
    throw new Error('Live desktop control requires explicit confirmation (confirmLiveControl: true).');
  }
  const goal = typeof options.goal === 'string' ? options.goal.trim().slice(0, 1_000) : '';
  if (!goal) {
    throw new Error('CUA live session requires a non-empty goal.');
  }
  if (activeSessionState) {
    throw new Error('A CUA session is already active. Press Emergency Stop before starting another.');
  }
  const monitorId = typeof options.monitorId === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(options.monitorId)
    ? options.monitorId
    : 'primary';
  const maxSteps = typeof options.maxSteps === 'number' && Number.isFinite(options.maxSteps)
    ? Math.max(1, Math.min(CUA_MAX_STEPS, Math.round(options.maxSteps)))
    : CUA_DEFAULT_MAX_STEPS;

  const probe = await probeCuaNativePackages(false);
  const capture = createNativeScreenCaptureAdapter(probe);
  const input = createNativeInputExecutor(probe);
  const vision = resolveConfiguredCuaVisionProvider();

  return runCuaSession({
    goal,
    monitorId,
    maxSteps,
    signal: options.signal,
    capture,
    input,
    vision,
    confirmHighImpact: (action, reasons) => {
      const current = activeSessionState?.snapshot;
      return requestCuaHighImpactConfirmation({
        sessionId: current?.sessionId ?? 'unknown',
        step: current?.currentStep ?? 0,
        action,
        reasons,
        signal: activeSessionState?.abortController.signal,
      });
    },
  });
}

import { validateCuaAction, type CuaAction } from './cua-action-schema.ts';
import { normalizeCuaPoint } from './cua-coordinate-normalizer.ts';
import { assessCuaAction } from './cua-safety-gate.ts';
import { redactCuaText } from './cua-redaction.ts';
import { appendCuaAudit, loadCuaAuditFromDisk, updateCuaAudit, type CuaAuditEntry } from './cua-audit.ts';
import { summarizeFrameChange } from './cua-screen-analysis.ts';
import type { CuaScreenCaptureProvider, CuaCapturedFrame } from './cua-screen-capture.ts';
import type { CuaAccessibilityProvider } from './cua-accessibility.ts';
import type { CuaVisionProvider } from './cua-vision-provider.ts';
import type { CuaInputProvider } from './cua-input-executor.ts';
import type { CuaPoint } from './cua-coordinate-normalizer.ts';
import { executeCuaAction } from './cua-input-executor.ts';

export interface CuaRunOptions {
  userGoal: string;
  signal?: AbortSignal;
  emergencyStop: () => boolean;
  userInterrupted: () => boolean;
  confirmHighImpact: (action: CuaAction, reason: string) => Promise<boolean>;
  onProgress?: (summary: string, step: number) => void;
  maxSteps?: number;
}
export interface CuaRunResult { status: 'completed' | 'failed' | 'interrupted' | 'blocked'; summary: string; steps: number; audit: CuaAuditEntry[]; }

export async function runCuaTask(
  providers: { capture: CuaScreenCaptureProvider; accessibility: CuaAccessibilityProvider; vision: CuaVisionProvider; input: CuaInputProvider },
  options: CuaRunOptions,
): Promise<CuaRunResult> {
  await loadCuaAuditFromDisk();
  const displays = (await providers.capture.listDisplays(options.signal)).slice(0, 3);
  if (!displays.length) return { status: 'failed', summary: 'No display provider is available.', steps: 0, audit: [] };
  const frames: CuaCapturedFrame[] = [];
  const previousFrames = new Map<string, CuaCapturedFrame>();
  const audit: CuaAuditEntry[] = [];
  const repeated = new Map<string, number>();
  const maxSteps = Math.max(1, Math.min(100, options.maxSteps ?? 40));
  for (let step = 0; step < maxSteps; step++) {
    if (options.signal?.aborted || options.emergencyStop() || options.userInterrupted()) {
      return { status: 'interrupted', summary: 'CUA stopped by cancellation, emergency stop or user input interruption.', steps: step, audit };
    }
    const capturedFrames = await Promise.all(displays.map(item => providers.capture.capture(item.id, options.signal)));
    const priorByMonitor = new Map(previousFrames);
    for (const [frameIndex, frame] of capturedFrames.entries()) {
      if (frame.monitorId !== displays[frameIndex].id) return { status: 'blocked', summary: 'Screen capture provider returned a frame for an unexpected display.', steps: step, audit };
      if (!frame.redactionApplied) return { status: 'blocked', summary: 'Screen capture provider did not confirm on-device sensitive-region redaction; no frame was sent to the vision provider.', steps: step, audit };
      if (!Number.isSafeInteger(frame.redactedRegions) || frame.redactedRegions < 0 || frame.redactedRegions > 10000) return { status: 'blocked', summary: 'Screen redaction metadata is invalid.', steps: step, audit };
      if (typeof frame.imageBase64 !== 'string' || frame.imageBase64.length < 100 || frame.imageBase64.length > 4 * 1024 * 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(frame.imageBase64)) return { status: 'blocked', summary: 'Redacted screen frame is missing, invalid or exceeds the 4 MB compressed-frame limit.', steps: step, audit };
      frames.push(frame);
      previousFrames.set(frame.monitorId, frame);
    }
    if (frames.length > 3) frames.splice(0, frames.length - 3);
    const nodes = await providers.accessibility.inspect(options.signal);
    const safeNodes = nodes.filter(node => !node.sensitive).slice(0, 200).map(node => ({ ...node, name: redactCuaText(node.name).text }));
    const observation = await providers.vision.observe({ frames, accessibility: safeNodes, userGoal: redactCuaText(options.userGoal).text.slice(0, 3000) }, options.signal);
    if (!observation || typeof observation.summary !== 'string' || observation.summary.length > 2000 || !Number.isFinite(observation.confidence) || observation.confidence < 0 || observation.confidence > 1 || (observation.targetLabel !== undefined && (typeof observation.targetLabel !== 'string' || observation.targetLabel.length > 160))) {
      return { status: 'blocked', summary: 'Vision provider returned an invalid observation envelope.', steps: step + 1, audit };
    }
    if (observation.confidence < 0.35) {
      const signature = 'low-confidence:' + summarizeFrameChange(capturedFrames[0]!, priorByMonitor.get(capturedFrames[0]!.monitorId)).sha256;
      const count = (repeated.get(signature) ?? 0) + 1; repeated.set(signature, count);
      if (count >= 3) return { status: 'failed', summary: 'CUA stopped after three repeated low-confidence observations.', steps: step + 1, audit };
      continue;
    }
    let action: CuaAction;
    try { action = validateCuaAction(observation.action); }
    catch (error) { return { status: 'blocked', summary: error instanceof Error ? error.message : 'Vision provider returned an invalid action.', steps: step + 1, audit }; }
    if (action.type === 'done') return { status: 'completed', summary: action.summary, steps: step + 1, audit };
    if (action.type === 'fail') return { status: 'failed', summary: action.reason, steps: step + 1, audit };
    let point: CuaPoint | undefined;
    if ('x' in action && 'y' in action) point = normalizeCuaPoint(action, displays.map(item => ({ id: item.id, ...item.bounds })));
    const actionFrame = capturedFrames.find(item => item.monitorId === point?.monitorId) || capturedFrames[0]!;
    const frameSignature = summarizeFrameChange(actionFrame, priorByMonitor.get(actionFrame.monitorId));
    const targetNode = point
      ? nodes.find(node => node.bounds && point!.x >= node.bounds.x && point!.x <= node.bounds.x + node.bounds.width && point!.y >= node.bounds.y && point!.y <= node.bounds.y + node.bounds.height)
      : nodes.find(node => node.focused);
    const decision = assessCuaAction(action, {
      targetLabel: targetNode?.name,
      targetVerified: Boolean(targetNode),
      sensitiveRegion: observation.sensitiveRegion || targetNode?.sensitive === true,
    });
    const entry = appendCuaAudit({
      actionType: action.type,
      decision: decision.allowed ? (decision.confirmationRequired ? 'confirmation-required' : 'allowed') : 'blocked',
      outcome: 'pending',
      summary: redactCuaText(observation.summary).text,
      monitorId: point?.monitorId || actionFrame.monitorId,
      ...(point ? { coordinates: { x: point.x, y: point.y } } : {}),
      screenSha256: frameSignature.sha256,
    });
    audit.push(entry);
    if (!decision.allowed) { updateCuaAudit(entry.id, 'interrupted', decision.reason); return { status: 'blocked', summary: decision.reason, steps: step + 1, audit }; }
    if (decision.confirmationRequired && !(await options.confirmHighImpact(action, decision.reason))) {
      updateCuaAudit(entry.id, 'interrupted', 'User declined the high-impact action.');
      return { status: 'interrupted', summary: 'User declined a high-impact action.', steps: step + 1, audit };
    }
    if (options.signal?.aborted || options.emergencyStop() || options.userInterrupted()) {
      updateCuaAudit(entry.id, 'interrupted', 'CUA stopped after confirmation and before input dispatch.');
      return { status: 'interrupted', summary: 'CUA stopped before input dispatch.', steps: step + 1, audit };
    }
    try {
      await executeCuaAction(action, providers.input, point, options.signal);
      updateCuaAudit(entry.id, 'success');
      options.onProgress?.(redactCuaText(observation.summary).text, step + 1);
      const successSignature = action.type + ':' + (point ? point.x + ',' + point.y : '') + ':' + frameSignature.sha256;
      const unchangedCount = frameSignature.changed === false ? (repeated.get(successSignature) ?? 0) + 1 : 0;
      repeated.set(successSignature, unchangedCount);
      if (unchangedCount >= 3) return { status: 'failed', summary: 'CUA stopped after three repeated actions with no visible screen change.', steps: step + 1, audit };
    } catch (error) {
      updateCuaAudit(entry.id, 'failed', error instanceof Error ? error.message : 'Input action failed.');
      const signature = action.type + ':' + (point ? point.x + ',' + point.y : '') + ':' + frameSignature.sha256;
      const count = (repeated.get(signature) ?? 0) + 1; repeated.set(signature, count);
      if (count >= 3) return { status: 'failed', summary: 'CUA stopped after three repeated action failures.', steps: step + 1, audit };
    }
  }
  return { status: 'failed', summary: 'CUA reached its bounded step limit.', steps: maxSteps, audit };
}

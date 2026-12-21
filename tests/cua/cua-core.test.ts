import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUA_ACTION_TYPES,
  validateCuaAction,
} from '../../server/services/cua/cua-action-schema.ts';
import {
  denormalizeCuaPoint,
  normalizeCuaPoint,
  type CuaMonitorDescriptor,
} from '../../server/services/cua/cua-coordinate-normalizer.ts';
import {
  createDefaultCuaRedactionPolicy,
  evaluateCuaRedaction,
  redactSensitiveText,
} from '../../server/services/cua/cua-redaction.ts';
import {
  CuaStuckLoopDetector,
  evaluateCuaActionSafety,
  isUserMouseInterrupted,
} from '../../server/services/cua/cua-safety-gate.ts';
import {
  computeFrameDiffRatio,
  computeFrameSha256,
  CuaRollingFrameBuffer,
  type CuaFrameSnapshot,
} from '../../server/services/cua/cua-screen-analysis.ts';
import {
  clearCuaAuditEntries,
  listCuaAuditEntries,
} from '../../server/services/cua/cua-audit.ts';
import { createDryRunInputExecutor } from '../../server/services/cua/cua-input-executor.ts';
import {
  getActiveCuaSession,
  getCuaRuntimeStatus,
  listPendingCuaConfirmations,
  requestCuaHighImpactConfirmation,
  resolvePendingCuaConfirmation,
  runCuaDryRunPreview,
  runCuaSession,
  runLiveCuaSession,
  stopActiveCuaSession,
} from '../../server/services/cua/cua-orchestrator.ts';
import {
  applyRedactionRegionsWithSharp,
  probeCuaNativePackages,
} from '../../server/services/cua/cua-native-drivers.ts';
import {
  createLoopbackOpenAiVisionProvider,
  parseJsonActionFromModelText,
  resolveConfiguredCuaVisionProvider,
} from '../../server/services/cua/cua-vision-provider.ts';

const MONITORS: CuaMonitorDescriptor[] = [
  { id: 'primary', originX: 0, originY: 0, logicalWidth: 1920, logicalHeight: 1080, scaleFactor: 1.25, primary: true },
  { id: 'left', originX: -1280, originY: 0, logicalWidth: 1280, logicalHeight: 720, scaleFactor: 1, primary: false },
];

function makeFrame(bytes: Buffer, activeWindowTitle: string | null = 'PanelForge', monitorId = 'primary'): CuaFrameSnapshot {
  return {
    frameId: `frame-${bytes.length}-${bytes[0] ?? 0}`,
    monitorId,
    capturedAt: new Date().toISOString(),
    width: 1920,
    height: 1080,
    mimeType: 'image/png',
    bytes,
    sha256: computeFrameSha256(bytes),
    activeWindowTitle,
  };
}

test('CUA action schema allows exact 9 types and rejects unsafe fields/values', () => {
  assert.deepEqual(CUA_ACTION_TYPES, [
    'click', 'double_click', 'right_click', 'type', 'press_key', 'scroll', 'wait', 'done', 'fail',
  ]);
  const click = validateCuaAction({ type: 'click', x: 0.5, y: 0.25, monitorId: 'primary', rationale: 'Open menu' });
  assert.equal(click.type, 'click');
  assert.throws(() => validateCuaAction({ type: 'shell', command: 'rm -rf', rationale: 'bad' }));
  assert.throws(() => validateCuaAction({ type: 'click', x: 1.5, y: 0.2, rationale: 'out of bounds' }));
  assert.throws(() => validateCuaAction({ type: 'click', x: 0.2, y: 0.2, extra: true, rationale: 'extra field' }));
  assert.throws(() => validateCuaAction({ type: 'press_key', keys: ['Ctrl', 'BadKeyName!'], rationale: 'unsafe key' }));
  assert.throws(() => validateCuaAction({ type: 'wait', durationMs: 999999, rationale: 'too long' }));
  assert.throws(() => validateCuaAction({ type: 'type', text: 'hi', rationale: 'x'.repeat(301) }));
});

test('CUA multi-monitor DPI coordinate normalization handles negative origins and clamps', () => {
  const primary = denormalizeCuaPoint({ x: 0.5, y: 0.5 }, MONITORS, 'primary');
  assert.equal(primary.logicalX, 960);
  assert.equal(primary.physicalX, 1200);
  const left = denormalizeCuaPoint({ x: 0, y: 1 }, MONITORS, 'left');
  assert.equal(left.logicalX, -1280);
  assert.equal(left.logicalY, 719);
  const back = normalizeCuaPoint(-1280, 719, MONITORS[1]);
  assert.equal(back.x, 0);
  assert.equal(back.y, 1);
  assert.throws(() => denormalizeCuaPoint({ x: -0.1, y: 0.5 }, MONITORS));
});

test('CUA redaction blocks sensitive windows and strips secret-looking text', () => {
  const policy = createDefaultCuaRedactionPolicy([], [{ label: 'badge', monitorId: 'primary', x: 0, y: 0, width: 0.2, height: 0.1 }]);
  const blocked = evaluateCuaRedaction('1Password — Personal Vault', 'primary', policy);
  assert.equal(blocked.allowedToTransmit, false);
  const allowed = evaluateCuaRedaction('PanelForge Studio', 'primary', policy);
  assert.equal(allowed.allowedToTransmit, true);
  assert.equal(allowed.appliedRegions.length, 1);
  const clean = redactSensitiveText('token=abc12345 api_key: supersecret sk-1234567890123456789012345');
  assert.equal(clean.includes('abc12345'), false);
  assert.equal(clean.includes('supersecret'), false);
  assert.equal(clean.includes('sk-12345'), false);
});

test('CUA safety gate flags high-impact actions, detects 3-repeat stuck loops and pointer interrupts', () => {
  const deleteAction = validateCuaAction({ type: 'click', x: 0.4, y: 0.4, rationale: 'Delete project folder permanently' });
  assert.equal(evaluateCuaActionSafety(deleteAction).confirmRequired, true);
  const hotkeyAction = validateCuaAction({ type: 'press_key', keys: ['Alt', 'F4'], rationale: 'Close dialog' });
  assert.equal(evaluateCuaActionSafety(hotkeyAction).confirmRequired, true);
  const benign = validateCuaAction({ type: 'click', x: 0.4, y: 0.4, rationale: 'Switch to Audio tab' });
  assert.equal(evaluateCuaActionSafety(benign).confirmRequired, false);

  const detector = new CuaStuckLoopDetector();
  assert.equal(detector.recordStep('hash-a', benign, false).stuck, false);
  assert.equal(detector.recordStep('hash-a', benign, false).stuck, false);
  assert.equal(detector.recordStep('hash-a', benign, false).stuck, true);

  assert.equal(isUserMouseInterrupted({ logicalX: 100, logicalY: 100 }, { logicalX: 110, logicalY: 100 }), false);
  assert.equal(isUserMouseInterrupted({ logicalX: 100, logicalY: 100 }, { logicalX: 200, logicalY: 100 }), true);
});

test('CUA rolling frame buffer retains at most 3 frames and computes deterministic diff ratios', () => {
  const buf = new CuaRollingFrameBuffer();
  buf.push(makeFrame(Buffer.from([1, 2, 3])));
  buf.push(makeFrame(Buffer.from([4, 5, 6])));
  buf.push(makeFrame(Buffer.from([7, 8, 9])));
  buf.push(makeFrame(Buffer.from([10, 11, 12])));
  assert.equal(buf.all().length, 3);
  assert.equal(computeFrameDiffRatio(Buffer.from([1, 2, 3]), Buffer.from([1, 2, 3])), 0);
  assert.ok(computeFrameDiffRatio(Buffer.from([1, 2, 3]), Buffer.from([9, 8, 7])) > 0);
});

test('CUA runtime status reports unavailable drivers honestly and orchestrator enforces safeguards in dry-run', async () => {
  clearCuaAuditEntries();
  const status = getCuaRuntimeStatus();
  assert.equal(status.mode, 'core-safeguards-only');
  assert.equal(status.nativePackagesInstalled, false);
  assert.equal(status.drivers.screenCapture.available, false);
  assert.equal(status.drivers.inputControl.available, false);

  const unavailable = await runCuaSession({ goal: 'Inspect desktop' });
  assert.equal(unavailable.status, 'unavailable');

  // Redaction blocks frame before vision model is ever called.
  let visionCalled = false;
  const blocked = await runCuaSession({
    goal: 'Do something',
    capture: {
      available: true,
      providerName: 'mock-capture',
      unavailableReason: null,
      listMonitors: async () => MONITORS,
      captureFrame: async () => makeFrame(Buffer.from([1, 2, 3]), 'Bitwarden Password Manager'),
    },
    input: createDryRunInputExecutor(),
    vision: {
      available: true,
      providerName: 'mock-vision',
      unavailableReason: null,
      proposeNextAction: async () => { visionCalled = true; return { type: 'done', summary: 'nope', rationale: 'nope' }; },
    },
  });
  assert.equal(blocked.status, 'blocked');
  assert.equal(visionCalled, false);

  // High-impact action stops safely when confirmation is declined.
  const declined = await runCuaSession({
    goal: 'Remove item',
    capture: {
      available: true,
      providerName: 'mock-capture',
      unavailableReason: null,
      listMonitors: async () => MONITORS,
      captureFrame: async () => makeFrame(Buffer.from([5, 6, 7]), 'PanelForge'),
    },
    input: createDryRunInputExecutor(),
    vision: {
      available: true,
      providerName: 'mock-vision',
      unavailableReason: null,
      proposeNextAction: async () => ({ type: 'click', x: 0.5, y: 0.5, rationale: 'Delete selected record' }),
    },
    confirmHighImpact: async () => false,
  });
  assert.equal(declined.status, 'stopped');

  // Normal dry-run step completes cleanly and records audit entries without hidden chain-of-thought.
  let stepCount = 0;
  const completed = await runCuaSession({
    goal: 'Open menu then finish',
    capture: {
      available: true,
      providerName: 'mock-capture',
      unavailableReason: null,
      listMonitors: async () => MONITORS,
      captureFrame: async () => makeFrame(Buffer.from([stepCount, 2, 3]), 'PanelForge'),
    },
    input: createDryRunInputExecutor(),
    vision: {
      available: true,
      providerName: 'mock-vision',
      unavailableReason: null,
      proposeNextAction: async () => {
        stepCount += 1;
        return stepCount === 1
          ? { type: 'click', x: 0.25, y: 0.5, rationale: 'Click Help button' }
          : { type: 'done', summary: 'Menu inspected in dry-run.', rationale: 'Goal achieved' };
      },
    },
  });
  assert.equal(completed.status, 'completed');
  assert.equal(completed.stepsExecuted, 1);
  assert.ok(listCuaAuditEntries(20).length >= 4);

  // Emergency stop aborts immediately.
  const controller = new AbortController();
  controller.abort();
  const stopped = await runCuaSession({
    goal: 'Abort test',
    signal: controller.signal,
    capture: {
      available: true,
      providerName: 'mock-capture',
      unavailableReason: null,
      listMonitors: async () => MONITORS,
      captureFrame: async () => makeFrame(Buffer.from([1]), 'PanelForge'),
    },
    input: createDryRunInputExecutor(),
    vision: {
      available: true,
      providerName: 'mock-vision',
      unavailableReason: null,
      proposeNextAction: async () => ({ type: 'done', summary: 'should not run', rationale: 'stop' }),
    },
  });
  assert.equal(stopped.status, 'stopped');
  assert.equal(stopped.stepsExecuted, 0);
  assert.equal(getActiveCuaSession(), null);
  assert.deepEqual(stopActiveCuaSession(), { stopped: false, sessionId: null });
});

test('CUA native package probe reports installed approved packages honestly and sharp applies redaction masks', async () => {
  const probe = await probeCuaNativePackages(true);
  assert.equal(probe.packages.length, 4);
  for (const name of ['sharp', 'screenshot-desktop', '@nut-tree-fork/nut-js', 'uiohook-napi']) {
    const pkg = probe.packages.find(p => p.name === name);
    assert.ok(pkg, `missing probe entry for ${name}`);
    assert.equal(pkg.installed, true);
  }
  assert.equal(probe.packages.find(p => p.name === 'sharp')?.loadable, true);

  const sharp = (await import('sharp')).default;
  const whitePng = await sharp({
    create: { width: 100, height: 100, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  }).png().toBuffer();
  const masked = await applyRedactionRegionsWithSharp(whitePng, 100, 100, [
    { label: 'secret-box', monitorId: 'primary', x: 0, y: 0, width: 0.5, height: 0.5 },
  ]);
  const { data, info } = await sharp(masked).raw().toBuffer({ resolveWithObject: true });
  // Top-left pixel inside redacted box must be black; bottom-right outside must remain bright.
  assert.ok(data[0] < 10 && data[1] < 10 && data[2] < 10);
  const brOffset = ((info.height - 5) * info.width + (info.width - 5)) * info.channels;
  assert.ok(data[brOffset] > 240);
});

test('CUA vision providers enforce opt-in loopback rules, parse fenced JSON, and never call remote hosts silently', async () => {
  // Plain and fenced JSON extraction
  assert.deepEqual(
    parseJsonActionFromModelText('{"type":"done","summary":"ok","rationale":"finished"}'),
    { type: 'done', summary: 'ok', rationale: 'finished' },
  );
  assert.deepEqual(
    parseJsonActionFromModelText('```json\n{"type":"wait","durationMs":100,"rationale":"pause"}\n```'),
    { type: 'wait', durationMs: 100, rationale: 'pause' },
  );
  assert.throws(() => parseJsonActionFromModelText('not json'));
  assert.throws(() => parseJsonActionFromModelText('["array-not-object"]'));

  // Defaults strictly to unavailable when unset
  assert.equal(resolveConfiguredCuaVisionProvider({}).available, false);
  assert.equal(resolveConfiguredCuaVisionProvider({ CUA_VISION_PROVIDER: 'gemini' }).available, false);
  assert.equal(resolveConfiguredCuaVisionProvider({ CUA_VISION_PROVIDER: 'local-openai' }).available, false);

  // Rejects non-loopback endpoint
  assert.throws(() => createLoopbackOpenAiVisionProvider({ endpoint: 'https://example.com/v1/chat/completions' }));
  assert.equal(
    resolveConfiguredCuaVisionProvider({ CUA_VISION_PROVIDER: 'local-openai', CUA_VISION_ENDPOINT: 'https://example.com' }).available,
    false,
  );

  // Loopback mock fetch round-trip
  let capturedUrl = '';
  const localProvider = createLoopbackOpenAiVisionProvider({
    endpoint: 'http://127.0.0.1:8080',
    model: 'qwen-vl-test',
    fetchImpl: (async (url: string | URL | Request) => {
      capturedUrl = String(url);
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"type":"click","x":0.4,"y":0.6,"rationale":"Press OK"}' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch,
  });
  assert.equal(localProvider.available, true);
  assert.equal(localProvider.providerName, 'local-openai:qwen-vl-test');
  const proposal = await localProvider.proposeNextAction({
    goal: 'Click OK',
    step: 1,
    maxSteps: 3,
    recentFrames: [makeFrame(Buffer.from([1, 2, 3]))],
    redactionRegions: [],
    accessibility: null,
  });
  assert.equal(capturedUrl, 'http://127.0.0.1:8080/v1/chat/completions');
  assert.equal(validateCuaAction(proposal).type, 'click');
});

test('CUA dry-run preview completes with click marker & wait step honors Emergency Stop immediately', async () => {
  clearCuaAuditEntries();
  const preview = await runCuaDryRunPreview({ goal: 'Test dry-run marker', x: 0.35, y: 0.65 });
  assert.equal(preview.status, 'completed');
  assert.equal(preview.stepsExecuted, 1);
  const markerEntry = preview.auditEntries.find(e => e.marker !== null);
  assert.ok(markerEntry);
  assert.equal(markerEntry!.marker!.normalizedX, 0.35);
  assert.equal(markerEntry!.marker!.normalizedY, 0.65);
  assert.equal(markerEntry!.outcome, 'dry_run');

  // Verify Emergency Stop aborts an active wait step via internalAbort.signal.
  let waitAborted = false;
  const sessionPromise = runCuaSession({
    goal: 'Abort during wait',
    capture: {
      available: true,
      providerName: 'mock-capture',
      unavailableReason: null,
      listMonitors: async () => MONITORS,
      captureFrame: async () => makeFrame(Buffer.from([7, 8, 9]), 'PanelForge'),
    },
    input: createDryRunInputExecutor(),
    vision: {
      available: true,
      providerName: 'mock-vision',
      unavailableReason: null,
      proposeNextAction: async () => ({ type: 'wait', durationMs: 5000, rationale: 'Wait for dialog' }),
    },
    sleep: (_ms, signal) => new Promise((_resolve, reject) => {
      if (signal?.aborted) { waitAborted = true; reject(new Error('aborted')); return; }
      signal?.addEventListener('abort', () => { waitAborted = true; reject(new Error('aborted')); }, { once: true });
      setTimeout(() => stopActiveCuaSession(), 10);
    }),
  });
  await assert.rejects(sessionPromise, /aborted/);
  assert.equal(waitAborted, true);
  assert.equal(getActiveCuaSession(), null);
});

test('CUA live session enforces explicit consent, fails closed headless, and manages high-impact confirmations safely', async () => {
  await assert.rejects(
    () => runLiveCuaSession({ goal: 'Open settings', confirmLiveControl: false }),
    /explicit confirmation/i,
  );
  await assert.rejects(
    () => runLiveCuaSession({ goal: '   ', confirmLiveControl: true }),
    /non-empty goal/i,
  );

  // On headless host or without CUA_VISION_PROVIDER, live run fails closed with status: 'unavailable'.
  const prevProvider = process.env.CUA_VISION_PROVIDER;
  delete process.env.CUA_VISION_PROVIDER;
  try {
    const unavailable = await runLiveCuaSession({ goal: 'Open PanelForge Export', confirmLiveControl: true });
    assert.equal(unavailable.status, 'unavailable');
    assert.equal(unavailable.stepsExecuted, 0);
  } finally {
    if (prevProvider !== undefined) process.env.CUA_VISION_PROVIDER = prevProvider;
  }

  const action = validateCuaAction({ type: 'type', text: 'api_key=supersecret123 delete', rationale: 'Test secret redaction in confirmation' });
  const approvePromise = requestCuaHighImpactConfirmation({
    sessionId: 'sess-1',
    step: 2,
    action,
    reasons: ['Destructive text detected'],
    timeoutMs: 5_000,
  });
  const list1 = listPendingCuaConfirmations();
  assert.equal(list1.length, 1);
  assert.equal(list1[0].preview.includes('supersecret123'), false);
  assert.deepEqual(resolvePendingCuaConfirmation(list1[0].id, true), { resolved: true, id: list1[0].id, approved: true });
  assert.equal(await approvePromise, true);
  assert.equal(listPendingCuaConfirmations().length, 0);
  assert.equal(resolvePendingCuaConfirmation('missing-id', true).resolved, false);

  // Timeout auto-declines safely.
  const timedOut = await requestCuaHighImpactConfirmation({
    sessionId: 'sess-2',
    step: 1,
    action,
    reasons: ['Wait timeout test'],
    timeoutMs: 60,
  });
  assert.equal(timedOut, false);
  assert.equal(listPendingCuaConfirmations().length, 0);

  // Emergency stop declines any pending confirmation immediately.
  const abortPromise = requestCuaHighImpactConfirmation({
    sessionId: 'sess-3',
    step: 1,
    action,
    reasons: ['Emergency stop test'],
    timeoutMs: 5_000,
  });
  assert.equal(listPendingCuaConfirmations().length, 1);
  stopActiveCuaSession();
  assert.equal(await abortPromise, false);
  assert.equal(listPendingCuaConfirmations().length, 0);
});

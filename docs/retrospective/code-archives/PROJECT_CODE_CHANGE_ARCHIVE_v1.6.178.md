# v1.6.178 — Code and configuration archive

Exact complete source snapshots for the measured Jinky task resource preflight increment. Archive file is self-referential and is not embedded in itself.


## `server/services/jinky-resource-scheduler.ts`

`````text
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
  const now = options.now ?? Date.now();
  const measuredAt = Date.parse(profile.measuredAt);
  const maxAge = options.maxMeasurementAgeMs ?? 60_000;
  const fresh = Number.isFinite(measuredAt) && measuredAt <= now + 5_000 && now - measuredAt <= maxAge;

  if (!fresh) warnings.push('Hardware measurements are stale or have an invalid timestamp; capacity cannot be confirmed.');
  if (!demand.sequentialOnly) blockers.push('The task plan is not marked sequential-only; parallel resource demand is not supported.');
  if (demand.estimatedRamMb !== null && (!Number.isFinite(demand.estimatedRamMb) || demand.estimatedRamMb < 0)) {
    blockers.push('The declared RAM demand is invalid.');
  }
  if (demand.estimatedVramMb !== null && (!Number.isFinite(demand.estimatedVramMb) || demand.estimatedVramMb < 0)) {
    blockers.push('The declared VRAM demand is invalid.');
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
  };
}

`````

## `server/services/jinky-task-execution.ts`

`````text
import { validateJinkyTaskPlan, type JinkyTaskPlanNode, type JinkyTaskPlanPreview } from './jinky-task-orchestrator.ts';
import { getRegisteredCreativeCapability, inspectCapabilityHealth } from './jinky-capability-registry.ts';
import { assessJinkyTaskResources, type JinkyResourceAssessment } from './jinky-resource-scheduler.ts';

export type JinkyTaskExecutionStage = 'preflight' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface JinkyTaskExecutionProgress {
  stage: JinkyTaskExecutionStage;
  nodeId?: string;
  capabilityId?: string;
  message: string;
  completedNodeIds: string[];
  totalNodes: number;
}

export interface JinkyTaskNodeExecutionContext {
  signal?: AbortSignal;
  dependencyResults: ReadonlyMap<string, unknown>;
  onProgress: (message: string) => void;
}

export type JinkyTaskNodeExecutor = (
  node: Readonly<JinkyTaskPlanNode>,
  context: JinkyTaskNodeExecutionContext,
) => Promise<unknown>;

export interface JinkyTaskExecutionOptions {
  approvedNodeIds: readonly string[];
  signal?: AbortSignal;
  onProgress?: (progress: JinkyTaskExecutionProgress) => void;
}

export interface JinkyTaskExecutionResult {
  ok: true;
  summary: string;
  executionOrder: string[];
  completedNodeIds: string[];
  outputs: Record<string, unknown>;
  resourceAssessment: JinkyResourceAssessment;
}

export class JinkyTaskExecutionError extends Error {
  constructor(
    public readonly code: 'invalid-plan' | 'approval-required' | 'approval-mismatch' | 'executor-unavailable' | 'capability-unavailable' | 'resource-unavailable' | 'cancelled' | 'node-failed',
    message: string,
    public readonly nodeId?: string,
    public readonly causeValue?: unknown,
  ) {
    super(message);
    this.name = 'JinkyTaskExecutionError';
  }
}

const executors = new Map<string, JinkyTaskNodeExecutor>();
const executorKey = (capabilityId: string, operation: string) => `${capabilityId}:${operation}`;

/** Register a direct service adapter. Registration never grants permission to execute it. */
export function registerJinkyTaskExecutor(
  capabilityId: string,
  operation: string,
  executor: JinkyTaskNodeExecutor,
): () => void {
  const key = executorKey(capabilityId, operation);
  if (!getRegisteredCreativeCapability(capabilityId)) throw new Error(`Cannot register an executor for unknown capability ${capabilityId}.`);
  if (!getRegisteredCreativeCapability(capabilityId)?.operations.includes(operation)) throw new Error(`Capability ${capabilityId} does not declare operation ${operation}.`);
  if (executors.has(key)) throw new Error(`An executor is already registered for ${key}.`);
  executors.set(key, executor);
  return () => { if (executors.get(key) === executor) executors.delete(key); };
}

function emit(
  options: JinkyTaskExecutionOptions,
  stage: JinkyTaskExecutionStage,
  message: string,
  completedNodeIds: string[],
  totalNodes: number,
  node?: JinkyTaskPlanNode,
): void {
  options.onProgress?.({
    stage,
    ...(node ? { nodeId: node.id, capabilityId: node.capabilityId } : {}),
    message: message.slice(0, 500),
    completedNodeIds: [...completedNodeIds],
    totalNodes,
  });
}

/**
 * Execute a validated graph sequentially. Revalidation, exact per-node approvals,
 * handler availability and live health preflight all complete before the first
 * handler is invoked. No implicit retries or parallel dispatch are performed.
 */
export async function executeJinkyTaskPlan(
  preview: JinkyTaskPlanPreview,
  options: JinkyTaskExecutionOptions,
): Promise<JinkyTaskExecutionResult> {
  const validated = validateJinkyTaskPlan(preview?.plan);
  if (!validated.ok) throw new JinkyTaskExecutionError('invalid-plan', validated.errors.join(' '));
  if (validated.executionOrder.join('|') !== preview.executionOrder?.join('|')) {
    throw new JinkyTaskExecutionError('invalid-plan', 'Task plan preview execution order does not match the validated graph.');
  }

  const required = new Set(validated.approvalsRequired.map(item => item.nodeId));
  const supplied = new Set(options.approvedNodeIds);
  if (supplied.size !== options.approvedNodeIds.length || [...supplied].some(id => !/^[a-z][a-z0-9-]{0,39}$/.test(id))) {
    throw new JinkyTaskExecutionError('approval-mismatch', 'Approval list contains duplicate or invalid node IDs.');
  }
  if ([...required].some(id => !supplied.has(id))) {
    throw new JinkyTaskExecutionError('approval-required', 'Every write or user-review node requires explicit approval before execution.');
  }
  if ([...supplied].some(id => !required.has(id))) {
    throw new JinkyTaskExecutionError('approval-mismatch', 'Approval list contains a node that does not require approval in this plan.');
  }

  const nodes = new Map(validated.plan.nodes.map(node => [node.id, node]));
  const handlers = new Map<string, JinkyTaskNodeExecutor>();
  for (const id of validated.executionOrder) {
    const node = nodes.get(id)!;
    const handler = executors.get(executorKey(node.capabilityId, node.operation));
    if (!handler) throw new JinkyTaskExecutionError('executor-unavailable', `No direct executor is registered for ${node.capabilityId}:${node.operation}.`, id);
    handlers.set(id, handler);
  }

  const completedNodeIds: string[] = [];
  const resourceAssessment = assessJinkyTaskResources(validated.declaredPeakDemand);
  if (resourceAssessment.status === 'blocked') {
    throw new JinkyTaskExecutionError('resource-unavailable', resourceAssessment.blockers.join(' '));
  }
  if (resourceAssessment.warnings.length) {
    emit(options, 'preflight', resourceAssessment.warnings.join(' '), completedNodeIds, nodes.size);
  }
  emit(options, 'preflight', 'Checking capability availability before dispatch.', completedNodeIds, nodes.size);
  if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled before preflight.');

  const health = new Map<string, 'available' | 'unavailable' | 'unknown'>();
  for (const id of validated.executionOrder) {
    if (options.signal?.aborted) throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled during preflight.');
    const node = nodes.get(id)!;
    if (!health.has(node.capabilityId)) {
      const capability = getRegisteredCreativeCapability(node.capabilityId);
      if (!capability) throw new JinkyTaskExecutionError('invalid-plan', `Capability ${node.capabilityId} is no longer registered.`, id);
      const state = await inspectCapabilityHealth(capability);
      health.set(node.capabilityId, state);
      if (state === 'unavailable') {
        throw new JinkyTaskExecutionError('capability-unavailable', `Capability ${node.capabilityId} is unavailable; no task nodes were started.`, id);
      }
    }
  }

  const results = new Map<string, unknown>();
  for (const id of validated.executionOrder) {
    const node = nodes.get(id)!;
    if (options.signal?.aborted) {
      emit(options, 'cancelled', 'Task execution cancelled; no further nodes will start.', completedNodeIds, nodes.size, node);
      throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled.', id);
    }
    emit(options, 'running', `Starting ${node.capabilityId}:${node.operation}.`, completedNodeIds, nodes.size, node);
    try {
      const output = await handlers.get(id)!(node, {
        signal: options.signal,
        dependencyResults: results,
        onProgress: message => emit(options, 'running', message, completedNodeIds, nodes.size, node),
      });
      if (options.signal?.aborted) {
        emit(options, 'cancelled', 'Task execution cancelled; handler returned after cancellation.', completedNodeIds, nodes.size, node);
        throw new JinkyTaskExecutionError('cancelled', 'Task execution was cancelled.', id);
      }
      results.set(id, output);
      completedNodeIds.push(id);
      emit(options, 'completed', `Completed ${node.capabilityId}:${node.operation}.`, completedNodeIds, nodes.size, node);
    } catch (error) {
      if (error instanceof JinkyTaskExecutionError) throw error;
      emit(options, 'failed', `Node ${id} failed; dependent and subsequent nodes were not started.`, completedNodeIds, nodes.size, node);
      throw new JinkyTaskExecutionError('node-failed', error instanceof Error ? error.message.slice(0, 400) : 'Task node failed.', id, error);
    }
  }

  return {
    ok: true,
    summary: validated.plan.summary,
    executionOrder: [...validated.executionOrder],
    completedNodeIds,
    outputs: Object.fromEntries(results),
    resourceAssessment,
  };
}

`````

## `server/services/jinky-task-services.ts`

`````text
import type { Express, Request, Response } from 'express';
import { validateJinkyTaskPlan } from './jinky-task-orchestrator.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError } from './jinky-task-execution.ts';
import { consumeJinkyTaskApproval, prepareJinkyTaskApproval } from './jinky-task-approval-services.ts';

export interface JinkyTaskServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  appendDebugLog?: (subsystem: 'Jinky / Project tools', severity: 'info' | 'error', message: string, detail?: string) => unknown;
}

/** Local-only task preview and explicit one-use execution approval gateway. */
export function registerJinkyTaskServices(app: Express, deps: JinkyTaskServicesDeps): void {
  app.post('/api/jinky/tasks/prepare', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task planning is available only on this PC.' });
    const preview = validateJinkyTaskPlan(req.body?.plan);
    if (!preview.ok) return res.status(400).json({ ok: false, errors: preview.errors });
    try {
      const ticket = prepareJinkyTaskApproval(preview);
      return res.status(201).json({ ...ticket, preview });
    } catch (error) {
      return res.status(429).json({ error: error instanceof Error ? error.message : 'Unable to prepare task approval.' });
    }
  });

  app.post('/api/jinky/tasks/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task execution is available only on this PC.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A task approval identifier and explicit approval decision are required.' });
    }
    const approval = consumeJinkyTaskApproval(req.body.approvalId, req.body.approved);
    if (approval.status === 'invalid') return res.status(404).json({ error: 'Task approval is missing, expired or already used.' });
    if (approval.status === 'rejected') return res.json({ ok: false, approved: false, message: 'Task execution was declined; no nodes were started.' });

    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const result = await executeJinkyTaskPlan(approval.preview, {
        approvedNodeIds: approval.preview.approvalsRequired.map(item => item.nodeId),
        signal: controller.signal,
        onProgress: progress => deps.appendDebugLog?.(
          'Jinky / Project tools',
          progress.stage === 'failed' ? 'error' : 'info',
          progress.message,
          JSON.stringify({ stage: progress.stage, nodeId: progress.nodeId, completedNodeIds: progress.completedNodeIds, totalNodes: progress.totalNodes }),
        ),
      });
      return res.json({ ok: true, approved: true, result });
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) return;
      const taskError = error instanceof JinkyTaskExecutionError ? error : null;
      const status = taskError?.code === 'executor-unavailable' || taskError?.code === 'capability-unavailable' || taskError?.code === 'resource-unavailable' ? 503
        : taskError?.code === 'cancelled' ? 409
          : taskError?.code === 'node-failed' ? 502 : 400;
      const message = taskError?.message || 'Jinky task execution failed.';
      deps.appendDebugLog?.('Jinky / Project tools', 'error', message, taskError?.code || 'unexpected-error');
      return res.status(status).json({ ok: false, approved: true, error: message, code: taskError?.code || 'execution-failed' });
    } finally {
      res.off('close', abortIfClosed);
    }
  });
}

`````

## `tests/jinky-resource-scheduler.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { assessJinkyTaskResources } from '../server/services/jinky-resource-scheduler.ts';
import type { JinkyHardwareProfile } from '../server/services/jinky-hardware-profile.ts';

const profile = (overrides: Partial<JinkyHardwareProfile> = {}): JinkyHardwareProfile => ({
  measuredAt: new Date(1_000_000).toISOString(),
  platform: 'win32',
  architecture: 'x64',
  cpu: { model: 'Test CPU', logicalCores: 8, availableParallelism: 8 },
  memory: { totalBytes: 16 * 1024 ** 3, freeBytes: 8 * 1024 ** 3, usedBytes: 8 * 1024 ** 3 },
  gpu: { name: null, vramTotalMb: null, vramFreeMb: null, source: 'unavailable' },
  display: null,
  ...overrides,
});

const demand = {
  estimatedRamMb: 2048,
  estimatedVramMb: 4096,
  exclusiveGpu: true,
  sequentialOnly: true,
};

test('allows sequential work when fresh measured RAM has sufficient headroom and VRAM remains unknown', () => {
  const result = assessJinkyTaskResources(demand, { profile: profile(), now: 1_000_000 });
  assert.equal(result.status, 'warning');
  assert.equal(result.availableRamMb, 8192);
  assert.equal(result.requiredRamMb, 2048);
  assert.equal(result.availableVramMb, null);
  assert.match(result.warnings.join(' '), /VRAM capacity is unknown/);
  assert.deepEqual(result.blockers, []);
});

test('blocks dispatch when declared RAM demand exceeds measured headroom', () => {
  const result = assessJinkyTaskResources({ ...demand, estimatedRamMb: 9000 }, {
    profile: profile(), now: 1_000_000,
  });
  assert.equal(result.status, 'blocked');
  assert.match(result.blockers.join(' '), /requires 9000 MB RAM/);
});

test('blocks dispatch when measured free VRAM is below declared demand', () => {
  const measured = profile({
    gpu: { name: 'Test GPU', vramTotalMb: 8192, vramFreeMb: 2048, source: 'unavailable' },
  });
  const result = assessJinkyTaskResources(demand, { profile: measured, now: 1_000_000 });
  assert.equal(result.status, 'blocked');
  assert.match(result.blockers.join(' '), /requires 4096 MB VRAM/);
});

test('stale measurements are advisory and never presented as current capacity', () => {
  const result = assessJinkyTaskResources(demand, {
    profile: profile(), now: 1_000_000 + 120_000,
  });
  assert.equal(result.status, 'warning');
  assert.equal(result.availableRamMb, null);
  assert.equal(result.usableRamMb, null);
  assert.equal(result.availableVramMb, null);
  assert.match(result.warnings.join(' '), /stale/);
});

test('rejects plans that are not explicitly sequential-only', () => {
  const result = assessJinkyTaskResources({ ...demand, sequentialOnly: false }, {
    profile: profile(), now: 1_000_000,
  });
  assert.equal(result.status, 'blocked');
  assert.match(result.blockers.join(' '), /not marked sequential-only/);
});

`````

## `package.json`

`````text
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit",
    "test:audiodeck": "tsx --test tests/unified-audio-deck-api.test.ts",
    "test:jinky-projects": "tsx --test tests/jinky-project-services.test.ts",
    "test:jinky-website-reference": "tsx --test tests/jinky-website-reference.test.ts",
    "test:jinky-github-research": "tsx --test tests/jinky-github-research.test.ts",
    "test:jinky-website-builder": "tsx --test tests/jinky-website-builder.test.ts",
    "test:jinky-tool-runner": "tsx --test tests/jinky-tool-runner.test.ts",
    "test:jinky-project-tool-services": "tsx --test tests/jinky-project-tool-services.test.ts",
    "test:jinky-patch-approval": "tsx --test tests/jinky-patch-approval.test.ts",
    "test:jinky-game-starter": "tsx --test tests/jinky-game-starter.test.ts",
    "test:jinky-workspace-tools": "tsx --test tests/jinky-workspace-tools.test.ts",
    "test:jinky-creative-capabilities": "tsx --test tests/jinky-creative-capabilities.test.ts tests/jinky-capability-registry.test.ts tests/jinky-hardware-profile.test.ts",
    "test:jinky-website-assets": "tsx --test tests/jinky-website-assets.test.ts",
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts tests/jinky-task-orchestrator.test.ts",
    "test:jinky-studio-adapters": "tsx --test tests/jinky-studio-adapters.test.ts",
    "test:jinky-task-execution": "tsx --test tests/jinky-task-execution.test.ts",
    "test:jinky-resource-scheduler": "tsx --test tests/jinky-resource-scheduler.test.ts",
    "test:jinky-task-approval": "tsx --test tests/jinky-task-approval.test.ts",
    "test:jinky-image-studio-task-adapter": "tsx --test tests/jinky-image-studio-task-adapter.test.ts",
    "test:jinky-task-services": "tsx --test tests/jinky-task-services.test.ts",
    "test:creative-asset-buffer": "tsx --test tests/creative-asset-buffer.test.ts"
  },
  "dependencies": {
    "@google/genai": "^3.8.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "playwright-core": "^1.66.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.28.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  },
  "license": "MIT"
}

`````

## `.github/workflows/panelforge-validation.yml`

`````text
name: PanelForge validation

on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  validate:
    concurrency:
      group: panelforge-validation-${{ github.ref }}-${{ matrix.os }}
      cancel-in-progress: true
    name: TypeScript, AudioDeck API and production build (${{ matrix.os }})
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
    runs-on: ${{ matrix.os }}
    timeout-minutes: 25
    steps:
      - name: Check out source
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install locked dependencies
        run: npm ci
      - name: Install FFmpeg (Ubuntu)
        if: runner.os == 'Linux'
        run: sudo apt-get update && sudo apt-get install -y ffmpeg
      - name: Install FFmpeg (Windows)
        if: runner.os == 'Windows'
        shell: pwsh
        run: |
          choco install ffmpeg --no-progress -y
          $ffmpeg = Get-ChildItem "$env:ProgramData\chocolatey\lib\ffmpeg" -Filter ffmpeg.exe -Recurse | Select-Object -First 1
          if (-not $ffmpeg) { throw "FFmpeg executable was not found after installation." }
          $ffmpeg.DirectoryName | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8
      - name: TypeScript validation
        run: npm run lint
      - name: AudioDeck API and bundle tests
        run: npm run test:audiodeck
      - name: Jinky project, history and checkpoint tests
        run: npm run test:jinky-projects
      - name: Jinky website reference routing tests
        run: npm run test:jinky-website-reference
      - name: Jinky GitHub repository research tests
        run: npm run test:jinky-github-research
      - name: Jinky website builder tests
        run: npm run test:jinky-website-builder
      - name: Jinky website asset planning tests
        run: npm run test:jinky-website-assets
      - name: Test creative capability routing
        run: npm run test:jinky-creative-capabilities
      - name: Test workspace paths
        run: npm run test:jinky-workspace-tools
      - name: Test platformer starter
        run: npm run test:jinky-game-starter
      - name: Test project tool allowlist
        run: npm run test:jinky-tool-runner
      - name: Test project tool API integration
        run: npm run test:jinky-project-tool-services
      - name: Test patch approval tickets
        run: npm run test:jinky-patch-approval
      - name: Test structured project tool planning
        run: npm run test:jinky-tool-planner
      - name: Test approval-gated task execution
        run: npm run test:jinky-task-execution
      - name: Test measured task resource preflight
        run: npm run test:jinky-resource-scheduler
      - name: Test server-side task approval tickets
        run: npm run test:jinky-task-approval
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Test approval-gated Image Studio task adapter
        run: npm run test:jinky-image-studio-task-adapter
      - name: Test local Jinky task approval API
        run: npm run test:jinky-task-services
      - name: Test generated Creative Asset registration
        run: npm run test:creative-asset-buffer
      - name: Production build
        run: npm run build

`````

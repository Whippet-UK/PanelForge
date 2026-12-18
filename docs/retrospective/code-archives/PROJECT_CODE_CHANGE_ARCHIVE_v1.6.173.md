# PanelForge v1.6.173 — Exact source archive

Commit snapshots on branch `phase-23/approval-gated-task-execution`. The following are complete file contents at this milestone.

## `server/services/jinky-task-execution.ts`

```ts
import { validateJinkyTaskPlan, type JinkyTaskPlanNode, type JinkyTaskPlanPreview } from './jinky-task-orchestrator.ts';
import { getRegisteredCreativeCapability, inspectCapabilityHealth } from './jinky-capability-registry.ts';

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
}

export class JinkyTaskExecutionError extends Error {
  constructor(
    public readonly code: 'invalid-plan' | 'approval-required' | 'approval-mismatch' | 'executor-unavailable' | 'capability-unavailable' | 'cancelled' | 'node-failed',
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
  };
}

```

## `tests/jinky-task-execution.test.ts`

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerCreativeCapability } from './jinky-capability-registry.ts';
import { validateJinkyTaskPlan } from './jinky-task-orchestrator.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError, registerJinkyTaskExecutor } from './jinky-task-execution.ts';

function capability(id = 'execution-test', healthCheck?: () => Promise<'available' | 'unavailable'>) {
  return registerCreativeCapability({
    id, purpose: 'Execution test capability', operations: ['run'], outputs: ['result'], accepts: ['text'],
    dependencies: [], execution: 'in-process', resource: 'low',
    resourceDemand: { canRunSequentially: true }, availability: 'implemented',
    permission: 'project-write', notes: 'Test-only capability.', healthCheck,
  });
}

function preview(nodes: Array<Record<string, unknown>>) {
  const result = validateJinkyTaskPlan({ schemaVersion: 1, summary: 'Run an approved test graph.', nodes });
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error(result.errors.join(' '));
  return result;
}

const node = (id: string, dependsOn: string[] = []) => ({
  id, capabilityId: 'execution-test', operation: 'run', purpose: `Execute ${id}.`, dependsOn,
});

test('requires explicit approval for every write node before invoking an executor', async () => {
  const unregisterCapability = capability();
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; return 'ok'; });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: [] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'approval-required',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('executes dependency order sequentially and passes exact dependency results', async () => {
  const unregisterCapability = capability();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async (task, context) => {
    seen.push(task.id);
    if (task.id === 'second') assert.equal(context.dependencyResults.get('first'), 'output:first');
    context.onProgress(`Working on ${task.id}`);
    return `output:${task.id}`;
  });
  try {
    const result = await executeJinkyTaskPlan(preview([node('second', ['first']), node('first')]), {
      approvedNodeIds: ['first', 'second'],
    });
    assert.deepEqual(seen, ['first', 'second']);
    assert.deepEqual(result.completedNodeIds, ['first', 'second']);
    assert.equal(result.outputs.second, 'output:second');
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('stops after a node failure and never starts its dependants', async () => {
  const unregisterCapability = capability();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async task => {
    seen.push(task.id);
    if (task.id === 'first') throw new Error('simulated adapter failure');
    return 'unexpected';
  });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first'), node('second', ['first'])]), {
        approvedNodeIds: ['first', 'second'],
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'node-failed' && error.nodeId === 'first',
    );
    assert.deepEqual(seen, ['first']);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('performs live capability health preflight before any dispatch', async () => {
  const unregisterCapability = capability('execution-test', async () => 'unavailable');
  let calls = 0;
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => { calls += 1; });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'capability-unavailable',
    );
    assert.equal(calls, 0);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('rejects an altered preview order rather than trusting caller-supplied metadata', async () => {
  const unregisterCapability = capability();
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async () => 'ok');
  try {
    const valid = preview([node('first')]);
    await assert.rejects(
      executeJinkyTaskPlan({ ...valid, executionOrder: ['forged'] }, { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'invalid-plan',
    );
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('cancellation prevents later nodes from starting', async () => {
  const unregisterCapability = capability();
  const controller = new AbortController();
  const seen: string[] = [];
  const unregisterExecutor = registerJinkyTaskExecutor('execution-test', 'run', async task => {
    seen.push(task.id);
    controller.abort();
    return 'finished';
  });
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first'), node('second')]), {
        approvedNodeIds: ['first', 'second'], signal: controller.signal,
      }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'cancelled',
    );
    assert.deepEqual(seen, ['first']);
  } finally { unregisterExecutor(); unregisterCapability(); }
});

test('refuses to start a plan when a direct capability executor is missing', async () => {
  const unregisterCapability = capability();
  try {
    await assert.rejects(
      executeJinkyTaskPlan(preview([node('first')]), { approvedNodeIds: ['first'] }),
      (error: unknown) => error instanceof JinkyTaskExecutionError && error.code === 'executor-unavailable',
    );
  } finally { unregisterCapability(); }
});

```

## `package.json`

```json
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
    "test:jinky-task-execution": "tsx --test tests/jinky-task-execution.test.ts"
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

```

## `.github/workflows/panelforge-validation.yml`

```yaml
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
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Production build
        run: npm run build

```


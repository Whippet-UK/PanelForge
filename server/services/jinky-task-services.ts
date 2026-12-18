import type { Express, Request, Response } from 'express';
import { parseJinkyTaskPlan, validateJinkyTaskPlan, type JinkyTaskPlan } from './jinky-task-orchestrator.ts';
import { getJinkyProjectRecord } from './jinky-project-services.ts';
import { listRegisteredCreativeCapabilities } from './jinky-capability-registry.ts';
import { executeJinkyTaskPlan, JinkyTaskExecutionError, listRegisteredJinkyTaskExecutors, validateRegisteredJinkyTaskPlanInputs, verifyJinkyTaskInputAssets } from './jinky-task-execution.ts';
import { resolveCreativeAssetFile } from './creative-asset-services.ts';
import { consumeJinkyTaskApproval, prepareJinkyTaskApproval } from './jinky-task-approval-services.ts';
import { appendJinkyTaskJobProgress, createJinkyTaskJob, finishJinkyTaskJob, getJinkyTaskJob, listJinkyTaskJobs } from './jinky-task-job-store.ts';


const TASK_PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TASK_AUDIO_MIME_TYPES = new Set(['audio/wav','audio/x-wav','audio/mpeg','audio/ogg','audio/flac','audio/mp4','audio/aac','audio/webm']);

async function bindTaskRuntimeContext(value: unknown, projectId: unknown, display: unknown): Promise<unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
  const plan = value as Partial<JinkyTaskPlan>;
  if (!Array.isArray(plan.nodes)) return value;
  const hasBlender = plan.nodes.some(node => node && node.capabilityId === 'blender');
  if (hasBlender) {
    if (typeof projectId !== 'string' || !TASK_PROJECT_ID_PATTERN.test(projectId)) throw new Error('Blender tasks require the active project context.');
    const project = await getJinkyProjectRecord(projectId);
    if (project.status !== 'active') throw new Error('Blender tasks can write only to an active project.');
  }
  const hasSensorSnapshot = plan.nodes.some(node => node && node.capabilityId === 'sensor-panel' && node.operation === 'snapshot');
  const nodes = plan.nodes.map(node => {
    if (!node) return node;
    if (node.capabilityId !== 'blender' && !(node.capabilityId === 'sensor-panel' && node.operation === 'snapshot')) return node;
    if (!node.inputs || typeof node.inputs !== 'object' || Array.isArray(node.inputs)) throw new Error('Runtime-bound task inputs must be a JSON object.');
    const inputs: Record<string, unknown> = { ...node.inputs };
    if (node.capabilityId === 'blender') inputs.projectId = projectId;
    if (node.capabilityId === 'sensor-panel' && node.operation === 'snapshot') {
      delete inputs.display;
      if (hasSensorSnapshot && display !== undefined && display !== null) inputs.display = display;
    }
    return { ...node, inputs };
  });
  return { ...plan, nodes };
}


async function listAvailableProjectTaskAssets(projectId: unknown): Promise<Array<Record<string, unknown>>> {
  if (projectId === undefined || projectId === null || projectId === '') return [];
  if (typeof projectId !== 'string' || !TASK_PROJECT_ID_PATTERN.test(projectId)) throw new Error('Invalid active project identifier.');
  const project = await getJinkyProjectRecord(projectId);
  const references = project.assets.slice(-50);
  const resolved = await Promise.all(references.map(async reference => {
    try {
      const { record } = await resolveCreativeAssetFile(reference.assetId, reference.version);
      return {
        assetId: record.assetId, version: record.version, name: record.name,
        mediaFamily: record.mediaFamily, mimeType: record.mimeType, sizeBytes: record.sizeBytes,
        audioMixSupported: ['audio','music'].includes(record.mediaFamily) && TASK_AUDIO_MIME_TYPES.has(record.mimeType.toLowerCase()) && record.sizeBytes <= 50 * 1024 * 1024,
        licensing: record.licensing?.status || 'unverified',
      };
    } catch { return null; }
  }));
  return resolved.filter((item): item is Record<string, unknown> => Boolean(item));
}

export interface JinkyTaskServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  appendDebugLog?: (subsystem: 'Jinky / Project tools', severity: 'info' | 'error', message: string, detail?: string) => unknown;
  generatePlan?: (request: string, capabilities: Array<Record<string, unknown>>, signal: AbortSignal, availableAssets?: Array<Record<string, unknown>>) => Promise<string>;
}

/** Local-only task preview and explicit one-use execution approval gateway. */
export function registerJinkyTaskServices(app: Express, deps: JinkyTaskServicesDeps): void {

  app.post('/api/jinky/tasks/plan', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task planning is available only on this PC.' });
    const request = typeof req.body?.request === 'string' ? req.body.request.trim() : '';
    if (!request || request.length > 6000) return res.status(400).json({ error: 'Enter a task brief of 1–6000 characters.' });
    if (!deps.generatePlan) return res.status(503).json({ error: 'The local task planner is not configured.' });
    const executable = new Set(listRegisteredJinkyTaskExecutors().map(item => item.capabilityId + ':' + item.operation));
    const capabilities = listRegisteredCreativeCapabilities()
      .filter(item => item.availability !== 'deferred')
      .flatMap(item => item.operations
        .filter(operation => executable.has(item.id + ':' + operation))
        .map(operation => ({
          id: item.id, operation, purpose: item.purpose, availability: item.availability,
          accepts: [...item.accepts], outputs: [...item.outputs], permission: item.permission,
          execution: item.execution, resource: item.resource, resourceDemand: { ...item.resourceDemand },
          dependencies: [...item.dependencies], operationGuidance: item.operationGuidance?.[operation] ?? 'No task input guidance is registered; do not invent inputs.',
        })));
    if (!capabilities.length) return res.status(503).json({ error: 'No executable task adapters are currently registered.' });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      let availableAssets: Array<Record<string, unknown>>;
      try { availableAssets = await listAvailableProjectTaskAssets(req.body?.projectId); }
      catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Project asset context is invalid.' }); }
      const raw = await deps.generatePlan(request, capabilities, controller.signal, availableAssets);
      if (controller.signal.aborted) return;
      const parsed = parseJinkyTaskPlan(raw);
      let contextual: unknown;
      try { contextual = await bindTaskRuntimeContext(parsed, req.body?.projectId, req.body?.display); }
      catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Task project context is invalid.' }); }
      const preview = validateJinkyTaskPlan(contextual);
      if (!preview.ok) return res.status(422).json({ ok: false, errors: preview.errors, message: 'The local planner returned a task graph that did not match the registered capability contracts.' });
      try { validateRegisteredJinkyTaskPlanInputs(preview.plan); await verifyJinkyTaskInputAssets(preview.plan); }
      catch (error) { return res.status(422).json({ ok: false, errors: [error instanceof Error ? error.message : 'Task input validation failed.'] }); }
      const unavailableNodes = preview.plan.nodes.filter(node => !executable.has(node.capabilityId + ':' + node.operation));
      if (unavailableNodes.length) return res.status(422).json({ ok: false, errors: unavailableNodes.map(node => 'No executor is registered for ' + node.capabilityId + ':' + node.operation + '.') });
      return res.json({ ok: true, preview });
    } catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        if (!res.writableEnded) return res.status(504).json({ error: 'Task planning timed out or was cancelled.' });
        return;
      }
      return res.status(502).json({ error: error instanceof Error ? error.message.slice(0, 400) : 'Local task planning failed.' });
    } finally {
      clearTimeout(timer);
      res.off('close', abortIfClosed);
    }
  });

  app.get('/api/jinky/tasks/jobs', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const limit = Number(req.query.limit);
    return res.json({ jobs: await listJinkyTaskJobs(Number.isFinite(limit) && limit > 0 ? limit : 30) });
  });

  app.get('/api/jinky/tasks/jobs/:jobId', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task history is available only on this PC.' });
    const job = await getJinkyTaskJob(req.params.jobId);
    if (!job) return res.status(404).json({ error: 'Task history record was not found.' });
    return res.json({ job });
  });

  app.post('/api/jinky/tasks/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task planning is available only on this PC.' });
    let contextual: unknown;
    try { contextual = await bindTaskRuntimeContext(req.body?.plan, req.body?.projectId, req.body?.display); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Task project context is invalid.' }); }
    const preview = validateJinkyTaskPlan(contextual);
    if (!preview.ok) return res.status(400).json({ ok: false, errors: preview.errors });
    try { validateRegisteredJinkyTaskPlanInputs(preview.plan); await verifyJinkyTaskInputAssets(preview.plan); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Task input validation failed.' }); }
    try {
      const ticket = prepareJinkyTaskApproval(preview);
      return res.status(201).json({ ...ticket, preview });
    } catch (error) {
      return res.status(429).json({ error: error instanceof Error ? error.message : 'Unable to prepare task approval.' });
    }
  });

  const approve = async (req: Request, res: Response, stream: boolean) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Jinky task execution is available only on this PC.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A task approval identifier and explicit approval decision are required.' });
    }
    const approval = consumeJinkyTaskApproval(req.body.approvalId, req.body.approved);
    if (approval.status === 'invalid') return res.status(404).json({ error: 'Task approval is missing, expired or already used.' });
    if (approval.status === 'rejected') return res.json({ ok: false, approved: false, message: 'Task execution was declined; no nodes were started.' });

    let job;
    try {
      job = await createJinkyTaskJob({
        summary: approval.preview.plan.summary,
        capabilityIds: approval.preview.plan.nodes.map(node => node.capabilityId),
        nodeIds: approval.preview.executionOrder,
      });
    } catch (error) {
      deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to create the local task history record.', error instanceof Error ? error.message : 'task-history-error');
      return res.status(503).json({ error: 'Task history storage is unavailable; no task nodes were started.', code: 'task-history-unavailable' });
    }

    if (stream) {
      res.status(200);
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders();
    }

    const sendEvent = (event: string, data: unknown) => {
      if (!stream || res.writableEnded || res.destroyed) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };
    sendEvent('job', { jobId: job.id, status: job.status, createdAt: job.createdAt });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const result = await executeJinkyTaskPlan(approval.preview, {
        approvedNodeIds: approval.preview.approvalsRequired.map(item => item.nodeId),
        signal: controller.signal,
        onProgress: progress => {
          void appendJinkyTaskJobProgress(job.id, progress).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist task progress.', error instanceof Error ? error.message : 'task-history-write-error'));
          deps.appendDebugLog?.(
            'Jinky / Project tools',
            progress.stage === 'failed' ? 'error' : 'info',
            progress.message,
            JSON.stringify({ stage: progress.stage, nodeId: progress.nodeId, completedNodeIds: progress.completedNodeIds, totalNodes: progress.totalNodes }),
          );
          sendEvent('progress', progress);
        },
      });
      await finishJinkyTaskJob(job.id, 'completed', { completedNodeIds: result.completedNodeIds, message: 'Task execution completed.' }).catch(error => deps.appendDebugLog?.('Jinky / Project tools', 'error', 'Unable to persist the completed task state.', error instanceof Error ? error.message : 'task-history-write-error'));
      const payload = { ok: true, approved: true, jobId: job.id, result };
      if (stream) {
        sendEvent('complete', payload);
        res.end();
        return;
      }
      return res.json(payload);
    } catch (error) {
      const taskError = error instanceof JinkyTaskExecutionError ? error : null;
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) {
        await finishJinkyTaskJob(job.id, 'cancelled', { errorCode: 'cancelled', message: 'Task cancelled after the client disconnected.' }).catch(() => undefined);
        return;
      }
      await finishJinkyTaskJob(job.id, taskError?.code === 'cancelled' ? 'cancelled' : 'failed', {
        errorCode: taskError?.code || 'execution-failed',
        message: taskError?.message || 'Jinky task execution failed.',
      }).catch(() => undefined);
      const status = taskError?.code === 'executor-unavailable' || taskError?.code === 'capability-unavailable' || taskError?.code === 'resource-unavailable' ? 503
        : taskError?.code === 'cancelled' ? 409
          : taskError?.code === 'node-failed' ? 502 : 400;
      const message = taskError?.message || 'Jinky task execution failed.';
      deps.appendDebugLog?.('Jinky / Project tools', 'error', message, taskError?.code || 'unexpected-error');
      if (stream) {
        sendEvent('error', { ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
        res.end();
        return;
      }
      return res.status(status).json({ ok: false, approved: true, jobId: job.id, error: message, code: taskError?.code || 'execution-failed' });
    } finally {
      res.off('close', abortIfClosed);
    }
  };

  app.post('/api/jinky/tasks/approve', (req, res) => { void approve(req, res, false); });
  app.post('/api/jinky/tasks/approve/stream', (req, res) => { void approve(req, res, true); });
}

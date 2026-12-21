import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { registerJinkyTaskServices } from '../server/services/jinky-task-services.ts';
import { registerCreativeCapability } from '../server/services/jinky-capability-registry.ts';
import { registerJinkyTaskExecutor } from '../server/services/jinky-task-execution.ts';

test('local task API requires a one-use ticket and fails closed when the plan capability is unregistered', async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const address = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    (req as any).isLoopback = address === '127.0.0.1' || address === '::1';
    next();
  });
  registerJinkyTaskServices(app, { isLocalRequest: req => Boolean((req as any).isLoopback) });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port.');
  const base = `http://127.0.0.1:${address.port}`;
  try {
    const prepared = await fetch(`${base}/api/jinky/tasks/prepare`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: {
        schemaVersion: 1, summary: 'Generate a reviewed still.',
        nodes: [{ id: 'image-generation', capabilityId: 'image-studio', operation: 'generate', purpose: 'Generate one PNG.', outputFormats: ['png'], inputs: { prompt: 'A lighthouse' } }],
      } }),
    });
    assert.equal(prepared.status, 201);
    const ticket = await prepared.json() as any;
    assert.equal(ticket.preview.plan.nodes[0].inputs.prompt, 'A lighthouse');

    const execution = await fetch(`${base}/api/jinky/tasks/approve`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: ticket.approvalId, approved: true, approvedNodeIds: [] }),
    });
    assert.equal(execution.status, 503);
    const executionPayload = await execution.json() as any;
    assert.equal(executionPayload.code, 'capability-unavailable');

    const replay = await fetch(`${base}/api/jinky/tasks/approve`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: ticket.approvalId, approved: true }),
    });
    assert.equal(replay.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});


test('approval stream emits real preflight, node progress and completed task output', async () => {
  const unregisterCapability = registerCreativeCapability({
    id: 'stream-test', purpose: 'SSE integration test', operations: ['run'], outputs: ['result'],
    accepts: ['text'], dependencies: [], execution: 'in-process', resource: 'low',
    resourceDemand: { canRunSequentially: true }, availability: 'implemented',
    permission: 'project-write', notes: 'Test-only capability.',
  });
  const unregisterExecutor = registerJinkyTaskExecutor('stream-test', 'run', async (_node, context) => {
    context.onProgress('Test executor reached its work stage.');
    return { message: 'streamed-result' };
  });
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const address = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    (req as any).isLoopback = address === '127.0.0.1' || address === '::1';
    next();
  });
  registerJinkyTaskServices(app, { isLocalRequest: req => Boolean((req as any).isLoopback) });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port.');
  const base = `http://127.0.0.1:${address.port}`;
  try {
    const prepared = await fetch(`${base}/api/jinky/tasks/prepare`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: {
        schemaVersion: 1, summary: 'Stream one approved test node.',
        nodes: [{ id: 'stream-node', capabilityId: 'stream-test', operation: 'run', purpose: 'Emit test progress.', outputFormats: ['result'] }],
      } }),
    });
    assert.equal(prepared.status, 201);
    const ticket = await prepared.json() as any;

    const response = await fetch(`${base}/api/jinky/tasks/approve/stream`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: ticket.approvalId, approved: true }),
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/event-stream/);
    const events = await response.text();
    assert.match(events, /event: progress/);
    assert.match(events, /Checking capability availability/);
    assert.match(events, /Test executor reached its work stage/);
    assert.match(events, /event: complete/);
    assert.match(events, /streamed-result/);
    const completeBlock = events.split(/\r?\n\r?\n/).find(block => block.startsWith('event: complete'));
    const completeData = completeBlock?.split(/\r?\n/).find(line => line.startsWith('data:'))?.slice(5).trim();
    assert.ok(completeData);
    const completedPayload = JSON.parse(completeData);
    assert.equal(typeof completedPayload.jobId, 'string');

    const historyResponse = await fetch(`${base}/api/jinky/tasks/jobs/${completedPayload.jobId}`);
    assert.equal(historyResponse.status, 200);
    const historyPayload = await historyResponse.json() as any;
    assert.equal(historyPayload.job.status, 'completed');
    assert.ok(historyPayload.job.events.some((event: any) => event.stage === 'preflight'));
    assert.ok(historyPayload.job.events.some((event: any) => event.stage === 'running'));
    assert.doesNotMatch(JSON.stringify(historyPayload.job), /data:image|base64/i);

    const resumeResponse = await fetch(`${base}/api/jinky/tasks/jobs/${completedPayload.jobId}/resume-plan`);
    assert.equal(resumeResponse.status, 200);
    assert.match(resumeResponse.headers.get('cache-control') || '', /no-store/);
    const resumePayload = await resumeResponse.json() as any;
    assert.equal(resumePayload.resumePlan.jobId, completedPayload.jobId);
    assert.equal(resumePayload.resumePlan.jobStatus, 'completed');
    assert.equal(resumePayload.resumePlan.resumable, false);
    assert.equal(resumePayload.resumePlan.autoExecutes, false);
    assert.equal(resumePayload.resumePlan.requiresFreshApproval, true);
    assert.equal(resumePayload.resumePlan.outputsRetained, true);
    assert.deepEqual(resumePayload.resumePlan.skippableVerifiedNodeIds, ['stream-node']);
    assert.deepEqual(resumePayload.resumePlan.nodes.map((node: any) => node.state), ['completed']);

    const compareSelf = await fetch(`${base}/api/jinky/tasks/jobs/${completedPayload.jobId}/compare/${completedPayload.jobId}`);
    assert.equal(compareSelf.status, 200);
    assert.match(compareSelf.headers.get('cache-control') || '', /no-store/);
    const comparePayload = await compareSelf.json() as any;
    assert.equal(comparePayload.comparison.statusChange, 'completed -> completed');
    assert.equal(comparePayload.comparison.sameNodeOrder, true);
    assert.equal(comparePayload.comparison.nodes[0].changed, false);

    const compareMissing = await fetch(`${base}/api/jinky/tasks/jobs/${completedPayload.jobId}/compare/not-a-real-job`);
    assert.equal(compareMissing.status, 404);

    const missingResume = await fetch(`${base}/api/jinky/tasks/jobs/not-a-real-job/resume-plan`);
    assert.equal(missingResume.status, 404);

    const historyList = await fetch(`${base}/api/jinky/tasks/jobs?limit=5`);
    assert.equal(historyList.status, 200);
    const listedJobs = (await historyList.json() as any).jobs;
    assert.ok(listedJobs.some((item: any) => item.id === completedPayload.jobId));
  } finally {
    unregisterExecutor();
    unregisterCapability();
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});


test('connected-route catalogue reports exact registered executors instead of capability suggestions', async () => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    const address = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    (req as any).isLoopback = address === '127.0.0.1' || address === '::1';
    next();
  });
  registerJinkyTaskServices(app, { isLocalRequest: req => Boolean((req as any).isLoopback) });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port.');
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/jinky/tasks/catalogue`);
    assert.equal(response.status, 200);
    const catalogue = await response.json() as any;
    assert.equal(typeof catalogue.registeredExecutorCount, 'number');
    assert.ok(catalogue.registeredExecutorCount > 0);
    assert.match(response.headers.get('cache-control') || '', /no-store/);
    const capability = (capabilityId: string) => {
      const found = catalogue.capabilities.find((item: any) => item.id === capabilityId);
      assert.ok(found, `missing capability ${capabilityId}`);
      assert.ok(['available', 'unavailable', 'unknown'].includes(found.health), `invalid health state for ${capabilityId}`);
      return found;
    };
    const operation = (capabilityId: string, operationId: string) => {
      const found = capability(capabilityId).operations.find((item: any) => item.id === operationId);
      assert.ok(found, `missing operation ${capabilityId}:${operationId}`);
      return found.executorRegistered;
    };
    assert.equal(operation('image-studio', 'generate'), true);
    assert.equal(operation('image-studio', 'inpaint'), true);
    assert.equal(operation('music-studio', 'generate-local'), true);
    assert.equal(operation('gif-story', 'animation'), false);
    assert.equal(operation('website-builder', 'web-app'), false);
    assert.equal(operation('game-builder', 'game'), false);
    assert.ok(['available', 'unavailable'].includes(capability('image-studio').health), 'Image Studio has an authoritative live health probe');
    assert.equal(capability('website-builder').health, 'unknown', 'Website Builder has no health probe and must not be assumed healthy');
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

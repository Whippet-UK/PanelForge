import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { registerJinkyTaskServices } from '../server/services/jinky-task-services.ts';

test('local task API requires a one-use ticket and fails closed without a registered executor', async () => {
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
    assert.equal(executionPayload.code, 'executor-unavailable');

    const replay = await fetch(`${base}/api/jinky/tasks/approve`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: ticket.approvalId, approved: true }),
    });
    assert.equal(replay.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});

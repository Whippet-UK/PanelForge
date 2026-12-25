import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import {
  getC2cPipelineStatus,
  runC2cStage1Pipeline,
  sanitizeC2cPipelineMode,
} from '../server/services/jinky-c2c-pipeline.ts';

test('sanitizeC2cPipelineMode accepts only approved Stage 1 pipeline modes', () => {
  assert.equal(sanitizeC2cPipelineMode('full'), 'full');
  assert.equal(sanitizeC2cPipelineMode('blender_only'), 'blender_only');
  assert.equal(sanitizeC2cPipelineMode('ue59_only'), 'ue59_only');
  assert.equal(sanitizeC2cPipelineMode('fix_ue59_layout'), 'fix_ue59_layout');
  assert.equal(sanitizeC2cPipelineMode('shell'), null);
});

test('runC2cStage1Pipeline executes Blender 1-shot pack and UE 5.9 Python runner over real loopback MCP', async () => {
  // Mock Blender Lab MCP v1.0.3 socket server (\0 delimited, type: execute, strict_json: bool)
  const blenderServer = net.createServer((socket) => {
    let buf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const nullIdx = buf.indexOf(0);
      if (nullIdx === -1) return;
      const req = JSON.parse(buf.subarray(0, nullIdx).toString('utf8')) as { type?: string; code?: string; strict_json?: unknown };
      if (req.type !== 'execute' || typeof req.strict_json !== 'boolean') {
        socket.write(`${JSON.stringify({ status: 'error', message: 'Invalid frame' })}\0`);
        return;
      }
      if ((req.code ?? '').includes('blender_version')) {
        socket.write(`${JSON.stringify({ status: 'ok', result: { blender_version: '5.3.1', object_count: 6 } })}\0`);
        return;
      }
      socket.write(`${JSON.stringify({ status: 'ok', result: { total_props: 6, completed: [{ prop: '01_friends_couch' }] } })}\0`);
    });
  });
  await new Promise<void>((resolve) => blenderServer.listen(0, '127.0.0.1', () => resolve()));
  const bAddr = blenderServer.address();
  const blenderPort = typeof bAddr === 'object' && bAddr ? bAddr.port : 0;

  let capturedPythonCall = '';
  const unrealServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const rpc = JSON.parse(body) as { id?: number; method?: string; params?: { name?: string; arguments?: Record<string, unknown> } };
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Mcp-Session-Id', 'test-session');
      res.setHeader('MCP-Protocol-Version', '2024-11-05');
      if (rpc.method === 'notifications/initialized') {
        res.statusCode = 202;
        res.end();
        return;
      }
      if (rpc.method === 'initialize') {
        res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { protocolVersion: '2024-11-05' } }));
        return;
      }
      if (rpc.method === 'tools/list') {
        res.end(JSON.stringify({
          jsonrpc: '2.0',
          id: rpc.id,
          result: { tools: [{ name: 'list_toolsets' }, { name: 'describe_toolsets' }, { name: 'call_tool' }] },
        }));
        return;
      }
      if (rpc.method === 'tools/call') {
        const name = rpc.params?.name;
        if (name === 'list_toolsets') {
          res.end(JSON.stringify({
            jsonrpc: '2.0',
            id: rpc.id,
            result: { content: [{ type: 'text', text: JSON.stringify({ toolsets: ['PythonEditor.PythonScriptLibrary'] }) }] },
          }));
          return;
        }
        if (name === 'describe_toolsets') {
          res.end(JSON.stringify({
            jsonrpc: '2.0',
            id: rpc.id,
            result: {
              content: [{
                type: 'text',
                text: JSON.stringify({
                  tools: [{ name: 'ExecutePythonCommand', inputSchema: { properties: { python_command: { type: 'string' } } } }],
                }),
              }],
            },
          }));
          return;
        }
        if (name === 'ExecutePythonCommand') {
          capturedPythonCall = String(rpc.params?.arguments?.python_command ?? '');
          res.end(JSON.stringify({
            jsonrpc: '2.0',
            id: rpc.id,
            result: { content: [{ type: 'text', text: 'DONE! Saved /Game/Maps/L_Stage1_Couch' }] },
          }));
          return;
        }
      }
      res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: {} }));
    });
  });
  await new Promise<void>((resolve) => unrealServer.listen(0, '127.0.0.1', () => resolve()));
  const uAddr = unrealServer.address();
  const unrealPort = typeof uAddr === 'object' && uAddr ? uAddr.port : 0;
  const unrealEndpoint = `http://127.0.0.1:${unrealPort}/mcp`;

  try {
    const status = await getC2cPipelineStatus({
      repoRoot: process.cwd(),
      blenderHost: '127.0.0.1',
      blenderPort,
      unrealEndpoint,
    });
    assert.equal(status.blender.reachable, true);
    assert.equal(status.unreal.reachable, true);
    assert.equal(status.scripts.blenderBundleExists, true);
    assert.equal(status.scripts.unrealStage1Exists, true);

    const run = await runC2cStage1Pipeline('full', {
      repoRoot: process.cwd(),
      blenderHost: '127.0.0.1',
      blenderPort,
      unrealEndpoint,
    });
    assert.equal(run.ok, true);
    assert.equal(run.manualFallbackPath, null);
    assert.equal(run.steps[0]?.status, 'ok');
    assert.ok(run.steps[0]?.summary.includes('6 Stage 1 props'));
    assert.equal(run.steps[1]?.status, 'ok');
    assert.ok(capturedPythonCall.includes('build_c2c_ue59_stage1.py'));
  } finally {
    await new Promise<void>((resolve) => blenderServer.close(() => resolve()));
    await new Promise<void>((resolve) => unrealServer.close(() => resolve()));
  }
});

test('runC2cStage1Pipeline returns honest manualFallbackPath when UE 5.9 MCP exposes no Python toolset', async () => {
  const unrealServer = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const rpc = JSON.parse(body) as { id?: number; method?: string; params?: { name?: string } };
      res.setHeader('Content-Type', 'application/json');
      if (rpc.method === 'notifications/initialized') {
        res.statusCode = 202;
        res.end();
        return;
      }
      if (rpc.method === 'initialize') {
        res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: { protocolVersion: '2024-11-05' } }));
        return;
      }
      if (rpc.method === 'tools/call' && rpc.params?.name === 'list_toolsets') {
        res.end(JSON.stringify({
          jsonrpc: '2.0',
          id: rpc.id,
          result: { content: [{ type: 'text', text: JSON.stringify({ toolsets: ['UnrealEd.EditorActorSubsystem'] }) }] },
        }));
        return;
      }
      res.end(JSON.stringify({ jsonrpc: '2.0', id: rpc.id, result: {} }));
    });
  });
  await new Promise<void>((resolve) => unrealServer.listen(0, '127.0.0.1', () => resolve()));
  const uAddr = unrealServer.address();
  const unrealPort = typeof uAddr === 'object' && uAddr ? uAddr.port : 0;

  try {
    const run = await runC2cStage1Pipeline('fix_ue59_layout', {
      repoRoot: process.cwd(),
      blenderHost: '127.0.0.1',
      blenderPort: 1,
      unrealEndpoint: `http://127.0.0.1:${unrealPort}/mcp`,
    });
    assert.equal(run.ok, false);
    assert.equal(run.steps[0]?.status, 'skipped');
    assert.equal(run.steps[1]?.status, 'error');
    assert.ok(run.manualFallbackPath?.endsWith('scripts/build_c2c_ue59_stage1.py') || run.manualFallbackPath?.endsWith('scripts\\build_c2c_ue59_stage1.py'));
    assert.ok(run.steps[1]?.detail?.includes('UnrealEd.EditorActorSubsystem'));
  } finally {
    await new Promise<void>((resolve) => unrealServer.close(() => resolve()));
  }
});

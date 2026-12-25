import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  handleBlenderMcpRpcRequest,
  loadBlenderScriptFromFile,
  resolveAllowedBlenderScriptPath,
  sendBlenderLabExecute,
  validateBlenderSocketConfig,
} from '../server/services/jinky-blender-mcp.ts';

test('validateBlenderSocketConfig allows only loopback hosts and valid ports', () => {
  assert.deepEqual(validateBlenderSocketConfig('127.0.0.1', 9876), { host: '127.0.0.1', port: 9876 });
  assert.deepEqual(validateBlenderSocketConfig('localhost', '9876'), { host: 'localhost', port: 9876 });
  assert.equal(validateBlenderSocketConfig('192.168.1.50', 9876), null);
  assert.equal(validateBlenderSocketConfig('example.com', 9876), null);
  assert.equal(validateBlenderSocketConfig('127.0.0.1', 70000), null);
});

test('Blender Lab MCP v1.0.3 bridge enforces null-byte framing, type=execute, and boolean strict_json', async () => {
  const server = net.createServer((socket) => {
    let buf = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const nullIdx = buf.indexOf(0);
      if (nullIdx === -1) return; // Matches Blender Lab MCP v1.0.3 wait loop!
      const raw = buf.subarray(0, nullIdx).toString('utf8');
      const req = JSON.parse(raw) as { type?: string; code?: string; strict_json?: unknown };
      if (req.type !== 'execute' || typeof req.strict_json !== 'boolean') {
        socket.write(`${JSON.stringify({ status: 'error', message: 'Invalid request format' })}\0`);
        return;
      }
      if ((req.code ?? '').includes('blender_version') && (req.code ?? '').includes('object_count') && !(req.code ?? '').includes('objects =')) {
        socket.write(`${JSON.stringify({ status: 'ok', result: { blender_version: '5.3.0', scene: 'Scene', object_count: 3 } })}\0`);
        return;
      }
      if ((req.code ?? '').includes('bpy.data.objects.get("Couch")')) {
        socket.write(`${JSON.stringify({ status: 'ok', result: { found: true, name: 'Couch', type: 'MESH' } })}\0`);
        return;
      }
      socket.write(`${JSON.stringify({ status: 'ok', result: { executed: true, codeLen: (req.code ?? '').length } })}\0`);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  try {
    const direct = await sendBlenderLabExecute('127.0.0.1', port, 'result = 1', false);
    assert.deepEqual(direct, { executed: true, codeLen: 10 });

    const ping = await handleBlenderMcpRpcRequest(
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'ping_blender', arguments: {} } },
      { host: '127.0.0.1', port },
    );
    const pingText = ((ping.payload?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text) ?? '';
    assert.ok(pingText.includes('"reachable": true'));
    assert.ok(pingText.includes('"blender_version": "5.3.0"'));

    const callObj = await handleBlenderMcpRpcRequest(
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_object_info', arguments: { name: 'Couch' } } },
      { host: '127.0.0.1', port },
    );
    const objText = ((callObj.payload?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text) ?? '';
    assert.ok(objText.includes('"name": "Couch"'));

    const callExec = await handleBlenderMcpRpcRequest(
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'execute_code', arguments: { code: 'import bpy\nresult = {"ok": True}' } } },
      { host: '127.0.0.1', port },
    );
    const execText = ((callExec.payload?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text) ?? '';
    assert.ok(execText.includes('"executed": true'));

    const callFile = await handleBlenderMcpRpcRequest(
      {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'execute_file', arguments: { path: 'scripts/blender_c2c_stage1/03_cash_pallet.json' } },
      },
      { host: '127.0.0.1', port },
    );
    const fileText = ((callFile.payload?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text) ?? '';
    assert.ok(fileText.includes('scripts/blender_c2c_stage1/03_cash_pallet.json'));
    assert.ok(fileText.includes('"executed": true'));

    const callManifestSubset = await handleBlenderMcpRpcRequest(
      {
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: {
          name: 'execute_file',
          arguments: {
            path: 'scripts/blender_c2c_stage1/manifest.json',
            props: ['03_cash_pallet', '06_floor_lamp'],
          },
        },
      },
      { host: '127.0.0.1', port },
    );
    const manifestText = ((callManifestSubset.payload?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text) ?? '';
    assert.ok(manifestText.includes('"03_cash_pallet"'));
    assert.ok(manifestText.includes('"06_floor_lamp"'));
    assert.ok(!manifestText.includes('"01_friends_couch"'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('execute_file loader enforces scripts/ or storage/ boundary and supports bundles', async () => {
  const bundle = await loadBlenderScriptFromFile('scripts/blender_c2c_stage1/all_stage1_props.json');
  assert.ok(bundle.code.includes('01_friends_couch'));
  assert.ok(bundle.code.includes('06_floor_lamp'));

  await assert.rejects(() => resolveAllowedBlenderScriptPath('../package.json'));
  await assert.rejects(() => resolveAllowedBlenderScriptPath('package.json'));
  await assert.rejects(() => resolveAllowedBlenderScriptPath('scripts/blender_c2c_stage1/README.md'));
  await assert.rejects(() => resolveAllowedBlenderScriptPath('\\\\server\\share\\prop.py'));
});

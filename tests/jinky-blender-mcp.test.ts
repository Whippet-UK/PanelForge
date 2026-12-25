import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {
  handleBlenderMcpRpcRequest,
  sendBlenderSocketCommand,
  validateBlenderSocketConfig,
} from '../server/services/jinky-blender-mcp.ts';

test('validateBlenderSocketConfig allows only loopback hosts and valid ports', () => {
  assert.deepEqual(validateBlenderSocketConfig('127.0.0.1', 9876), { host: '127.0.0.1', port: 9876 });
  assert.deepEqual(validateBlenderSocketConfig('localhost', '9876'), { host: 'localhost', port: 9876 });
  assert.equal(validateBlenderSocketConfig('192.168.1.50', 9876), null);
  assert.equal(validateBlenderSocketConfig('example.com', 9876), null);
  assert.equal(validateBlenderSocketConfig('127.0.0.1', 70000), null);
});

test('Blender MCP bridge round-trips initialize, tools/list, and tools/call over TCP socket', async () => {
  const server = net.createServer((socket) => {
    socket.on('data', (chunk) => {
      const cmd = JSON.parse(chunk.toString('utf8')) as { type?: string; params?: Record<string, unknown> };
      if (cmd.type === 'get_scene_info') {
        socket.write(JSON.stringify({ status: 'success', result: { objects: ['Couch', 'CoffeeTable'] } }));
        return;
      }
      if (cmd.type === 'get_object_info') {
        socket.write(JSON.stringify({ status: 'success', result: { name: cmd.params?.name, type: 'MESH' } }));
        return;
      }
      if (cmd.type === 'execute_code') {
        socket.write(JSON.stringify({ status: 'success', result: { executed: true, length: String(cmd.params?.code ?? '').length } }));
        return;
      }
      socket.write(JSON.stringify({ status: 'error', message: `Unsupported command ${cmd.type}` }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  try {
    const direct = await sendBlenderSocketCommand('127.0.0.1', port, 'get_scene_info', {});
    assert.deepEqual(direct, { objects: ['Couch', 'CoffeeTable'] });

    const init = await handleBlenderMcpRpcRequest({ jsonrpc: '2.0', id: 1, method: 'initialize' }, { host: '127.0.0.1', port });
    assert.equal(init.statusCode, 200);
    assert.ok((init.payload?.result as { protocolVersion?: string })?.protocolVersion);

    const list = await handleBlenderMcpRpcRequest({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { host: '127.0.0.1', port });
    const tools = (list.payload?.result as { tools?: Array<{ name: string }> })?.tools ?? [];
    assert.deepEqual(tools.map((t) => t.name), ['ping_blender', 'get_scene_info', 'get_object_info', 'execute_code']);

    const callObj = await handleBlenderMcpRpcRequest(
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_object_info', arguments: { name: 'Couch' } } },
      { host: '127.0.0.1', port },
    );
    const objText = ((callObj.payload?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text) ?? '';
    assert.ok(objText.includes('"name": "Couch"'));

    const callExec = await handleBlenderMcpRpcRequest(
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'execute_code', arguments: { code: 'import bpy' } } },
      { host: '127.0.0.1', port },
    );
    const execText = ((callExec.payload?.result as { content?: Array<{ text: string }> })?.content?.[0]?.text) ?? '';
    assert.ok(execText.includes('"executed": true'));
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isMcpToolAllowed,
  parseMcpPayloadText,
  sanitizeMcpServerInput,
  sanitizeMcpToolNames,
  validateLocalMcpEndpoint,
} from '../server/services/jinky-mcp-adapter.ts';

test('validateLocalMcpEndpoint permits only loopback http endpoints with explicit port', () => {
  assert.equal(validateLocalMcpEndpoint('http://127.0.0.1:8787/mcp'), 'http://127.0.0.1:8787/mcp');
  assert.equal(validateLocalMcpEndpoint('http://localhost:9001/tools'), 'http://localhost:9001/tools');
  assert.equal(validateLocalMcpEndpoint('https://127.0.0.1:8787/mcp'), null);
  assert.equal(validateLocalMcpEndpoint('http://example.com:8080/mcp'), null);
  assert.equal(validateLocalMcpEndpoint('http://192.168.1.10:8080/mcp'), null);
  assert.equal(validateLocalMcpEndpoint('http://user:pass@127.0.0.1:8787/mcp'), null);
  assert.equal(validateLocalMcpEndpoint('http://127.0.0.1/mcp'), null);
  assert.equal(validateLocalMcpEndpoint('http://127.0.0.1:8787/mcp?token=abc'), null);
});

test('sanitizeMcpToolNames and sanitizeMcpServerInput enforce explicit allowlists', () => {
  const tools = sanitizeMcpToolNames(['fs.read', 'bad name with spaces', 'git:status', 'fs.read', ';rm -rf /']);
  assert.deepEqual(tools, ['fs.read', 'git:status']);

  const server = sanitizeMcpServerInput({
    name: 'Local Docs Server',
    endpoint: 'http://127.0.0.1:8787/mcp',
    enabled: false,
    allowedTools: ['search_docs', 'bad tool'],
  });
  assert.ok(server);
  assert.equal(server.enabled, false);
  assert.deepEqual(server.allowedTools, ['search_docs']);
  assert.equal(isMcpToolAllowed(server, 'search_docs'), false, 'disabled server blocks calls');
  assert.equal(isMcpToolAllowed({ enabled: true, allowedTools: ['search_docs'] }, 'search_docs'), true);
  assert.equal(isMcpToolAllowed({ enabled: true, allowedTools: ['search_docs'] }, 'delete_all'), false);
});

test('parseMcpPayloadText parses both JSON and Streamable HTTP SSE payloads', () => {
  assert.deepEqual(
    parseMcpPayloadText('{"jsonrpc":"2.0","id":1,"result":{"ok":true}}', 'application/json'),
    { jsonrpc: '2.0', id: 1, result: { ok: true } },
  );
  assert.deepEqual(
    parseMcpPayloadText(
      'event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"tools":[{"name":"FabToolset.search"}]}}\n\n',
      'text/event-stream',
    ),
    { jsonrpc: '2.0', id: 2, result: { tools: [{ name: 'FabToolset.search' }] } },
  );
  assert.deepEqual(parseMcpPayloadText('', 'text/event-stream'), {});
});

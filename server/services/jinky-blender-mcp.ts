/**
 * Blender Lab MCP (official Blender 5.x extension, TCP socket port 9876) →
 * Loopback HTTP MCP Bridge for Jinky.
 *
 * Exact wire protocol verified against Blender Lab MCP v1.0.3 (`mcp_to_blender_server.py`):
 * - Transport: local TCP socket (`127.0.0.1:9876` / `localhost:9876`)
 * - Framing: UTF-8 JSON terminated by a null byte (`\0`)
 * - Request: `{ "type": "execute", "code": "<python>", "strict_json": false }`
 * - Response: `{ "status": "ok", "result": ... }` or `{ "status": "error", "message": "..." }`
 *
 * Security & trust boundaries:
 * - Local requests only (`isLocalRequest`).
 * - Loopback TCP hosts ONLY (`127.0.0.1` / `localhost`).
 * - Response size capped at `MCP_MAX_RESPONSE_BYTES` (256 KB).
 * - Registered disabled (`enabled: false`, `allowedTools: []`) until the user opts in.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import type { Express, Request } from 'express';
import { MCP_MAX_RESPONSE_BYTES, MCP_PROTOCOL_VERSION } from './jinky-mcp-adapter.ts';

export const DEFAULT_BLENDER_MCP_HOST = '127.0.0.1';
export const DEFAULT_BLENDER_MCP_PORT = 9876;
export const BLENDER_MCP_SERVER_NAME = 'Blender MCP (port 9876)';
export const BLENDER_SOCKET_TIMEOUT_MS = 5000;

export interface BlenderSocketConfig {
  host: string;
  port: number;
}

export interface BlenderMcpToolDescriptor {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const BLENDER_MCP_TOOLS: readonly BlenderMcpToolDescriptor[] = [
  {
    name: 'ping_blender',
    description: 'Check whether the local Blender Lab MCP socket (port 9876) is reachable and return Blender version and active scene.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_scene_info',
    description: 'Inspect the open Blender scene (objects, transforms, materials, cameras, lights).',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'get_object_info',
    description: 'Inspect detailed transform, type, dimensions, and materials for one named Blender object.',
    inputSchema: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Exact Blender object name' } },
      required: ['name'],
    },
  },
  {
    name: 'execute_code',
    description: 'Execute Python code (bpy) inside the running Blender session. Assign `result = ...` to return structured data.',
    inputSchema: {
      type: 'object',
      properties: { code: { type: 'string', description: 'Blender Python code to execute' } },
      required: ['code'],
    },
  },
];

export interface JinkyBlenderMcpDeps {
  isLocalRequest: (req: Request) => boolean;
  storageDir?: string;
  serverPort?: number;
  blenderHost?: string;
  blenderPort?: number;
}

const PY_PING = `
import bpy
result = {
  "blender_version": bpy.app.version_string,
  "filepath": bpy.data.filepath,
  "scene": bpy.context.scene.name if bpy.context.scene else None,
  "object_count": len(bpy.data.objects),
}
`.trim();

const PY_SCENE_INFO = `
import bpy
scene = bpy.context.scene
objects = []
for obj in list(scene.objects)[:120]:
  objects.append({
    "name": obj.name,
    "type": obj.type,
    "location": [round(float(v), 4) for v in obj.location],
    "visible": not obj.hide_viewport,
  })
result = {
  "blender_version": bpy.app.version_string,
  "scene": scene.name,
  "object_count": len(scene.objects),
  "objects": objects,
  "materials": [m.name for m in list(bpy.data.materials)[:80]],
  "cameras": [o.name for o in scene.objects if o.type == "CAMERA"][:20],
  "lights": [o.name for o in scene.objects if o.type == "LIGHT"][:40],
}
`.trim();

function buildObjectInfoPython(name: string): string {
  const safeNameLiteral = JSON.stringify(name);
  return `
import bpy
obj = bpy.data.objects.get(${safeNameLiteral})
if obj is None:
  result = {"found": False, "name": ${safeNameLiteral}}
else:
  mats = []
  if hasattr(obj, "material_slots"):
    mats = [slot.material.name for slot in obj.material_slots if slot.material]
  result = {
    "found": True,
    "name": obj.name,
    "type": obj.type,
    "location": [round(float(v), 4) for v in obj.location],
    "rotation_euler": [round(float(v), 4) for v in obj.rotation_euler],
    "scale": [round(float(v), 4) for v in obj.scale],
    "dimensions": [round(float(v), 4) for v in obj.dimensions],
    "parent": obj.parent.name if obj.parent else None,
    "materials": mats,
    "visible": not obj.hide_viewport,
  }
`.trim();
}

export function validateBlenderSocketConfig(rawHost: unknown, rawPort: unknown): BlenderSocketConfig | null {
  const host = typeof rawHost === 'string' && rawHost.trim() ? rawHost.trim().toLowerCase() : DEFAULT_BLENDER_MCP_HOST;
  if (host !== '127.0.0.1' && host !== 'localhost') return null;
  const port = rawPort === undefined || rawPort === null || rawPort === ''
    ? DEFAULT_BLENDER_MCP_PORT
    : Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, port };
}

export async function sendBlenderLabExecute(
  host: string,
  port: number,
  code: string,
  strictJson: boolean = false,
  timeoutMs: number = BLENDER_SOCKET_TIMEOUT_MS,
): Promise<unknown> {
  const valid = validateBlenderSocketConfig(host, port);
  if (!valid) {
    throw new Error('Blender MCP socket must use loopback host (127.0.0.1 or localhost) and valid port.');
  }
  // Blender Lab MCP v1.0.3 requires null-byte (\0) framing, type: "execute", and boolean strict_json.
  const payload = `${JSON.stringify({ type: 'execute', code, strict_json: strictJson })}\0`;

  return await new Promise<unknown>((resolve, reject) => {
    let settled = false;
    let totalBytes = 0;
    const chunks: Buffer[] = [];
    const socket = new net.Socket();

    const finish = (err?: Error, value?: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.removeAllListeners();
      socket.destroy();
      if (err) reject(err);
      else resolve(value);
    };

    const timer = setTimeout(() => {
      finish(new Error(`Blender MCP socket timed out waiting for ${valid.host}:${valid.port}.`));
    }, timeoutMs);

    const parseRawText = (raw: string): boolean => {
      const cleaned = raw.replace(/\0+$/g, '').trim();
      if (!cleaned) return false;
      try {
        const parsed = JSON.parse(cleaned) as { status?: string; result?: unknown; message?: string };
        if (parsed.status === 'error') {
          finish(new Error(typeof parsed.message === 'string' ? parsed.message.slice(0, 300) : 'Blender MCP execution error.'));
        } else {
          finish(undefined, parsed.result !== undefined ? parsed.result : parsed);
        }
        return true;
      } catch {
        return false;
      }
    };

    socket.on('error', (err) => {
      finish(new Error(`Could not connect to Blender MCP at ${valid.host}:${valid.port}: ${err.message}`));
    });

    socket.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MCP_MAX_RESPONSE_BYTES) {
        finish(new Error('Blender MCP response exceeded 256 KB safety limit.'));
        return;
      }
      chunks.push(chunk);
      const buf = Buffer.concat(chunks);
      const nullIdx = buf.indexOf(0);
      if (nullIdx !== -1) {
        if (!parseRawText(buf.subarray(0, nullIdx).toString('utf8'))) {
          finish(new Error('Blender MCP returned malformed JSON before null terminator.'));
        }
      } else {
        parseRawText(buf.toString('utf8'));
      }
    });

    socket.on('end', () => {
      if (!settled && !parseRawText(Buffer.concat(chunks).toString('utf8'))) {
        finish(new Error('Blender MCP closed the connection before sending a valid JSON response.'));
      }
    });

    socket.connect(valid.port, valid.host, () => {
      socket.write(payload, 'utf8');
    });
  });
}

export async function probeBlenderSocket(
  host: string = DEFAULT_BLENDER_MCP_HOST,
  port: number = DEFAULT_BLENDER_MCP_PORT,
): Promise<{ reachable: boolean; health: 'online' | 'offline' | 'error'; endpoint: string; info?: unknown; error: string | null }> {
  const endpoint = `${host}:${port}`;
  try {
    const info = await sendBlenderLabExecute(host, port, PY_PING, false, 4000);
    return { reachable: true, health: 'online', endpoint, info, error: null };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach Blender MCP socket.';
    const offline = /ECONNREFUSED|timed out|ECONNRESET/i.test(msg);
    return { reachable: false, health: offline ? 'offline' : 'error', endpoint, error: msg.slice(0, 260) };
  }
}

export async function handleBlenderMcpRpcRequest(
  body: unknown,
  socketConfig: BlenderSocketConfig = { host: DEFAULT_BLENDER_MCP_HOST, port: DEFAULT_BLENDER_MCP_PORT },
): Promise<{ statusCode: number; payload: Record<string, unknown> | null }> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      statusCode: 400,
      payload: { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid JSON-RPC request.' } },
    };
  }
  const req = body as { id?: unknown; method?: unknown; params?: unknown };
  const id = req.id ?? null;
  const method = typeof req.method === 'string' ? req.method : '';

  if (method === 'notifications/initialized') {
    return { statusCode: 202, payload: null };
  }
  if (method === 'initialize') {
    return {
      statusCode: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: 'PanelForge-Blender-MCP-Bridge', version: '1.1.0' },
        },
      },
    };
  }
  if (method === 'tools/list') {
    return {
      statusCode: 200,
      payload: {
        jsonrpc: '2.0',
        id,
        result: { tools: BLENDER_MCP_TOOLS },
      },
    };
  }
  if (method === 'tools/call') {
    const params = req.params && typeof req.params === 'object' && !Array.isArray(req.params)
      ? (req.params as { name?: unknown; arguments?: unknown })
      : {};
    const toolName = typeof params.name === 'string' ? params.name.trim() : '';
    const args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments)
      ? (params.arguments as Record<string, unknown>)
      : {};

    try {
      if (toolName === 'ping_blender') {
        const probe = await probeBlenderSocket(socketConfig.host, socketConfig.port);
        return {
          statusCode: 200,
          payload: {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(probe, null, 2) }],
              isError: !probe.reachable,
            },
          },
        };
      }
      if (toolName === 'get_scene_info') {
        const result = await sendBlenderLabExecute(socketConfig.host, socketConfig.port, PY_SCENE_INFO, false, 8000);
        return {
          statusCode: 200,
          payload: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } },
        };
      }
      if (toolName === 'get_object_info') {
        const name = typeof args.name === 'string' ? args.name.trim() : '';
        if (!name) {
          return {
            statusCode: 200,
            payload: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Parameter "name" is required.' }], isError: true } },
          };
        }
        const result = await sendBlenderLabExecute(socketConfig.host, socketConfig.port, buildObjectInfoPython(name), false, 8000);
        return {
          statusCode: 200,
          payload: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } },
        };
      }
      if (toolName === 'execute_code') {
        const code = typeof args.code === 'string' ? args.code : '';
        if (!code.trim()) {
          return {
            statusCode: 200,
            payload: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'Parameter "code" is required.' }], isError: true } },
          };
        }
        const result = await sendBlenderLabExecute(socketConfig.host, socketConfig.port, code, false, 15000);
        return {
          statusCode: 200,
          payload: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] } },
        };
      }
      return {
        statusCode: 200,
        payload: { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown Blender MCP tool: ${toolName}` } },
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blender MCP call failed.';
      return {
        statusCode: 200,
        payload: { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: msg }], isError: true } },
      };
    }
  }

  return {
    statusCode: 200,
    payload: { jsonrpc: '2.0', id, error: { code: -32601, message: `Unsupported MCP method: ${method}` } },
  };
}

async function ensureBlenderMcpServerRegistered(
  storageDir: string,
  endpoint: string,
): Promise<{ alreadyRegistered: boolean; serverId: string; endpoint: string }> {
  const mcpConfigPath = path.join(storageDir, 'jinky-mcp-config.json');
  let parsed: { schemaVersion: number; servers: Array<Record<string, unknown>> } = { schemaVersion: 1, servers: [] };
  try {
    const loaded = JSON.parse(await fs.readFile(mcpConfigPath, 'utf8')) as { schemaVersion?: number; servers?: unknown };
    if (loaded.schemaVersion === 1 && Array.isArray(loaded.servers)) {
      parsed = { schemaVersion: 1, servers: loaded.servers as Array<Record<string, unknown>> };
    }
  } catch {
    // Fresh config file.
  }

  const existing = parsed.servers.find(
    (s) => typeof s.endpoint === 'string' && s.endpoint.toLowerCase() === endpoint.toLowerCase(),
  );
  if (existing && typeof existing.id === 'string') {
    return { alreadyRegistered: true, serverId: existing.id, endpoint };
  }

  const serverId = crypto.randomUUID();
  parsed.servers.push({
    id: serverId,
    name: BLENDER_MCP_SERVER_NAME,
    endpoint,
    enabled: false,
    allowedTools: [],
    lastHealth: 'unknown',
    lastCheckedAt: null,
    lastError: null,
    discoveredTools: [],
  });
  await fs.mkdir(path.dirname(mcpConfigPath), { recursive: true });
  const tmp = `${mcpConfigPath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(parsed, null, 2), 'utf8');
  await fs.rename(tmp, mcpConfigPath);
  return { alreadyRegistered: false, serverId, endpoint };
}

export function registerJinkyBlenderMcpServices(app: Express, deps: JinkyBlenderMcpDeps): void {
  const storageDir = deps.storageDir ?? path.join(process.cwd(), 'server', 'storage');
  const serverPort = deps.serverPort ?? (Number(process.env.PORT || 3000) || 3000);
  const socketConfig = validateBlenderSocketConfig(deps.blenderHost, deps.blenderPort) ?? {
    host: DEFAULT_BLENDER_MCP_HOST,
    port: DEFAULT_BLENDER_MCP_PORT,
  };
  const bridgeEndpoint = `http://127.0.0.1:${serverPort}/api/jinky/blender-mcp/mcp`;

  app.get('/api/jinky/blender-mcp/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const shouldProbe = req.query.probe === '1' || req.query.probe === 'true';
    const probe = shouldProbe ? await probeBlenderSocket(socketConfig.host, socketConfig.port) : null;
    return res.json({
      host: socketConfig.host,
      port: socketConfig.port,
      bridgeEndpoint,
      probe,
      tools: BLENDER_MCP_TOOLS.map((t) => t.name),
    });
  });

  app.post('/api/jinky/blender-mcp/register', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try {
      const registered = await ensureBlenderMcpServerRegistered(storageDir, bridgeEndpoint);
      return res.json({ ok: true, ...registered });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Could not register Blender MCP bridge.' });
    }
  });

  app.post('/api/jinky/blender-mcp/mcp', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const outcome = await handleBlenderMcpRpcRequest(req.body, socketConfig);
    if (outcome.payload === null) return res.status(outcome.statusCode).end();
    return res.status(outcome.statusCode).json(outcome.payload);
  });
}

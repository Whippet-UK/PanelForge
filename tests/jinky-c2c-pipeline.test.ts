import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import {
  getC2cPipelineStatus,
  runC2cStage1Pipeline,
  sanitizeC2cPipelineMode,
} from '../server/services/jinky-c2c-pipeline.ts';
import type { ExternalToolStatus } from '../server/services/jinky-external-tools.ts';

function fakeTool(id: 'blender' | 'unreal', available: boolean, running: boolean, executablePath: string | null): ExternalToolStatus {
  return {
    id,
    name: id === 'blender' ? 'Blender' : 'Unreal Engine 5.9',
    role: id === 'blender' ? '3D Modeling' : 'Game Engine',
    envVar: id === 'blender' ? 'BLENDER_EXE_PATH' : 'UNREAL_EXE_PATH',
    available,
    executablePath: executablePath ?? undefined,
    source: available ? 'path' : undefined,
    running,
    runningPids: running ? [1234] : [],
    managedByPanelForge: false,
    reason: available ? 'found' : 'missing',
  };
}

test('sanitizeC2cPipelineMode accepts only approved pipeline modes', () => {
  assert.equal(sanitizeC2cPipelineMode('build_full_project'), 'build_full_project');
  assert.equal(sanitizeC2cPipelineMode('full'), 'full');
  assert.equal(sanitizeC2cPipelineMode('blender_only'), 'blender_only');
  assert.equal(sanitizeC2cPipelineMode('ue59_only'), 'ue59_only');
  assert.equal(sanitizeC2cPipelineMode('fix_ue59_layout'), 'fix_ue59_layout');
  assert.equal(sanitizeC2cPipelineMode('shell'), null);
});

test('build_full_project runs live Blender MCP and live UE 5.9 MCP Python runner end to end', async () => {
  const tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'c2c-live-'));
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
      storageDir: path.join(tempBase, 'storage'),
      projectsBaseDir: path.join(tempBase, 'projects'),
      blenderHost: '127.0.0.1',
      blenderPort,
      unrealEndpoint,
      getToolStatus: async (t) => fakeTool(t, true, true, t === 'blender' ? 'C:\\Blender\\blender.exe' : 'D:\\UE_5.9\\UnrealEditor.exe'),
    });
    assert.equal(status.blender.reachable, true);
    assert.equal(status.unreal.reachable, true);
    assert.equal(status.scripts.blenderBundleExists, true);
    assert.equal(status.scripts.unrealStage1Exists, true);
    assert.equal(status.glbs.totalCount, 28);

    const run = await runC2cStage1Pipeline('build_full_project', {
      repoRoot: process.cwd(),
      storageDir: path.join(tempBase, 'storage'),
      projectsBaseDir: path.join(tempBase, 'projects'),
      blenderHost: '127.0.0.1',
      blenderPort,
      unrealEndpoint,
      getToolStatus: async (t) => fakeTool(t, true, true, t === 'blender' ? 'C:\\Blender\\blender.exe' : 'D:\\UE_5.9\\UnrealEditor.exe'),
    });
    assert.equal(run.ok, true);
    assert.ok(run.uprojectPath?.endsWith('CouchToCartel.uproject'));
    assert.equal(run.steps.length, 8);
    assert.equal(run.steps[0]?.status, 'ok');
    assert.equal(run.steps[1]?.status, 'ok');
    assert.equal(run.steps[2]?.id, 'blender_build_shared_props');
    assert.equal(run.steps[2]?.status, 'ok');
    assert.equal(run.steps[3]?.id, 'blender_build_tier2_laundromat');
    assert.equal(run.steps[3]?.status, 'ok');
    assert.equal(run.steps[4]?.id, 'blender_build_tier3_grow_house');
    assert.equal(run.steps[4]?.status, 'ok');
    assert.equal(run.steps[5]?.id, 'blender_build_tier4_warehouse');
    assert.equal(run.steps[5]?.status, 'ok');
    assert.equal(run.steps[6]?.id, 'blender_build_tier5_mansion');
    assert.equal(run.steps[6]?.status, 'ok');
    assert.equal(run.steps[7]?.status, 'ok');
    assert.ok(capturedPythonCall.includes('build_c2c_ue59_all.py'));
  } finally {
    await new Promise<void>((resolve) => blenderServer.close(() => resolve()));
    await new Promise<void>((resolve) => unrealServer.close(() => resolve()));
    await fs.rm(tempBase, { recursive: true, force: true });
  }
});

test('build_full_project falls back to headless Blender CLI + UE 5.9 auto-launch when both apps are closed', async () => {
  const tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'c2c-cli-'));
  const headlessCalls: Array<[string, string]> = [];
  const launchCalls: Array<[string, string, string]> = [];

  try {
    const run = await runC2cStage1Pipeline('build_full_project', {
      repoRoot: process.cwd(),
      storageDir: path.join(tempBase, 'storage'),
      projectsBaseDir: path.join(tempBase, 'projects'),
      blenderHost: '127.0.0.1',
      blenderPort: 1,
      unrealEndpoint: 'http://127.0.0.1:1/mcp',
      getToolStatus: async (t) => fakeTool(
        t,
        true,
        false,
        t === 'blender' ? 'C:\\Program Files\\Blender\\blender.exe' : 'D:\\Epic Games\\UE_5.9\\Engine\\Binaries\\Win64\\UnrealEditor.exe',
      ),
      runHeadlessBlender: async (exe, script) => {
        headlessCalls.push([exe, script]);
        return { exitCode: 0, output: 'Exported 6 GLB files.' };
      },
      launchUnrealWithScript: async (exe, proj, script) => {
        launchCalls.push([exe, proj, script]);
      },
    });
    assert.equal(run.ok, true);
    assert.equal(run.manualFallbackPath, null);
    assert.equal(headlessCalls.length, 6);
    assert.ok(headlessCalls[0][1].endsWith('build_all_stage1_props.py'));
    assert.ok(headlessCalls[1][1].endsWith('build_all_shared_props.py'));
    assert.ok(headlessCalls[2][1].endsWith('build_all_tier2_laundromat.py'));
    assert.ok(headlessCalls[3][1].endsWith('build_all_tier3_grow_house.py'));
    assert.ok(headlessCalls[4][1].endsWith('build_all_tier4_warehouse.py'));
    assert.ok(headlessCalls[5][1].endsWith('build_all_tier5_mansion.py'));
    assert.equal(launchCalls.length, 1);
    assert.ok(launchCalls[0][1].endsWith('CouchToCartel.uproject') && launchCalls[0][2].endsWith('build_c2c_ue59_all.py'));
    assert.ok(run.steps.every((s) => s.status === 'ok'));
  } finally {
    await fs.rm(tempBase, { recursive: true, force: true });
  }
});

test('fix_ue59_layout reports honest manualFallbackPath without killing already-running UE 5.9', async () => {
  const tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'c2c-open-'));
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
      storageDir: path.join(tempBase, 'storage'),
      projectsBaseDir: path.join(tempBase, 'projects'),
      blenderHost: '127.0.0.1',
      blenderPort: 1,
      unrealEndpoint: `http://127.0.0.1:${unrealPort}/mcp`,
      getToolStatus: async (t) => fakeTool(t, true, t === 'unreal', 'D:\\UE_5.9\\UnrealEditor.exe'),
    });
    assert.equal(run.ok, false);
    assert.equal(run.steps[1]?.status, 'skipped');
    assert.equal(run.steps[2]?.status, 'error');
    assert.ok(run.steps[2]?.summary.includes('Close UE 5.9'));
    assert.ok(run.manualFallbackPath?.endsWith('scripts/build_c2c_ue59_stage1.py') || run.manualFallbackPath?.endsWith('scripts\\build_c2c_ue59_stage1.py'));
  } finally {
    await new Promise<void>((resolve) => unrealServer.close(() => resolve()));
    await fs.rm(tempBase, { recursive: true, force: true });
  }
});

test('game-builder pipeline discovers multiple .uproject files and honors selectedProjectPath', async () => {
  const tempBase = await fs.mkdtemp(path.join(os.tmpdir(), 'gb-generic-'));
  try {
    const projectsDir = path.join(tempBase, 'projects');
    const customDir = path.join(projectsDir, 'future-space-sim');
    const c2cDir = path.join(projectsDir, 'CouchToCartel59');
    await fs.mkdir(customDir, { recursive: true });
    await fs.mkdir(c2cDir, { recursive: true });
    const customUproject = path.join(customDir, 'FutureSpaceSim.uproject');
    const c2cUproject = path.join(c2cDir, 'CouchToCartel59.uproject');
    await fs.writeFile(customUproject, '{}', 'utf8');
    await fs.writeFile(c2cUproject, '{}', 'utf8');

    const status = await getC2cPipelineStatus({
      repoRoot: process.cwd(),
      storageDir: path.join(tempBase, 'storage'),
      projectsBaseDir: projectsDir,
      blenderHost: '127.0.0.1',
      blenderPort: 1,
      unrealEndpoint: 'http://127.0.0.1:1/mcp',
      selectedProjectPath: customUproject,
      getToolStatus: async (t) => fakeTool(t, true, false, t === 'blender' ? 'C:\\Blender\\blender.exe' : 'D:\\UE_5.9\\UnrealEditor.exe'),
    });

    assert.equal(status.project.uprojectPath, customUproject);
    assert.ok((status.project.availableProjects?.length ?? 0) >= 2);
    assert.ok(status.project.availableProjects?.some((p) => p.name === 'FutureSpaceSim'));
    assert.ok(status.recipe?.available.length === 1);
  } finally {
    await fs.rm(tempBase, { recursive: true, force: true });
  }
});


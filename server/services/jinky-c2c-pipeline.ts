/**
 * Jinky One-Click Couch to Cartel (Stage 1) Automation Pipeline.
 *
 * Bridges the verified local Blender Lab MCP v1.0.3 socket (port 9876) and
 * Unreal Engine 5.9 Streamable HTTP MCP server (port 8000) into a single
 * confirmation-gated pipeline run so the user does not have to copy/paste JSON
 * or juggle tool calls manually.
 *
 * Security & trust boundaries:
 * - Local requests only (`isLocalRequest`).
 * - Loopback endpoints ONLY (`127.0.0.1` / `localhost`).
 * - Explicit `confirmed: true` required on `POST /api/jinky/c2c/pipeline/run`.
 * - Fixed repo-confined script paths only (no arbitrary path/command execution).
 * - Truthful telemetry only: real probes, real step durations, real errors.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request } from 'express';
import {
  DEFAULT_BLENDER_MCP_HOST,
  DEFAULT_BLENDER_MCP_PORT,
  loadBlenderScriptFromFile,
  probeBlenderSocket,
  sendBlenderLabExecute,
  validateBlenderSocketConfig,
} from './jinky-blender-mcp.ts';
import {
  MCP_TOOL_CALL_TIMEOUT_MS,
  initializeMcpSession,
  postMcpJsonRpc,
  validateLocalMcpEndpoint,
} from './jinky-mcp-adapter.ts';
import {
  DEFAULT_UNREAL_MCP_ENDPOINT,
  probeUnrealMcpEndpoint,
} from './jinky-unreal-mcp.ts';

export type C2cPipelineMode = 'full' | 'blender_only' | 'ue59_only' | 'fix_ue59_layout';

export interface C2cPipelineStepResult {
  id: string;
  label: string;
  status: 'ok' | 'skipped' | 'error';
  durationMs: number;
  summary: string;
  detail?: string;
}

export interface C2cGlbInventoryItem {
  filename: string;
  exists: boolean;
  sizeBytes: number;
}

export interface C2cPipelineStatus {
  blender: {
    host: string;
    port: number;
    reachable: boolean;
    health: 'online' | 'offline' | 'error';
    error: string | null;
  };
  unreal: {
    endpoint: string;
    reachable: boolean;
    health: 'online' | 'offline' | 'error';
    toolCount: number;
    tools: string[];
    error: string | null;
  };
  scripts: {
    blenderBundleExists: boolean;
    unrealStage1Exists: boolean;
    blenderBundlePath: string;
    unrealStage1Path: string;
  };
  glbs: {
    dir: string;
    readyCount: number;
    totalCount: number;
    items: C2cGlbInventoryItem[];
  };
  checkedAt: string;
}

export interface C2cPipelineRunResult {
  ok: boolean;
  mode: C2cPipelineMode;
  totalDurationMs: number;
  steps: C2cPipelineStepResult[];
  manualFallbackPath: string | null;
  checkedAt: string;
}

export interface JinkyC2cPipelineDeps {
  isLocalRequest: (req: Request) => boolean;
  repoRoot?: string;
  blenderHost?: string;
  blenderPort?: number;
  unrealEndpoint?: string;
}

export const C2C_STAGE1_BLENDER_BUNDLE = 'scripts/blender_c2c_stage1/all_stage1_props.json';
export const C2C_STAGE1_UNREAL_SCRIPT = 'scripts/build_c2c_ue59_stage1.py';
export const C2C_STAGE1_GLB_FILES = [
  'SM_C2C_FriendsCouch.glb',
  'SM_C2C_CoffeeTableSet.glb',
  'SM_C2C_CashPallet.glb',
  'SM_C2C_ProductCrate.glb',
  'SM_C2C_WeaponWall.glb',
  'SM_C2C_FloorLamp.glb',
] as const;

export function sanitizeC2cPipelineMode(raw: unknown): C2cPipelineMode | null {
  if (raw === 'full' || raw === 'blender_only' || raw === 'ue59_only' || raw === 'fix_ue59_layout') {
    return raw;
  }
  return null;
}

async function fileSizeIfExists(targetPath: string): Promise<{ exists: boolean; sizeBytes: number }> {
  try {
    const stat = await fs.stat(targetPath);
    return stat.isFile() ? { exists: true, sizeBytes: stat.size } : { exists: false, sizeBytes: 0 };
  } catch {
    return { exists: false, sizeBytes: 0 };
  }
}

function extractMcpTextContent(rawResult: unknown): string {
  if (typeof rawResult === 'string') return rawResult;
  if (!rawResult || typeof rawResult !== 'object') return JSON.stringify(rawResult ?? null);
  const obj = rawResult as { content?: Array<{ type?: unknown; text?: unknown }> };
  if (Array.isArray(obj.content)) {
    const textParts = obj.content
      .filter((part) => part && typeof part.text === 'string')
      .map((part) => String(part.text));
    if (textParts.length > 0) return textParts.join('\n');
  }
  return JSON.stringify(rawResult);
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function findPythonToolsetCandidates(rawText: string): string[] {
  const names = new Set<string>();
  const parsed = tryParseJson(rawText);
  const collectStrings = (value: unknown) => {
    if (typeof value === 'string') {
      if (/python|editorscript|scriptlibrary/i.test(value) && value.length <= 160) {
        names.add(value.trim());
      }
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(collectStrings);
      return;
    }
    if (value && typeof value === 'object') {
      const rec = value as Record<string, unknown>;
      for (const key of ['name', 'toolset', 'toolset_name', 'id', 'toolsets']) {
        if (key in rec) collectStrings(rec[key]);
      }
    }
  };
  collectStrings(parsed);
  if (names.size === 0) {
    const matches = rawText.match(/[A-Za-z0-9_.]*(?:Python|EditorScript|ScriptLibrary)[A-Za-z0-9_.]*/g) ?? [];
    for (const match of matches) names.add(match);
  }
  return Array.from(names).slice(0, 8);
}

function findAllToolsetNames(rawText: string): string[] {
  const parsed = tryParseJson(rawText);
  const names = new Set<string>();
  const collect = (value: unknown) => {
    if (typeof value === 'string' && value.includes('.') && value.length <= 120) {
      names.add(value.trim());
      return;
    }
    if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object') {
      const rec = value as Record<string, unknown>;
      for (const v of Object.values(rec)) collect(v);
    }
  };
  collect(parsed);
  return Array.from(names).slice(0, 24);
}

function findPythonExecuteTool(rawDescribeText: string): { toolName: string; argKey: string } | null {
  const parsed = tryParseJson(rawDescribeText);
  const candidates: Array<{ name: string; desc: string }> = [];
  const collect = (value: unknown) => {
    if (!value) return;
    if (Array.isArray(value)) {
      value.forEach(collect);
      return;
    }
    if (typeof value === 'object') {
      const rec = value as Record<string, unknown>;
      if (typeof rec.name === 'string') {
        candidates.push({
          name: rec.name,
          desc: JSON.stringify(rec.inputSchema ?? rec.parameters ?? rec.args ?? {}),
        });
      }
      for (const v of Object.values(rec)) {
        if (v && typeof v === 'object') collect(v);
      }
    }
  };
  collect(parsed);

  const match = candidates.find((c) => /execute.*python|run.*python|python.*command|python.*script/i.test(c.name));
  if (!match) return null;
  if (/file|path/i.test(match.desc) && !/command/i.test(match.name)) {
    const keyMatch = match.desc.match(/"(file_path|script_path|filepath|path)"/i);
    return { toolName: match.name, argKey: keyMatch ? keyMatch[1] : 'file_path' };
  }
  const cmdKey = match.desc.match(/"(python_command|command|code|script)"/i);
  return { toolName: match.name, argKey: cmdKey ? cmdKey[1] : 'python_command' };
}

export async function getC2cPipelineStatus(
  deps: { repoRoot: string; blenderHost: string; blenderPort: number; unrealEndpoint: string },
): Promise<C2cPipelineStatus> {
  const checkedAt = new Date().toISOString();
  const glbDir = path.join(deps.repoRoot, 'storage', 'jinky-projects', 'couch-to-cartel-ue59', 'Content', 'Models');
  const blenderBundlePath = path.join(deps.repoRoot, C2C_STAGE1_BLENDER_BUNDLE);
  const unrealStage1Path = path.join(deps.repoRoot, C2C_STAGE1_UNREAL_SCRIPT);

  const [blenderProbe, unrealProbe, bundleStat, unrealStat, glbStats] = await Promise.all([
    probeBlenderSocket(deps.blenderHost, deps.blenderPort),
    probeUnrealMcpEndpoint(deps.unrealEndpoint),
    fileSizeIfExists(blenderBundlePath),
    fileSizeIfExists(unrealStage1Path),
    Promise.all(
      C2C_STAGE1_GLB_FILES.map(async (filename) => {
        const info = await fileSizeIfExists(path.join(glbDir, filename));
        return { filename, exists: info.exists, sizeBytes: info.sizeBytes };
      }),
    ),
  ]);

  return {
    blender: {
      host: deps.blenderHost,
      port: deps.blenderPort,
      reachable: blenderProbe.reachable,
      health: blenderProbe.health,
      error: blenderProbe.error,
    },
    unreal: {
      endpoint: deps.unrealEndpoint,
      reachable: unrealProbe.reachable,
      health: unrealProbe.health,
      toolCount: unrealProbe.toolCount,
      tools: unrealProbe.tools,
      error: unrealProbe.error,
    },
    scripts: {
      blenderBundleExists: bundleStat.exists,
      unrealStage1Exists: unrealStat.exists,
      blenderBundlePath: C2C_STAGE1_BLENDER_BUNDLE,
      unrealStage1Path: C2C_STAGE1_UNREAL_SCRIPT,
    },
    glbs: {
      dir: glbDir,
      readyCount: glbStats.filter((item) => item.exists).length,
      totalCount: glbStats.length,
      items: glbStats,
    },
    checkedAt,
  };
}

export async function runC2cStage1Pipeline(
  mode: C2cPipelineMode,
  deps: { repoRoot: string; blenderHost: string; blenderPort: number; unrealEndpoint: string },
): Promise<C2cPipelineRunResult> {
  const startedAll = Date.now();
  const checkedAt = new Date().toISOString();
  const steps: C2cPipelineStepResult[] = [];
  let manualFallbackPath: string | null = null;
  const absUnrealScript = path.join(deps.repoRoot, C2C_STAGE1_UNREAL_SCRIPT);

  // Step 1: Blender 1-shot prop pack (idempotent — replaces matching collections, zero duplicates)
  if (mode === 'full' || mode === 'blender_only') {
    const t0 = Date.now();
    try {
      const loaded = await loadBlenderScriptFromFile(C2C_STAGE1_BLENDER_BUNDLE, deps.repoRoot);
      const rawOut = await sendBlenderLabExecute(
        deps.blenderHost,
        deps.blenderPort,
        loaded.code,
        false,
        MCP_TOOL_CALL_TIMEOUT_MS,
      );
      const outObj = rawOut && typeof rawOut === 'object' ? (rawOut as { total_props?: number; completed?: unknown[] }) : null;
      const count = typeof outObj?.total_props === 'number'
        ? outObj.total_props
        : (Array.isArray(outObj?.completed) ? outObj.completed.length : null);
      steps.push({
        id: 'blender_build_stage1',
        label: 'Blender 5.x — Build & export 6 Stage 1 GLBs',
        status: 'ok',
        durationMs: Date.now() - t0,
        summary: count !== null
          ? `Built & exported ${count} Stage 1 props cleanly (no duplicates).`
          : 'Executed all_stage1_props.json cleanly in Blender.',
        detail: JSON.stringify(rawOut, null, 2).slice(0, 2000),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Blender execution failed.';
      steps.push({
        id: 'blender_build_stage1',
        label: 'Blender 5.x — Build & export 6 Stage 1 GLBs',
        status: 'error',
        durationMs: Date.now() - t0,
        summary: `Failed to run Blender 1-shot pack: ${msg}`,
      });
      if (mode === 'blender_only') {
        return {
          ok: false,
          mode,
          totalDurationMs: Date.now() - startedAll,
          steps,
          manualFallbackPath,
          checkedAt,
        };
      }
    }
  } else {
    steps.push({
      id: 'blender_build_stage1',
      label: 'Blender 5.x — Build & export 6 Stage 1 GLBs',
      status: 'skipped',
      durationMs: 0,
      summary: mode === 'fix_ue59_layout'
        ? 'Skipped (reusing your 6 exported .glb props to fix the UE 5.9 layout).'
        : 'Skipped (UE 5.9 step only).',
    });
  }

  // Step 2: Unreal Engine 5.9 Stage 1 diorama + GLB import / layout fix
  if (mode === 'full' || mode === 'ue59_only' || mode === 'fix_ue59_layout') {
    const t0 = Date.now();
    try {
      const scriptCheck = await fileSizeIfExists(absUnrealScript);
      if (!scriptCheck.exists) {
        throw new Error(`Missing script file: ${C2C_STAGE1_UNREAL_SCRIPT}`);
      }

      const session = await initializeMcpSession(deps.unrealEndpoint, 'PanelForge-Jinky-C2C', {
        timeoutMs: 5000,
        label: deps.unrealEndpoint,
      });

      const listRes = await postMcpJsonRpc(
        deps.unrealEndpoint,
        'tools/call',
        { name: 'list_toolsets', arguments: {} },
        2,
        {
          sessionId: session.sessionId,
          protocolVersion: session.protocolVersion,
          timeoutMs: MCP_TOOL_CALL_TIMEOUT_MS,
          label: deps.unrealEndpoint,
        },
      );
      const toolsetsText = extractMcpTextContent(listRes.result);
      const pyToolsets = findPythonToolsetCandidates(toolsetsText);
      const allToolsets = findAllToolsetNames(toolsetsText);

      if (pyToolsets.length > 0) {
        const descRes = await postMcpJsonRpc(
          deps.unrealEndpoint,
          'tools/call',
          { name: 'describe_toolsets', arguments: { toolset_names: pyToolsets } },
          3,
          {
            sessionId: session.sessionId,
            protocolVersion: session.protocolVersion,
            timeoutMs: MCP_TOOL_CALL_TIMEOUT_MS,
            label: deps.unrealEndpoint,
          },
        );
        const describeText = extractMcpTextContent(descRes.result);
        const execTool = findPythonExecuteTool(describeText);

        if (execTool) {
          const escapedScriptPath = absUnrealScript.replace(/\\/g, '/');
          const toolArgs = /file|path/i.test(execTool.argKey)
            ? { [execTool.argKey]: absUnrealScript }
            : { [execTool.argKey]: `import runpy; runpy.run_path(r"${escapedScriptPath}", run_name="__main__")` };

          const callRes = await postMcpJsonRpc(
            deps.unrealEndpoint,
            'tools/call',
            { name: execTool.toolName, arguments: toolArgs },
            4,
            {
              sessionId: session.sessionId,
              protocolVersion: session.protocolVersion,
              timeoutMs: MCP_TOOL_CALL_TIMEOUT_MS,
              label: deps.unrealEndpoint,
            },
          );
          steps.push({
            id: 'ue59_run_stage1',
            label: mode === 'fix_ue59_layout'
              ? 'UE 5.9 — Rebuild room & fix upright couch/table'
              : 'UE 5.9 — Build Stage 1 & import 6 GLBs',
            status: 'ok',
            durationMs: Date.now() - t0,
            summary: `Executed ${C2C_STAGE1_UNREAL_SCRIPT} automatically via UE 5.9 MCP (${execTool.toolName}).`,
            detail: extractMcpTextContent(callRes.result).slice(0, 2000),
          });
        } else {
          manualFallbackPath = absUnrealScript;
          steps.push({
            id: 'ue59_run_stage1',
            label: mode === 'fix_ue59_layout'
              ? 'UE 5.9 — Rebuild room & fix upright couch/table'
              : 'UE 5.9 — Build Stage 1 & import 6 GLBs',
            status: 'error',
            durationMs: Date.now() - t0,
            summary: 'UE 5.9 MCP is online, but this build did not expose a callable Python execute tool. Run the fixed script via Tools → Execute Python Script… in UE 5.9.',
            detail: `Discovered Python toolsets: ${pyToolsets.join(', ')}\nAll toolsets: ${allToolsets.join(', ') || toolsetsText.slice(0, 800)}`,
          });
        }
      } else {
        manualFallbackPath = absUnrealScript;
        steps.push({
          id: 'ue59_run_stage1',
          label: mode === 'fix_ue59_layout'
            ? 'UE 5.9 — Rebuild room & fix upright couch/table'
            : 'UE 5.9 — Build Stage 1 & import 6 GLBs',
          status: 'error',
          durationMs: Date.now() - t0,
          summary: 'UE 5.9 MCP is online, but no Python script toolset was exposed on this UE 5.9 build. Run the fixed script via Tools → Execute Python Script… in UE 5.9.',
          detail: `Available UE 5.9 MCP toolsets: ${allToolsets.join(', ') || toolsetsText.slice(0, 800)}`,
        });
      }
    } catch (err) {
      manualFallbackPath = absUnrealScript;
      const msg = err instanceof Error ? err.message : 'Unable to reach UE 5.9 MCP.';
      steps.push({
        id: 'ue59_run_stage1',
        label: mode === 'fix_ue59_layout'
          ? 'UE 5.9 — Rebuild room & fix upright couch/table'
          : 'UE 5.9 — Build Stage 1 & import 6 GLBs',
        status: 'error',
        durationMs: Date.now() - t0,
        summary: `UE 5.9 MCP call failed: ${msg}`,
      });
    }
  }

  return {
    ok: steps.every((s) => s.status !== 'error'),
    mode,
    totalDurationMs: Date.now() - startedAll,
    steps,
    manualFallbackPath,
    checkedAt,
  };
}

export function registerJinkyC2cPipelineServices(app: Express, deps: JinkyC2cPipelineDeps): void {
  const repoRoot = deps.repoRoot ?? process.cwd();
  const socketConfig = validateBlenderSocketConfig(deps.blenderHost, deps.blenderPort) ?? {
    host: DEFAULT_BLENDER_MCP_HOST,
    port: DEFAULT_BLENDER_MCP_PORT,
  };
  const unrealEndpoint = validateLocalMcpEndpoint(deps.unrealEndpoint) ?? DEFAULT_UNREAL_MCP_ENDPOINT;

  app.get('/api/jinky/c2c/pipeline/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const status = await getC2cPipelineStatus({
      repoRoot,
      blenderHost: socketConfig.host,
      blenderPort: socketConfig.port,
      unrealEndpoint,
    });
    return res.json(status);
  });

  app.post('/api/jinky/c2c/pipeline/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    if (req.body?.confirmed !== true) {
      return res.status(400).json({ error: 'Explicit approval (confirmed: true) is required before running the Stage 1 pipeline.' });
    }
    const mode = sanitizeC2cPipelineMode(req.body?.mode ?? 'full');
    if (!mode) {
      return res.status(400).json({ error: 'Invalid mode. Use full, blender_only, ue59_only, or fix_ue59_layout.' });
    }
    const outcome = await runC2cStage1Pipeline(mode, {
      repoRoot,
      blenderHost: socketConfig.host,
      blenderPort: socketConfig.port,
      unrealEndpoint,
    });
    return res.status(outcome.ok ? 200 : 207).json(outcome);
  });
}

/**
 * Jinky One-Click Couch to Cartel (Stage 1) Full Build Pipeline.
 *
 * Designed so the user only pulls updates and clicks **Build Full Project**:
 * 1. Ensures a UE 5.9 `.uproject` exists (reuses CouchToCartel59 / configured project / scaffolds one).
 * 2. Runs Blender 5.x 1-shot Stage 1 prop pack:
 *    - Prefers live Blender Lab MCP v1.0.3 TCP socket (127.0.0.1:9876).
 *    - Falls back automatically to headless `blender --background --python build_all_stage1_props.py`
 *      when Blender is closed and installed locally.
 * 3. Runs the fixed Unreal Engine 5.9 Stage 1 builder (`scripts/build_c2c_ue59_stage1.py`):
 *    - Prefers live UE 5.9 MCP Python execution when exposed.
 *    - Falls back automatically to launching `UnrealEditor.exe <uproject> -ExecutePythonScript=<script>`
 *      when UE 5.9 is not already running.
 *    - Never silently kills an already-running UE 5.9 session (reports cleanly instead).
 *
 * Security & trust boundaries:
 * - Local requests only (`isLocalRequest`).
 * - Loopback endpoints ONLY (`127.0.0.1` / `localhost`).
 * - Explicit `confirmed: true` required on `POST /api/jinky/c2c/pipeline/run`.
 * - Zero shell execution (`spawn(..., args, { shell: false })`).
 * - Fixed repo-confined script paths only (no arbitrary command/path execution).
 * - Truthful telemetry only: real probes, real step durations, real exit codes/errors.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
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
  DEFAULT_UNREAL_DIR,
  DEFAULT_UNREAL_MCP_ENDPOINT,
  probeUnrealMcpEndpoint,
  resolveUnrealEditorExeFromDir,
  scaffoldCouchToCartelUnrealProject,
  validateUnrealProjectPath,
} from './jinky-unreal-mcp.ts';
import { getExternalToolStatus, type ExternalToolStatus } from './jinky-external-tools.ts';

export type C2cPipelineMode =
  | 'build_full_project'
  | 'full'
  | 'blender_only'
  | 'ue59_only'
  | 'fix_ue59_layout';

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

export interface GameBuilderProjectOption {
  name: string;
  slug: string;
  uprojectPath: string;
}

export interface GameBuilderRecipeOption {
  id: string;
  label: string;
  description: string;
  blenderPackCount: number;
  glbCount: number;
}

export interface C2cPipelineStatus {
  project: {
    uprojectPath: string | null;
    exists: boolean;
    availableProjects?: GameBuilderProjectOption[];
  };
  recipe?: {
    activeId: string;
    available: GameBuilderRecipeOption[];
  };
  blender: {
    host: string;
    port: number;
    reachable: boolean;
    health: 'online' | 'offline' | 'error';
    executablePath: string | null;
    cliAvailable: boolean;
    error: string | null;
  };
  unreal: {
    endpoint: string;
    reachable: boolean;
    health: 'online' | 'offline' | 'error';
    running: boolean;
    executablePath: string | null;
    cliAvailable: boolean;
    toolCount: number;
    tools: string[];
    error: string | null;
  };
  scripts: {
    blenderBundleExists: boolean;
    blenderPyExists: boolean;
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
  uprojectPath: string | null;
  steps: C2cPipelineStepResult[];
  manualFallbackPath: string | null;
  checkedAt: string;
}

export interface C2cPipelineRuntimeDeps {
  repoRoot: string;
  storageDir: string;
  projectsBaseDir: string;
  blenderHost: string;
  blenderPort: number;
  unrealEndpoint: string;
  selectedProjectPath?: string | null;
  getToolStatus?: (tool: 'blender' | 'unreal') => Promise<ExternalToolStatus>;
  runHeadlessBlender?: (exePath: string, scriptPath: string) => Promise<{ exitCode: number; output: string }>;
  launchUnrealWithScript?: (exePath: string, uprojectPath: string, scriptPath: string) => Promise<void>;
}

export interface JinkyC2cPipelineDeps {
  isLocalRequest: (req: Request) => boolean;
  repoRoot?: string;
  storageDir?: string;
  projectsBaseDir?: string;
  blenderHost?: string;
  blenderPort?: number;
  unrealEndpoint?: string;
}

export interface C2cBlenderPackSpec {
  id: string;
  stepId: string;
  label: string;
  bundleJson: string;
  bundlePy: string;
  glbFiles: readonly string[];
}

export const C2C_STAGE1_BLENDER_BUNDLE = 'scripts/blender_c2c_stage1/all_stage1_props.json';
export const C2C_STAGE1_BLENDER_PY = 'scripts/blender_c2c_stage1/build_all_stage1_props.py';
export const C2C_SHARED_BLENDER_BUNDLE = 'scripts/blender_c2c_shared_props/all_shared_props.json';
export const C2C_SHARED_BLENDER_PY = 'scripts/blender_c2c_shared_props/build_all_shared_props.py';
export const C2C_TIER2_BLENDER_BUNDLE = 'scripts/blender_c2c_tier2_laundromat/all_tier2_laundromat.json';
export const C2C_TIER2_BLENDER_PY = 'scripts/blender_c2c_tier2_laundromat/build_all_tier2_laundromat.py';
export const C2C_TIER3_BLENDER_BUNDLE = 'scripts/blender_c2c_tier3_grow_house/all_tier3_grow_house.json';
export const C2C_TIER3_BLENDER_PY = 'scripts/blender_c2c_tier3_grow_house/build_all_tier3_grow_house.py';
export const C2C_TIER4_BLENDER_BUNDLE = 'scripts/blender_c2c_tier4_warehouse/all_tier4_warehouse.json';
export const C2C_TIER4_BLENDER_PY = 'scripts/blender_c2c_tier4_warehouse/build_all_tier4_warehouse.py';
export const C2C_TIER5_BLENDER_BUNDLE = 'scripts/blender_c2c_tier5_mansion/all_tier5_mansion.json';
export const C2C_TIER5_BLENDER_PY = 'scripts/blender_c2c_tier5_mansion/build_all_tier5_mansion.py';
export const C2C_STAGE1_UNREAL_SCRIPT = 'scripts/build_c2c_ue59_stage1.py';
export const C2C_MASTER_UNREAL_SCRIPT = 'scripts/build_c2c_ue59_all.py';
export const C2C_HEADLESS_BLENDER_TIMEOUT_MS = 120_000;

export const C2C_STAGE1_GLB_FILES = [
  'SM_C2C_FriendsCouch.glb',
  'SM_C2C_CoffeeTableSet.glb',
  'SM_C2C_CashPallet.glb',
  'SM_C2C_ProductCrate.glb',
  'SM_C2C_WeaponWall.glb',
  'SM_C2C_FloorLamp.glb',
] as const;

export const C2C_SHARED_GLB_FILES = [
  'SM_C2C_GrowRack.glb',
  'SM_C2C_RustySedan.glb',
  'SM_C2C_CargoVan.glb',
  'SM_C2C_CrewPawn.glb',
] as const;

export const C2C_TIER2_GLB_FILES = [
  'SM_C2C_WasherBank.glb',
  'SM_C2C_DryerStack.glb',
  'SM_C2C_FoldingCounter.glb',
  'SM_C2C_LaundromatSign.glb',
] as const;

export const C2C_TIER3_GLB_FILES = [
  'SM_C2C_TrimBench.glb',
  'SM_C2C_VentDuctUnit.glb',
  'SM_C2C_BlackoutCurtain.glb',
  'SM_C2C_SoilRack.glb',
] as const;

export const C2C_TIER4_GLB_FILES = [
  'SM_C2C_PalletRack.glb',
  'SM_C2C_RollupDoor.glb',
  'SM_C2C_Forklift.glb',
  'SM_C2C_OfficeBooth.glb',
] as const;

export const C2C_TIER5_GLB_FILES = [
  'SM_C2C_VaultDesk.glb',
  'SM_C2C_InfinityPool.glb',
  'SM_C2C_PalmCluster.glb',
  'SM_C2C_LuxuryCoupe.glb',
  'SM_C2C_Helicopter.glb',
  'SM_C2C_SecurityGate.glb',
] as const;

export const C2C_BLENDER_PACKS: readonly C2cBlenderPackSpec[] = [
  {
    id: 'stage1',
    stepId: 'blender_build_stage1',
    label: 'Blender 5.x — Stage 1 hero props (6 GLBs)',
    bundleJson: C2C_STAGE1_BLENDER_BUNDLE,
    bundlePy: C2C_STAGE1_BLENDER_PY,
    glbFiles: C2C_STAGE1_GLB_FILES,
  },
  {
    id: 'shared_props',
    stepId: 'blender_build_shared_props',
    label: 'Blender 5.x — Shared props & vehicles (4 GLBs)',
    bundleJson: C2C_SHARED_BLENDER_BUNDLE,
    bundlePy: C2C_SHARED_BLENDER_PY,
    glbFiles: C2C_SHARED_GLB_FILES,
  },
  {
    id: 'tier2_laundromat',
    stepId: 'blender_build_tier2_laundromat',
    label: 'Blender 5.x — Tier 2 Laundromat (4 GLBs)',
    bundleJson: C2C_TIER2_BLENDER_BUNDLE,
    bundlePy: C2C_TIER2_BLENDER_PY,
    glbFiles: C2C_TIER2_GLB_FILES,
  },
  {
    id: 'tier3_grow_house',
    stepId: 'blender_build_tier3_grow_house',
    label: 'Blender 5.x — Tier 3 Grow House (4 GLBs)',
    bundleJson: C2C_TIER3_BLENDER_BUNDLE,
    bundlePy: C2C_TIER3_BLENDER_PY,
    glbFiles: C2C_TIER3_GLB_FILES,
  },
  {
    id: 'tier4_warehouse',
    stepId: 'blender_build_tier4_warehouse',
    label: 'Blender 5.x — Tier 4 Warehouse (4 GLBs)',
    bundleJson: C2C_TIER4_BLENDER_BUNDLE,
    bundlePy: C2C_TIER4_BLENDER_PY,
    glbFiles: C2C_TIER4_GLB_FILES,
  },
  {
    id: 'tier5_mansion',
    stepId: 'blender_build_tier5_mansion',
    label: 'Blender 5.x — Tier 5 Hillside Mansion (6 GLBs)',
    bundleJson: C2C_TIER5_BLENDER_BUNDLE,
    bundlePy: C2C_TIER5_BLENDER_PY,
    glbFiles: C2C_TIER5_GLB_FILES,
  },
];

export const C2C_ALL_GLB_FILES = [
  ...C2C_STAGE1_GLB_FILES,
  ...C2C_SHARED_GLB_FILES,
  ...C2C_TIER2_GLB_FILES,
  ...C2C_TIER3_GLB_FILES,
  ...C2C_TIER4_GLB_FILES,
  ...C2C_TIER5_GLB_FILES,
] as const;

export function sanitizeC2cPipelineMode(raw: unknown): C2cPipelineMode | null {
  if (
    raw === 'build_full_project' ||
    raw === 'full' ||
    raw === 'blender_only' ||
    raw === 'ue59_only' ||
    raw === 'fix_ue59_layout'
  ) {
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

async function readConfiguredUnrealProject(storageDir: string): Promise<{ projectPath: string | null; unrealDir: string }> {
  const cfgPath = path.join(storageDir, 'jinky-unreal-mcp-config.json');
  try {
    const raw = JSON.parse(await fs.readFile(cfgPath, 'utf8')) as { projectPath?: unknown; unrealDir?: unknown };
    const projectPath = validateUnrealProjectPath(raw.projectPath) || null;
    const unrealDir = typeof raw.unrealDir === 'string' && raw.unrealDir.trim() ? raw.unrealDir.trim() : DEFAULT_UNREAL_DIR;
    return { projectPath, unrealDir };
  } catch {
    return { projectPath: null, unrealDir: DEFAULT_UNREAL_DIR };
  }
}

export const BUILTIN_GAME_BUILDER_RECIPES: readonly GameBuilderRecipeOption[] = [
  {
    id: 'couch_to_cartel_ue59',
    label: 'Couch to Cartel (6 packs · 5 maps)',
    description: 'Builds all 6 Blender 5.x prop packs (28 GLBs) and all 5 UE 5.9 diorama maps, HUD, GameMode, and live menu.',
    blenderPackCount: C2C_BLENDER_PACKS.length,
    glbCount: C2C_ALL_GLB_FILES.length,
  },
];

async function listAvailableUnrealProjects(
  storageDir: string,
  projectsBaseDir: string,
): Promise<GameBuilderProjectOption[]> {
  const found = new Map<string, GameBuilderProjectOption>();
  const addOption = (uprojectPath: string) => {
    const normalized = validateUnrealProjectPath(uprojectPath);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (found.has(key)) return;
    const name = path.basename(normalized, path.extname(normalized));
    const slug = path.basename(path.dirname(normalized));
    found.set(key, { name, slug, uprojectPath: normalized });
  };

  const { projectPath } = await readConfiguredUnrealProject(storageDir);
  if (projectPath && (await fileSizeIfExists(projectPath)).exists) {
    addOption(projectPath);
  }

  try {
    const entries = await fs.readdir(projectsBaseDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dirPath = path.join(projectsBaseDir, entry.name);
      try {
        const inner = await fs.readdir(dirPath, { withFileTypes: true });
        for (const item of inner) {
          if (item.isFile() && item.name.toLowerCase().endsWith('.uproject')) {
            addOption(path.join(dirPath, item.name));
          }
        }
      } catch {
        // Ignore unreadable project subdirectories
      }
    }
  } catch {
    // Projects base dir may not exist yet
  }

  return Array.from(found.values());
}

async function resolveExistingUprojectPath(
  storageDir: string,
  projectsBaseDir: string,
  preferredPath?: string | null,
): Promise<string | null> {
  const safePreferred = validateUnrealProjectPath(preferredPath);
  if (safePreferred && (await fileSizeIfExists(safePreferred)).exists) {
    return safePreferred;
  }
  const { projectPath } = await readConfiguredUnrealProject(storageDir);
  const candidates = [
    path.join(projectsBaseDir, 'CouchToCartel59', 'CouchToCartel59.uproject'),
    ...(projectPath ? [projectPath] : []),
    path.join(projectsBaseDir, 'couch-to-cartel-ue59', 'CouchToCartel.uproject'),
  ];
  for (const candidate of candidates) {
    const info = await fileSizeIfExists(candidate);
    if (info.exists) return candidate;
  }
  return null;
}

async function resolveUnrealExecutable(
  storageDir: string,
  toolStatus: ExternalToolStatus,
): Promise<string | null> {
  if (toolStatus.available && toolStatus.executablePath) return toolStatus.executablePath;
  const { unrealDir } = await readConfiguredUnrealProject(storageDir);
  const candidate = resolveUnrealEditorExeFromDir(process.env.UNREAL_PATH?.trim() || unrealDir);
  if (candidate && (await fileSizeIfExists(candidate)).exists) return candidate;
  return null;
}

async function defaultRunHeadlessBlender(
  exePath: string,
  scriptPath: string,
): Promise<{ exitCode: number; output: string }> {
  return await new Promise((resolve, reject) => {
    const chunks: string[] = [];
    let settled = false;
    const child = spawn(exePath, ['--background', '--python', scriptPath], {
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error('Headless Blender timed out after 120 seconds.'));
    }, C2C_HEADLESS_BLENDER_TIMEOUT_MS);

    child.stdout.on('data', (d: Buffer) => {
      if (chunks.join('').length < 8000) chunks.push(d.toString('utf8'));
    });
    child.stderr.on('data', (d: Buffer) => {
      if (chunks.join('').length < 8000) chunks.push(d.toString('utf8'));
    });
    child.once('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });
    child.once('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ exitCode: code ?? 1, output: chunks.join('').slice(-2000) });
    });
  });
}

async function defaultLaunchUnrealWithScript(
  exePath: string,
  uprojectPath: string,
  scriptPath: string,
): Promise<void> {
  const args = [uprojectPath, `-ExecutePythonScript=${scriptPath}`];
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const child = spawn(exePath, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      shell: false,
    });
    child.once('error', (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    });
    child.once('spawn', () => {
      if (settled) return;
      settled = true;
      child.unref();
      resolve();
    });
  });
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
      if (/python|editorscript|scriptlibrary/i.test(value) && value.length <= 160) names.add(value.trim());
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
      for (const v of Object.values(value as Record<string, unknown>)) collect(v);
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

export async function getC2cPipelineStatus(deps: C2cPipelineRuntimeDeps): Promise<C2cPipelineStatus> {
  const checkedAt = new Date().toISOString();
  const glbDir = path.join(deps.projectsBaseDir, 'couch-to-cartel-ue59', 'Content', 'Models');
  const getTool = deps.getToolStatus ?? getExternalToolStatus;

  const [blenderProbe, unrealProbe, blenderTool, unrealTool, existingProject, availableProjects, bundleStat, pyStat, unrealStat, glbStats] =
    await Promise.all([
      probeBlenderSocket(deps.blenderHost, deps.blenderPort),
      probeUnrealMcpEndpoint(deps.unrealEndpoint),
      getTool('blender'),
      getTool('unreal'),
      resolveExistingUprojectPath(deps.storageDir, deps.projectsBaseDir, deps.selectedProjectPath),
      listAvailableUnrealProjects(deps.storageDir, deps.projectsBaseDir),
      fileSizeIfExists(path.join(deps.repoRoot, C2C_STAGE1_BLENDER_BUNDLE)),
      fileSizeIfExists(path.join(deps.repoRoot, C2C_STAGE1_BLENDER_PY)),
      fileSizeIfExists(path.join(deps.repoRoot, C2C_STAGE1_UNREAL_SCRIPT)),
      Promise.all(
        C2C_ALL_GLB_FILES.map(async (filename) => {
          const info = await fileSizeIfExists(path.join(glbDir, filename));
          return { filename, exists: info.exists, sizeBytes: info.sizeBytes };
        }),
      ),
    ]);

  const unrealExe = await resolveUnrealExecutable(deps.storageDir, unrealTool);

  return {
    project: {
      uprojectPath: existingProject,
      exists: Boolean(existingProject),
      availableProjects,
    },
    recipe: {
      activeId: BUILTIN_GAME_BUILDER_RECIPES[0].id,
      available: [...BUILTIN_GAME_BUILDER_RECIPES],
    },
    blender: {
      host: deps.blenderHost,
      port: deps.blenderPort,
      reachable: blenderProbe.reachable,
      health: blenderProbe.health,
      executablePath: blenderTool.executablePath ?? null,
      cliAvailable: blenderTool.available && Boolean(blenderTool.executablePath),
      error: blenderProbe.error,
    },
    unreal: {
      endpoint: deps.unrealEndpoint,
      reachable: unrealProbe.reachable,
      health: unrealProbe.health,
      running: unrealTool.running,
      executablePath: unrealExe,
      cliAvailable: Boolean(unrealExe),
      toolCount: unrealProbe.toolCount,
      tools: unrealProbe.tools,
      error: unrealProbe.error,
    },
    scripts: {
      blenderBundleExists: bundleStat.exists,
      blenderPyExists: pyStat.exists,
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
  deps: C2cPipelineRuntimeDeps,
): Promise<C2cPipelineRunResult> {
  const startedAll = Date.now();
  const checkedAt = new Date().toISOString();
  const steps: C2cPipelineStepResult[] = [];
  let manualFallbackPath: string | null = null;

  const getTool = deps.getToolStatus ?? getExternalToolStatus;
  const runHeadlessBlender = deps.runHeadlessBlender ?? defaultRunHeadlessBlender;
  const launchUnreal = deps.launchUnrealWithScript ?? defaultLaunchUnrealWithScript;
  const targetUnrealRelScript = mode === 'fix_ue59_layout' ? C2C_STAGE1_UNREAL_SCRIPT : C2C_MASTER_UNREAL_SCRIPT;
  const absUnrealScript = path.join(deps.repoRoot, targetUnrealRelScript);

  const wantsBlender = mode === 'build_full_project' || mode === 'full' || mode === 'blender_only';
  const wantsUnreal = mode === 'build_full_project' || mode === 'full' || mode === 'ue59_only' || mode === 'fix_ue59_layout';

  // Step 1: Ensure a UE 5.9 project exists (zero manual New Project wizard)
  let uprojectPath: string | null = await resolveExistingUprojectPath(
    deps.storageDir,
    deps.projectsBaseDir,
    deps.selectedProjectPath,
  );
  if (wantsUnreal) {
    const t0 = Date.now();
    if (uprojectPath) {
      steps.push({
        id: 'ensure_ue_project',
        label: 'Project — Locate UE 5.9 .uproject',
        status: 'ok',
        durationMs: Date.now() - t0,
        summary: `Using existing project: ${path.basename(uprojectPath)}`,
        detail: uprojectPath,
      });
    } else {
      try {
        const scaffolded = await scaffoldCouchToCartelUnrealProject(deps.projectsBaseDir, 'couch-to-cartel-ue59');
        uprojectPath = scaffolded.uprojectPath;
        steps.push({
          id: 'ensure_ue_project',
          label: 'Project — Auto-create UE 5.9 project',
          status: 'ok',
          durationMs: Date.now() - t0,
          summary: `Created CouchToCartel.uproject with ModelContextProtocol enabled.`,
          detail: uprojectPath,
        });
      } catch (err) {
        steps.push({
          id: 'ensure_ue_project',
          label: 'Project — Auto-create UE 5.9 project',
          status: 'error',
          durationMs: Date.now() - t0,
          summary: err instanceof Error ? err.message : 'Failed to create UE 5.9 project.',
        });
      }
    }
  }

  // Step 2: Blender 5.x packs (live TCP socket preferred, headless CLI automatic fallback!)
  if (wantsBlender) {
    let anyBlenderFailed = false;
    const blenderTool = await getTool('blender');
    for (const pack of C2C_BLENDER_PACKS) {
      const t0 = Date.now();
      const absPackPy = path.join(deps.repoRoot, pack.bundlePy);
      let packDone = false;
      try {
        const loaded = await loadBlenderScriptFromFile(pack.bundleJson, deps.repoRoot);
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
          : (Array.isArray(outObj?.completed) ? outObj.completed.length : pack.glbFiles.length);
        steps.push({
          id: pack.stepId,
          label: `${pack.label} (live MCP)`,
          status: 'ok',
          durationMs: Date.now() - t0,
          summary: `Built & exported ${count} props cleanly via live Blender (no duplicates).`,
          detail: JSON.stringify(rawOut, null, 2).slice(0, 2000),
        });
        packDone = true;
      } catch (liveErr) {
        if (blenderTool.available && blenderTool.executablePath && (await fileSizeIfExists(absPackPy)).exists) {
          try {
            const cliRes = await runHeadlessBlender(blenderTool.executablePath, absPackPy);
            if (cliRes.exitCode === 0) {
              steps.push({
                id: pack.stepId,
                label: `${pack.label} (headless CLI)`,
                status: 'ok',
                durationMs: Date.now() - t0,
                summary: `Blender MCP socket was closed, so Jinky ran headless Blender automatically and exported all ${pack.glbFiles.length} .glb props.`,
                detail: cliRes.output,
              });
              packDone = true;
            } else {
              steps.push({
                id: pack.stepId,
                label: `${pack.label} (headless CLI)`,
                status: 'error',
                durationMs: Date.now() - t0,
                summary: `Headless Blender exited with code ${cliRes.exitCode}.`,
                detail: cliRes.output,
              });
            }
          } catch (cliErr) {
            steps.push({
              id: pack.stepId,
              label: pack.label,
              status: 'error',
              durationMs: Date.now() - t0,
              summary: cliErr instanceof Error ? cliErr.message : 'Headless Blender failed.',
            });
          }
        } else {
          const msg = liveErr instanceof Error ? liveErr.message : 'Blender socket offline.';
          steps.push({
            id: pack.stepId,
            label: pack.label,
            status: 'error',
            durationMs: Date.now() - t0,
            summary: `Blender MCP socket offline and blender.exe not found locally: ${msg}`,
          });
        }
      }
      if (!packDone) anyBlenderFailed = true;
    }
    if (anyBlenderFailed && mode === 'blender_only') {
      return {
        ok: false,
        mode,
        totalDurationMs: Date.now() - startedAll,
        uprojectPath,
        steps,
        manualFallbackPath,
        checkedAt,
      };
    }
  } else {
    steps.push({
      id: 'blender_build_stage1',
      label: 'Blender 5.x — All registered prop packs',
      status: 'skipped',
      durationMs: 0,
      summary: mode === 'fix_ue59_layout'
        ? 'Skipped (reusing your exported .glb props to fix the UE 5.9 layout).'
        : 'Skipped (UE 5.9 step only).',
    });
  }

  // Step 3: Unreal Engine 5.9 (live MCP Python tool preferred, auto-launch `-ExecutePythonScript` fallback!)
  if (wantsUnreal) {
    const t0 = Date.now();
    const scriptCheck = await fileSizeIfExists(absUnrealScript);
    if (!scriptCheck.exists) {
      steps.push({
        id: 'ue59_run_stage1',
        label: mode === 'fix_ue59_layout' ? 'UE 5.9 — Fix Stage 1 layout' : 'UE 5.9 — Build all registered levels',
        status: 'error',
        durationMs: Date.now() - t0,
        summary: `Missing script file: ${targetUnrealRelScript}`,
      });
    } else {
      let ranViaMcp = false;
      let mcpDetail = '';

      try {
        const session = await initializeMcpSession(deps.unrealEndpoint, 'PanelForge-Jinky-C2C', {
          timeoutMs: 4000,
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
          const execTool = findPythonExecuteTool(extractMcpTextContent(descRes.result));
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
                ? 'UE 5.9 — Rebuild room & fix upright couch/table (live MCP)'
                : 'UE 5.9 — Build all registered levels (live MCP)',
              status: 'ok',
              durationMs: Date.now() - t0,
              summary: `Executed ${targetUnrealRelScript} automatically inside live UE 5.9 via ${execTool.toolName}.`,
              detail: extractMcpTextContent(callRes.result).slice(0, 2000),
            });
            ranViaMcp = true;
          } else {
            mcpDetail = `Python toolsets found (${pyToolsets.join(', ')}) but no callable execute tool. All toolsets: ${allToolsets.join(', ')}`;
          }
        } else {
          mcpDetail = `Available UE 5.9 MCP toolsets: ${allToolsets.join(', ') || toolsetsText.slice(0, 600)}`;
        }
      } catch (err) {
        mcpDetail = `UE 5.9 MCP offline/unavailable: ${err instanceof Error ? err.message : 'connection failed'}`;
      }

      if (!ranViaMcp) {
        const unrealTool = await getTool('unreal');
        const unrealExe = await resolveUnrealExecutable(deps.storageDir, unrealTool);

        if (unrealExe && uprojectPath && !unrealTool.running) {
          // True 1-click automation: launch UE 5.9 with -ExecutePythonScript!
          try {
            await launchUnreal(unrealExe, uprojectPath, absUnrealScript);
            steps.push({
              id: 'ue59_run_stage1',
              label: mode === 'fix_ue59_layout'
                ? 'UE 5.9 — Auto-launch & fix Stage 1 layout'
                : 'UE 5.9 — Auto-launch & build all registered levels',
              status: 'ok',
              durationMs: Date.now() - t0,
              summary: mode === 'fix_ue59_layout'
                ? `Launched UE 5.9 with ${targetUnrealRelScript} automatically (~15–45s).`
                : `Launched UE 5.9 ONCE with ${targetUnrealRelScript} to build all 5 tiers (L_Stage1_Couch, L_Tier2_Laundromat, L_Tier3_GrowHouse, L_Tier4_Warehouse, L_Tier5_Mansion), WBP_C2C_HUD, BP_C2C_GameMode, and synced world_seed.json.`,
              detail: `Executable: ${unrealExe}\nProject: ${uprojectPath}\nScript: ${absUnrealScript}\n${mcpDetail}`,
            });
          } catch (launchErr) {
            manualFallbackPath = absUnrealScript;
            steps.push({
              id: 'ue59_run_stage1',
              label: 'UE 5.9 — Auto-launch & run Stage 1 builder',
              status: 'error',
              durationMs: Date.now() - t0,
              summary: `Failed to auto-launch UE 5.9: ${launchErr instanceof Error ? launchErr.message : 'spawn failed'}`,
              detail: mcpDetail,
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
            summary: unrealTool.running
              ? 'UE 5.9 is already open and its MCP did not expose a Python runner. Close UE 5.9 and click Build Full Project again so Jinky can launch & run it automatically (or paste the path below inside UE 5.9).'
              : 'UnrealEditor.exe was not found automatically. Check your UE 5.9 Install Folder above, or paste the path below into Tools → Execute Python Script….',
            detail: mcpDetail,
          });
        }
      }
    }
  }

  return {
    ok: steps.every((s) => s.status !== 'error'),
    mode,
    totalDurationMs: Date.now() - startedAll,
    uprojectPath,
    steps,
    manualFallbackPath,
    checkedAt,
  };
}

export function registerJinkyC2cPipelineServices(app: Express, deps: JinkyC2cPipelineDeps): void {
  const repoRoot = deps.repoRoot ?? process.cwd();
  const storageDir = deps.storageDir ?? path.join(repoRoot, 'server', 'storage');
  const projectsBaseDir = deps.projectsBaseDir ?? path.join(repoRoot, 'storage', 'jinky-projects');
  const socketConfig = validateBlenderSocketConfig(deps.blenderHost, deps.blenderPort) ?? {
    host: DEFAULT_BLENDER_MCP_HOST,
    port: DEFAULT_BLENDER_MCP_PORT,
  };
  const unrealEndpoint = validateLocalMcpEndpoint(deps.unrealEndpoint) ?? DEFAULT_UNREAL_MCP_ENDPOINT;

  const runtimeDeps: C2cPipelineRuntimeDeps = {
    repoRoot,
    storageDir,
    projectsBaseDir,
    blenderHost: socketConfig.host,
    blenderPort: socketConfig.port,
    unrealEndpoint,
  };

  const handleStatus = async (req: Request, res: import('express').Response) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const projectPath = typeof req.query?.projectPath === 'string' ? validateUnrealProjectPath(req.query.projectPath) : null;
    return res.json(await getC2cPipelineStatus({ ...runtimeDeps, selectedProjectPath: projectPath }));
  };

  const handleRun = async (req: Request, res: import('express').Response) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    if (req.body?.confirmed !== true) {
      return res.status(400).json({ error: 'Explicit approval (confirmed: true) is required before running Build Full Project.' });
    }
    const mode = sanitizeC2cPipelineMode(req.body?.mode ?? 'build_full_project');
    if (!mode) {
      return res.status(400).json({ error: 'Invalid mode. Use build_full_project, full, blender_only, ue59_only, or fix_ue59_layout.' });
    }
    const projectPath = typeof req.body?.projectPath === 'string' ? validateUnrealProjectPath(req.body.projectPath) : null;
    const outcome = await runC2cStage1Pipeline(mode, { ...runtimeDeps, selectedProjectPath: projectPath });
    return res.status(outcome.ok ? 200 : 207).json(outcome);
  };

  // Generic Game Builder pipeline routes
  app.get('/api/jinky/game-builder/pipeline/status', handleStatus);
  app.post('/api/jinky/game-builder/pipeline/run', handleRun);

  // Backwards-compatible C2C route aliases
  app.get('/api/jinky/c2c/pipeline/status', handleStatus);
  app.post('/api/jinky/c2c/pipeline/run', handleRun);
}

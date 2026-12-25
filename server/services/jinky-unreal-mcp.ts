/**
 * Unreal Engine 5.9 MCP Bridge & Launcher service for Jinky.
 *
 * Security & trust boundaries:
 * - Local requests only (`isLocalRequest`).
 * - Loopback HTTP MCP endpoints ONLY via `validateLocalMcpEndpoint` (`127.0.0.1` / `localhost`).
 * - No shell execution: `spawn(..., args, { shell: false })`.
 * - Strict path validation for `.uproject` files and `UnrealEditor.exe` / install directory.
 * - Scaffolded starter project is strictly confined under `projectsBaseDir` using `path.resolve` + `path.sep`.
 * - Leaves `C:\Gina_AI`, `.gguf` models, and `llama-server.exe` strictly untouched.
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import type { Express, Request } from 'express';
import { MCP_MAX_RESPONSE_BYTES, MCP_PROTOCOL_VERSION, validateLocalMcpEndpoint } from './jinky-mcp-adapter.ts';
import { buildSyndicateGodotFiles, sanitizeSyndicatePipelineOptions } from './jinky-godot-syndicate.ts';
import { getExternalToolStatus } from './jinky-external-tools.ts';

export const DEFAULT_UNREAL_DIR = 'D:\\Epic Games\\UE_5.9';
export const DEFAULT_UNREAL_MCP_ENDPOINT = 'http://127.0.0.1:8000/mcp';
export const UNREAL_MCP_SERVER_NAME = 'Unreal Engine 5.9 MCP';
export const UNREAL_PROBE_TIMEOUT_MS = 2500;

const SAFE_PROJECT_SLUG_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const WINDOWS_ABS_RE = /^[a-zA-Z]:[\\/]/;

export interface UnrealMcpConfig {
  schemaVersion: 1;
  unrealDir: string;
  mcpEndpoint: string;
  projectPath: string;
  updatedAt: string | null;
}

export interface UnrealMcpProbeResult {
  reachable: boolean;
  health: 'online' | 'offline' | 'error';
  endpoint: string;
  toolCount: number;
  tools: string[];
  error: string | null;
  checkedAt: string;
}

export interface UnrealMcpStarterStep {
  step: number;
  title: string;
  prompt: string;
}

export interface JinkyUnrealMcpDeps {
  isLocalRequest: (req: Request) => boolean;
  storageDir?: string;
  projectsBaseDir?: string;
}

export function isAbsoluteCrossPlatformPath(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('-') || trimmed.includes('\0') || /[\r\n]/.test(trimmed)) return false;
  return path.isAbsolute(trimmed) || WINDOWS_ABS_RE.test(trimmed);
}

export function resolveUnrealEditorExeFromDir(installDirOrExe: string): string | null {
  const trimmed = installDirOrExe.trim();
  if (!isAbsoluteCrossPlatformPath(trimmed)) return null;
  const lower = trimmed.toLowerCase();
  if (lower.endsWith('unrealeditor.exe') || lower.endsWith('/unrealeditor')) {
    return trimmed;
  }
  const useWin = WINDOWS_ABS_RE.test(trimmed) || trimmed.includes('\\');
  if (useWin) {
    const clean = trimmed.replace(/[\\/]+$/, '');
    return `${clean}\\Engine\\Binaries\\Win64\\UnrealEditor.exe`;
  }
  return path.join(trimmed, 'Engine', 'Binaries', 'Linux', 'UnrealEditor');
}

export function validateUnrealInstallDir(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 320);
  if (!isAbsoluteCrossPlatformPath(trimmed)) return null;
  return trimmed.replace(/[\\/]+$/, '');
}

export function validateUnrealProjectPath(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().slice(0, 360);
  if (!trimmed) return '';
  if (!isAbsoluteCrossPlatformPath(trimmed)) return null;
  if (!trimmed.toLowerCase().endsWith('.uproject')) return null;
  return trimmed;
}

export function buildCouchToCartelUprojectJson(): string {
  return JSON.stringify(
    {
      FileVersion: 3,
      EngineAssociation: '5.9',
      Category: '',
      Description: 'Couch to Cartel — stylized diorama syndicate RPG built with Unreal Engine 5.9 MCP and Jinky.',
      Plugins: [
        {
          Name: 'ModelContextProtocol',
          Enabled: true,
        },
        {
          Name: 'ModelingToolsEditorMode',
          Enabled: true,
          TargetAllowList: ['Editor'],
        },
      ],
    },
    null,
    2,
  );
}

export function buildUnrealMcpStarterPrompts(): UnrealMcpStarterStep[] {
  return [
    {
      step: 1,
      title: 'Verify MCP tools',
      prompt: 'List the available Unreal Engine 5.9 MCP toolsets and confirm FabToolset and actor spawning are ready.',
    },
    {
      step: 2,
      title: 'Find free Stage 1 props on Fab',
      prompt: 'Search Fab for FREE stylized interior props: worn plaid sofa, pizza box, corner lamp, brick wall, wood floor, and rusty sedan.',
    },
    {
      step: 3,
      title: 'Build Stage 1 cutaway diorama',
      prompt: 'Create a warm cutaway room level called L_Stage1_Couch with dark slate backdrop, wood floor, two cutaway plaster walls, window, sofa, coffee table, lamp, and warm Lumen bounce lighting.',
    },
    {
      step: 4,
      title: 'Find free Stage 5 mansion props on Fab',
      prompt: 'Search Fab for FREE modern villa architecture, palm trees, swimming pool water material, luxury coupe, and helicopter.',
    },
    {
      step: 5,
      title: 'Build dark-slate HUD Widget Blueprint',
      prompt: 'Create WBP_C2C_HUD with top DIRTY CASH (green), CLEAN CASH (gold), segmented 8-bar HEAT LEVEL, PROPERTIES/RECRUITS/ROUTES/TURF WARS buttons, and bottom-left crew portrait cards.',
    },
  ];
}

function defaultConfig(): UnrealMcpConfig {
  return {
    schemaVersion: 1,
    unrealDir: process.env.UNREAL_PATH?.trim() || DEFAULT_UNREAL_DIR,
    mcpEndpoint: DEFAULT_UNREAL_MCP_ENDPOINT,
    projectPath: '',
    updatedAt: null,
  };
}

async function loadUnrealConfig(configPath: string): Promise<UnrealMcpConfig> {
  try {
    const raw = await fs.readFile(configPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<UnrealMcpConfig>;
    if (parsed.schemaVersion !== 1) return defaultConfig();
    const unrealDir = validateUnrealInstallDir(parsed.unrealDir) ?? defaultConfig().unrealDir;
    const mcpEndpoint = validateLocalMcpEndpoint(parsed.mcpEndpoint) ?? DEFAULT_UNREAL_MCP_ENDPOINT;
    const projectPath = validateUnrealProjectPath(parsed.projectPath) ?? '';
    return {
      schemaVersion: 1,
      unrealDir,
      mcpEndpoint,
      projectPath,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return defaultConfig();
  }
}

async function saveUnrealConfig(configPath: string, config: UnrealMcpConfig): Promise<void> {
  await fs.mkdir(path.dirname(configPath), { recursive: true });
  const tmp = `${configPath}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(config, null, 2), 'utf8');
  await fs.rename(tmp, configPath);
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(targetPath);
    return stat.isFile();
  } catch {
    return false;
  }
}

async function postMcpJsonRpc(endpoint: string, method: string, params: Record<string, unknown>, id: number): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UNREAL_PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${endpoint}`);
    }
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > MCP_MAX_RESPONSE_BYTES) {
      throw new Error('MCP response exceeded 256 KB safety limit.');
    }
    const parsed = JSON.parse(text) as { result?: unknown; error?: { message?: string } };
    if (parsed.error) {
      throw new Error(typeof parsed.error.message === 'string' ? parsed.error.message.slice(0, 240) : 'MCP JSON-RPC error');
    }
    return parsed.result;
  } finally {
    clearTimeout(timer);
  }
}

export async function probeUnrealMcpEndpoint(endpoint: string): Promise<UnrealMcpProbeResult> {
  const checkedAt = new Date().toISOString();
  const valid = validateLocalMcpEndpoint(endpoint);
  if (!valid) {
    return {
      reachable: false,
      health: 'error',
      endpoint,
      toolCount: 0,
      tools: [],
      error: 'Endpoint must be loopback HTTP (http://127.0.0.1:<port>/... or http://localhost:<port>/...).',
      checkedAt,
    };
  }
  try {
    await postMcpJsonRpc(
      valid,
      'initialize',
      {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'PanelForge-Jinky-UE59', version: '1.0.0' },
      },
      1,
    );
    const listRes = (await postMcpJsonRpc(valid, 'tools/list', {}, 2)) as { tools?: Array<{ name?: unknown }> } | null;
    const tools = Array.isArray(listRes?.tools)
      ? listRes.tools
          .map((t) => (typeof t?.name === 'string' ? t.name.trim() : ''))
          .filter(Boolean)
          .slice(0, 64)
      : [];
    return {
      reachable: true,
      health: 'online',
      endpoint: valid,
      toolCount: tools.length,
      tools,
      error: null,
      checkedAt,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to reach UE 5.9 MCP endpoint.';
    const offline = /abort|fetch failed|ECONNREFUSED|ECONNRESET/i.test(msg);
    return {
      reachable: false,
      health: offline ? 'offline' : 'error',
      endpoint: valid,
      toolCount: 0,
      tools: [],
      error: offline
        ? `UE 5.9 MCP server not responding at ${valid}. Open UE 5.9 with Model Context Protocol enabled and Auto Start Server on.`
        : msg.slice(0, 260),
      checkedAt,
    };
  }
}

export async function scaffoldCouchToCartelUnrealProject(
  projectsBaseDir: string,
  folderSlug = 'couch-to-cartel-ue59',
): Promise<{
  projectDir: string;
  uprojectPath: string;
  createdFiles: string[];
}> {
  const safeSlug = SAFE_PROJECT_SLUG_RE.test(folderSlug) ? folderSlug : 'couch-to-cartel-ue59';
  const resolvedBase = path.resolve(projectsBaseDir);
  const projectDir = path.resolve(resolvedBase, safeSlug);
  if (!projectDir.startsWith(resolvedBase + path.sep)) {
    throw new Error('Project folder escapes allowed base directory.');
  }

  const uprojectPath = path.join(projectDir, 'CouchToCartel.uproject');
  const dataDir = path.join(projectDir, 'Content', 'Data');
  const configDir = path.join(projectDir, 'Config');
  const docsDir = path.join(projectDir, 'Docs');

  await Promise.all([
    fs.mkdir(dataDir, { recursive: true }),
    fs.mkdir(configDir, { recursive: true }),
    fs.mkdir(docsDir, { recursive: true }),
  ]);

  const godotFiles = buildSyndicateGodotFiles(
    sanitizeSyndicatePipelineOptions({ title: 'Couch to Cartel' }),
  );
  const worldSeedJson = godotFiles['data/seed/world_seed.json'] ?? '{}';

  const engineIni = [
    '[/Script/Engine.RendererSettings]',
    'r.DynamicGlobalIlluminationMethod=1',
    'r.ReflectionMethod=1',
    'r.Shadow.Virtual.Enable=1',
    'r.AntiAliasingMethod=4',
    '',
    '[/Script/EngineSettings.GameMapsSettings]',
    'EditorStartupMap=/Engine/Maps/Templates/OpenWorld',
    '',
  ].join('\n');

  const readme = [
    '# Couch to Cartel — Unreal Engine 5.9 MCP Project',
    '',
    '## Quick Start',
    '1. Open `CouchToCartel.uproject` from **Jinky → Unreal 5.9 MCP → Launch UE 5.9** (or double-click it).',
    '2. Confirm the **Model Context Protocol** plugin is enabled under `Edit > Plugins`.',
    '3. Go to `Edit > Editor Preferences > Agentic Workflows > Model Context Protocol`, enable **Auto Start Server**, and verify endpoint `http://127.0.0.1:8000/mcp`.',
    '4. Back in PanelForge/Jinky, click **Check UE 5.9 & MCP** and **Register in MCP Adapter**, then allowlist the tools you want Jinky to run.',
    '5. Run the short step-by-step prompts in `Docs/JINKY_MCP_PROMPTS.md` using your local model (100% free & local).',
    '',
    '## Free Asset Tips',
    '- Ask Jinky to search **Fab** for **free** stylized interior/villa/vehicle packs using `FabToolset`.',
    '- Generate matching painted UI icons and crew portraits locally in **Jinkymark Render Studio (SD WebUI Forge)** and import them into `Content/UI/`.',
    '',
  ].join('\n');

  const promptsMd = [
    '# Jinky Local MCP Prompt Playbook (UE 5.9)',
    '',
    ...buildUnrealMcpStarterPrompts().map(
      (s) => `## Step ${s.step}: ${s.title}\n> ${s.prompt}\n`,
    ),
  ].join('\n');

  await Promise.all([
    fs.writeFile(uprojectPath, buildCouchToCartelUprojectJson(), 'utf8'),
    fs.writeFile(path.join(dataDir, 'world_seed.json'), worldSeedJson, 'utf8'),
    fs.writeFile(path.join(configDir, 'DefaultEngine.ini'), engineIni, 'utf8'),
    fs.writeFile(path.join(projectDir, 'README_UNREAL_MCP.md'), readme, 'utf8'),
    fs.writeFile(path.join(docsDir, 'JINKY_MCP_PROMPTS.md'), promptsMd, 'utf8'),
  ]);

  return {
    projectDir,
    uprojectPath,
    createdFiles: [
      'CouchToCartel.uproject',
      'Content/Data/world_seed.json',
      'Config/DefaultEngine.ini',
      'README_UNREAL_MCP.md',
      'Docs/JINKY_MCP_PROMPTS.md',
    ],
  };
}

async function ensureMcpServerRegistered(
  storageDir: string,
  endpoint: string,
): Promise<{ alreadyRegistered: boolean; serverId: string; endpoint: string }> {
  const mcpConfigPath = path.join(storageDir, 'jinky-mcp-config.json');
  let parsed: { schemaVersion: number; servers: Array<Record<string, unknown>> } = {
    schemaVersion: 1,
    servers: [],
  };
  try {
    const raw = await fs.readFile(mcpConfigPath, 'utf8');
    const loaded = JSON.parse(raw) as { schemaVersion?: number; servers?: unknown };
    if (loaded.schemaVersion === 1 && Array.isArray(loaded.servers)) {
      parsed = { schemaVersion: 1, servers: loaded.servers as Array<Record<string, unknown>> };
    }
  } catch {
    // Fresh MCP config file.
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
    name: UNREAL_MCP_SERVER_NAME,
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

export function registerJinkyUnrealMcpServices(app: Express, deps: JinkyUnrealMcpDeps): void {
  const storageDir = deps.storageDir ?? path.join(process.cwd(), 'server', 'storage');
  const configPath = path.join(storageDir, 'jinky-unreal-config.json');
  const projectsBaseDir =
    deps.projectsBaseDir ??
    (process.env.JINKY_PROJECTS_DIR?.trim()
      ? path.resolve(process.env.JINKY_PROJECTS_DIR.trim())
      : path.join(process.cwd(), 'server', 'storage', 'jinky-projects'));

  app.get('/api/jinky/unreal/status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const config = await loadUnrealConfig(configPath);
    const derivedExe = resolveUnrealEditorExeFromDir(config.unrealDir);
    const exeExistsOnDisk = derivedExe ? await fileExists(derivedExe) : false;
    const toolStatus = await getExternalToolStatus('unreal');
    const shouldProbe = req.query.probe === '1' || req.query.probe === 'true';
    const mcp = shouldProbe ? await probeUnrealMcpEndpoint(config.mcpEndpoint) : null;
    const executableFound = exeExistsOnDisk || toolStatus.available;
    const resolvedExe = exeExistsOnDisk && derivedExe ? derivedExe : toolStatus.executablePath ?? derivedExe;

    return res.json({
      config,
      editor: {
        executablePath: resolvedExe,
        available: executableFound,
        running: toolStatus.running,
        runningPids: toolStatus.runningPids,
        source: exeExistsOnDisk ? 'config' : toolStatus.source ?? 'default',
        reason: executableFound
          ? `Unreal Engine 5.9 ${toolStatus.running ? 'running' : 'ready'}: ${resolvedExe}`
          : `UnrealEditor.exe not found yet at ${resolvedExe ?? config.unrealDir}. Finish installing UE 5.9 or update the folder path.`,
      },
      mcp,
      starterPrompts: buildUnrealMcpStarterPrompts(),
    });
  });

  app.post('/api/jinky/unreal/config', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const current = await loadUnrealConfig(configPath);
    const nextDir = req.body?.unrealDir !== undefined ? validateUnrealInstallDir(req.body.unrealDir) : current.unrealDir;
    const nextEndpoint =
      req.body?.mcpEndpoint !== undefined ? validateLocalMcpEndpoint(req.body.mcpEndpoint) : current.mcpEndpoint;
    const nextProject =
      req.body?.projectPath !== undefined ? validateUnrealProjectPath(req.body.projectPath) : current.projectPath;

    if (!nextDir) {
      return res.status(400).json({ error: 'Provide a valid absolute UE 5.9 folder or UnrealEditor.exe path (for example D:\\Epic Games\\UE_5.9).' });
    }
    if (!nextEndpoint) {
      return res.status(400).json({ error: 'MCP endpoint must be loopback HTTP (for example http://127.0.0.1:8000/mcp).' });
    }
    if (nextProject === null) {
      return res.status(400).json({ error: 'Project path must be empty or an absolute path ending in .uproject.' });
    }

    const updated: UnrealMcpConfig = {
      schemaVersion: 1,
      unrealDir: nextDir,
      mcpEndpoint: nextEndpoint,
      projectPath: nextProject,
      updatedAt: new Date().toISOString(),
    };
    await saveUnrealConfig(configPath, updated);
    return res.json({ ok: true, config: updated });
  });

  app.post('/api/jinky/unreal/scaffold', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try {
      const slug = typeof req.body?.slug === 'string' ? req.body.slug.trim() : 'couch-to-cartel-ue59';
      const scaffold = await scaffoldCouchToCartelUnrealProject(projectsBaseDir, slug);
      const current = await loadUnrealConfig(configPath);
      const updated: UnrealMcpConfig = {
        ...current,
        projectPath: scaffold.uprojectPath,
        updatedAt: new Date().toISOString(),
      };
      await saveUnrealConfig(configPath, updated);
      return res.status(201).json({ ok: true, ...scaffold, config: updated });
    } catch (error) {
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not scaffold Couch to Cartel UE 5.9 project.',
      });
    }
  });

  app.post('/api/jinky/unreal/register-mcp', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try {
      const config = await loadUnrealConfig(configPath);
      const endpoint =
        typeof req.body?.mcpEndpoint === 'string'
          ? validateLocalMcpEndpoint(req.body.mcpEndpoint)
          : config.mcpEndpoint;
      if (!endpoint) {
        return res.status(400).json({ error: 'MCP endpoint must be loopback HTTP (http://127.0.0.1:8000/mcp).' });
      }
      const registered = await ensureMcpServerRegistered(storageDir, endpoint);
      return res.json({ ok: true, ...registered });
    } catch (error) {
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Could not register UE 5.9 MCP server.',
      });
    }
  });

  app.post('/api/jinky/unreal/launch', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    const config = await loadUnrealConfig(configPath);
    const dirOverride = req.body?.unrealDir !== undefined ? validateUnrealInstallDir(req.body.unrealDir) : config.unrealDir;
    if (!dirOverride) {
      return res.status(400).json({ error: 'Provide a valid absolute UE 5.9 install folder or UnrealEditor.exe path.' });
    }
    const candidateExe = resolveUnrealEditorExeFromDir(dirOverride);
    const toolStatus = await getExternalToolStatus('unreal');
    const exeExists = candidateExe ? await fileExists(candidateExe) : false;
    const executablePath = exeExists && candidateExe ? candidateExe : toolStatus.available ? toolStatus.executablePath : null;

    if (!executablePath) {
      return res.status(404).json({
        error: `UnrealEditor.exe was not found at ${candidateExe ?? dirOverride}. Finish installing UE 5.9 or update the install folder path.`,
      });
    }

    const requestedProject =
      req.body?.projectPath !== undefined ? validateUnrealProjectPath(req.body.projectPath) : config.projectPath;
    if (requestedProject === null) {
      return res.status(400).json({ error: 'Project path must be empty or an absolute path ending in .uproject.' });
    }

    const args: string[] = [];
    if (requestedProject) {
      const projExists = await fileExists(requestedProject);
      if (!projExists) {
        return res.status(404).json({ error: `Project file not found: ${requestedProject}` });
      }
      args.push(requestedProject);
    }

    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const child = spawn(executablePath, args, {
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
      return res.json({
        ok: true,
        executablePath,
        projectPath: requestedProject || null,
        mcpEndpoint: config.mcpEndpoint,
        message: requestedProject
          ? `Launched Unreal Engine 5.9 with ${path.basename(requestedProject)}. MCP will listen on ${config.mcpEndpoint} once loaded.`
          : `Launched Unreal Engine 5.9. MCP will listen on ${config.mcpEndpoint} once a project with the plugin opens.`,
      });
    } catch (error) {
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to launch Unreal Engine 5.9.',
      });
    }
  });
}

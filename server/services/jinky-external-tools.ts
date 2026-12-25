import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { resolveBlenderExecutablePath } from './jinky-blender-presets.ts';

const execFileAsync = promisify(execFile);

export const EXTERNAL_TOOL_IDS = ['blender', 'godot', 'unreal', 'pixelorama', 'krita', 'vscode'] as const;
export type ExternalToolId = (typeof EXTERNAL_TOOL_IDS)[number];

export interface ExternalToolStatus {
  id: ExternalToolId;
  name: string;
  role: string;
  envVar: string;
  available: boolean;
  executablePath?: string;
  source?: 'env' | 'env-dir' | 'windows-default' | 'path';
  running: boolean;
  runningPids: number[];
  managedByPanelForge: boolean;
  reason: string;
}

export interface PhaserLibraryStatus {
  available: boolean;
  envVar: 'PHASER_JS_PATH';
  dropInFolder: string;
  fileName?: string;
  filePath?: string;
  publicUrl?: string;
  sizeBytes?: number;
  source?: 'env' | 'public-vendor';
  reason: string;
}

export interface ExternalToolsStatusResponse {
  platform: NodeJS.Platform;
  checkedAt: string;
  tools: ExternalToolStatus[];
  phaser: PhaserLibraryStatus;
}

export interface ToolActionResult {
  ok: boolean;
  toolId: ExternalToolId;
  name: string;
  message: string;
  executablePath?: string;
  alreadyRunning?: boolean;
  closedPids?: number[];
  stillRunning?: boolean;
  closedOthers?: Array<{ toolId: ExternalToolId; name: string; closedPids: number[]; stillRunning: boolean }>;
}

export type ExternalToolCommand =
  | { action: 'status' }
  | { action: 'open'; toolId: ExternalToolId }
  | { action: 'close'; toolId: ExternalToolId; force?: boolean }
  | { action: 'switch'; toolId: ExternalToolId }
  | { action: 'close-all' };

interface RunningProcessEntry {
  pid: number;
  name: string;
}

const managedToolPids = new Map<ExternalToolId, Set<number>>();

const TOOL_META: Record<
  ExternalToolId,
  { name: string; role: string; envVar: string; exampleWin: string }
> = {
  blender: {
    name: 'Blender 5.3',
    role: '3D modelling & .glb exports',
    envVar: 'BLENDER_PATH',
    exampleWin: 'C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe',
  },
  godot: {
    name: 'Godot 4.8',
    role: 'Indie 2D/3D game engine (GDScript)',
    envVar: 'GODOT_PATH',
    exampleWin: 'C:\\Tools\\Godot\\Godot_v4.8-stable_win64.exe',
  },
  unreal: {
    name: 'Unreal Engine 5.9',
    role: '3D engine & built-in MCP server (127.0.0.1:8000/mcp)',
    envVar: 'UNREAL_PATH',
    exampleWin: 'D:\\Epic Games\\UE_5.9\\Engine\\Binaries\\Win64\\UnrealEditor.exe',
  },
  pixelorama: {
    name: 'Pixelorama',
    role: 'Pixel art & PNG spritesheets',
    envVar: 'PIXELORAMA_PATH',
    exampleWin: 'C:\\Tools\\Pixelorama\\Pixelorama.exe',
  },
  krita: {
    name: 'Krita',
    role: '2D illustrations, textures & UI art',
    envVar: 'KRITA_PATH',
    exampleWin: 'C:\\Program Files\\Krita (x64)\\bin\\krita.exe',
  },
  vscode: {
    name: 'VS Code',
    role: 'Multi-file code editor',
    envVar: 'VSCODE_PATH',
    exampleWin: 'C:\\Users\\<you>\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe',
  },
};

export function isExternalToolId(value: unknown): value is ExternalToolId {
  return typeof value === 'string' && (EXTERNAL_TOOL_IDS as readonly string[]).includes(value);
}

function trackManagedPid(toolId: ExternalToolId, pid: number): void {
  if (!Number.isInteger(pid) || pid <= 0) return;
  let set = managedToolPids.get(toolId);
  if (!set) {
    set = new Set<number>();
    managedToolPids.set(toolId, set);
  }
  set.add(pid);
}

function untrackManagedPid(toolId: ExternalToolId, pid: number): void {
  const set = managedToolPids.get(toolId);
  if (!set) return;
  set.delete(pid);
  if (set.size === 0) managedToolPids.delete(toolId);
}

export function parseWindowsTasklistCsv(stdout: string): RunningProcessEntry[] {
  const results: RunningProcessEntry[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || !line.startsWith('"')) continue;
    const match = /^"([^"]+)","(\d+)"/.exec(line);
    if (!match) continue;
    const name = match[1].trim();
    const pid = Number(match[2]);
    if (name && Number.isInteger(pid) && pid > 0) {
      results.push({ name, pid });
    }
  }
  return results;
}

export function parsePosixPsOutput(stdout: string): RunningProcessEntry[] {
  const results: RunningProcessEntry[] = [];
  for (const rawLine of stdout.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = /^(\d+)\s+(.+)$/.exec(line);
    if (!match) continue;
    const pid = Number(match[1]);
    const name = path.basename(match[2].trim());
    if (name && Number.isInteger(pid) && pid > 0) {
      results.push({ name, pid });
    }
  }
  return results;
}

export function processNameMatchesTool(toolId: ExternalToolId, processName: string): boolean {
  const lower = path.basename(processName).toLowerCase();
  switch (toolId) {
    case 'blender':
      return lower === 'blender.exe' || lower === 'blender';
    case 'godot':
      return (
        (lower.startsWith('godot') && lower.endsWith('.exe') && !lower.includes('_console')) ||
        lower === 'godot' ||
        lower === 'godot4'
      );
    case 'unreal':
      return (
        lower === 'unrealeditor.exe' ||
        lower === 'unrealeditor-cmd.exe' ||
        lower === 'unrealeditor-win64-debug.exe' ||
        lower === 'unrealeditor' ||
        lower === 'unrealeditor-linux-shipping'
      );
    case 'pixelorama':
      return (
        (lower.startsWith('pixelorama') && lower.endsWith('.exe')) ||
        lower === 'pixelorama'
      );
    case 'krita':
      return lower === 'krita.exe' || lower === 'krita';
    case 'vscode':
      return lower === 'code.exe' || lower === 'code' || lower === 'code-oss';
  }
}

async function listRunningProcesses(): Promise<RunningProcessEntry[]> {
  try {
    if (process.platform === 'win32') {
      const { stdout } = await execFileAsync('tasklist', ['/FO', 'CSV', '/NH'], {
        timeout: 4_000,
        windowsHide: true,
        maxBuffer: 2 * 1024 * 1024,
      });
      return parseWindowsTasklistCsv(stdout);
    }
    const { stdout } = await execFileAsync('ps', ['-eo', 'pid=,comm='], {
      timeout: 4_000,
      maxBuffer: 2 * 1024 * 1024,
    });
    return parsePosixPsOutput(stdout);
  } catch {
    return [];
  }
}

async function getRunningPidsForTool(
  toolId: ExternalToolId,
  snapshot?: RunningProcessEntry[],
): Promise<{ pids: number[]; managed: boolean }> {
  const processes = snapshot ?? (await listRunningProcesses());
  const alivePidSet = new Set(processes.map((entry) => entry.pid));
  const managedSet = managedToolPids.get(toolId);
  if (managedSet && processes.length > 0) {
    for (const pid of [...managedSet]) {
      if (!alivePidSet.has(pid)) managedSet.delete(pid);
    }
    if (managedSet.size === 0) managedToolPids.delete(toolId);
  }

  const matched = new Set<number>();
  for (const entry of processes) {
    if (processNameMatchesTool(toolId, entry.name)) {
      matched.add(entry.pid);
    }
  }
  const activeManaged = managedToolPids.get(toolId);
  const managed = Boolean(activeManaged && activeManaged.size > 0);
  if (activeManaged) {
    for (const pid of activeManaged) matched.add(pid);
  }
  return { pids: [...matched].sort((a, b) => a - b), managed };
}

async function isExistingFile(filePath: string): Promise<boolean> {
  try {
    const stat = await fs.stat(filePath);
    return stat.isFile();
  } catch {
    return false;
  }
}

async function findExecutableInDir(
  dirPath: string,
  matcher: (entryName: string) => boolean,
): Promise<string | null> {
  try {
    const stat = await fs.stat(dirPath);
    if (!stat.isDirectory()) return null;
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.isFile() && matcher(entry.name))
      .map((entry) => entry.name)
      .sort((a, b) => b.localeCompare(a, undefined, { numeric: true, sensitivity: 'base' }));
    if (files.length === 0) return null;
    return path.join(dirPath, files[0]);
  } catch {
    return null;
  }
}

async function findExecutableOnPath(candidateNames: string[]): Promise<string | null> {
  const rawPath = process.env.PATH ?? process.env.Path ?? '';
  if (!rawPath) return null;
  const dirs = rawPath.split(path.delimiter).map((dir) => dir.trim()).filter(Boolean);
  for (const dir of dirs) {
    for (const name of candidateNames) {
      const candidate = path.join(dir, name);
      if (await isExistingFile(candidate)) return candidate;
    }
  }
  return null;
}

function getToolMatchers(toolId: Exclude<ExternalToolId, 'blender'>): {
  fileMatcher: (name: string) => boolean;
  windowsDirs: string[];
  windowsFiles: string[];
  pathNames: string[];
} {
  const localAppData = process.env.LOCALAPPDATA?.trim();
  const programFiles = process.env.ProgramFiles?.trim() || 'C:\\Program Files';
  switch (toolId) {
    case 'godot':
      return {
        fileMatcher: (name) => {
          const lower = name.toLowerCase();
          return (
            lower.includes('godot') &&
            (lower.endsWith('.exe') || process.platform !== 'win32') &&
            !lower.includes('_console') &&
            !lower.endsWith('.pck') &&
            !lower.endsWith('.zip')
          );
        },
        windowsDirs: [
          'C:\\Tools\\Godot',
          'C:\\Tools\\Godbot',
          path.join(programFiles, 'Godot'),
        ],
        windowsFiles: [],
        pathNames: process.platform === 'win32' ? ['godot.exe', 'godot4.exe'] : ['godot', 'godot4'],
      };
    case 'unreal':
      return {
        fileMatcher: (name) => {
          const lower = name.toLowerCase();
          return lower === 'unrealeditor.exe' || (process.platform !== 'win32' && lower === 'unrealeditor');
        },
        windowsDirs: [
          'D:\\Epic Games\\UE_5.9\\Engine\\Binaries\\Win64',
          path.join(programFiles, 'Epic Games', 'UE_5.9', 'Engine', 'Binaries', 'Win64'),
          'D:\\Epic Games\\UE_5.8\\Engine\\Binaries\\Win64',
          path.join(programFiles, 'Epic Games', 'UE_5.8', 'Engine', 'Binaries', 'Win64'),
        ],
        windowsFiles: [
          'D:\\Epic Games\\UE_5.9\\Engine\\Binaries\\Win64\\UnrealEditor.exe',
          path.join(programFiles, 'Epic Games', 'UE_5.9', 'Engine', 'Binaries', 'Win64', 'UnrealEditor.exe'),
          'D:\\Epic Games\\UE_5.8\\Engine\\Binaries\\Win64\\UnrealEditor.exe',
          path.join(programFiles, 'Epic Games', 'UE_5.8', 'Engine', 'Binaries', 'Win64', 'UnrealEditor.exe'),
        ],
        pathNames: process.platform === 'win32' ? ['UnrealEditor.exe'] : ['UnrealEditor'],
      };
    case 'pixelorama':
      return {
        fileMatcher: (name) => {
          const lower = name.toLowerCase();
          return (
            lower.includes('pixelorama') &&
            (lower.endsWith('.exe') || process.platform !== 'win32') &&
            !lower.endsWith('.pck') &&
            !lower.endsWith('.zip')
          );
        },
        windowsDirs: [
          'C:\\Tools\\Pixelorama',
          path.join(programFiles, 'Pixelorama'),
        ],
        windowsFiles: [
          'C:\\Tools\\Pixelorama\\Pixelorama.exe',
          path.join(programFiles, 'Pixelorama', 'Pixelorama.exe'),
        ],
        pathNames: process.platform === 'win32' ? ['Pixelorama.exe', 'pixelorama.exe'] : ['pixelorama'],
      };
    case 'krita':
      return {
        fileMatcher: (name) => {
          const lower = name.toLowerCase();
          return lower === 'krita.exe' || (process.platform !== 'win32' && lower === 'krita');
        },
        windowsDirs: [
          path.join(programFiles, 'Krita (x64)', 'bin'),
          path.join(programFiles, 'Krita', 'bin'),
        ],
        windowsFiles: [
          path.join(programFiles, 'Krita (x64)', 'bin', 'krita.exe'),
          path.join(programFiles, 'Krita', 'bin', 'krita.exe'),
        ],
        pathNames: process.platform === 'win32' ? ['krita.exe'] : ['krita'],
      };
    case 'vscode':
      return {
        fileMatcher: (name) => {
          const lower = name.toLowerCase();
          return lower === 'code.exe' || (process.platform !== 'win32' && lower === 'code');
        },
        windowsDirs: [
          ...(localAppData ? [path.join(localAppData, 'Programs', 'Microsoft VS Code')] : []),
          path.join(programFiles, 'Microsoft VS Code'),
        ],
        windowsFiles: [
          ...(localAppData ? [path.join(localAppData, 'Programs', 'Microsoft VS Code', 'Code.exe')] : []),
          path.join(programFiles, 'Microsoft VS Code', 'Code.exe'),
        ],
        pathNames: process.platform === 'win32' ? ['Code.exe'] : ['code'],
      };
  }
}

export async function resolveExternalToolPath(
  toolId: ExternalToolId,
): Promise<
  | { ok: true; executablePath: string; source: 'env' | 'env-dir' | 'windows-default' | 'path' }
  | { ok: false; reason: string }
> {
  if (toolId === 'blender') {
    return resolveBlenderExecutablePath();
  }

  const meta = TOOL_META[toolId];
  const matcher = getToolMatchers(toolId);
  const configured = process.env[meta.envVar]?.trim();

  if (configured) {
    if (!path.isAbsolute(configured)) {
      return {
        ok: false,
        reason: `Set ${meta.envVar} to an absolute executable or install folder path (for example ${meta.exampleWin}).`,
      };
    }
    try {
      const stat = await fs.stat(configured);
      if (stat.isFile()) {
        return { ok: true, executablePath: configured, source: 'env' };
      }
      if (stat.isDirectory()) {
        const direct = await findExecutableInDir(configured, matcher.fileMatcher);
        if (direct) return { ok: true, executablePath: direct, source: 'env-dir' };
        if (toolId === 'unreal') {
          const nestedWin64 = path.join(configured, 'Engine', 'Binaries', 'Win64');
          const nested = await findExecutableInDir(nestedWin64, matcher.fileMatcher);
          if (nested) return { ok: true, executablePath: nested, source: 'env-dir' };
        }
        return {
          ok: false,
          reason: `Configured ${meta.envVar} folder does not contain a ${meta.name} executable.`,
        };
      }
      return { ok: false, reason: `Configured ${meta.envVar} is neither a file nor a directory.` };
    } catch {
      return { ok: false, reason: `Configured ${meta.name} path in ${meta.envVar} was not found.` };
    }
  }

  if (process.platform === 'win32') {
    for (const candidate of matcher.windowsFiles) {
      if (await isExistingFile(candidate)) {
        return { ok: true, executablePath: candidate, source: 'windows-default' };
      }
    }
    for (const dir of matcher.windowsDirs) {
      const found = await findExecutableInDir(dir, matcher.fileMatcher);
      if (found) {
        return { ok: true, executablePath: found, source: 'windows-default' };
      }
    }
  }

  const onPath = await findExecutableOnPath(matcher.pathNames);
  if (onPath) {
    return { ok: true, executablePath: onPath, source: 'path' };
  }

  return {
    ok: false,
    reason: `Not detected automatically. Set ${meta.envVar} in .env (for example ${meta.exampleWin}).`,
  };
}

export async function getExternalToolStatus(
  toolId: ExternalToolId,
  processSnapshot?: RunningProcessEntry[],
): Promise<ExternalToolStatus> {
  const meta = TOOL_META[toolId];
  const [resolved, runningInfo] = await Promise.all([
    resolveExternalToolPath(toolId),
    getRunningPidsForTool(toolId, processSnapshot),
  ]);
  const running = runningInfo.pids.length > 0;

  if (!resolved.ok) {
    return {
      id: toolId,
      name: meta.name,
      role: meta.role,
      envVar: meta.envVar,
      available: false,
      running,
      runningPids: runningInfo.pids,
      managedByPanelForge: runningInfo.managed,
      reason: resolved.reason,
    };
  }
  const sourceLabel =
    resolved.source === 'windows-default'
      ? 'detected at default Windows path'
      : resolved.source === 'path'
        ? 'detected on PATH'
        : `configured via ${meta.envVar}`;
  return {
    id: toolId,
    name: meta.name,
    role: meta.role,
    envVar: meta.envVar,
    available: true,
    executablePath: resolved.executablePath,
    source: resolved.source,
    running,
    runningPids: runningInfo.pids,
    managedByPanelForge: runningInfo.managed,
    reason: `${meta.name} ${running ? 'running' : 'ready'} (${sourceLabel}): ${resolved.executablePath}`,
  };
}

export async function resolvePhaserLibraryStatus(repoRoot = process.cwd()): Promise<PhaserLibraryStatus> {
  const dropInFolder = path.join('public', 'vendor', 'phaser');
  const configured = process.env.PHASER_JS_PATH?.trim();

  if (configured) {
    if (!path.isAbsolute(configured)) {
      return {
        available: false,
        envVar: 'PHASER_JS_PATH',
        dropInFolder,
        reason: 'Set PHASER_JS_PATH to an absolute path to phaser.min.js or phaser.js.',
      };
    }
    try {
      const stat = await fs.stat(configured);
      if (stat.isFile() && /\.js$/i.test(configured)) {
        return {
          available: true,
          envVar: 'PHASER_JS_PATH',
          dropInFolder,
          fileName: path.basename(configured),
          filePath: configured,
          sizeBytes: stat.size,
          source: 'env',
          reason: `Local Phaser file configured via PHASER_JS_PATH (${(stat.size / 1024).toFixed(0)} KB).`,
        };
      }
      return {
        available: false,
        envVar: 'PHASER_JS_PATH',
        dropInFolder,
        reason: 'PHASER_JS_PATH must point to an existing .js file.',
      };
    } catch {
      return {
        available: false,
        envVar: 'PHASER_JS_PATH',
        dropInFolder,
        reason: 'Configured PHASER_JS_PATH file was not found.',
      };
    }
  }

  const vendorDir = path.join(repoRoot, 'public', 'vendor', 'phaser');
  for (const name of ['phaser.min.js', 'phaser.js']) {
    const fullPath = path.join(vendorDir, name);
    try {
      const stat = await fs.stat(fullPath);
      if (stat.isFile()) {
        return {
          available: true,
          envVar: 'PHASER_JS_PATH',
          dropInFolder,
          fileName: name,
          filePath: fullPath,
          publicUrl: `/vendor/phaser/${name}`,
          sizeBytes: stat.size,
          source: 'public-vendor',
          reason: `Offline Phaser file ready at /vendor/phaser/${name} (${(stat.size / 1024).toFixed(0)} KB).`,
        };
      }
    } catch {
      // Try next candidate filename.
    }
  }

  return {
    available: false,
    envVar: 'PHASER_JS_PATH',
    dropInFolder,
    reason: 'Optional: drop phaser.min.js (or phaser.js) into public/vendor/phaser/ for offline browser games.',
  };
}

export async function getAllExternalToolsStatus(): Promise<ExternalToolsStatusResponse> {
  const processSnapshot = await listRunningProcesses();
  const [tools, phaser] = await Promise.all([
    Promise.all(EXTERNAL_TOOL_IDS.map((id) => getExternalToolStatus(id, processSnapshot))),
    resolvePhaserLibraryStatus(),
  ]);
  return {
    platform: process.platform,
    checkedAt: new Date().toISOString(),
    tools,
    phaser,
  };
}

export async function launchExternalTool(
  toolId: ExternalToolId,
  options: { closeOthers?: boolean } = {},
): Promise<ToolActionResult> {
  const meta = TOOL_META[toolId];
  const resolved = await resolveExternalToolPath(toolId);
  if (!resolved.ok) {
    throw new Error(resolved.reason);
  }

  const closedOthers: Array<{ toolId: ExternalToolId; name: string; closedPids: number[]; stillRunning: boolean }> = [];
  if (options.closeOthers) {
    const snapshot = await listRunningProcesses();
    for (const otherId of EXTERNAL_TOOL_IDS) {
      if (otherId === toolId) continue;
      const otherInfo = await getRunningPidsForTool(otherId, snapshot);
      if (otherInfo.pids.length === 0) continue;
      const closeRes = await closeExternalTool(otherId, { force: false });
      closedOthers.push({
        toolId: otherId,
        name: TOOL_META[otherId].name,
        closedPids: closeRes.closedPids ?? [],
        stillRunning: Boolean(closeRes.stillRunning),
      });
    }
  }

  const currentRunning = await getRunningPidsForTool(toolId);
  if (currentRunning.pids.length > 0) {
    const closedSuffix = closedOthers.length > 0
      ? ` Closed ${closedOthers.map((entry) => entry.name).join(', ')}.`
      : '';
    return {
      ok: true,
      toolId,
      name: meta.name,
      executablePath: resolved.executablePath,
      alreadyRunning: true,
      closedOthers,
      message: `${meta.name} is already running.${closedSuffix}`,
    };
  }

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const child = spawn(resolved.executablePath, [], {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      shell: false,
    });
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      reject(new Error(`Could not launch ${meta.name}: ${error.message}`));
    });
    child.once('spawn', () => {
      if (settled) return;
      settled = true;
      if (child.pid) {
        const pid = child.pid;
        trackManagedPid(toolId, pid);
        child.once('exit', () => untrackManagedPid(toolId, pid));
      }
      child.unref();
      resolve();
    });
  });

  const closedSuffix = closedOthers.length > 0
    ? ` Closed ${closedOthers.map((entry) => entry.name).join(', ')}.`
    : '';
  return {
    ok: true,
    toolId,
    name: meta.name,
    executablePath: resolved.executablePath,
    alreadyRunning: false,
    closedOthers,
    message: `Opened ${meta.name} (${resolved.executablePath}).${closedSuffix}`,
  };
}

export async function closeExternalTool(
  toolId: ExternalToolId,
  options: { force?: boolean } = {},
): Promise<ToolActionResult> {
  const meta = TOOL_META[toolId];
  const force = options.force === true;
  const runningInfo = await getRunningPidsForTool(toolId);

  if (runningInfo.pids.length === 0) {
    return {
      ok: true,
      toolId,
      name: meta.name,
      closedPids: [],
      stillRunning: false,
      message: `${meta.name} is not currently running.`,
    };
  }

  for (const pid of runningInfo.pids) {
    try {
      if (process.platform === 'win32') {
        const args = force ? ['/PID', String(pid), '/T', '/F'] : ['/PID', String(pid)];
        await execFileAsync('taskkill', args, { timeout: 5_000, windowsHide: true });
      } else {
        process.kill(pid, force ? 'SIGKILL' : 'SIGTERM');
      }
      if (force) untrackManagedPid(toolId, pid);
    } catch {
      // Process may have exited between listing and close, or refused a graceful close while showing a save prompt.
    }
  }

  // Wait briefly so graceful closes complete before checking honest remaining state.
  await new Promise((resolve) => setTimeout(resolve, force ? 250 : 600));
  const after = await getRunningPidsForTool(toolId);
  const closedPids = runningInfo.pids.filter((pid) => !after.pids.includes(pid));
  const stillRunning = after.pids.length > 0;

  return {
    ok: true,
    toolId,
    name: meta.name,
    closedPids,
    stillRunning,
    message: stillRunning
      ? `Sent ${force ? 'force-close' : 'close'} request to ${meta.name}, but it is still running (check for a save prompt or use Force close).`
      : `Closed ${meta.name}.`,
  };
}

export async function closeAllExternalTools(options: { force?: boolean } = {}): Promise<{
  ok: true;
  results: ToolActionResult[];
  message: string;
}> {
  const snapshot = await listRunningProcesses();
  const runningToolIds: ExternalToolId[] = [];
  for (const id of EXTERNAL_TOOL_IDS) {
    const info = await getRunningPidsForTool(id, snapshot);
    if (info.pids.length > 0) runningToolIds.push(id);
  }
  if (runningToolIds.length === 0) {
    return {
      ok: true,
      results: [],
      message: 'No creative tools are currently running.',
    };
  }
  const results = await Promise.all(runningToolIds.map((id) => closeExternalTool(id, options)));
  const closedNames = results.filter((r) => !r.stillRunning).map((r) => r.name);
  const remainingNames = results.filter((r) => r.stillRunning).map((r) => r.name);
  const parts: string[] = [];
  if (closedNames.length > 0) parts.push(`Closed ${closedNames.join(', ')}`);
  if (remainingNames.length > 0) parts.push(`still running (save prompt?): ${remainingNames.join(', ')}`);
  return {
    ok: true,
    results,
    message: `${parts.join('; ')}.`,
  };
}

function normalizeToolAlias(raw: string): ExternalToolId | null {
  const lower = raw.trim().toLowerCase();
  if (/^blender(?:\s*5(?:\.\d+)?)?$/.test(lower)) return 'blender';
  if (/^godot(?:\s*4(?:\.\d+)?)?$/.test(lower)) return 'godot';
  if (/^(?:unreal(?:\s*engine)?(?:\s*5(?:\.\d+)?)?|ue(?:\s*5(?:\.\d+)?)?)$/.test(lower)) return 'unreal';
  if (/^pixelorama$/.test(lower)) return 'pixelorama';
  if (/^krita$/.test(lower)) return 'krita';
  if (/^(?:vs\s*code|vscode|visual\s*studio\s*code)$/.test(lower)) return 'vscode';
  return null;
}

const TOOL_ALIAS_PATTERN = 'blender(?:\\s*5(?:\\.\\d+)?)?|godot(?:\\s*4(?:\\.\\d+)?)?|unreal(?:\\s*engine)?(?:\\s*5(?:\\.\\d+)?)?|ue(?:\\s*5(?:\\.\\d+)?)?|pixelorama|krita|vs\\s*code|vscode|visual\\s*studio\\s*code';

/**
 * Matches only short, explicit lifecycle commands for the allowlisted creative tools
 * so normal coding prompts (e.g. "write a Godot player script") always go to the LLM.
 */
export function matchExternalToolCommand(rawInput: string): ExternalToolCommand | null {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 80 || trimmed.includes('\n')) return null;

  const cleaned = trimmed
    .replace(/^(?:jinky[,\s]+)?(?:please\s+|can\s+you\s+|could\s+you\s+)?/i, '')
    .replace(/[.!?]+$/, '')
    .trim();

  if (/^\/tools$|^check\s+(?:installed\s+)?tools$|^(?:which|what)\s+tools\s+are\s+(?:open|running)$|^tool\s+status$/i.test(cleaned)) {
    return { action: 'status' };
  }

  if (/^(?:close|quit|exit|stop)\s+all\s+(?:creative\s+)?(?:tools|apps)$|^\/tool\s+close-all$/i.test(cleaned)) {
    return { action: 'close-all' };
  }

  const switchMatch = new RegExp(`^(?:switch\\s+to|only\\s+keep|use\\s+only|\\\/tool\\s+switch)\\s+(${TOOL_ALIAS_PATTERN})(?:\\s+open|\\s+only)?$`, 'i').exec(cleaned);
  if (switchMatch) {
    const toolId = normalizeToolAlias(switchMatch[1]);
    if (toolId) return { action: 'switch', toolId };
  }

  const openMatch = new RegExp(`^(?:open|launch|start|run|\\\/tool\\s+open)\\s+(${TOOL_ALIAS_PATTERN})$`, 'i').exec(cleaned);
  if (openMatch) {
    const toolId = normalizeToolAlias(openMatch[1]);
    if (toolId) return { action: 'open', toolId };
  }

  const closeMatch = new RegExp(`^(?:(force)\\s+)?(?:close|quit|exit|stop|kill|\\\/tool\\s+close)\\s+(${TOOL_ALIAS_PATTERN})$`, 'i').exec(cleaned);
  if (closeMatch) {
    const toolId = normalizeToolAlias(closeMatch[2]);
    if (toolId) return { action: 'close', toolId, force: Boolean(closeMatch[1]) };
  }

  return null;
}

export async function executeExternalToolCommand(
  command: ExternalToolCommand,
): Promise<{ ok: boolean; action: ExternalToolCommand['action']; message: string }> {
  try {
    if (command.action === 'status') {
      const status = await getAllExternalToolsStatus();
      const lines = status.tools.map((tool) => {
        const state = !tool.available
          ? 'Not found'
          : tool.running
            ? 'Running'
            : 'Installed (closed)';
        return `- **${tool.name}**: ${state}`;
      });
      lines.push(`- **Phaser 4 (offline JS)**: ${status.phaser.available ? `Ready (\`${status.phaser.publicUrl ?? status.phaser.fileName}\`)` : 'Not placed in `public/vendor/phaser/` yet'}`);
      return {
        ok: true,
        action: 'status',
        message: `Creative toolchain status:\n${lines.join('\n')}\n\nSay things like \`open godot\`, \`switch to pixelorama\`, \`close krita\`, or \`close all tools\`.`,
      };
    }
    if (command.action === 'close-all') {
      const result = await closeAllExternalTools();
      return { ok: true, action: 'close-all', message: result.message };
    }
    if (command.action === 'switch') {
      const result = await launchExternalTool(command.toolId, { closeOthers: true });
      return { ok: true, action: 'switch', message: result.message };
    }
    if (command.action === 'open') {
      const result = await launchExternalTool(command.toolId);
      return { ok: true, action: 'open', message: result.message };
    }
    const result = await closeExternalTool(command.toolId, { force: command.force });
    return { ok: true, action: 'close', message: result.message };
  } catch (error) {
    return {
      ok: false,
      action: command.action,
      message: error instanceof Error ? error.message : 'Creative tool command failed.',
    };
  }
}

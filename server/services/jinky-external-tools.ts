import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { resolveBlenderExecutablePath } from './jinky-blender-presets.ts';

export const EXTERNAL_TOOL_IDS = ['blender', 'godot', 'pixelorama', 'krita', 'vscode'] as const;
export type ExternalToolId = (typeof EXTERNAL_TOOL_IDS)[number];

export interface ExternalToolStatus {
  id: ExternalToolId;
  name: string;
  role: string;
  envVar: string;
  available: boolean;
  executablePath?: string;
  source?: 'env' | 'env-dir' | 'windows-default' | 'path';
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
        // Include C:\Tools\Godbot as well as C:\Tools\Godot to support common local folder naming.
        windowsDirs: [
          'C:\\Tools\\Godot',
          'C:\\Tools\\Godbot',
          path.join(programFiles, 'Godot'),
        ],
        windowsFiles: [],
        pathNames: process.platform === 'win32' ? ['godot.exe', 'godot4.exe'] : ['godot', 'godot4'],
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
        const found = await findExecutableInDir(configured, matcher.fileMatcher);
        if (found) return { ok: true, executablePath: found, source: 'env-dir' };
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

export async function getExternalToolStatus(toolId: ExternalToolId): Promise<ExternalToolStatus> {
  const meta = TOOL_META[toolId];
  const resolved = await resolveExternalToolPath(toolId);
  if (!resolved.ok) {
    return {
      id: toolId,
      name: meta.name,
      role: meta.role,
      envVar: meta.envVar,
      available: false,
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
    reason: `${meta.name} ready (${sourceLabel}): ${resolved.executablePath}`,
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
  const [tools, phaser] = await Promise.all([
    Promise.all(EXTERNAL_TOOL_IDS.map((id) => getExternalToolStatus(id))),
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
): Promise<{ ok: true; toolId: ExternalToolId; name: string; executablePath: string; message: string }> {
  const meta = TOOL_META[toolId];
  const resolved = await resolveExternalToolPath(toolId);
  if (!resolved.ok) {
    throw new Error(resolved.reason);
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
      child.unref();
      resolve();
    });
  });

  return {
    ok: true,
    toolId,
    name: meta.name,
    executablePath: resolved.executablePath,
    message: `Launched ${meta.name} (${resolved.executablePath}).`,
  };
}

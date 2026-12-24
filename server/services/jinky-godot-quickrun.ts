import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { getJinkyProjectWorkspaceRoot } from './jinky-project-services.ts';
import { resolveExternalToolPath } from './jinky-external-tools.ts';
import type { GodotRendererMode } from './jinky-godot-pipeline.ts';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUICKRUN_SUBDIR = 'godot-quick-run';
const MAX_SCRIPT_BYTES = 250 * 1024;
const SAFE_RUN_ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const SAFE_NODE_TYPE_PATTERN = /^[A-Z][A-Za-z0-9_]{0,63}$/;
const GODOT_ERROR_PATTERN =
  /\b(Parse Error|SCRIPT ERROR|Compile Error|Failed loading resource|Failed to load script|ERROR:)\b/i;

export interface GdscriptQuickRunOptions {
  code: string;
  title?: string;
  runId?: string;
  projectId?: string;
  renderer?: GodotRendererMode;
  autoPlay?: boolean;
  skipCheck?: boolean;
}

export interface GdscriptQuickRunResult {
  ok: boolean;
  runId: string;
  title: string;
  rootNodeType: string;
  renderer: GodotRendererMode;
  projectDir: string;
  generatedFiles: string[];
  godotAvailable: boolean;
  checked: boolean;
  checkPassed: boolean | null;
  launched: boolean;
  errorOutput: string | null;
  summary: string;
}

export interface GdscriptQuickRunOpenOptions {
  runId: string;
  projectId?: string;
  mode: 'play' | 'godot' | 'vscode';
}

function quickRunStandaloneRoot(): string {
  const projectsBase = path.resolve(
    process.env.JINKY_PROJECTS_DIR || path.join(__dirname, 'storage', 'jinky-projects'),
  );
  return path.join(projectsBase, '_godot-quick-run');
}

function isWithin(root: string, target: string): boolean {
  const resolvedRoot = path.resolve(root);
  const resolvedTarget = path.resolve(target);
  const relative = path.relative(resolvedRoot, resolvedTarget);
  return (
    relative === '' ||
    (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))
  );
}

function sanitizeTitle(rawTitle: unknown): string {
  const cleaned = typeof rawTitle === 'string' ? rawTitle.trim().replace(/[\r\n"]/g, '') : '';
  return (cleaned || 'Jinky Godot Sketch').slice(0, 80);
}

function slugifyTitle(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'sketch';
}

export function deriveQuickRunId(title: string, code: string, explicitRunId?: unknown): string {
  if (typeof explicitRunId === 'string' && SAFE_RUN_ID_PATTERN.test(explicitRunId.trim())) {
    return explicitRunId.trim();
  }
  const hash = crypto.createHash('sha1').update(code).digest('hex').slice(0, 8);
  return `${slugifyTitle(title)}-${hash}`;
}

export function detectGodotRootNodeType(code: string): string {
  const lines = code.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    // Skip annotations or class_name declarations before extends
    if (line.startsWith('@') || line.startsWith('class_name ')) continue;
    const match = line.match(/^extends\s+([A-Za-z_][A-Za-z0-9_]*)\b/);
    if (match) {
      const candidate = match[1];
      if (SAFE_NODE_TYPE_PATTERN.test(candidate)) {
        return candidate;
      }
      return 'Node2D';
    }
    // Stop scanning after the first real statement/declaration line
    if (/^(var|const|func|signal|enum|static\s+func)\b/.test(line)) break;
  }
  return 'Node2D';
}

export function isLikely3dNodeType(nodeType: string): boolean {
  return /3D$/.test(nodeType) || nodeType === 'Node3D' || nodeType === 'Spatial';
}

function keyEventEntry(physicalKeycode: number): string {
  return `Object(InputEventKey,"resource_local_to_scene":false,"resource_name":"","device":-1,"window_id":0,"alt_pressed":false,"shift_pressed":false,"ctrl_pressed":false,"meta_pressed":false,"pressed":false,"keycode":0,"physical_keycode":${physicalKeycode},"key_label":0,"unicode":0,"location":0,"echo":false,"script":null)`;
}

export function buildQuickRunGodotFiles(
  code: string,
  opts: { title: string; renderer?: GodotRendererMode },
): { files: Record<string, string>; rootNodeType: string; renderer: GodotRendererMode } {
  const title = sanitizeTitle(opts.title);
  const rootNodeType = detectGodotRootNodeType(code);
  const renderer: GodotRendererMode =
    opts.renderer === 'forward_plus' || opts.renderer === 'gl_compatibility'
      ? opts.renderer
      : isLikely3dNodeType(rootNodeType)
        ? 'forward_plus'
        : 'gl_compatibility';
  const featureLabel = renderer === 'forward_plus' ? 'Forward Plus' : 'GL Compatibility';
  const renderingMethodLine =
    renderer === 'forward_plus'
      ? ''
      : 'renderer/rendering_method="gl_compatibility"\nrenderer/rendering_method.mobile="gl_compatibility"\n';

  const projectGodot = `; Engine configuration file generated by PanelForge Jinky quick-run.
config_version=5

[application]

config/name="${title}"
run/main_scene="res://Main.tscn"
config/features=PackedStringArray("4.8", "${featureLabel}")

[display]

window/size/viewport_width=1280
window/size/viewport_height=720

[input]

move_left={
"deadzone": 0.5,
"events": [${keyEventEntry(65)}, ${keyEventEntry(4194319)}]
}
move_right={
"deadzone": 0.5,
"events": [${keyEventEntry(68)}, ${keyEventEntry(4194321)}]
}
move_up={
"deadzone": 0.5,
"events": [${keyEventEntry(87)}, ${keyEventEntry(4194320)}]
}
move_down={
"deadzone": 0.5,
"events": [${keyEventEntry(83)}, ${keyEventEntry(4194322)}]
}
jump={
"deadzone": 0.5,
"events": [${keyEventEntry(32)}]
}
dash={
"deadzone": 0.5,
"events": [${keyEventEntry(4194325)}, ${keyEventEntry(32)}]
}
action={
"deadzone": 0.5,
"events": [${keyEventEntry(69)}, ${keyEventEntry(32)}]
}

[rendering]

${renderingMethodLine}`;

  const mainTscn = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://main.gd" id="1_main"]

[node name="Main" type="${rootNodeType}"]
script = ExtResource("1_main")
`;

  const mainGd = code.endsWith('\n') ? code : `${code}\n`;

  return {
    rootNodeType,
    renderer,
    files: {
      'project.godot': projectGodot,
      'Main.tscn': mainTscn,
      'main.gd': mainGd,
    },
  };
}

async function resolveQuickRunBaseDir(projectId?: string): Promise<string> {
  if (typeof projectId === 'string' && projectId.trim().length > 0) {
    const workspaceRoot = await getJinkyProjectWorkspaceRoot(projectId.trim());
    return path.join(workspaceRoot, QUICKRUN_SUBDIR);
  }
  return quickRunStandaloneRoot();
}

async function spawnDetachedTool(executablePath: string, args: string[], label: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const child = spawn(executablePath, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: false,
      shell: false,
    });
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      reject(new Error(`Could not launch ${label}: ${error.message}`));
    });
    child.once('spawn', () => {
      if (settled) return;
      settled = true;
      child.unref();
      resolve();
    });
  });
}

function extractConciseGodotError(combined: string): string {
  const lines = combined
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const relevant = lines.filter(
    (line) =>
      GODOT_ERROR_PATTERN.test(line) ||
      /\bline\s+\d+\b/i.test(line) ||
      /^\s*at:\s/i.test(line) ||
      /res:\/\/main\.gd/i.test(line),
  );
  const chosen = relevant.length > 0 ? relevant : lines.slice(-12);
  return chosen.slice(0, 18).join('\n').slice(-2000);
}

export async function runGdscriptQuickRun(
  rawInput: unknown,
  targetDirOverride?: string,
): Promise<GdscriptQuickRunResult> {
  const input =
    rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)
      ? (rawInput as Record<string, unknown>)
      : {};
  const rawCode = typeof input.code === 'string' ? input.code : '';
  if (!rawCode.trim()) {
    throw new Error('Provide GDScript code to run in Godot.');
  }
  if (Buffer.byteLength(rawCode, 'utf8') > MAX_SCRIPT_BYTES) {
    throw new Error('GDScript block exceeds the 250 KB safety limit.');
  }

  const title = sanitizeTitle(input.title);
  const runId = deriveQuickRunId(title, rawCode, input.runId);
  const projectId = typeof input.projectId === 'string' && input.projectId.trim() ? input.projectId.trim() : undefined;
  const rendererOverride: GodotRendererMode | undefined =
    input.renderer === 'forward_plus' || input.renderer === 'gl_compatibility'
      ? input.renderer
      : undefined;
  const autoPlay = input.autoPlay !== false;
  const skipCheck = input.skipCheck === true;

  let projectDir: string;
  if (targetDirOverride) {
    projectDir = path.resolve(targetDirOverride);
  } else {
    const baseDir = await resolveQuickRunBaseDir(projectId);
    projectDir = path.resolve(baseDir, runId);
    if (!isWithin(baseDir, projectDir)) {
      throw new Error('Invalid Godot quick-run directory.');
    }
  }

  await fs.mkdir(projectDir, { recursive: true });
  const built = buildQuickRunGodotFiles(rawCode, { title, renderer: rendererOverride });
  const generatedFiles: string[] = [];
  for (const [relativeName, content] of Object.entries(built.files)) {
    await fs.writeFile(path.join(projectDir, relativeName), content, 'utf8');
    generatedFiles.push(relativeName);
  }

  if (skipCheck) {
    return {
      ok: true,
      runId,
      title,
      rootNodeType: built.rootNodeType,
      renderer: built.renderer,
      projectDir,
      generatedFiles,
      godotAvailable: false,
      checked: false,
      checkPassed: null,
      launched: false,
      errorOutput: null,
      summary: `Created Godot 4.8 project (${built.rootNodeType}) at ${projectDir}.`,
    };
  }

  const godot = await resolveExternalToolPath('godot');
  if (!godot.ok) {
    return {
      ok: true,
      runId,
      title,
      rootNodeType: built.rootNodeType,
      renderer: built.renderer,
      projectDir,
      generatedFiles,
      godotAvailable: false,
      checked: false,
      checkPassed: null,
      launched: false,
      errorOutput: null,
      summary: `Created Godot 4.8 project (${built.rootNodeType}) at ${projectDir}. Godot executable was not found automatically — open this folder in Godot to check and play.`,
    };
  }

  const logPath = path.join(projectDir, '.jinky-godot-check.log');
  const readAndRemoveLog = async (): Promise<string> => {
    const text = await fs.readFile(logPath, 'utf8').catch(() => '');
    await fs.unlink(logPath).catch(() => undefined);
    return text;
  };

  let checkPassed = false;
  let errorOutput: string | null = null;
  try {
    const { stdout, stderr } = await execFileAsync(
      godot.executablePath,
      ['--headless', '--path', projectDir, '--log-file', logPath, '--check-only', '--script', 'res://main.gd'],
      { timeout: 30_000, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
    );
    const fileLog = await readAndRemoveLog();
    const combined = [fileLog, stderr, stdout].filter(Boolean).join('\n').trim();
    if (GODOT_ERROR_PATTERN.test(combined)) {
      checkPassed = false;
      errorOutput = extractConciseGodotError(combined);
    } else {
      checkPassed = true;
    }
  } catch (error) {
    const fileLog = await readAndRemoveLog();
    const errObj = error as { stdout?: string; stderr?: string; message?: string };
    const combined = [fileLog, errObj?.stderr, errObj?.stdout, errObj?.message]
      .filter(Boolean)
      .join('\n')
      .trim();
    checkPassed = false;
    errorOutput = extractConciseGodotError(combined) || 'Godot --check-only failed.';
  }

  if (!checkPassed) {
    return {
      ok: false,
      runId,
      title,
      rootNodeType: built.rootNodeType,
      renderer: built.renderer,
      projectDir,
      generatedFiles,
      godotAvailable: true,
      checked: true,
      checkPassed: false,
      launched: false,
      errorOutput,
      summary: `Godot flagged a script error in main.gd (${built.rootNodeType}). Auto-launch paused so you can fix it first.`,
    };
  }

  let launched = false;
  if (autoPlay) {
    try {
      await spawnDetachedTool(godot.executablePath, ['--path', projectDir], 'godot');
      launched = true;
    } catch (error) {
      errorOutput = error instanceof Error ? error.message : 'Could not launch Godot window.';
    }
  }

  return {
    ok: true,
    runId,
    title,
    rootNodeType: built.rootNodeType,
    renderer: built.renderer,
    projectDir,
    generatedFiles,
    godotAvailable: true,
    checked: true,
    checkPassed: true,
    launched,
    errorOutput,
    summary: launched
      ? `Passed Godot --check-only and launched ${title} (${built.rootNodeType})!`
      : `Passed Godot --check-only (${built.rootNodeType}). Project ready at ${projectDir}.`,
  };
}

export async function openGdscriptQuickRun(
  rawInput: GdscriptQuickRunOpenOptions,
): Promise<{ ok: true; message: string; projectDir: string }> {
  const runId = typeof rawInput.runId === 'string' ? rawInput.runId.trim() : '';
  if (!SAFE_RUN_ID_PATTERN.test(runId)) {
    throw new Error('Invalid Godot quick-run ID.');
  }
  const projectId =
    typeof rawInput.projectId === 'string' && rawInput.projectId.trim() ? rawInput.projectId.trim() : undefined;
  const baseDir = await resolveQuickRunBaseDir(projectId);
  const projectDir = path.resolve(baseDir, runId);
  if (!isWithin(baseDir, projectDir)) {
    throw new Error('Invalid Godot quick-run directory.');
  }
  const stat = await fs.stat(projectDir).catch(() => null);
  if (!stat || !stat.isDirectory()) {
    throw new Error('Run this GDScript block in Godot first to create its project folder.');
  }

  const toolId = rawInput.mode === 'vscode' ? 'vscode' : 'godot';
  const resolved = await resolveExternalToolPath(toolId);
  if (!resolved.ok) throw new Error(resolved.reason);

  const args =
    rawInput.mode === 'play'
      ? ['--path', projectDir]
      : rawInput.mode === 'godot'
        ? ['--editor', '--path', projectDir]
        : [projectDir];
  await spawnDetachedTool(resolved.executablePath, args, toolId);

  const message =
    rawInput.mode === 'play'
      ? `Launched Godot game window from ${projectDir}.`
      : rawInput.mode === 'godot'
        ? `Opened Godot 4.8 editor on ${projectDir}.`
        : `Opened VS Code on ${projectDir}.`;
  return { ok: true, projectDir, message };
}

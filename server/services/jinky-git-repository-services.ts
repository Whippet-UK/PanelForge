import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import type { Express, Request } from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_OUTPUT_BYTES = 256 * 1024;
const COMMAND_TIMEOUT_MS = 10_000;
const MAX_ACTIVE_GIT_PROCESSES = 8;
let activeGitProcesses = 0;
const SENSITIVE_SEGMENTS = new Set(['.ssh', '.gnupg', '.aws', '.azure', '.config', 'appdata', 'programdata', 'system32', 'windows', 'credentials', 'secrets']);

export interface JinkyGitRepositoryServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  allowedRoots?: string[];
  applicationRoot?: string;
  storageDirectory?: string;
  gitExecutable?: string;
}

interface RepositoryBinding {
  schemaVersion: 1;
  id: string;
  projectId: string;
  repositoryId: string;
  path: string;
  remoteName: string | null;
  defaultBranch: string | null;
  createdAt: string;
  updatedAt: string;
}

interface BindingRegistry { schemaVersion: 1; bindings: RepositoryBinding[]; }

function registryDirectory(deps: JinkyGitRepositoryServicesDeps): string {
  return path.resolve(deps.storageDirectory || process.env.JINKY_GIT_BINDINGS_DIR || path.join(__dirname, 'storage', 'jinky-git'));
}
function registryFile(deps: JinkyGitRepositoryServicesDeps): string { return path.join(registryDirectory(deps), 'bindings.v1.json'); }
function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative));
}
function samePath(a: string, b: string): boolean {
  const left = path.resolve(a); const right = path.resolve(b);
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}
function safeText(value: string, max = 240): string { return value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max); }

async function readRegistry(deps: JinkyGitRepositoryServicesDeps): Promise<BindingRegistry> {
  await fs.mkdir(registryDirectory(deps), { recursive: true });
  try {
    const parsed = JSON.parse(await fs.readFile(registryFile(deps), 'utf8')) as BindingRegistry;
    if (parsed?.schemaVersion !== 1 || !Array.isArray(parsed.bindings)) throw new Error('The local Git repository registry is invalid and was not changed.');
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { schemaVersion: 1, bindings: [] };
    throw error;
  }
}
async function writeRegistry(deps: JinkyGitRepositoryServicesDeps, registry: BindingRegistry): Promise<void> {
  const file = registryFile(deps);
  const temporary = file + '.' + randomUUID() + '.tmp';
  await fs.writeFile(temporary, JSON.stringify(registry, null, 2), { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  await fs.rename(temporary, file);
}

function gitEnvironment(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env,
    GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
    GIT_OPTIONAL_LOCKS: '0', GIT_PAGER: 'cat', PAGER: 'cat', GIT_TRACE: '0',
  };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_PREFIX', 'GIT_CEILING_DIRECTORIES', 'GIT_DISCOVERY_ACROSS_FILESYSTEM', 'GIT_REPLACE_REF_BASE', 'GIT_QUARANTINE_PATH', 'GIT_OBJECT_DIRECTORY_RELATIVE', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0']) delete env[key];
  for (const key of Object.keys(env)) if (key.startsWith('GIT_TRACE')) delete env[key];
  return env;
}
function runGit(cwd: string, args: string[], deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<string> {
  const executable = deps.gitExecutable || process.env.PANELFORGE_GIT_EXECUTABLE || 'git';
  if (activeGitProcesses >= MAX_ACTIVE_GIT_PROCESSES) return Promise.reject(new Error('Too many Git inspections are already running. Try again shortly.'));
  activeGitProcesses += 1;
  return new Promise((resolve, reject) => {
    execFile(executable, ['-c', 'core.fsmonitor=false', '-c', 'core.pager=cat', ...args], {
      cwd, env: gitEnvironment(), windowsHide: true, timeout: COMMAND_TIMEOUT_MS,
      maxBuffer: MAX_OUTPUT_BYTES, encoding: 'utf8', signal,
    }, (error, stdout) => {
      activeGitProcesses = Math.max(0, activeGitProcesses - 1);
      if (error) {
        if (signal?.aborted || (error as Error).name === 'AbortError') { reject(Object.assign(new Error('Git inspection was cancelled.'), { name: 'AbortError' })); return; }
        const code = (error as NodeJS.ErrnoException).code;
        reject(new Error(code === 'ENOENT' ? 'Git was not found. Install Git for Windows or configure PANELFORGE_GIT_EXECUTABLE.' : 'The read-only Git inspection command failed or exceeded its safety limit.'));
        return;
      }
      if (Buffer.byteLength(stdout, 'utf8') > MAX_OUTPUT_BYTES) { reject(new Error('Git returned more data than the inspection limit.')); return; }
      resolve(stdout);
    });
  });
}
async function optionalGit(cwd: string, args: string[], deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<string | null> {
  try { return (await runGit(cwd, args, deps, signal)).trim() || null; } catch (error) { if (signal?.aborted) throw error; return null; }
}
function repositoryIdentity(commonDirectory: string, root: string): string {
  return createHash('sha256').update(commonDirectory + '\0' + root).digest('hex');
}
function redactRemote(value: string): string {
  const input = value.trim();
  if (!input) return '';
  if (path.isAbsolute(input) || (input.length > 2 && input[1] === ':' && (input[2] === '/' || input.charCodeAt(2) === 92)) || input.startsWith('./') || input.startsWith('../')) return 'local path remote (path hidden)';
  const atIndex = input.indexOf('@');
  const colonIndex = atIndex >= 0 ? input.indexOf(':', atIndex + 1) : -1;
  if (atIndex > 0 && colonIndex > atIndex + 1 && !input.slice(0, atIndex).includes('/') && !input.slice(0, atIndex).includes(' ') && !input.slice(atIndex + 1, colonIndex).includes('/')) return input.slice(atIndex + 1).slice(0, 240);
  try {
    const parsed = new URL(input);
    if (parsed.protocol === 'file:') return 'local file remote (path hidden)';
    parsed.username = ''; parsed.password = ''; parsed.search = ''; parsed.hash = '';
    return (parsed.hostname + parsed.pathname).slice(0, 240);
  } catch { return input.replace(/^[^@]+@/, '').replace(/:\/\/[^/]+@/, '://').slice(0, 240); }
}
function parseStatus(raw: string) {
  let staged = 0; let unstaged = 0; let untracked = 0; let conflicted = 0;
  const entries = raw.split('\0');
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry || entry.length < 2) continue;
    const x = entry[0]; const y = entry[1];
    if (x === '?' && y === '?') untracked += 1;
    else {
      if (x !== ' ' && x !== '?') staged += 1;
      if (y !== ' ' && y !== '?') unstaged += 1;
      if (['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU'].includes(x + y)) conflicted += 1;
      if (x === 'R' || x === 'C' || y === 'R' || y === 'C') index += 1;
    }
  }
  return { staged, unstaged, untracked, conflicted, clean: staged + unstaged + untracked === 0 };
}

async function resolveAllowedRoots(deps: JinkyGitRepositoryServicesDeps): Promise<string[]> {
  const configured = deps.allowedRoots ?? [
    os.homedir(),
    ...(process.env.JINKY_GIT_ALLOWED_ROOTS || '').split(path.delimiter).filter(Boolean),
  ];
  const roots: string[] = [];
  for (const candidate of configured) {
    try { const real = await fs.realpath(path.resolve(candidate)); if ((await fs.stat(real)).isDirectory()) roots.push(real); } catch { /* unavailable grant roots are ignored */ }
  }
  return [...new Set(roots)];
}
async function validateSelectedFolder(input: unknown, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<{ selectedPath: string; repositoryRoot: string; repositoryId: string }> {
  if (typeof input !== 'string' || !input.trim() || input.length > 2048 || !path.isAbsolute(input)) throw new Error('Choose an existing absolute folder path on this PC.');
  if (input.split(/[\\/]+/).some(segment => segment === '..')) throw new Error('Parent-directory traversal is not allowed in a repository path.');
  const requested = path.resolve(input);
  const stat = await fs.lstat(requested).catch(() => null);
  if (!stat?.isDirectory() || stat.isSymbolicLink()) throw new Error('Choose a real folder, not a file or symbolic link.');
  const selectedPath = await fs.realpath(requested);
  const allowedRoots = await resolveAllowedRoots(deps);
  const allowedRoot = allowedRoots.find(root => isWithin(root, selectedPath) && !samePath(root, selectedPath));
  if (!allowedRoot) throw new Error('This folder is outside the explicitly allowed Git roots. Choose a folder inside your user folder or configure JINKY_GIT_ALLOWED_ROOTS.');
  const segments = selectedPath.split(/[\\/]+/).filter(Boolean);
  if (segments.some(segment => SENSITIVE_SEGMENTS.has(segment.toLowerCase()))) throw new Error('Git access is blocked for sensitive system or credential folders.');
  const applicationRoot = await fs.realpath(deps.applicationRoot || path.resolve(__dirname, '../..')).catch(() => path.resolve(deps.applicationRoot || path.resolve(__dirname, '../..')));
  if (isWithin(applicationRoot, selectedPath) || isWithin(selectedPath, applicationRoot)) throw new Error('The PanelForge application folder and its parent cannot be linked as a Git repository.');
  const inside = await optionalGit(selectedPath, ['rev-parse', '--is-inside-work-tree'], deps, signal);
  if (inside !== 'true') throw new Error('The selected folder is not inside a Git working tree.');
  const top = await runGit(selectedPath, ['rev-parse', '--show-toplevel'], deps, signal);
  const repositoryRoot = await fs.realpath(path.resolve(selectedPath, top.trim()));
  if (!samePath(selectedPath, repositoryRoot)) throw new Error('Choose the Git repository root folder itself, not a subfolder inside the repository.');
  if (!isWithin(allowedRoot, repositoryRoot)) throw new Error('The Git repository root resolves outside the explicitly allowed folder.');
  if (isWithin(applicationRoot, repositoryRoot) || isWithin(repositoryRoot, applicationRoot)) throw new Error('The PanelForge application folder cannot be linked as a Git repository.');
  const common = await runGit(repositoryRoot, ['rev-parse', '--git-common-dir'], deps, signal);
  const commonDirectory = await fs.realpath(path.resolve(repositoryRoot, common.trim()));
  if (!isWithin(allowedRoot, commonDirectory)) throw new Error('The Git metadata directory resolves outside the explicitly allowed folder.');
  const commonSegments = commonDirectory.split(/[\\\\/]+/).filter(Boolean);
  if (commonSegments.some(segment => SENSITIVE_SEGMENTS.has(segment.toLowerCase()))) throw new Error('Git metadata is inside a sensitive system or credential folder.');
  if (isWithin(applicationRoot, commonDirectory) || isWithin(commonDirectory, applicationRoot)) throw new Error('Git metadata inside the PanelForge application folder is not allowed.');
  const repositoryId = repositoryIdentity(commonDirectory, repositoryRoot);
  return { selectedPath, repositoryRoot, repositoryId };
}

async function buildPreflight(binding: RepositoryBinding, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal) {
  const checked = await validateSelectedFolder(binding.path, deps, signal);
  if (checked.repositoryId !== binding.repositoryId || !samePath(checked.repositoryRoot, binding.path)) {
    throw new Error('The linked repository identity changed. Remove this binding and link the repository again.');
  }
  const root = checked.repositoryRoot;
  const [head, branch, upstream, remoteNamesRaw, statusRaw, shallowRaw] = await Promise.all([
    optionalGit(root, ['rev-parse', '--verify', 'HEAD'], deps, signal),
    optionalGit(root, ['symbolic-ref', '--quiet', '--short', 'HEAD'], deps, signal),
    optionalGit(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}'], deps, signal),
    optionalGit(root, ['remote'], deps, signal),
    runGit(root, ['status', '--porcelain=v1', '-z', '--untracked-files=normal'], deps, signal),
    optionalGit(root, ['rev-parse', '--is-shallow-repository'], deps, signal),
  ]);
  const remoteNames = (remoteNamesRaw || '').split(/\r?\n/).map(name => safeText(name, 100)).filter(Boolean);
  if (binding.remoteName && !remoteNames.includes(binding.remoteName)) throw new Error('The selected remote no longer exists. Relink the repository and choose an available remote.');
  const remoteName = binding.remoteName || (remoteNames.includes('origin') ? 'origin' : remoteNames[0] || null);
  const remoteUrlRaw = remoteName ? await optionalGit(root, ['remote', 'get-url', remoteName], deps, signal) : null;
  const remoteUrl = remoteUrlRaw ? redactRemote(remoteUrlRaw) : null;
  const defaultBranch = remoteName
    ? await optionalGit(root, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/' + remoteName + '/HEAD'], deps, signal)
    : null;
  let aheadBehind: { ahead: number; behind: number } | null = null;
  if (upstream && head) {
    const counts = await optionalGit(root, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}'], deps, signal);
    const match = counts?.match(/^(\d+)\s+(\d+)$/);
    if (match) aheadBehind = { ahead: Number(match[1]), behind: Number(match[2]) };
  }
  const gitDirectory = await runGit(root, ['rev-parse', '--git-dir'], deps, signal);
  const gitPath = path.resolve(root, gitDirectory.trim());
  const [merge, rebaseMerge, rebaseApply, cherryPick] = await Promise.all([
    fs.access(path.join(gitPath, 'MERGE_HEAD')).then(() => true, () => false),
    fs.access(path.join(gitPath, 'rebase-merge')).then(() => true, () => false),
    fs.access(path.join(gitPath, 'rebase-apply')).then(() => true, () => false),
    fs.access(path.join(gitPath, 'CHERRY_PICK_HEAD')).then(() => true, () => false),
  ]);
  const counts = parseStatus(statusRaw);
  return {
    bindingId: binding.id, repositoryId: binding.repositoryId, path: root,
    repositoryName: path.basename(root), branch: branch ? safeText(branch, 200) : null,
    detachedHead: Boolean(head && !branch), head: head ? safeText(head, 64) : null,
    upstream: upstream ? safeText(upstream, 240) : null,
    defaultBranch: defaultBranch ? safeText(defaultBranch, 200) : null,
    remote: remoteName ? { name: remoteName, url: remoteUrl } : null,
    remotes: remoteNames.map(name => ({ name, selected: name === remoteName })),
    aheadBehind, changes: counts, shallow: shallowRaw === 'true',
    operationState: { merge, rebase: rebaseMerge || rebaseApply, cherryPick },
    branchProtection: 'unknown' as const, remotePermission: 'unknown' as const,
    inspectedAt: new Date().toISOString(),
    capabilities: { readOnly: true, fetch: false, stage: false, commit: false, push: false, pullRequest: false, merge: false },
  };
}

export function registerJinkyGitRepositoryServices(app: Express, deps: JinkyGitRepositoryServicesDeps): void {
  app.post('/api/jinky/projects/:projectId/git/bind', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID_PATTERN.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const checked = await validateSelectedFolder(req.body?.path, deps, controller.signal);
      const remoteNamesRaw = await optionalGit(checked.repositoryRoot, ['remote'], deps, controller.signal);
      const remoteNames = (remoteNamesRaw || '').split(/\r?\n/).filter(Boolean);
      const requestedRemote = typeof req.body?.remoteName === 'string' ? safeText(req.body.remoteName, 100) : '';
      if (requestedRemote && !remoteNames.includes(requestedRemote)) return res.status(400).json({ error: 'Choose a remote reported by this repository.' });
      const remoteName = requestedRemote || (remoteNames.includes('origin') ? 'origin' : remoteNames[0] || null);
      const defaultBranch = remoteName ? await optionalGit(checked.repositoryRoot, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/' + remoteName + '/HEAD'], deps, controller.signal) : null;
      const registry = await readRegistry(deps);
      const now = new Date().toISOString();
      const existing = registry.bindings.find(item => item.projectId === projectId);
      const binding: RepositoryBinding = {
        schemaVersion: 1, id: existing?.id || randomUUID(), projectId,
        repositoryId: checked.repositoryId, path: checked.repositoryRoot, remoteName,
        defaultBranch: defaultBranch ? safeText(defaultBranch, 200) : null,
        createdAt: existing?.createdAt || now, updatedAt: now,
      };
      registry.bindings = registry.bindings.filter(item => item.projectId !== projectId);
      registry.bindings.push(binding);
      await writeRegistry(deps, registry);
      return res.status(201).json({ binding: { id: binding.id, repositoryId: binding.repositoryId, path: binding.path, remoteName: binding.remoteName, defaultBranch: binding.defaultBranch } });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to link this Git repository.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.get('/api/jinky/projects/:projectId/git', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const registry = await readRegistry(deps);
      const binding = registry.bindings.find(item => item.projectId === req.params.projectId);
      return res.json({ binding: binding ? { id: binding.id, repositoryId: binding.repositoryId, path: binding.path, remoteName: binding.remoteName, defaultBranch: binding.defaultBranch } : null });
    } catch (error) { return res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to read Git repository binding.' }); }
  });

  app.get('/api/jinky/projects/:projectId/git/preflight', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const registry = await readRegistry(deps);
      const binding = registry.bindings.find(item => item.projectId === req.params.projectId);
      if (!binding) return res.status(404).json({ error: 'No local Git repository is linked to this project.' });
      return res.json({ preflight: await buildPreflight(binding, deps, controller.signal) });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Git preflight failed.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.delete('/api/jinky/projects/:projectId/git/binding', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const registry = await readRegistry(deps);
      registry.bindings = registry.bindings.filter(item => item.projectId !== req.params.projectId);
      await writeRegistry(deps, registry);
      return res.json({ removed: true, filesystemChanged: false });
    } catch (error) { return res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to remove Git repository binding.' }); }
  });
}

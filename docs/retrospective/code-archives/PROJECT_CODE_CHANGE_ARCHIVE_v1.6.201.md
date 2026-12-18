# PanelForge exact source archive — v1.6.201

**Date:** 2026-12-18  
**Scope:** Phase 23 G3B-1 authenticated GitHub credential and policy preflight.  
**Validation:** Exact source head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu/Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256).

## server/services/jinky-git-repository-services.ts

`````text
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
const MAX_REMOTE_AUTH_SESSIONS = 20;
const REMOTE_AUTH_TTL_MS = 10 * 60 * 1000;
let activeGitProcesses = 0;
const SENSITIVE_SEGMENTS = new Set(['.ssh', '.gnupg', '.aws', '.azure', '.config', 'appdata', 'programdata', 'system32', 'windows', 'credentials', 'secrets']);

export interface JinkyGitRepositoryServicesDeps {
  isLocalRequest: (req: Request) => boolean;
  allowedRoots?: string[];
  applicationRoot?: string;
  storageDirectory?: string;
  gitExecutable?: string;
  remoteInspector?: (repositoryRoot: string, remoteUrl: string, signal?: AbortSignal) => Promise<string>;
  githubApiFetch?: typeof fetch;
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

interface RemoteAuthSession {
  id: string; projectId: string; bindingId: string; repositoryId: string;
  owner: string; repository: string; token: string; defaultBranch: string;
  remoteHeadSha: string; branchProtection: 'protected' | 'unprotected';
  activeRuleCount: number; expiresAt: number;
}
const remoteAuthSessions = new Map<string, RemoteAuthSession>();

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
  const scp = input.match(/^[^@\s]+@([^:\s]+):(.+)$/);
  if (scp) return (scp[1] + ':' + scp[2].split(/[?#]/, 1)[0]).slice(0, 240);
  try {
    const parsed = new URL(input);
    if (parsed.protocol === 'file:') return 'local file remote (path hidden)';
    if (!['http:', 'https:', 'ssh:', 'git:'].includes(parsed.protocol)) return 'unsupported remote (redacted)';
    parsed.username = ''; parsed.password = ''; parsed.search = ''; parsed.hash = '';
    return (parsed.hostname + (parsed.port ? ':' + parsed.port : '') + parsed.pathname).slice(0, 240);
  } catch {
    return 'unrecognized remote (redacted)';
  }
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
  await assertNoConfiguredFilters(root, deps, signal);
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



const DIFF_PREVIEW_TTL_MS = 2 * 60 * 1000;
const STAGE_APPROVAL_TTL_MS = 2 * 60 * 1000;
const COMMIT_PREPARATION_TTL_MS = 10 * 60 * 1000;
const MAX_DIFF_PREVIEWS = 100;
const MAX_PENDING_APPROVALS = 100;
const MAX_DIFF_FILES = 20;
const MAX_DIFF_FILE_BYTES = 64 * 1024;
const MAX_DIFF_TOTAL_BYTES = 256 * 1024;
const MAX_UNTRACKED_FILE_BYTES = 128 * 1024;
const MAX_TRACKED_STAGE_FILE_BYTES = 5 * 1024 * 1024;
const MAX_STAGE_TOTAL_BYTES = 20 * 1024 * 1024;
const DIFF_TEXT_EXTENSIONS = new Set(['txt','md','json','html','css','js','jsx','ts','tsx','svg','yaml','yml','toml','xml','py']);
const pendingDiffPreviews = new Map<string, {
  projectId: string; bindingId: string; repositoryId: string; head: string;
  indexFingerprint: string; worktreeFingerprint: string; expiresAt: number;
  paths: string[]; untrackedPaths: string[]; untrackedHashes: Record<string, string>; consumed: boolean;
}>();
type PendingStageApproval = {
  projectId: string; bindingId: string; repositoryId: string; previewId: string;
  head: string; indexFingerprint: string; worktreeFingerprint: string;
  selectedPaths: string[]; selectedHashes: Record<string, string>; commitMessage: string; expiresAt: number;
};
type PendingCommitPreparation = {
  id: string; projectId: string; bindingId: string; repositoryId: string;
  head: string; indexFingerprint: string; worktreeFingerprint: string;
  selectedPaths: string[]; commitMessage: string; preparedAt: string; expiresAt: number;
};
const pendingStageApprovals = new Map<string, PendingStageApproval>();
const pendingCommitPreparations = new Map<string, PendingCommitPreparation>();
function expireStageApprovals(now = Date.now()): void {
  for (const [id, item] of pendingStageApprovals) if (item.expiresAt <= now) pendingStageApprovals.delete(id);
}
function expireCommitPreparations(now = Date.now()): void {
  for (const [id, item] of pendingCommitPreparations) if (item.expiresAt <= now) pendingCommitPreparations.delete(id);
}

async function assertNoConfiguredFilters(root: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<void> {
  const keys = await runGit(root, ['config', '--local', '--name-only', '--list'], deps, signal);
  if (keys.split(/\r?\n/).some(key => /^filter\..*\.(clean|smudge|process)$/i.test(key))) {
    throw new Error('Git inspection is disabled because this repository configures external content filters. Disable those filters before using repository inspection.');
  }
}

function sha256(value: string | Buffer): string {
  return createHash('sha256').update(value).digest('hex');
}
function safeDiffPath(value: string): boolean {
  if (!value || value.length > 240 || value.startsWith('/') || value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return false;
  const parts = value.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || part.startsWith('.') || part.endsWith('.') || part.endsWith(' ') || part.includes(':') || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(part))) return false;
  const lower = value.toLowerCase();
  const basename = parts[parts.length - 1].toLowerCase();
  if (parts.some(part => part.toLowerCase() === '.git')) return false;
  if (basename === '.env' || basename.startsWith('.env.') || /(^|\.)(credentials?|secrets?)(\.|$)/i.test(basename)) return false;
  if (['id_rsa','id_ed25519','known_hosts','authorized_keys','config','service-account.json'].includes(basename) || basename.startsWith('firebase-adminsdk')) return false;
  if (parts.some(part => /^(credentials?|secrets?|private|private_keys)$/i.test(part))) return false;
  if (/\.(pem|key|p12|pfx|kdbx|keystore|jks|asc|gpg)$/i.test(basename)) return false;
  const extension = path.posix.extname(lower).slice(1);
  return DIFF_TEXT_EXTENSIONS.has(extension);
}
function containsSensitiveText(value: string): boolean {
  return /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/i.test(value) ||
    /\b(?:api[_-]?key|api[_-]?token|access[_-]?token|client[_-]?secret|password|passwd|secret)\b\s*[:=]\s*[\"']?[^\s\"']{8,}/i.test(value) ||
    /\bgh[pousr]_[A-Za-z0-9]{20,}\b/.test(value) || /\bAKIA[0-9A-Z]{16}\b/.test(value) || /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/.test(value);
}
function expireDiffPreviews(now = Date.now()): void {
  for (const [id, preview] of pendingDiffPreviews) if (preview.expiresAt <= now) pendingDiffPreviews.delete(id);
}
async function safeRepositoryFile(root: string, relative: string): Promise<{ file: string; size: number; mtimeMs: number; mode: number; bytes: Buffer }> {
  if (!safeDiffPath(relative)) throw new Error('Only explicitly selected, allowlisted text files can be previewed.');
  let current = root;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink()) throw new Error('Repository symlinks are not followed for diff previews.');
  }
  const real = await fs.realpath(current);
  if (!isWithin(root, real)) throw new Error('The selected file resolves outside the linked repository.');
  const stat = await fs.stat(real);
  if (!stat.isFile()) throw new Error('Diff preview is limited to regular text files.');
  if (stat.size > MAX_UNTRACKED_FILE_BYTES) throw new Error('Selected untracked text files must be 128 KB or smaller.');
  const bytes = await fs.readFile(real);
  if (bytes.length > MAX_UNTRACKED_FILE_BYTES || bytes.includes(0)) throw new Error('Selected untracked file is binary or exceeds the 128 KB limit.');
  const text = bytes.toString('utf8');
  if (!Buffer.from(text, 'utf8').equals(bytes)) throw new Error('Selected untracked files must contain valid UTF-8 text.');
  if (containsSensitiveText(text)) throw new Error('Files containing likely credentials or private keys are excluded from diff previews.');
  return { file: real, size: bytes.length, mtimeMs: stat.mtimeMs, mode: stat.mode, bytes };
}
async function getBoundRepository(projectId: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<{ binding: RepositoryBinding; root: string }> {
  const registry = await readRegistry(deps);
  const binding = registry.bindings.find(item => item.projectId === projectId);
  if (!binding) throw new Error('No local Git repository is linked to this project.');
  const checked = await validateSelectedFolder(binding.path, deps, signal);
  if (checked.repositoryId !== binding.repositoryId || !samePath(checked.repositoryRoot, binding.path)) {
    throw new Error('The linked repository identity changed. Remove this binding and link the repository again.');
  }
  return { binding, root: checked.repositoryRoot };
}
async function getDiffState(root: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal) {
  const [headRaw, indexRaw, statusRaw, diffRaw, untrackedRaw] = await Promise.all([
    runGit(root, ['rev-parse', '--verify', 'HEAD'], deps, signal),
    runGit(root, ['ls-files', '--stage', '-z'], deps, signal),
    runGit(root, ['status', '--porcelain=v1', '-z', '--untracked-files=all'], deps, signal),
    runGit(root, ['diff', '--raw', '--no-renames', 'HEAD', '--'], deps, signal),
    runGit(root, ['ls-files', '--others', '--exclude-standard', '-z'], deps, signal),
  ]);
  const untracked = untrackedRaw.split('\0').filter(Boolean);
  const untrackedMetadata: string[] = [];
  for (const relative of untracked) {
    if (!safeDiffPath(relative)) { untrackedMetadata.push(relative + '\0excluded'); continue; }
    try {
      let current = root;
      for (const part of relative.split('/')) {
        current = path.join(current, part);
        const stat = await fs.lstat(current);
        if (stat.isSymbolicLink()) throw new Error('symlink');
      }
      const real = await fs.realpath(current);
      if (!isWithin(root, real)) throw new Error('outside');
      const stat = await fs.stat(real);
      if (!stat.isFile()) throw new Error('not-file');
      untrackedMetadata.push(relative + '\0' + stat.size + '\0' + stat.mtimeMs + '\0' + stat.mode);
    } catch {
      untrackedMetadata.push(relative + '\0unavailable');
    }
  }
  const head = headRaw.trim();
  return {
    head,
    indexFingerprint: sha256(indexRaw),
    worktreeFingerprint: sha256(statusRaw + '\0' + diffRaw + '\0' + untrackedMetadata.join('\n')),
    trackedPaths: (await runGit(root, ['diff', '--name-only', '-z', '--no-renames', 'HEAD', '--'], deps, signal)).split('\0').filter(Boolean),
    untrackedPaths: untracked,
  };
}

async function isSafeTrackedPath(root: string, relative: string): Promise<boolean> {
  if (!safeDiffPath(relative)) return false;
  let current = root;
  const parts = relative.split('/');
  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    let stat: Awaited<ReturnType<typeof fs.lstat>>;
    try { stat = await fs.lstat(current); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return true; throw error; }
    if (stat.isSymbolicLink()) return false;
    if (index < parts.length - 1 && !stat.isDirectory()) return false;
    if (index === parts.length - 1 && !stat.isFile()) return false;
  }
  const real = await fs.realpath(current);
  return isWithin(root, real);
}

async function buildDiffCandidates(root: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal) {
  const state = await getDiffState(root, deps, signal);
  const trackedPaths: string[] = [];
  for (const relative of state.trackedPaths) if (await isSafeTrackedPath(root, relative)) trackedPaths.push(relative);
  const untracked: Array<{ path: string; size: number }> = [];
  for (const relative of state.untrackedPaths) {
    if (!safeDiffPath(relative)) continue;
    try {
      const file = await safeRepositoryFile(root, relative);
      untracked.push({ path: relative, size: file.size });
    } catch { /* unsafe, binary, oversized and linked files are omitted */ }
  }
  return { state, trackedPaths, untracked, trackedTruncated: trackedPaths.length > 100, untrackedTruncated: untracked.length > 100 };
}
async function buildDiffPreview(root: string, deps: JinkyGitRepositoryServicesDeps, selectedTracked: string[], selectedUntracked: string[], signal?: AbortSignal) {
  const candidates = await buildDiffCandidates(root, deps, signal);
  const trackedPaths = [...new Set(selectedTracked)];
  if (trackedPaths.length !== selectedTracked.length || trackedPaths.some(item => !candidates.trackedPaths.includes(item))) throw new Error('A tracked selection is no longer changed or is not an eligible text file. Refresh candidates and review again.');
  if (trackedPaths.length + selectedUntracked.length < 1) throw new Error('Select at least one tracked or untracked text file for the diff preview.');
  if (trackedPaths.length + selectedUntracked.length > MAX_DIFF_FILES) throw new Error('Diff preview is limited to 20 changed files. Reduce the number of changes or untracked selections.');
  const availableUntracked = new Set(candidates.untracked.map(item => item.path));
  const uniqueUntracked = [...new Set(selectedUntracked)];
  if (uniqueUntracked.length !== selectedUntracked.length || uniqueUntracked.some(item => !availableUntracked.has(item))) {
    throw new Error('An untracked selection is no longer available or is not an eligible UTF-8 text file. Refresh candidates and review again.');
  }
  const files: Array<{ path: string; kind: 'tracked' | 'untracked'; diff: string; bytes: number; sourceSha256?: string; sourceMode?: number }> = [];
  let totalBytes = 0;
  for (const relative of trackedPaths) {
    throwIfAborted(signal);
    const numstat = await runGit(root, ['diff', '--numstat', '--no-renames', 'HEAD', '--', ':(literal)' + relative], deps, signal);
    if (!numstat.trim()) continue;
    if (/^-\t-\t/.test(numstat)) continue;
    const diff = await runGit(root, ['diff', '--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '--unified=3', 'HEAD', '--', ':(literal)' + relative], deps, signal);
    if (containsSensitiveText(diff)) continue;
    const bytes = Buffer.byteLength(diff, 'utf8');
    if (bytes > MAX_DIFF_FILE_BYTES) throw new Error('A tracked file diff exceeds the 64 KB per-file preview limit: ' + relative);
    totalBytes += bytes;
    if (totalBytes > MAX_DIFF_TOTAL_BYTES) throw new Error('Combined diff preview exceeds the 256 KB limit. Reduce the changed-file set.');
    if (diff) files.push({ path: relative, kind: 'tracked', diff, bytes });
  }
  for (const relative of uniqueUntracked) {
    throwIfAborted(signal);
    const file = await safeRepositoryFile(root, relative);
    const content = file.bytes.toString('utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const hasFinalNewline = content.endsWith('\n');
    const lines = content.length === 0 ? [] : content.split('\n');
    if (hasFinalNewline) lines.pop();
    const mode = (file.mode & 0o111) !== 0 ? '100755' : '100644';
    const body = lines.map(line => '+' + line).join('\n');
    const newlineMarker = !hasFinalNewline && lines.length ? '\n\\ No newline at end of file' : '';
    const diff = 'diff --git a/' + relative + ' b/' + relative + '\nnew file mode ' + mode + '\n--- /dev/null\n+++ b/' + relative + '\n@@ -0,0 +' + lines.length + ' @@\n' + body + newlineMarker + '\n';
    const bytes = Buffer.byteLength(diff, 'utf8');
    if (bytes > MAX_DIFF_FILE_BYTES) throw new Error('An untracked file diff exceeds the 64 KB per-file preview limit: ' + relative);
    totalBytes += bytes;
    if (totalBytes > MAX_DIFF_TOTAL_BYTES) throw new Error('Combined diff preview exceeds the 256 KB limit. Reduce the untracked selections.');
    files.push({ path: relative, kind: 'untracked', diff, bytes, sourceSha256: sha256(file.bytes), sourceMode: file.mode & 0o777 });
  }
  if (files.length === 0) throw new Error('No eligible text changes were found in the selected files. Refresh candidates and select current text changes.');
  return { files, totalBytes, trackedCount: trackedPaths.length, untrackedCount: uniqueUntracked.length };
}

async function snapshotStagePath(root: string, relative: string, untracked: boolean): Promise<{ fingerprint: string; size: number }> {
  if (untracked) {
    const file = await safeRepositoryFile(root, relative);
    return { fingerprint: String(file.mode & 0o777) + ':' + sha256(file.bytes), size: file.size };
  }
  if (!await isSafeTrackedPath(root, relative)) throw new Error('A selected tracked path is no longer a safe regular repository file.');
  const absolute = path.join(root, ...relative.split('/'));
  let stat: Awaited<ReturnType<typeof fs.lstat>>;
  try { stat = await fs.lstat(absolute); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { fingerprint: 'deleted', size: 0 };
    throw error;
  }
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('Staging is limited to regular repository files; symlinks and special files are excluded.');
  if (stat.size > MAX_TRACKED_STAGE_FILE_BYTES) throw new Error('Tracked files selected for staging must be 5 MB or smaller.');
  const bytes = await fs.readFile(absolute);
  if (bytes.length > MAX_TRACKED_STAGE_FILE_BYTES) throw new Error('A selected tracked file exceeded the 5 MB staging snapshot limit.');
  return { fingerprint: String(stat.mode & 0o777) + ':' + sha256(bytes), size: bytes.length };
}


interface GitHubRemoteIdentity { owner: string; repository: string; canonicalUrl: string; }
function parseGitHubRemoteIdentity(raw: string): GitHubRemoteIdentity {
  const value = raw.trim();
  if (!value || value.length > 2048 || value.split('').some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) {
    throw new Error('The selected remote URL is invalid.');
  }
  let remotePath = '';
  if (value.startsWith('git@github.com:')) {
    remotePath = value.slice('git@github.com:'.length);
  } else if (/^https:\/\//i.test(value) || /^ssh:\/\//i.test(value)) {
    let parsed: URL;
    try { parsed = new URL(value); } catch { throw new Error('The selected remote URL is invalid.'); }
    if (parsed.hostname.toLowerCase() !== 'github.com' || parsed.port || parsed.search || parsed.hash) {
      throw new Error('Only standard GitHub HTTPS/SSH remotes are supported. No remote operation was performed.');
    }
    if (parsed.protocol === 'https:') {
      if (parsed.username || parsed.password) throw new Error('Credential-bearing remote URLs are not accepted. Remove embedded credentials before remote inspection.');
    } else if (parsed.protocol === 'ssh:') {
      if (parsed.username !== 'git' || parsed.password) throw new Error('Only the standard git@github.com SSH remote identity is supported for inspection.');
    } else {
      throw new Error('The selected remote transport is not supported.');
    }
    remotePath = parsed.pathname;
  } else {
    throw new Error('Only standard GitHub HTTPS/SSH remotes are supported. No remote operation was performed.');
  }
  if (remotePath.includes('%') || remotePath.includes('\\')) throw new Error('The selected remote path is not a standard GitHub repository path.');
  const parts = remotePath.replace(/^\/+|\/+$/g, '').split('/');
  if (parts.length !== 2) throw new Error('The selected remote path is not a standard GitHub owner/repository path.');
  const owner = parts[0];
  const repository = parts[1].replace(/\.git$/i, '');
  const validSegment = (part: string) => /^[A-Za-z0-9_.-]{1,100}$/.test(part) && part !== '.' && part !== '..';
  if (!validSegment(owner) || !validSegment(repository)) throw new Error('The selected remote path contains unsupported owner or repository characters.');
  return { owner, repository, canonicalUrl: 'https://github.com/' + owner + '/' + repository + '.git' };
}
function parseRemoteHead(output: string): { defaultBranch: string; headSha: string } {
  const symbolic = output.match(/^ref:\s+refs\/heads\/([^\s]+)\s+HEAD$/m);
  const head = output.match(/^([a-f0-9]{40,64})\s+HEAD$/m);
  const branch = symbolic?.[1] || '';
  if (!head || !branch || branch.length > 200 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(branch) ||
      branch.includes('..') || branch.includes('//') || branch.endsWith('/') || branch.endsWith('.') || branch.includes('@{')) {
    throw new Error('The remote did not provide a verifiable symbolic default branch and HEAD. Remote delivery is disabled.');
  }
  return { defaultBranch: branch, headSha: head[1] };
}
async function inspectPublicGitHubRemote(root: string, canonicalUrl: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<string> {
  if (deps.remoteInspector) return deps.remoteInspector(root, canonicalUrl, signal);
  return runGit(root, [
    '-c', 'credential.helper=', '-c', 'credential.interactive=false',
    '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always',
    '-c', 'http.sslVerify=true', '-c', 'http.followRedirects=false',
    'ls-remote', '--symref', '--exit-code', '--', canonicalUrl, 'HEAD',
  ], deps, signal);
}

async function githubApiGet(url: string, token: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<{ status: number; data: any }> {
  const timeout = AbortSignal.timeout(COMMAND_TIMEOUT_MS);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const request = deps.githubApiFetch || fetch;
  const response = await request(url, {
    method: 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2026-03-10',
      'User-Agent': 'PanelForge-Jinky-Git-Delivery',
    },
    redirect: 'manual',
    signal: requestSignal,
  });
  if (response.status >= 300 && response.status < 400) throw new Error('GitHub API redirects are not accepted for credentialed requests.');
  const body = await response.text();
  if (new TextEncoder().encode(body).byteLength > MAX_OUTPUT_BYTES) throw new Error('GitHub returned more data than the authenticated preflight limit.');
  let data: any = null;
  if (body) {
    try { data = JSON.parse(body); } catch { throw new Error('GitHub returned an invalid response. No remote write was performed.'); }
  }
  return { status: response.status, data };
}
function expireRemoteAuthSessions(): void {
  const now = Date.now();
  for (const [id, session] of remoteAuthSessions) if (session.expiresAt <= now) remoteAuthSessions.delete(id);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) { const error = new Error('Git diff preview was cancelled.'); error.name = 'AbortError'; throw error; }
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


  app.get('/api/jinky/projects/:projectId/git/diff/candidates', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git diff preview is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const { root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      await assertNoConfiguredFilters(root, deps, controller.signal);
      const candidates = await buildDiffCandidates(root, deps, controller.signal);
      return res.json({ trackedPaths: candidates.trackedPaths.slice(0, 100), untracked: candidates.untracked.slice(0, 100), trackedTruncated: candidates.trackedTruncated, untrackedTruncated: candidates.untrackedTruncated, limits: { maxFiles: MAX_DIFF_FILES, maxFileBytes: MAX_DIFF_FILE_BYTES, maxTotalBytes: MAX_DIFF_TOTAL_BYTES } });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to inspect changed files.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.post('/api/jinky/projects/:projectId/git/diff/preview', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git diff preview is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const selectedTracked = req.body?.trackedPaths;
    const selectedUntracked = req.body?.untrackedPaths;
    if (!Array.isArray(selectedTracked) || !Array.isArray(selectedUntracked)) {
      return res.status(400).json({ error: 'Select trackedPaths and untrackedPaths arrays for this preview.' });
    }
    const selectedCount = selectedTracked.length + selectedUntracked.length;
    if (selectedCount < 1 || selectedCount > MAX_DIFF_FILES ||
        selectedTracked.some((item: unknown) => typeof item !== 'string') ||
        selectedUntracked.some((item: unknown) => typeof item !== 'string')) {
      return res.status(400).json({ error: 'Select between 1 and 20 eligible tracked/untracked text file paths for this preview.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      const preflight = await buildPreflight(binding, deps, controller.signal);
      if (!preflight.head) return res.status(409).json({ error: "Diff preview requires an existing commit (HEAD). Create the repository's initial commit first." });
      if (preflight.detachedHead) return res.status(409).json({ error: 'Diff preview is unavailable on detached HEAD. Switch to a named branch before reviewing changes.' });
      if (preflight.changes.conflicted > 0 || preflight.operationState.merge || preflight.operationState.rebase || preflight.operationState.cherryPick) {
        return res.status(409).json({ error: 'Resolve the active merge/rebase/cherry-pick or index conflicts before preparing a diff preview.' });
      }
      const state = await getDiffState(root, deps, controller.signal);
      const preview = await buildDiffPreview(root, deps, selectedTracked as string[], selectedUntracked as string[], controller.signal);
      const after = await getDiffState(root, deps, controller.signal);
      const untrackedHashes: Record<string, string> = {};
      for (const file of preview.files.filter(item => item.kind === 'untracked')) {
        const current = await safeRepositoryFile(root, file.path);
        const currentHash = sha256(current.bytes);
        if (currentHash !== file.sourceSha256) return res.status(409).json({ error: 'An untracked file changed while the diff was being prepared. Refresh candidates and review again.' });
        untrackedHashes[file.path] = String(file.sourceMode ?? 0) + ':' + currentHash;
      }
      if (state.head !== after.head || state.indexFingerprint !== after.indexFingerprint || state.worktreeFingerprint !== after.worktreeFingerprint) {
        return res.status(409).json({ error: 'The repository changed while the diff was being prepared. Refresh candidates and generate a new preview.' });
      }
      expireDiffPreviews();
      if (pendingDiffPreviews.size >= MAX_DIFF_PREVIEWS) return res.status(429).json({ error: 'Too many active diff previews. Wait for an existing preview to expire.' });
      const previewId = randomUUID();
      const expiresAt = Date.now() + DIFF_PREVIEW_TTL_MS;
      const paths = preview.files.map(file => file.path);
      pendingDiffPreviews.set(previewId, {
        projectId: req.params.projectId, bindingId: binding.id, repositoryId: binding.repositoryId,
        head: state.head, indexFingerprint: state.indexFingerprint, worktreeFingerprint: state.worktreeFingerprint,
        expiresAt, paths, untrackedPaths: preview.files.filter(file => file.kind === 'untracked').map(file => file.path), untrackedHashes, consumed: false,
      });
      return res.json({
        previewId, expiresInMs: DIFF_PREVIEW_TTL_MS, repositoryId: binding.repositoryId,
        head: state.head, indexFingerprint: state.indexFingerprint, worktreeFingerprint: state.worktreeFingerprint,
        files: preview.files, totalBytes: preview.totalBytes,
        limits: { maxFiles: MAX_DIFF_FILES, maxFileBytes: MAX_DIFF_FILE_BYTES, maxTotalBytes: MAX_DIFF_TOTAL_BYTES },
        writePerformed: false,
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to prepare a bounded diff preview.' });
    } finally { res.off('close', abortIfClosed); }
  });


  app.post('/api/jinky/projects/:projectId/git/stage/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git staging approval is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const previewId = req.body?.previewId;
    const selectedPaths = req.body?.selectedPaths;
    const commitMessage = typeof req.body?.commitMessage === 'string' ? req.body.commitMessage.trim() : '';
    if (typeof previewId !== 'string' || !Array.isArray(selectedPaths) ||
        selectedPaths.length < 1 || selectedPaths.length > MAX_DIFF_FILES ||
        selectedPaths.some((item: unknown) => typeof item !== 'string') ||
        new Set(selectedPaths).size !== selectedPaths.length) {
      return res.status(400).json({ error: 'Provide a valid diff preview and 1–20 unique selected file paths.' });
    }
    if (!commitMessage || Buffer.byteLength(commitMessage, 'utf8') > 200 || /[\r\n\u0000-\u001f\u007f]/.test(commitMessage)) {
      return res.status(400).json({ error: 'Enter a one-line commit subject of 1–200 bytes.' });
    }
    try {
      expireDiffPreviews();
      expireStageApprovals();
      const preview = pendingDiffPreviews.get(previewId);
      if (!preview || preview.projectId !== req.params.projectId || preview.consumed) {
        return res.status(404).json({ error: 'Diff preview is missing, expired, already used or belongs to another project.' });
      }
      if (pendingStageApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending Git staging approvals. Try again shortly.' });
      if (selectedPaths.some((item: string) => !preview.paths.includes(item) || !safeDiffPath(item))) {
        return res.status(400).json({ error: 'Staging is limited to paths explicitly included in this exact diff preview.' });
      }
      const { binding, root } = await getBoundRepository(req.params.projectId, deps);
      if (binding.id !== preview.bindingId || binding.repositoryId !== preview.repositoryId) {
        pendingDiffPreviews.delete(previewId);
        return res.status(409).json({ error: 'The linked repository binding changed. Generate a new diff preview.' });
      }
      const preflight = await buildPreflight(binding, deps);
      if (!preflight.head || preflight.detachedHead || preflight.changes.conflicted > 0 ||
          preflight.operationState.merge || preflight.operationState.rebase || preflight.operationState.cherryPick) {
        pendingDiffPreviews.delete(previewId);
        return res.status(409).json({ error: 'Staging requires a named branch, an existing HEAD and no active merge/rebase/cherry-pick or index conflicts.' });
      }
      const state = await getDiffState(root, deps);
      if (state.head !== preview.head || state.indexFingerprint !== preview.indexFingerprint || state.worktreeFingerprint !== preview.worktreeFingerprint) {
        pendingDiffPreviews.delete(previewId);
        return res.status(409).json({ error: 'The repository changed after preview. Refresh the diff and review the latest state before requesting staging approval.' });
      }
      const candidates = await buildDiffCandidates(root, deps);
      const tracked = new Set(candidates.trackedPaths);
      const untracked = new Set(candidates.untracked.map(item => item.path));
      const selectedHashes: Record<string, string> = {};
      let selectedBytes = 0;
      for (const relative of selectedPaths as string[]) {
        const isUntracked = preview.untrackedPaths.includes(relative);
        if (isUntracked ? !untracked.has(relative) : !tracked.has(relative)) {
          return res.status(409).json({ error: 'A selected file is no longer changed or eligible. Refresh the diff preview.' });
        }
        const snapshot = await snapshotStagePath(root, relative, isUntracked);
        if (isUntracked && snapshot.fingerprint !== preview.untrackedHashes[relative]) {
          return res.status(409).json({ error: 'A selected untracked file changed after preview. Refresh the diff preview.' });
        }
        selectedHashes[relative] = snapshot.fingerprint;
        selectedBytes += snapshot.size;
        if (selectedBytes > MAX_STAGE_TOTAL_BYTES) return res.status(400).json({ error: 'Selected files exceed the 20 MB total staging limit.' });
      }
      const afterSnapshot = await getDiffState(root, deps);
      if (afterSnapshot.head !== preview.head || afterSnapshot.indexFingerprint !== preview.indexFingerprint || afterSnapshot.worktreeFingerprint !== preview.worktreeFingerprint) {
        pendingDiffPreviews.delete(previewId);
        return res.status(409).json({ error: 'Repository state changed while staging approval was being prepared. Generate a new diff preview.' });
      }
      const approvalId = randomUUID();
      const expiresAt = Math.min(Date.now() + STAGE_APPROVAL_TTL_MS, preview.expiresAt);
      pendingStageApprovals.set(approvalId, {
        projectId: req.params.projectId, bindingId: binding.id, repositoryId: binding.repositoryId,
        previewId, head: preview.head, indexFingerprint: preview.indexFingerprint,
        worktreeFingerprint: preview.worktreeFingerprint, selectedPaths: [...selectedPaths] as string[], selectedHashes,
        commitMessage, expiresAt,
      });
      return res.status(201).json({
        approvalId, previewId, selectedPaths: [...selectedPaths], commitMessage,
        expiresInMs: Math.max(0, expiresAt - Date.now()), writePerformed: false,
        action: 'stage-selected-paths-and-prepare-commit-message',
      });
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to prepare Git staging approval.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/stage/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git staging approval is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'An approval identifier and explicit approval decision are required.' });
    }
    expireStageApprovals();
    const approval = pendingStageApprovals.get(req.body.approvalId);
    if (!approval || approval.projectId !== req.params.projectId) {
      return res.status(404).json({ error: 'Staging approval is missing, expired, already used or belongs to another project.' });
    }
    pendingStageApprovals.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, writePerformed: false, message: 'Staging was declined. The repository index was not changed.' });
    const preview = pendingDiffPreviews.get(approval.previewId);
    if (!preview || preview.consumed || preview.expiresAt <= Date.now()) {
      pendingDiffPreviews.delete(approval.previewId);
      return res.status(409).json({ error: 'The approved diff preview expired or was already consumed. Generate a new preview.' });
    }
    preview.consumed = true;
    pendingDiffPreviews.delete(approval.previewId);
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (binding.id !== approval.bindingId || binding.repositoryId !== approval.repositoryId) {
        return res.status(409).json({ error: 'The linked repository binding changed. Nothing was staged.' });
      }
      const preflight = await buildPreflight(binding, deps, controller.signal);
      if (!preflight.head || preflight.detachedHead || preflight.changes.conflicted > 0 ||
          preflight.operationState.merge || preflight.operationState.rebase || preflight.operationState.cherryPick) {
        return res.status(409).json({ error: 'Staging requires a named branch, an existing HEAD and no active merge/rebase/cherry-pick or index conflicts.' });
      }
      const before = await getDiffState(root, deps, controller.signal);
      if (before.head !== approval.head || before.indexFingerprint !== approval.indexFingerprint || before.worktreeFingerprint !== approval.worktreeFingerprint) {
        return res.status(409).json({ error: 'Repository state changed after approval was prepared. Nothing was staged; generate a new diff preview.' });
      }
      const candidates = await buildDiffCandidates(root, deps, controller.signal);
      const tracked = new Set(candidates.trackedPaths);
      const untracked = new Set(candidates.untracked.map(item => item.path));
      let selectedBytes = 0;
      for (const relative of approval.selectedPaths) {
        const isUntracked = preview.untrackedPaths.includes(relative);
        if (isUntracked ? !untracked.has(relative) : !tracked.has(relative)) {
          return res.status(409).json({ error: 'A selected file is no longer changed or eligible. Nothing was staged.' });
        }
        const snapshot = await snapshotStagePath(root, relative, isUntracked);
        if (snapshot.fingerprint !== approval.selectedHashes[relative]) {
          return res.status(409).json({ error: 'A selected file changed after approval was prepared. Nothing was staged.' });
        }
        selectedBytes += snapshot.size;
        if (selectedBytes > MAX_STAGE_TOTAL_BYTES) return res.status(400).json({ error: 'Selected files exceed the 20 MB total staging limit.' });
      }
      const beforeStage = await getDiffState(root, deps, controller.signal);
      if (beforeStage.head !== approval.head || beforeStage.indexFingerprint !== approval.indexFingerprint || beforeStage.worktreeFingerprint !== approval.worktreeFingerprint) {
        return res.status(409).json({ error: 'Repository state changed immediately before staging. Nothing was staged.' });
      }
      expireCommitPreparations();
      if (pendingCommitPreparations.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending commit-preparation records. Nothing was staged.' });
      const pathspecs = approval.selectedPaths.map(relative => ':(literal)' + relative);
      await runGit(root, ['add', '--', ...pathspecs], deps, controller.signal);
      const stagedRaw = await runGit(root, ['diff', '--cached', '--name-only', '-z', 'HEAD', '--'], deps, controller.signal);
      const stagedSet = new Set(stagedRaw.split('\0').filter(Boolean));
      const missing = approval.selectedPaths.filter(relative => !stagedSet.has(relative));
      if (missing.length) return res.status(409).json({ error: 'Git did not stage every approved path. Inspect the current index before continuing.' });
      const after = await getDiffState(root, deps, controller.signal);
      for (const relative of approval.selectedPaths) {
        const snapshot = await snapshotStagePath(root, relative, preview.untrackedPaths.includes(relative));
        if (snapshot.fingerprint !== approval.selectedHashes[relative]) {
          return res.status(409).json({ error: 'A selected file changed during staging. Inspect the Git index and worktree before continuing; no commit was created.' });
        }
      }
      const preparationId = randomUUID();
      const preparedAt = new Date().toISOString();
      const expiresAt = Date.now() + COMMIT_PREPARATION_TTL_MS;
      pendingCommitPreparations.set(preparationId, {
        id: preparationId, projectId: req.params.projectId, bindingId: binding.id,
        repositoryId: binding.repositoryId, head: after.head,
        indexFingerprint: after.indexFingerprint, worktreeFingerprint: after.worktreeFingerprint,
        selectedPaths: [...approval.selectedPaths], commitMessage: approval.commitMessage,
        preparedAt, expiresAt,
      });
      return res.json({
        approved: true, writePerformed: true, stagedPaths: approval.selectedPaths,
        commitPreparation: {
          id: preparationId, commitMessage: approval.commitMessage, selectedPaths: approval.selectedPaths,
          head: after.head, preparedAt, expiresInMs: COMMIT_PREPARATION_TTL_MS, commitCreated: false,
        },
        repository: { repositoryId: binding.repositoryId, branch: preflight.branch, head: after.head },
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to stage the approved Git paths.' });
    } finally { res.off('close', abortIfClosed); }
  });


  app.get('/api/jinky/projects/:projectId/git/remote/preflight', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Remote Git inspection is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const registry = await readRegistry(deps);
      const binding = registry.bindings.find(item => item.projectId === req.params.projectId);
      if (!binding) return res.status(404).json({ error: 'No local Git repository is linked to this project.' });
      if (!binding.remoteName) return res.status(409).json({ error: 'Select a GitHub remote before remote inspection. No remote operation was performed.' });
      const { root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      const local = await buildPreflight(binding, deps, controller.signal);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(binding.remoteName)) throw new Error('The selected remote name contains unsupported characters.');
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      const unsafeConfig = await optionalGit(root, [
        'config', '--local', '--name-only', '--get-regexp',
        '^(url\\..*\\.insteadof|http(\\..*)?\\.(extraheader|proxy|cookiefile|sslcert|sslkey)|remote\\..*\\.proxy|include(if)?\\..*\\.path)$',
      ], deps, controller.signal);
      if (unsafeConfig) {
        throw new Error('Remote inspection is disabled because local Git configuration contains a URL rewrite, credential header, proxy, client certificate or included config. Remove it before inspection.');
      }
      const remoteOutput = await inspectPublicGitHubRemote(root, identity.canonicalUrl, deps, controller.signal);
      const remoteHead = parseRemoteHead(remoteOutput);
      return res.json({
        remote: { provider: 'github', owner: identity.owner, repository: identity.repository, canonicalName: identity.owner + '/' + identity.repository, defaultBranch: remoteHead.defaultBranch, headSha: remoteHead.headSha },
        local: { branch: local.branch, head: local.head, clean: local.changes.clean, staged: local.changes.staged, unstaged: local.changes.unstaged, untracked: local.changes.untracked, conflicted: local.changes.conflicted, headMatchesRemote: Boolean(local.head && local.head === remoteHead.headSha) },
        branchProtection: 'unknown', remotePermission: 'unknown',
        authentication: 'anonymous-public-read-only',
        writePerformed: false,
        capabilities: { fetch: false, stage: false, commit: false, push: false, pullRequest: false, merge: false },
        inspectedAt: new Date().toISOString(),
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Remote Git inspection failed. No remote write was performed.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.post('/api/jinky/projects/:projectId/git/remote/authenticate', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'GitHub authentication is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    if (!/^github_pat_[A-Za-z0-9_]{20,240}$/.test(token)) {
      return res.status(400).json({ error: 'Enter a fine-grained GitHub personal access token. Classic tokens and credential-bearing remote URLs are not accepted.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      expireRemoteAuthSessions();
      for (const [id, session] of remoteAuthSessions) if (session.projectId === req.params.projectId) remoteAuthSessions.delete(id);
      if (remoteAuthSessions.size >= MAX_REMOTE_AUTH_SESSIONS) return res.status(429).json({ error: 'Too many active GitHub authentication sessions. Clear an existing session or try again after one expires.' });
      const registry = await readRegistry(deps);
      const binding = registry.bindings.find(item => item.projectId === req.params.projectId);
      if (!binding?.remoteName) return res.status(409).json({ error: 'Link a repository and select its GitHub remote before authenticating.' });
      const { root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      await buildPreflight(binding, deps, controller.signal);
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(binding.remoteName)) throw new Error('The selected remote name contains unsupported characters.');
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      const unsafeConfig = await optionalGit(root, [
        'config', '--local', '--name-only', '--get-regexp',
        '^(url\\..*\\.insteadof|http(\\..*)?\\.(extraheader|proxy|cookiefile|sslcert|sslkey)|remote\\..*\\.proxy|include(if)?\\..*\\.path)$',
      ], deps, controller.signal);
      if (unsafeConfig) throw new Error('Authenticated GitHub access is disabled because local Git configuration contains credential or transport overrides. Remove them before continuing.');
      const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(identity.owner) + '/' + encodeURIComponent(identity.repository);
      const repositoryResponse = await githubApiGet(apiBase, token, deps, controller.signal);
      if (repositoryResponse.status === 401) return res.status(401).json({ error: 'GitHub rejected the token. Check that it is valid, active and not expired.' });
      if (repositoryResponse.status !== 200 || !repositoryResponse.data || typeof repositoryResponse.data !== 'object') {
        return res.status(409).json({ error: 'The token could not verify access to this exact GitHub repository. No remote write was performed.' });
      }
      const repoData = repositoryResponse.data;
      const defaultBranch = typeof repoData.default_branch === 'string' ? repoData.default_branch : '';
      if (String(repoData.full_name || '').toLowerCase() !== (identity.owner + '/' + identity.repository).toLowerCase() ||
          !defaultBranch || defaultBranch.length > 200 || !/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(defaultBranch) ||
          defaultBranch.includes('..') || defaultBranch.includes('//') || defaultBranch.endsWith('/') ||
          defaultBranch.endsWith('.') || defaultBranch.includes('@{') || repoData.archived === true || repoData.disabled === true) {
        return res.status(409).json({ error: 'The authenticated repository identity, default branch or repository availability could not be verified. No remote write was performed.' });
      }
      if (repoData.permissions?.push !== true) {
        return res.status(403).json({ error: 'The authenticated GitHub account does not have confirmed push permission for this repository. No remote write was performed.' });
      }
      const branchPath = encodeURIComponent(defaultBranch);
      const [branch, protection, rules] = await Promise.all([
        githubApiGet(apiBase + '/branches/' + branchPath, token, deps, controller.signal),
        githubApiGet(apiBase + '/branches/' + branchPath + '/protection', token, deps, controller.signal),
        githubApiGet(apiBase + '/rules/branches/' + branchPath, token, deps, controller.signal),
      ]);
      const remoteHeadSha = branch.data?.commit?.sha;
      if (branch.status !== 200 || branch.data?.name !== defaultBranch ||
          typeof remoteHeadSha !== 'string' || !/^[a-f0-9]{40,64}$/i.test(remoteHeadSha)) {
        return res.status(409).json({ error: 'GitHub did not provide a verifiable authenticated default-branch head. No remote write was performed.' });
      }
      if (protection.status !== 200 || rules.status !== 200 || !Array.isArray(rules.data)) {
        return res.status(409).json({ error: 'GitHub did not confirm readable branch protection and active ruleset data. A 404 may mean an unprotected branch or insufficient token permission; policy remains unknown and remote writes stay disabled.' });
      }
      const branchProtection = 'protected';
      const sessionId = randomUUID();
      const expiresAt = Date.now() + REMOTE_AUTH_TTL_MS;
      remoteAuthSessions.set(sessionId, {
        id: sessionId, projectId: req.params.projectId, bindingId: binding.id,
        repositoryId: binding.repositoryId, owner: identity.owner, repository: identity.repository,
        token, defaultBranch, remoteHeadSha,
        branchProtection, activeRuleCount: rules.data.length, expiresAt,
      });
      const expiryTimer = setTimeout(() => remoteAuthSessions.delete(sessionId), REMOTE_AUTH_TTL_MS);
      expiryTimer.unref?.();
      return res.status(201).json({
        sessionId, expiresInMs: REMOTE_AUTH_TTL_MS,
        remote: { canonicalName: identity.owner + '/' + identity.repository, defaultBranch, headSha: remoteHeadSha },
        accountPermission: { push: true },
        tokenPermissionChecks: { metadataRead: true, contentsRead: true, administrationRead: true, contentsWrite: 'unverified', pullRequestsWrite: 'unverified' },
        branchProtection, activeRuleCount: rules.data.length,
        tokenStorage: 'server-memory-only', tokenReturned: false,
        requiredTokenPermissions: ['Metadata: read', 'Contents: read and write', 'Pull requests: read and write', 'Administration: read'],
        writeEnabled: false,
        capabilities: { push: false, pullRequest: false, merge: false },
        inspectedAt: new Date().toISOString(),
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Authenticated GitHub preflight failed. No remote write was performed.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.delete('/api/jinky/projects/:projectId/git/remote/authenticate', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'GitHub authentication is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId) || typeof req.body?.sessionId !== 'string') return res.status(400).json({ error: 'A valid project and authentication session are required.' });
    const session = remoteAuthSessions.get(req.body.sessionId);
    if (!session || session.projectId !== req.params.projectId) return res.status(404).json({ cleared: false, message: 'The authentication session is missing, expired or belongs to another project.' });
    remoteAuthSessions.delete(req.body.sessionId);
    return res.json({ cleared: true, tokenStorage: 'server-memory-only' });
  });

  app.delete('/api/jinky/projects/:projectId/git/binding', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const registry = await readRegistry(deps);
      registry.bindings = registry.bindings.filter(item => item.projectId !== req.params.projectId);
      for (const [id, session] of remoteAuthSessions) if (session.projectId === req.params.projectId) remoteAuthSessions.delete(id);
      await writeRegistry(deps, registry);
      return res.json({ removed: true, filesystemChanged: false });
    } catch (error) { return res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to remove Git repository binding.' }); }
  });
}

`````

## src/components/jinky/JinkyGitRepositoryPanel.tsx

`````text
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GitBranch, RefreshCw, ShieldAlert, Unlink } from 'lucide-react';

interface RepositoryBinding {
  id: string;
  repositoryId: string;
  path: string;
  remoteName: string | null;
  defaultBranch: string | null;
}
interface RepositoryPreflight {
  bindingId: string;
  repositoryId: string;
  path: string;
  repositoryName: string;
  branch: string | null;
  detachedHead: boolean;
  head: string | null;
  upstream: string | null;
  defaultBranch: string | null;
  remote: { name: string; url: string | null } | null;
  remotes: Array<{ name: string; selected: boolean }>;
  aheadBehind: { ahead: number; behind: number } | null;
  changes: { staged: number; unstaged: number; untracked: number; conflicted: number; clean: boolean };
  shallow: boolean;
  operationState: { merge: boolean; rebase: boolean; cherryPick: boolean };
  branchProtection: 'unknown';
  remotePermission: 'unknown';
  inspectedAt: string;
  capabilities: { readOnly: boolean; fetch: boolean; stage: boolean; commit: boolean; push: boolean; pullRequest: boolean; merge: boolean };
}
interface FeedEntry { id: number; at: string; stage: string; message: string; details: string; tone: 'normal' | 'success' | 'error'; }

interface DiffCandidates {
  trackedPaths: string[];
  untracked: Array<{ path: string; size: number }>;
  trackedTruncated: boolean;
  untrackedTruncated: boolean;
  limits: { maxFiles: number; maxFileBytes: number; maxTotalBytes: number };
}

interface StageApprovalRequest {
  approvalId: string;
  previewId: string;
  selectedPaths: string[];
  commitMessage: string;
  expiresInMs: number;
  writePerformed: false;
}
interface CommitPreparation {
  id: string;
  commitMessage: string;
  selectedPaths: string[];
  head: string;
  preparedAt: string;
  expiresInMs: number;
  commitCreated: false;
}
interface StageApprovalResult {
  approved: boolean;
  writePerformed: boolean;
  stagedPaths?: string[];
  commitPreparation?: CommitPreparation;
}

interface RemotePreflight {
  remote: { provider: 'github'; owner: string; repository: string; canonicalName: string; defaultBranch: string; headSha: string };
  local: { branch: string | null; head: string | null; clean: boolean; staged: number; unstaged: number; untracked: number; conflicted: number; headMatchesRemote: boolean };
  branchProtection: 'unknown';
  remotePermission: 'unknown';
  authentication: 'anonymous-public-read-only';
  writePerformed: false;
  capabilities: { fetch: false; stage: false; commit: false; push: false; pullRequest: false; merge: false };
  inspectedAt: string;
}

interface RemoteAuthSession {
  sessionId: string; expiresInMs: number;
  remote: { canonicalName: string; defaultBranch: string; headSha: string };
  accountPermission: { push: boolean };
  branchProtection: 'protected' | 'unprotected'; activeRuleCount: number;
  tokenStorage: 'server-memory-only'; tokenReturned: false;
  requiredTokenPermissions: string[]; writeEnabled: false;
  capabilities: { push: false; pullRequest: false; merge: false };
  inspectedAt: string;
}

interface DiffPreview {
  previewId: string;
  expiresInMs: number;
  repositoryId: string;
  head: string;
  indexFingerprint: string;
  worktreeFingerprint: string;
  files: Array<{ path: string; kind: 'tracked' | 'untracked'; diff: string; bytes: number; sourceSha256?: string }>;
  totalBytes: number;
  writePerformed: false;
}


function formatElapsed(milliseconds: number): string {
  const tenths = Math.floor((milliseconds % 1000) / 100);
  const totalSeconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0') + '.' + tenths;
}

async function readApi<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Git repository request failed.');
  return payload;
}

export const JinkyGitRepositoryPanel: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record: recordProject }) => {
  const [folderPath, setFolderPath] = useState('');
  const [remoteChoice, setRemoteChoice] = useState('');
  const [binding, setBinding] = useState<RepositoryBinding | null>(null);
  const [preflight, setPreflight] = useState<RepositoryPreflight | null>(null);
  const [remotePreflight, setRemotePreflight] = useState<RemotePreflight | null>(null);
  const [tokenDraft, setTokenDraft] = useState('');
  const [remoteAuth, setRemoteAuth] = useState<RemoteAuthSession | null>(null);
  const [diffCandidates, setDiffCandidates] = useState<DiffCandidates | null>(null);
  const [selectedTracked, setSelectedTracked] = useState<string[]>([]);
  const [selectedUntracked, setSelectedUntracked] = useState<string[]>([]);
  const [diffPreview, setDiffPreview] = useState<DiffPreview | null>(null);
  const [commitMessage, setCommitMessage] = useState('');
  const [stageApproval, setStageApproval] = useState<StageApprovalRequest | null>(null);
  const [commitPreparation, setCommitPreparation] = useState<CommitPreparation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [feed, setFeed] = useState<FeedEntry[]>([]);
  const [feedCollapsed, setFeedCollapsed] = useState(false);
  const [activeStage, setActiveStage] = useState('');
  const [runStartedAt, setRunStartedAt] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const feedSequence = useRef(0);
  const runStartedAtRef = useRef<number | null>(null);
  const base = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/git';

  const record = useCallback((message: string, tone: FeedEntry['tone'] = 'normal', stage = 'Update', details = '') => {
    feedSequence.current += 1;
    const entry: FeedEntry = { id: feedSequence.current, at: new Date().toLocaleTimeString(), stage, message, details, tone };
    setFeed(current => [...current, entry].slice(-40));
  }, []);
  const beginRun = useCallback((stage: string, details: string) => {
    const startedAt = Date.now();
    runStartedAtRef.current = startedAt;
    setActiveStage(stage);
    setRunStartedAt(startedAt);
    setElapsedMs(0);
    record(stage + ' started.', 'normal', stage, details);
  }, [record]);
  const finishRun = useCallback((message: string, tone: FeedEntry['tone'], details: string) => {
    const startedAt = runStartedAtRef.current;
    const duration = startedAt === null ? 0 : Date.now() - startedAt;
    record(message, tone, 'Complete', details + ' Elapsed: ' + formatElapsed(duration) + '.');
    runStartedAtRef.current = null;
    setActiveStage('');
    setRunStartedAt(null);
  }, [record, runStartedAt]);

  useEffect(() => {
    if (runStartedAt === null) return;
    const updateElapsed = () => setElapsedMs(Date.now() - runStartedAt);
    updateElapsed();
    const timer = window.setInterval(updateElapsed, 100);
    return () => window.clearInterval(timer);
  }, [runStartedAt]);

  const refreshPreflight = useCallback(async () => {
    if (!binding) return;
    setBusy(true); setError(''); setRemotePreflight(null); setDiffCandidates(null); setDiffPreview(null); setStageApproval(null);
    beginRun('Repository preflight', 'Read-only local inspection. No remote network request or Git mutation is performed.');
    try {
      const data = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
      setPreflight(data.preflight);
      setRemoteChoice(data.preflight.remote?.name ?? '');
      await recordProject('git.repository.preflight', { repositoryId: data.preflight.repositoryId, repositoryName: data.preflight.repositoryName, branch: data.preflight.branch, head: data.preflight.head, remoteName: data.preflight.remote?.name ?? null, changes: data.preflight.changes, inspectedAt: data.preflight.inspectedAt }).catch(() => undefined);
      finishRun('Read-only repository preflight completed.', 'success', 'Repository: ' + data.preflight.repositoryName + '; branch: ' + (data.preflight.branch || 'detached/unborn') + '; HEAD: ' + (data.preflight.head || 'unavailable') + '.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Repository preflight failed.';
      setError(message); finishRun('Repository preflight failed.', 'error', message);
    } finally { setBusy(false); }
  }, [base, binding, beginRun, finishRun, recordProject]);

  const inspectRemote = async () => {
    if (!binding) return;
    setBusy(true); setError(''); setRemotePreflight(null);
    beginRun('Remote target preflight', 'Read-only anonymous HTTPS inspection of a standard public GitHub remote. No credential helper, fetch, stage, commit or remote write is used.');
    try {
      const data = await readApi<RemotePreflight>(await fetch(base + '/remote/preflight', { cache: 'no-store' }));
      setRemotePreflight(data);
      await recordProject('git.repository.remote.preflight', {
        repositoryId: preflight?.repositoryId, remote: data.remote.canonicalName,
        defaultBranch: data.remote.defaultBranch, remoteHead: data.remote.headSha,
        localHeadMatchesRemote: data.local.headMatchesRemote, writePerformed: false,
      }).catch(() => undefined);
      finishRun('Public GitHub remote inspected.', 'success', data.remote.canonicalName + '; default branch ' + data.remote.defaultBranch + '; remote HEAD ' + data.remote.headSha + '. Branch protection and write permission remain unknown; no write capability was enabled.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Remote target inspection failed.';
      setError(message); finishRun('Remote target inspection failed.', 'error', message);
    } finally { setBusy(false); }
  };

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const data = await readApi<{ binding: RepositoryBinding | null }>(await fetch(base, { cache: 'no-store' }));
        if (!active) return;
        setBinding(data.binding);
        if (data.binding) { setFolderPath(data.binding.path); setRemoteChoice(data.binding.remoteName ?? ''); }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load the repository link.');
      }
    })();
    return () => { active = false; };
  }, [base]);

  const linkRepository = async () => {
    if (!folderPath.trim()) return;
    setBusy(true); setError(''); setPreflight(null); setRemotePreflight(null); setDiffCandidates(null); setDiffPreview(null); setSelectedTracked([]); setSelectedUntracked([]); setStageApproval(null); setCommitPreparation(null);
    beginRun('Repository binding', 'Validate the exact repository-root folder and store a project-bound local link. No repository files or refs are changed.');
    try {
      const data = await readApi<{ binding: RepositoryBinding }>(await fetch(base + '/bind', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: folderPath.trim(), ...(remoteChoice ? { remoteName: remoteChoice } : {}) }),
      }));
      if (remoteAuth) await fetch(base + '/remote/authenticate', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: remoteAuth.sessionId }) }).catch(() => undefined);
      setRemoteAuth(null); setTokenDraft('');
      setBinding(data.binding);
      setRemoteChoice(data.binding.remoteName ?? '');
      record('Repository link verified.', 'success', 'Binding', 'Canonical path: ' + data.binding.path + '; repository identity: ' + data.binding.repositoryId + '.');
      await recordProject('git.repository.linked', { repositoryId: data.binding.repositoryId, repositoryName: data.binding.path.split(/[\\/]/).filter(Boolean).pop() || 'repository', remoteName: data.binding.remoteName, readOnly: true }).catch(() => undefined);
      setActiveStage('Read-only preflight');
      record('Read-only preflight started.', 'normal', 'Preflight', 'Inspect branch, HEAD, local worktree status and redacted remote metadata.');
      const checked = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
      setPreflight(checked.preflight);
      setRemoteChoice(checked.preflight.remote?.name ?? '');
      await recordProject('git.repository.preflight', { repositoryId: checked.preflight.repositoryId, repositoryName: checked.preflight.repositoryName, branch: checked.preflight.branch, head: checked.preflight.head, remoteName: checked.preflight.remote?.name ?? null, changes: checked.preflight.changes, inspectedAt: checked.preflight.inspectedAt }).catch(() => undefined);
      finishRun('Repository linked and preflight completed.', 'success', 'Repository: ' + checked.preflight.repositoryName + '; branch: ' + (checked.preflight.branch || 'detached/unborn') + '; HEAD: ' + (checked.preflight.head || 'unavailable') + '.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not link this repository.';
      setError(message); finishRun('Repository binding failed.', 'error', message);
    } finally { setBusy(false); }
  };


  const refreshDiffCandidates = async () => {
    if (!binding) return;
    setBusy(true); setError(''); setDiffPreview(null); setStageApproval(null);
    beginRun('Changed-file discovery', 'Read-only local Git inspection. No staging, commit or remote operation is performed.');
    try {
      const data = await readApi<DiffCandidates>(await fetch(base + '/diff/candidates', { cache: 'no-store' }));
      setDiffCandidates(data);
      setSelectedTracked([]);
      setSelectedUntracked([]);
      finishRun('Changed-file candidates loaded.', 'success', 'Tracked changed files: ' + data.trackedPaths.length + '; eligible untracked text files: ' + data.untracked.length + '.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not inspect changed files.';
      setError(message); finishRun('Changed-file discovery failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const createDiffPreview = async () => {
    if (!binding || !diffCandidates) return;
    setBusy(true); setError(''); setDiffPreview(null); setStageApproval(null);
    beginRun('Bounded diff preview', 'Read only the tracked and untracked text files explicitly selected below. No repository writes occur.');
    try {
      const data = await readApi<DiffPreview>(await fetch(base + '/diff/preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trackedPaths: selectedTracked, untrackedPaths: selectedUntracked }),
      }));
      setDiffPreview(data);
      await recordProject('git.repository.diff.previewed', {
        repositoryId: data.repositoryId, head: data.head,
        files: data.files.map(file => ({ path: file.path, kind: file.kind, bytes: file.bytes })),
        totalBytes: data.totalBytes, writePerformed: false,
      }).catch(() => undefined);
      finishRun('Bounded diff preview generated.', 'success', data.files.length + ' file(s), ' + data.totalBytes + ' bytes. Preview expires in two minutes; no Git write was performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare the diff preview.';
      setError(message); finishRun('Diff preview failed.', 'error', message);
    } finally { setBusy(false); }
  };


  const prepareStagingApproval = async () => {
    if (!binding || !diffPreview || !commitMessage.trim()) return;
    setBusy(true); setError(''); setStageApproval(null);
    beginRun('Prepare staging approval', 'Requesting a one-use approval for exactly the files shown in this diff preview. No repository write occurs yet.');
    try {
      const data = await readApi<StageApprovalRequest>(await fetch(base + '/stage/prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previewId: diffPreview.previewId,
          selectedPaths: diffPreview.files.map(file => file.path),
          commitMessage: commitMessage.trim(),
        }),
      }));
      setStageApproval(data);
      finishRun('One-use staging approval prepared.', 'success', data.selectedPaths.length + ' explicitly selected path(s). Repository index unchanged until the approval is confirmed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare staging approval.';
      setError(message); finishRun('Staging approval preparation failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const decideStagingApproval = async (approved: boolean) => {
    if (!stageApproval) return;
    setBusy(true); setError('');
    beginRun(approved ? 'Approved staging' : 'Decline staging', approved ? 'Consuming the one-use approval and staging only the listed literal paths. No commit is created.' : 'Declining the one-use approval. No repository write will occur.');
    try {
      const result = await readApi<StageApprovalResult>(await fetch(base + '/stage/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: stageApproval.approvalId, approved }),
      }));
      setStageApproval(null);
      if (approved && result.approved) {
        if (!result.commitPreparation) throw new Error('Staging completed without a commit-preparation record. Inspect the repository before continuing.');
        const stagedPaths = result.stagedPaths ?? result.commitPreparation.selectedPaths;
        setCommitPreparation(result.commitPreparation);
        setDiffPreview(null); setDiffCandidates(null); setSelectedTracked([]); setSelectedUntracked([]);
        const refreshed = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
        setPreflight(refreshed.preflight);
        await recordProject('git.repository.stage.approved', {
          repositoryId: binding?.repositoryId, head: result.commitPreparation.head,
          paths: stagedPaths, commitMessage: result.commitPreparation.commitMessage,
          commitCreated: false, remoteOperation: false,
        }).catch(() => undefined);
        finishRun('Approved files staged; commit prepared, not created.', 'success', stagedPaths.length + ' path(s) staged. No commit or remote operation was performed.');
      } else {
        finishRun('Staging approval declined.', 'success', 'The repository index was not changed.');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The staging approval could not be completed.';
      setStageApproval(null); setDiffPreview(null); setDiffCandidates(null); setSelectedTracked([]); setSelectedUntracked([]); setError(message); finishRun('Staging approval failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const authenticateRemote = async () => {
    if (!binding || !preflight?.remote || !tokenDraft.trim()) return;
    const token = tokenDraft.trim();
    setTokenDraft('');
    setBusy(true); setError(''); setRemoteAuth(null);
    beginRun('Authenticated GitHub policy preflight', 'The fine-grained token is sent only to the local PanelForge service. It is not written to history, settings, Git configuration or the remote URL.');
    try {
      const data = await readApi<RemoteAuthSession>(await fetch(base + '/remote/authenticate', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      }));
      setRemoteAuth(data);
      await recordProject('git.repository.remote.authenticated', {
        repositoryId: binding.repositoryId, remote: data.remote.canonicalName,
        defaultBranch: data.remote.defaultBranch, branchProtection: data.branchProtection,
        activeRuleCount: data.activeRuleCount, expiresInMs: data.expiresInMs,
        tokenStored: false, writeEnabled: false,
      }).catch(() => undefined);
      finishRun('Authenticated GitHub policy preflight completed.', 'success',
        data.remote.canonicalName + '; push permission confirmed; default branch protection: ' + data.branchProtection +
        '; active rulesets: ' + data.activeRuleCount + '. Token retained in server memory for up to 10 minutes. No remote write was performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Authenticated GitHub preflight failed.';
      setError(message); finishRun('Authenticated GitHub preflight failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const clearRemoteAuth = async () => {
    if (!remoteAuth) return;
    setBusy(true); setError('');
    beginRun('Clear GitHub authentication', 'Revoke the short-lived in-memory token session for this project and repository.');
    try {
      await readApi<{ cleared: boolean }>(await fetch(base + '/remote/authenticate', {
        method: 'DELETE', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: remoteAuth.sessionId }),
      }));
      setRemoteAuth(null);
      await recordProject('git.repository.remote.authentication-cleared', {
        repositoryId: binding?.repositoryId, tokenStored: false, writeEnabled: false,
      }).catch(() => undefined);
      finishRun('GitHub authentication cleared.', 'success', 'The in-memory session was revoked. No remote write was performed.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not clear GitHub authentication.';
      setError(message); finishRun('Clearing GitHub authentication failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const unlinkRepository = async () => {
    setBusy(true); setError('');
    beginRun('Remove repository link', 'Delete only the project-bound binding record. The linked Git repository and all files remain untouched.');
    try {
      await readApi<{ removed: boolean }>(await fetch(base + '/binding', { method: 'DELETE' }));
      if (remoteAuth) await fetch(base + '/remote/authenticate', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: remoteAuth.sessionId }) }).catch(() => undefined);
      setRemoteAuth(null); setTokenDraft('');
      setBinding(null); setPreflight(null); setRemotePreflight(null); setDiffCandidates(null); setDiffPreview(null); setSelectedTracked([]); setSelectedUntracked([]); setStageApproval(null); setCommitPreparation(null);
      await recordProject('git.repository.unlinked', { filesystemChanged: false }).catch(() => undefined);
      finishRun('Repository link removed.', 'success', 'Only the local binding record was removed; filesystemChanged=false.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not remove the repository link.';
      setError(message); finishRun('Removing the repository link failed.', 'error', message);
    } finally { setBusy(false); }
  };

  return (
    <section className="mt-3 rounded-lg border border-slate-800 bg-[#0B0F15] p-3" aria-label="Local Git repository">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-xs font-semibold text-slate-200"><GitBranch size={14} /> Local Git repository</h3>
          <p className="mt-1 max-w-3xl text-[10px] text-slate-400">Link a repository folder on this PC to inspect its current branch, local changes and configured remote. G1 is local-only; a separate G3 check can inspect public GitHub remote HEAD without credentials or writes.</p>
        </div>
        {binding && <button type="button" onClick={() => void refreshPreflight()} disabled={busy} className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-1.5 text-[10px] text-slate-300 hover:border-red-400/50 disabled:opacity-40"><RefreshCw size={11} /> Refresh preflight</button>}
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="text-[10px] text-slate-400">Local repository folder
          <input value={folderPath} onChange={event => setFolderPath(event.target.value)} placeholder="C:\\Users\\you\\source\\my-repository" maxLength={2048} spellCheck={false} autoComplete="off" className="mt-1 w-full rounded border border-slate-700 bg-[#080B10] px-2 py-2 font-mono text-[11px] text-slate-200 outline-none focus:border-red-400/60" />
        </label>
        <div className="flex items-end gap-2">
          <button type="button" onClick={() => void linkRepository()} disabled={busy || !folderPath.trim()} className="rounded bg-red-500/15 px-3 py-2 text-[10px] font-medium text-red-200 hover:bg-red-500/25 disabled:opacity-40">{binding ? 'Relink folder' : 'Link repository'}</button>
          {binding && <button type="button" onClick={() => void unlinkRepository()} disabled={busy} title="Remove the link only; leave repository files unchanged" className="rounded border border-slate-700 p-2 text-slate-400 hover:text-red-300 disabled:opacity-40"><Unlink size={13} /></button>}
        </div>
      </div>
      <p className="mt-1 text-[9px] text-slate-500">Paste the full repository root folder path, not a subfolder. Access is limited to your user folder and any administrator-configured JINKY_GIT_ALLOWED_ROOTS. PanelForge's own application folder and sensitive system/credential folders are blocked.</p>
      {error && <p role="alert" className="mt-2 rounded border border-red-500/30 bg-red-500/5 p-2 text-[10px] text-red-200">{error}</p>}
      {preflight && (
        <div className="mt-3 space-y-2 rounded border border-slate-800 p-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><p className="text-[11px] font-semibold text-slate-200">{preflight.repositoryName}</p><p className="break-all font-mono text-[9px] text-slate-500">{preflight.path}</p></div>
            <span className="rounded bg-amber-500/10 px-2 py-1 text-[9px] text-amber-200">Read-only inspection</span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded bg-slate-900/70 p-2"><p className="text-[9px] text-slate-500">Current branch</p><p className="mt-1 text-[11px] text-slate-200">{preflight.branch || (preflight.detachedHead ? 'Detached HEAD' : 'No commit yet')}</p><p className="mt-1 break-all font-mono text-[9px] text-slate-500">{preflight.head || 'HEAD unavailable'}</p></div>
            <div className="rounded bg-slate-900/70 p-2"><p className="text-[9px] text-slate-500">Local changes</p><p className="mt-1 text-[11px] text-slate-200">{preflight.changes.clean ? 'Clean worktree' : 'Changes detected'}</p><p className="mt-1 text-[9px] text-slate-400">Staged {preflight.changes.staged} · Unstaged {preflight.changes.unstaged} · Untracked {preflight.changes.untracked} · Conflicts {preflight.changes.conflicted}</p></div>
            <div className="rounded bg-slate-900/70 p-2"><p className="text-[9px] text-slate-500">Remote</p><p className="mt-1 text-[11px] text-slate-200">{preflight.remote?.name || 'No remote configured'}</p><p className="mt-1 break-all text-[9px] text-slate-400">{preflight.remote?.url || 'Remote URL unavailable'}</p></div>
            <div className="rounded bg-slate-900/70 p-2"><p className="text-[9px] text-slate-500">Upstream</p><p className="mt-1 break-all text-[10px] text-slate-200">{preflight.upstream || 'Not configured'}</p><p className="mt-1 text-[9px] text-slate-400">{preflight.aheadBehind ? 'Ahead ' + preflight.aheadBehind.ahead + ' · Behind ' + preflight.aheadBehind.behind : 'Ahead/behind unavailable'}</p></div>
          </div>
          {preflight.remotes.length > 1 && <div className="flex flex-wrap items-end gap-2"><label className="text-[9px] text-slate-400">Remote to inspect<select value={remoteChoice} onChange={event => { setRemoteChoice(event.target.value); setRemotePreflight(null); }} className="mt-1 block rounded border border-slate-700 bg-[#080B10] px-2 py-1.5 text-[10px] text-slate-200">{preflight.remotes.map(remote => <option key={remote.name} value={remote.name}>{remote.name}</option>)}</select></label>{remoteChoice !== (preflight.remote?.name ?? '') && <button type="button" onClick={() => void linkRepository()} disabled={busy} className="rounded border border-slate-700 px-2 py-1.5 text-[9px] text-slate-300 hover:border-red-400/50 disabled:opacity-40">Use selected remote</button>}</div>}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[9px] text-slate-400"><span>Default branch: {preflight.defaultBranch || 'Unknown'}</span><span>Shallow: {preflight.shallow ? 'Yes' : 'No'}</span><span>Merge: {preflight.operationState.merge ? 'Active' : 'No'}</span><span>Rebase: {preflight.operationState.rebase ? 'Active' : 'No'}</span><span>Cherry-pick: {preflight.operationState.cherryPick ? 'Active' : 'No'}</span></div>
          <div className="rounded border border-slate-800 bg-slate-900/40 p-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="text-[9px] font-semibold text-slate-300">G3 remote target verification · read-only</p><p className="mt-0.5 text-[9px] text-slate-500">Checks the public GitHub repository's advertised HEAD using anonymous HTTPS. Embedded credentials and Git credential helpers are not used.</p></div>
              <button type="button" onClick={() => void inspectRemote()} disabled={busy || !preflight.remote} className="rounded border border-slate-700 px-2 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Verify public GitHub remote</button>
            </div>
            {remotePreflight && (
              <div className="mt-2 space-y-1 border-t border-slate-800 pt-2">
                <p className="text-[10px] font-semibold text-slate-200">{remotePreflight.remote.canonicalName}</p>
                <p className="text-[9px] text-slate-400">Remote default branch: {remotePreflight.remote.defaultBranch}</p>
                <p className="break-all font-mono text-[9px] text-slate-500">Remote HEAD {remotePreflight.remote.headSha}</p>
                <p className="text-[9px] text-slate-400">Local HEAD {remotePreflight.local.head || 'Unavailable'} · {remotePreflight.local.headMatchesRemote ? 'Matches remote HEAD' : 'Does not match remote HEAD'}</p>
                <p className="text-[9px] text-amber-200">Branch protection and remote write permission remain unknown. This check does not fetch or change refs; push, PR and merge remain disabled.</p>
              </div>
            )}
            <div className="mt-2 flex items-start gap-2"><ShieldAlert size={13} className="mt-0.5 shrink-0 text-amber-300" /><p className="text-[9px] text-amber-100">Remote verification supports GitHub HTTPS/SSH identities. No fetch, push, PR or merge is performed by these checks.</p></div>
            {remotePreflight && (
              <div className="mt-3 space-y-2 border-t border-slate-800 pt-2">
                <p className="text-[9px] font-semibold text-slate-300">G3B authenticated permission and policy check</p>
                <p className="text-[9px] text-slate-500">Use a fine-grained GitHub token restricted to this repository. Required permissions: Metadata read, Contents read/write, Pull requests read/write and Administration read. Set a short GitHub expiry. The token is held in PanelForge server memory for at most 10 minutes and is never saved to project history, settings or Git configuration.</p>
                {!remoteAuth ? (
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="min-w-0 flex-1 text-[9px] text-slate-400">Fine-grained GitHub token
                      <input type="password" value={tokenDraft} onChange={event => setTokenDraft(event.target.value)} autoComplete="new-password" spellCheck={false} disabled={busy} placeholder="github_pat_…" className="mt-1 w-full rounded border border-slate-700 bg-[#080B10] px-2 py-1.5 font-mono text-[10px] text-slate-200 outline-none focus:border-red-400" />
                    </label>
                    <button type="button" onClick={() => void authenticateRemote()} disabled={busy || !tokenDraft.trim()} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-200 disabled:opacity-40">Authenticate and inspect policy</button>
                  </div>
                ) : (
                  <div className="rounded border border-emerald-500/30 bg-emerald-500/5 p-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[10px] font-semibold text-emerald-200">Authenticated · {remoteAuth.remote.canonicalName}</p>
                      <button type="button" onClick={() => void clearRemoteAuth()} disabled={busy} className="rounded border border-slate-700 px-2 py-1 text-[9px] text-slate-300 disabled:opacity-40">Clear token session</button>
                    </div>
                    <p className="mt-1 text-[9px] text-slate-300">Account push access: confirmed · Token Contents write/PR write: unverified · Default branch: {remoteAuth.remote.defaultBranch} · Branch protection: {remoteAuth.branchProtection} · Active rulesets: {remoteAuth.activeRuleCount}</p>
                    <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Remote HEAD {remoteAuth.remote.headSha}</p>
                    <p className="mt-1 text-[9px] text-amber-200">Session expires in up to 10 minutes. The token remains only in server memory. Push, PR and merge are still disabled in this increment.</p>
                  </div>
                )}
              </div>
            )}
          </div>
          <p className="text-[9px] text-slate-600">Inspected {new Date(preflight.inspectedAt).toLocaleString()} · Binding {preflight.bindingId.slice(0, 8)} · {preflight.remotes.length} configured remote(s)</p>
        </div>
      )}

      {binding && preflight && (
        <div className="mt-3 rounded border border-slate-800 p-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h4 className="text-[10px] font-semibold text-slate-200">Review local changes · G2 diff preview</h4>
              <p className="mt-1 max-w-3xl text-[9px] text-slate-500">Build a bounded, read-only diff from tracked text changes. Untracked files are included only when you select them. Secrets, hidden files, binaries, links and oversized files are excluded. This preview does not stage or commit anything.</p>
            </div>
            <button type="button" onClick={() => void refreshDiffCandidates()} disabled={busy} className="rounded border border-slate-700 px-2 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Find changed files</button>
          </div>
          {diffCandidates && (
            <div className="mt-2 space-y-2">
              <div>
                <p className="text-[9px] font-semibold text-slate-400">Tracked changed files · select to preview</p>
                {diffCandidates.trackedPaths.length === 0 ? <p className="mt-1 text-[9px] text-slate-600">No eligible tracked text changes.</p> : <div className="mt-1 grid gap-1 sm:grid-cols-2">{diffCandidates.trackedPaths.map(file => <label key={file} className="flex min-w-0 items-center gap-2 rounded bg-slate-900/60 p-1.5 text-[9px] text-slate-300"><input type="checkbox" checked={selectedTracked.includes(file)} onChange={event => setSelectedTracked(current => event.target.checked ? [...current, file] : current.filter(item => item !== file))} disabled={busy} /><span className="min-w-0 flex-1 break-all font-mono">{file}</span></label>)}</div>}
                {diffCandidates.trackedTruncated && <p className="mt-1 text-[9px] text-amber-200">Showing the first 100 eligible tracked paths. Narrow the worktree before previewing if more are present.</p>}
              </div>
              <div>
                <p className="text-[9px] font-semibold text-slate-400">Untracked text files · select explicitly</p>
                {diffCandidates.untracked.length === 0 ? <p className="mt-1 text-[9px] text-slate-600">No eligible untracked text files.</p> : <div className="mt-1 grid gap-1 sm:grid-cols-2">{diffCandidates.untracked.map(file => <label key={file.path} className="flex min-w-0 items-center gap-2 rounded bg-slate-900/60 p-1.5 text-[9px] text-slate-300"><input type="checkbox" checked={selectedUntracked.includes(file.path)} onChange={event => setSelectedUntracked(current => event.target.checked ? [...current, file.path] : current.filter(item => item !== file.path))} disabled={busy} /><span className="min-w-0 flex-1 break-all font-mono">{file.path}</span><span className="shrink-0 text-slate-500">{file.size.toLocaleString()} B</span></label>)}</div>}
                {diffCandidates.untrackedTruncated && <p className="mt-1 text-[9px] text-amber-200">Showing the first 100 eligible untracked paths.</p>}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[9px] text-slate-500">Limits: {diffCandidates.limits.maxFiles} files · {Math.round(diffCandidates.limits.maxFileBytes / 1024)} KB/file · {Math.round(diffCandidates.limits.maxTotalBytes / 1024)} KB total</p>
                <button type="button" onClick={() => void createDiffPreview()} disabled={busy || selectedTracked.length + selectedUntracked.length === 0} className="rounded bg-red-500/15 px-3 py-1.5 text-[9px] font-medium text-red-200 disabled:opacity-40">Generate diff preview</button>
              </div>
            </div>
          )}
          {diffPreview && (
            <div className="mt-3 space-y-2 border-t border-slate-800 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-[9px] text-emerald-300">{diffPreview.files.length} file(s) · {diffPreview.totalBytes.toLocaleString()} bytes · read-only snapshot</p><button type="button" onClick={() => setDiffPreview(null)} className="text-[9px] text-slate-500 hover:text-slate-300">Close preview</button></div>
              <p className="break-all font-mono text-[8px] text-slate-600">HEAD {diffPreview.head} · Preview {diffPreview.previewId} · expires in 2 minutes</p>
              {diffPreview.files.map(file => <details key={file.path} className="rounded border border-slate-800 bg-[#080B10]"><summary className="cursor-pointer px-2 py-1.5 text-[9px] text-slate-300">{file.kind === 'tracked' ? 'Tracked' : 'Selected untracked'} · {file.path} · {file.bytes.toLocaleString()} B</summary><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-t border-slate-800 p-2 font-mono text-[9px] leading-relaxed text-slate-300">{file.diff}</pre></details>)}
              <div className="rounded border border-slate-800 bg-slate-900/40 p-2">
                <label className="block text-[9px] font-semibold text-slate-300">Commit subject · required for commit preparation</label>
                <input value={commitMessage} onChange={event => setCommitMessage(event.target.value)} maxLength={200} placeholder="Describe the selected changes in one line" disabled={busy} className="mt-1 w-full rounded border border-slate-700 bg-[#080B10] px-2 py-1.5 text-[10px] text-slate-200 outline-none focus:border-red-400" />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[9px] text-slate-500">Preparing approval does not stage files. A second explicit confirmation is required.</p>
                  <button type="button" onClick={() => void prepareStagingApproval()} disabled={busy || !commitMessage.trim()} className="rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[9px] font-medium text-amber-200 disabled:opacity-40">Request staging approval</button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

          {stageApproval && (
            <div className="mt-3 rounded border border-amber-500/40 bg-amber-500/5 p-2">
              <p className="text-[10px] font-semibold text-amber-200">One-use staging approval · confirmation required</p>
              <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Approval {stageApproval.approvalId} · expires in {Math.ceil(stageApproval.expiresInMs / 1000)} seconds</p>
              <p className="mt-2 text-[9px] text-slate-300">Selected paths ({stageApproval.selectedPaths.length}):</p>
              <ul className="mt-1 space-y-1">{stageApproval.selectedPaths.map(file => <li key={file} className="break-all font-mono text-[9px] text-slate-300">{file}</li>)}</ul>
              <p className="mt-2 text-[9px] text-slate-300">Commit subject: <span className="font-medium">{stageApproval.commitMessage}</span></p>
              <p className="mt-2 text-[9px] text-amber-200">Approving writes only these paths to the Git index. It does not create a commit, push, create a PR or merge.</p>
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" onClick={() => void decideStagingApproval(false)} disabled={busy} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Decline</button>
                <button type="button" onClick={() => void decideStagingApproval(true)} disabled={busy} className="rounded bg-amber-500/20 px-3 py-1.5 text-[9px] font-semibold text-amber-100 disabled:opacity-40">Approve and stage selected files</button>
              </div>
            </div>
          )}
          {commitPreparation && (
            <div className="mt-3 rounded border border-emerald-500/30 bg-emerald-500/5 p-2">
              <p className="text-[10px] font-semibold text-emerald-200">Commit prepared · no commit created</p>
              <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Preparation {commitPreparation.id} · expires in 10 minutes · HEAD {commitPreparation.head}</p>
              <p className="mt-2 text-[9px] text-slate-300">Commit subject: <span className="font-medium">{commitPreparation.commitMessage}</span></p>
              <p className="mt-1 text-[9px] text-slate-400">Staged paths ({commitPreparation.selectedPaths.length}):</p>
              <ul className="mt-1 space-y-1">{commitPreparation.selectedPaths.map(file => <li key={file} className="break-all font-mono text-[9px] text-slate-300">{file}</li>)}</ul>
              <p className="mt-2 text-[9px] text-emerald-200">Only the index was updated. No commit, network request or remote action occurred.</p>
            </div>
          )}
      <div className="mt-3 border-t border-slate-800 pt-2">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div><p className="text-[9px] font-semibold uppercase tracking-wide text-slate-500">Live Action Feed</p><p className="mt-0.5 text-[9px] text-slate-600">Chronological local repository activity · {feed.length} events</p></div>
          <div className="flex flex-wrap items-center gap-2">
            {busy && <span role="status" className="rounded border border-slate-700 px-2 py-1 text-[9px] text-slate-300">{activeStage || 'Working'} · {formatElapsed(elapsedMs)}</span>}
            <button type="button" onClick={() => setFeed([])} className="text-[9px] text-slate-500 hover:text-slate-300">Clear</button>
            <button type="button" onClick={() => setFeedCollapsed(value => !value)} className="text-[9px] text-slate-500 hover:text-slate-300">{feedCollapsed ? 'Expand' : 'Collapse'}</button>
          </div>
        </div>
        {!feedCollapsed && (feed.length === 0 ? <p className="text-[9px] text-slate-600">No repository actions recorded in this session.</p> : <ol role="log" aria-live="polite" aria-relevant="additions text" className="space-y-2">
          {feed.map(item => <li key={item.id} className="flex items-start gap-2 text-[9px]">
            <time className="shrink-0 text-slate-600">{item.at}</time>
            <span className={'shrink-0 rounded px-1 py-0.5 ' + (item.tone === 'error' ? 'bg-red-500/10 text-red-300' : item.tone === 'success' ? 'bg-emerald-500/10 text-emerald-300' : 'bg-slate-800 text-slate-400')}>{item.tone === 'error' ? 'ERROR' : item.tone === 'success' ? 'SUCCESS' : 'INFO'}</span>
            <span className="shrink-0 text-slate-500">{item.stage}</span>
            <div className="min-w-0 flex-1"><p className="text-slate-300">{item.message}</p>{item.details && <details className="mt-0.5 text-slate-500"><summary className="cursor-pointer select-none">Details</summary><p className="mt-1 whitespace-pre-wrap break-words">{item.details}</p></details>}</div>
          </li>)}
        </ol>)}
      </div>
    </section>
  );
};

`````

## tests/jinky-git-repository-services.test.ts

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { registerJinkyGitRepositoryServices } from '../server/services/jinky-git-repository-services.ts';

const run = promisify(execFile);
async function git(cwd: string, ...args: string[]) { await run('git', args, { cwd, windowsHide: true, timeout: 10000 }); }
async function makeRepository(parent: string) {
  const repository = path.join(parent, 'sample-repository');
  await fs.mkdir(repository);
  await git(repository, 'init', '-b', 'main');
  await git(repository, 'config', 'user.name', 'PanelForge Test');
  await git(repository, 'config', 'user.email', 'panelforge-test@example.invalid');
  await fs.writeFile(path.join(repository, 'README.md'), 'initial\n');
  await git(repository, 'add', 'README.md');
  await git(repository, 'commit', '-m', 'Initial test commit');
  await git(repository, 'remote', 'add', 'origin', 'https://user:secret-token@github.com/Whippet-UK/PanelForge.git?access_token=must-not-leak');
  await git(repository, 'remote', 'add', 'upstream', 'git@github.com:Whippet-UK/PanelForge.git');
  return repository;
}
const projectId = '7f8c2b4a-3d11-4c8f-9a21-7e5d2c4b6a10';

async function startApi(root: string, applicationRoot: string, isLocalRequest = true, remoteInspector?: (repositoryRoot: string, remoteUrl: string, signal?: AbortSignal) => Promise<string>, githubApiFetch?: typeof fetch) {
  const app = express(); app.use(express.json());
  registerJinkyGitRepositoryServices(app, {
    isLocalRequest: () => isLocalRequest, allowedRoots: [root], applicationRoot,
    storageDirectory: path.join(root, 'bindings'), remoteInspector, githubApiFetch,
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port.');
  return { server, base: 'http://127.0.0.1:' + address.port + '/api/jinky/projects/' + projectId + '/git' };
}
async function close(server: Server) {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
}

test('G1 links an explicit repository and reports a redacted read-only preflight', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-'));
  const repository = await makeRepository(root);
  const gitEnv: NodeJS.ProcessEnv = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null', GIT_OPTIONAL_LOCKS: '0', GIT_PAGER: 'cat', PAGER: 'cat', GIT_TRACE: '0' };
  for (const key of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES', 'GIT_NAMESPACE', 'GIT_PREFIX', 'GIT_CEILING_DIRECTORIES', 'GIT_DISCOVERY_ACROSS_FILESYSTEM', 'GIT_REPLACE_REF_BASE', 'GIT_QUARANTINE_PATH', 'GIT_OBJECT_DIRECTORY_RELATIVE', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0']) delete gitEnv[key];
  for (const key of Object.keys(gitEnv)) if (key.startsWith('GIT_TRACE')) delete gitEnv[key];
  const diagnostic = await run('git', ['-c', 'core.fsmonitor=false', '-c', 'core.pager=cat', 'rev-parse', '--is-inside-work-tree'], { cwd: await fs.realpath(repository), env: gitEnv, encoding: 'utf8', windowsHide: true });
  assert.equal(diagnostic.stdout.trim(), 'true', diagnostic.stderr);
  const { server, base } = await startApi(root, path.join(root, 'application'));
  try {
    await fs.mkdir(path.join(repository, 'nested'));
    const subfolder = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: path.join(repository, 'nested') }) });
    assert.equal(subfolder.status, 400);
    const linked = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
    const linkedBody = await linked.text();
    assert.equal(linked.status, 201, linkedBody);
    const inspected = await fetch(base + '/preflight');
    assert.equal(inspected.status, 200);
    const result = (await inspected.json() as any).preflight;
    assert.equal(result.repositoryName, 'sample-repository');
    assert.equal(result.branch, 'main');
    assert.match(result.head, /^[a-f0-9]{40,64}$/);
    assert.equal(result.remote.url, 'github.com/Whippet-UK/PanelForge.git');
    assert.doesNotMatch(JSON.stringify(result), /secret-token|access_token|user:/i);
    assert.equal(result.branchProtection, 'unknown');
    assert.equal(result.remotePermission, 'unknown');
    assert.equal(result.capabilities.push, false);
    assert.equal(result.changes.clean, true);
    const selected = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository, remoteName: 'upstream' }) });
    assert.equal(selected.status, 201);
    const selectedPreflight = (await (await fetch(base + '/preflight')).json() as any).preflight;
    assert.equal(selectedPreflight.remote.name, 'upstream');
    assert.equal(selectedPreflight.remote.url, 'github.com:Whippet-UK/PanelForge.git');
    assert.doesNotMatch(JSON.stringify(selectedPreflight), /git@github.com/i);
    await git(repository, 'remote', 'add', 'gitlab', 'git@gitlab.com:Whippet-UK/PanelForge.git');
    const gitlabBound = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository, remoteName: 'gitlab' }) });
    assert.equal(gitlabBound.status, 201);
    const gitlabPreflight = (await (await fetch(base + '/preflight')).json() as any).preflight;
    assert.equal(gitlabPreflight.remote.url, 'gitlab.com:Whippet-UK/PanelForge.git');
    await git(repository, 'remote', 'add', 'opaque', 'custom::https://private.example/repo?token=opaque-secret');
    const opaqueBound = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository, remoteName: 'opaque' }) });
    assert.equal(opaqueBound.status, 201);
    const opaquePreflight = (await (await fetch(base + '/preflight')).json() as any).preflight;
    assert.equal(opaquePreflight.remote.url, 'unsupported remote (redacted)');
    assert.doesNotMatch(JSON.stringify(opaquePreflight), /opaque-secret|private\\.example/i);
    await fs.writeFile(path.join(repository, 'README.md'), 'changed\n');
    await fs.writeFile(path.join(repository, 'notes.txt'), 'untracked\n');
    const changed = (await (await fetch(base + '/preflight')).json() as any).preflight;
    assert.equal(changed.changes.unstaged, 1);
    assert.equal(changed.changes.untracked, 1);
    const removed = await fetch(base + '/binding', { method: 'DELETE' });
    assert.equal((await removed.json() as any).filesystemChanged, false);
    assert.equal(await fs.readFile(path.join(repository, 'README.md'), 'utf8'), 'changed\n');
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});


test('G3 verifies public GitHub remote identity and HEAD without credentials or writes', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-remote-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'git@github.com:Whippet-UK/PanelForge.git');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const inspectedUrls: string[] = [];
  const { server, base } = await startApi(root, path.join(root, 'application'), true, async (_repositoryRoot, remoteUrl) => {
    inspectedUrls.push(remoteUrl);
    return 'ref: refs/heads/main\tHEAD\n' + localHead + '\tHEAD\n';
  });
  try {
    const linked = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
    assert.equal(linked.status, 201);
    const before = (await run('git', ['status', '--porcelain=v1'], { cwd: repository, encoding: 'utf8' })).stdout;
    const inspected = await fetch(base + '/remote/preflight');
    assert.equal(inspected.status, 200);
    const result = await inspected.json() as any;
    assert.equal(result.remote.provider, 'github');
    assert.equal(result.remote.canonicalName, 'Whippet-UK/PanelForge');
    assert.equal(result.remote.defaultBranch, 'main');
    assert.equal(result.remote.headSha, localHead);
    assert.equal(result.local.headMatchesRemote, true);
    assert.equal(result.branchProtection, 'unknown');
    assert.equal(result.remotePermission, 'unknown');
    assert.equal(result.authentication, 'anonymous-public-read-only');
    assert.equal(result.writePerformed, false);
    assert.equal(result.capabilities.push, false);
    assert.equal(result.capabilities.merge, false);
    assert.deepEqual(inspectedUrls, ['https://github.com/Whippet-UK/PanelForge.git']);
    const after = (await run('git', ['status', '--porcelain=v1'], { cwd: repository, encoding: 'utf8' })).stdout;
    assert.equal(after, before);

    await git(repository, 'remote', 'set-url', 'origin', 'git@github.com:Whippet-UK/PanelForge.git');
    const sshIdentity = await fetch(base + '/remote/preflight');
    assert.equal(sshIdentity.status, 200);
    assert.equal(inspectedUrls[1], 'https://github.com/Whippet-UK/PanelForge.git');

    await git(repository, 'remote', 'set-url', 'origin', 'https://user:embedded-secret@github.com/Whippet-UK/PanelForge.git?token=hidden');
    const credentialBearing = await fetch(base + '/remote/preflight');
    assert.equal(credentialBearing.status, 409);
    const credentialError = await credentialBearing.text();
    assert.doesNotMatch(credentialError, /embedded-secret|hidden/i);
    assert.equal(inspectedUrls.length, 2);

    await git(repository, 'remote', 'set-url', 'origin', 'https://gitlab.com/Whippet-UK/PanelForge.git');
    const unsupportedHost = await fetch(base + '/remote/preflight');
    assert.equal(unsupportedHost.status, 409);
    assert.equal(inspectedUrls.length, 2);

    await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
    await git(repository, 'config', '--local', 'http.https://github.com/.extraheader', 'AUTHORIZATION: basic should-not-be-used');
    const unsafeConfig = await fetch(base + '/remote/preflight');
    assert.equal(unsafeConfig.status, 409);
    assert.equal(inspectedUrls.length, 2);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});


test('G3B authenticates a fine-grained token in memory and verifies repository permission and branch policy', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-auth-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'git@github.com:Whippet-UK/PanelForge.git');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  const requests: Array<{ url: string; authorization: string | null; redirect: RequestRedirect | undefined }> = [];
  const githubApiFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, authorization: new Headers(init?.headers).get('Authorization'), redirect: init?.redirect });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') {
      return new Response(JSON.stringify({ full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false, permissions: { push: true } }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: 200 });
    if (url.endsWith('/rules/branches/main')) return new Response('[]', { status: 200 });
    return new Response('{}', { status: 404 });
  };
  let anonymousInspectorCalled = false;
  const { server, base } = await startApi(root, path.join(root, 'application'), true,
    async () => { anonymousInspectorCalled = true; throw new Error('Authenticated private-repository access must not use anonymous inspection.'); }, githubApiFetch);
  try {
    const linked = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
    assert.equal(linked.status, 201);
    const before = (await run('git', ['status', '--porcelain=v1'], { cwd: repository, encoding: 'utf8' })).stdout;
    const authenticated = await fetch(base + '/remote/authenticate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
    });
    const body = await authenticated.text();
    assert.equal(authenticated.status, 201, body);
    const result = JSON.parse(body);
    assert.match(result.sessionId, /^[0-9a-f-]{36}$/i);
    assert.equal(result.remote.canonicalName, 'Whippet-UK/PanelForge');
    assert.equal(result.accountPermission.push, true);
    assert.deepEqual(result.tokenPermissionChecks, { metadataRead: true, contentsRead: true, administrationRead: true, contentsWrite: 'unverified', pullRequestsWrite: 'unverified' });
    assert.equal(result.branchProtection, 'protected');
    assert.equal(result.activeRuleCount, 0);
    assert.equal(result.tokenStorage, 'server-memory-only');
    assert.equal(result.tokenReturned, false);
    assert.equal(result.writeEnabled, false);
    assert.equal(result.capabilities.push, false);
    assert.equal(result.capabilities.pullRequest, false);
    assert.equal(result.capabilities.merge, false);
    assert.doesNotMatch(body, new RegExp(token));
    assert.equal(requests.length, 4);
    assert.equal(anonymousInspectorCalled, false);
    assert.ok(requests.every(item => item.authorization === 'Bearer ' + token));
    assert.ok(requests.every(item => item.redirect === 'manual'));
    assert.ok(requests.every(item => !item.url.includes(token)));
    const after = (await run('git', ['status', '--porcelain=v1'], { cwd: repository, encoding: 'utf8' })).stdout;
    assert.equal(after, before);

    const cleared = await fetch(base + '/remote/authenticate', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: result.sessionId }),
    });
    assert.equal(cleared.status, 200);
    assert.equal((await cleared.json() as any).cleared, true);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

test('G3B fails closed when GitHub cannot verify branch policy or push permission', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-auth-policy-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  let mode: 'policy-unknown' | 'no-push' = 'policy-unknown';
  const githubApiFetch: typeof fetch = async input => {
    const url = String(input);
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') {
      return new Response(JSON.stringify({ full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false, permissions: { push: mode !== 'no-push' } }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: mode === 'policy-unknown' ? 404 : 200 });
    if (url.endsWith('/rules/branches/main')) return new Response('[]', { status: 200 });
    return new Response('{}', { status: 404 });
  };
  const { server, base } = await startApi(root, path.join(root, 'application'), true,
    async () => { throw new Error('Authenticated policy checks must not use anonymous inspection.'); }, githubApiFetch);
  try {
    const linked = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
    assert.equal(linked.status, 201);
    const policyUnknown = await fetch(base + '/remote/authenticate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
    });
    assert.equal(policyUnknown.status, 409);
    assert.match(await policyUnknown.text(), /did not confirm readable branch protection/i);
    mode = 'no-push';
    const noPush = await fetch(base + '/remote/authenticate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }),
    });
    assert.equal(noPush.status, 403);
    assert.match(await noPush.text(), /push permission/i);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

test('G3B rejects malformed tokens and non-local authentication requests without calling GitHub', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-auth-local-'));
  let calls = 0;
  const githubApiFetch: typeof fetch = async () => { calls += 1; return new Response('{}', { status: 200 }); };
  const { server, base } = await startApi(root, path.join(root, 'application'), false, undefined, githubApiFetch);
  try {
    const denied = await fetch(base + '/remote/authenticate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'github_pat_invalidtokenvalue123456789' }),
    });
    assert.equal(denied.status, 403);
    assert.equal(calls, 0);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

test('G1 rejects application, sensitive, outside-root and non-repository folders', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-paths-'));
  const application = path.join(root, 'panel-forge');
  const { server, base } = await startApi(root, application);
  try {
    await fs.mkdir(application); await fs.mkdir(path.join(root, '.ssh')); await fs.mkdir(path.join(root, 'not-a-repository'));
    for (const candidate of [application, path.join(root, '.ssh'), path.join(root, 'not-a-repository')]) {
      const response = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: candidate }) });
      assert.equal(response.status, 400);
    }
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-git-outside-'));
    try {
      const response = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: outside }) });
      assert.equal(response.status, 400);
    } finally { await fs.rm(outside, { recursive: true, force: true }); }
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

test('G1 routes reject non-local requests', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-local-'));
  const { server, base } = await startApi(root, path.join(root, 'application'), false);
  try { assert.equal((await fetch(base)).status, 403); assert.equal((await fetch(base + '/remote/preflight')).status, 403); }
  finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

`````


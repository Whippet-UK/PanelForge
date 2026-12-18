# PanelForge exact-source archive — v1.6.203

**Date:** 2026-12-18  
**Scope:** Phase 23 G3B-2 approval-gated delivery branch and PR implementation and merge closeout.  
**Merge:** PR #44, commit `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.  
**Exact tested PR head:** `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e`; Ubuntu/Windows CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394) passed.  
**Post-merge CI:** Ubuntu/Windows main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed.  
**Status:** G3B-2 merged; remaining G3 fast-forward delivery, check/review-aware merge and separate branch cleanup remain unimplemented. G4 recovery remains unimplemented. The changelog and this archive are self-descriptive and are not embedded here.


## server/services/jinky-git-repository-services.ts

````text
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
const DELIVERY_APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_DELIVERY_APPROVALS = 100;
const MAX_GITHUB_BLOB_BYTES = 5 * 1024 * 1024;
const MAX_GITHUB_REQUEST_BYTES = 7 * 1024 * 1024;
let activeGitProcesses = 0;
const activeRepositoryMutations = new Set<string>();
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
  owner: string; repository: string; remoteName: string; token: string; defaultBranch: string;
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
function runGit(cwd: string, args: string[], deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal, maxBuffer = MAX_OUTPUT_BYTES): Promise<string> {
  const executable = deps.gitExecutable || process.env.PANELFORGE_GIT_EXECUTABLE || 'git';
  if (activeGitProcesses >= MAX_ACTIVE_GIT_PROCESSES) return Promise.reject(new Error('Too many Git inspections are already running. Try again shortly.'));
  activeGitProcesses += 1;
  return new Promise((resolve, reject) => {
    execFile(executable, ['-c', 'core.fsmonitor=false', '-c', 'core.pager=cat', ...args], {
      cwd, env: gitEnvironment(), windowsHide: true, timeout: COMMAND_TIMEOUT_MS,
      maxBuffer, encoding: 'utf8', signal,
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
  selectedPaths: string[]; selectedHashes: Record<string, string>; commitMessage: string; preparedAt: string; expiresAt: number;
};
type PendingDeliveryApproval = {
  id: string; projectId: string; bindingId: string; repositoryId: string;
  sessionId: string; preparationId: string; head: string; indexFingerprint: string;
  worktreeFingerprint: string; selectedPaths: string[]; selectedHashes: Record<string, string>; commitMessage: string;
  owner: string; repository: string; defaultBranch: string; branchName: string; expiresAt: number;
};
const pendingDeliveryApprovals = new Map<string, PendingDeliveryApproval>();
const pendingStageApprovals = new Map<string, PendingStageApproval>();
const pendingCommitPreparations = new Map<string, PendingCommitPreparation>();
function expireStageApprovals(now = Date.now()): void {
  for (const [id, item] of pendingStageApprovals) if (item.expiresAt <= now) pendingStageApprovals.delete(id);
}
function expireCommitPreparations(now = Date.now()): void {
  for (const [id, item] of pendingCommitPreparations) if (item.expiresAt <= now) pendingCommitPreparations.delete(id);
}
function expireDeliveryApprovals(now = Date.now()): void {
  for (const [id, item] of pendingDeliveryApprovals) if (item.expiresAt <= now) pendingDeliveryApprovals.delete(id);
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

async function githubApiRequest(url: string, token: string, deps: JinkyGitRepositoryServicesDeps, method: 'GET' | 'POST', bodyValue?: unknown, signal?: AbortSignal): Promise<{ status: number; data: any }> {
  const timeout = AbortSignal.timeout(COMMAND_TIMEOUT_MS);
  const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const request = deps.githubApiFetch || fetch;
  const body = bodyValue === undefined ? undefined : JSON.stringify(bodyValue);
  if (body && Buffer.byteLength(body, 'utf8') > MAX_GITHUB_REQUEST_BYTES) throw new Error('The authenticated GitHub request exceeds its bounded payload limit.');
  const response = await request(url, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2026-03-10',
      'User-Agent': 'PanelForge-Jinky-Git-Delivery',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body } : {}),
    redirect: 'manual',
    signal: requestSignal,
  });
  if (response.status >= 300 && response.status < 400) throw new Error('GitHub API redirects are not accepted for credentialed requests.');
  const responseText = await response.text();
  if (new TextEncoder().encode(responseText).byteLength > MAX_OUTPUT_BYTES) throw new Error('GitHub returned more data than the authenticated request limit.');
  let data: any = null;
  if (responseText) {
    try { data = JSON.parse(responseText); } catch { throw new Error('GitHub returned an invalid response. No remote write was performed.'); }
  }
  return { status: response.status, data };
}
async function githubApiGet(url: string, token: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<{ status: number; data: any }> {
  return githubApiRequest(url, token, deps, 'GET', undefined, signal);
}
async function assertSafeGitHubRemoteConfig(root: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<void> {
  const keys = (await runGit(root, ['config', '--local', '--name-only', '--list'], deps, signal)).split(String.fromCharCode(10)).map(item => item.trim().toLowerCase()).filter(Boolean);
  const unsafe = keys.some(key =>
    (key.startsWith('url.') && key.endsWith('.insteadof')) ||
    (key.startsWith('http.') && ['.extraheader', '.proxy', '.cookiefile', '.sslcert', '.sslkey'].some(suffix => key.endsWith(suffix))) ||
    (key.startsWith('remote.') && key.endsWith('.proxy')) ||
    key === 'include.path' || (key.startsWith('includeif.') && key.endsWith('.path')));
  if (unsafe) throw new Error('Remote delivery is disabled because local Git configuration contains credential or transport overrides.');
}
interface StagedDeliveryFile { path: string; mode: '100644' | '100755'; content: string | null; bytes: number; }
async function readStagedDeliveryFiles(root: string, deps: JinkyGitRepositoryServicesDeps, selectedPaths: string[], selectedHashes: Record<string, string>, signal?: AbortSignal): Promise<StagedDeliveryFile[]> {
  const nul = String.fromCharCode(0);
  const tab = String.fromCharCode(9);
  const changed = (await runGit(root, ['diff', '--cached', '--name-only', '-z', '--no-renames', 'HEAD', '--'], deps, signal)).split(nul).filter(Boolean);
  const selected = [...new Set(selectedPaths)];
  if (selected.length !== selectedPaths.length || changed.length !== selected.length || changed.some(item => !selected.includes(item))) {
    throw new Error('The Git index contains paths outside the approved selection, or an approved path is no longer staged. Review the index and prepare a fresh diff.');
  }
  const entries = (await runGit(root, ['ls-files', '--stage', '-z'], deps, signal)).split(nul).filter(Boolean);
  const index = new Map<string, { mode: string; sha: string }>();
  for (const entry of entries) {
    const tabAt = entry.indexOf(tab);
    if (tabAt < 0) throw new Error('The Git index could not be parsed safely.');
    const metadata = entry.slice(0, tabAt).split(' ');
    if (metadata.length !== 3 || metadata[2] !== '0') throw new Error('The Git index contains unresolved or unsupported entries.');
    index.set(entry.slice(tabAt + 1), { mode: metadata[0], sha: metadata[1] });
  }
  let totalBytes = 0;
  const result: StagedDeliveryFile[] = [];
  for (const relative of selected) {
    if (!safeDiffPath(relative)) throw new Error('A selected staged path is no longer eligible for delivery.');
    const entry = index.get(relative);
    const expectedHash = selectedHashes[relative];
    if (!entry) {
      if (expectedHash !== 'deleted') throw new Error('A staged deletion no longer matches the exact file content reviewed for approval.');
      result.push({ path: relative, mode: '100644', content: null, bytes: 0 }); continue;
    }
    if (!expectedHash || expectedHash === 'deleted') throw new Error('A staged file no longer matches the exact add/modify/delete selection reviewed for approval.');
    if (!['100644', '100755'].includes(entry.mode) || !/^[a-f0-9]{40,64}$/i.test(entry.sha)) {
      throw new Error('Delivery supports only regular UTF-8 text files. Symlinks, submodules and special index modes are excluded.');
    }
    const content = await runGit(root, ['cat-file', 'blob', entry.sha], deps, signal, MAX_GITHUB_BLOB_BYTES + 1);
    const bytes = Buffer.byteLength(content, 'utf8');
    const expectedContentHash = expectedHash.slice(expectedHash.indexOf(':') + 1);
    if (bytes > MAX_GITHUB_BLOB_BYTES || content.includes(nul) || containsSensitiveText(content) ||
        !expectedHash.includes(':') || sha256(Buffer.from(content, 'utf8')) !== expectedContentHash) {
      throw new Error('A staged file is binary, contains likely credentials, exceeds the 5 MB delivery limit, or differs from the exact file content approved for staging.');
    }
    totalBytes += bytes;
    if (totalBytes > MAX_STAGE_TOTAL_BYTES) throw new Error('The approved staged content exceeds the 20 MB total delivery limit.');
    result.push({ path: relative, mode: entry.mode as '100644' | '100755', content, bytes });
  }
  return result;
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
      if (existing && activeRepositoryMutations.has(existing.repositoryId)) return res.status(409).json({ error: 'A Git delivery or staging operation is in progress. Change the repository binding after it finishes.' });
      if (existing && (existing.repositoryId !== checked.repositoryId || existing.remoteName !== remoteName)) {
        for (const [id, session] of remoteAuthSessions) if (session.projectId === projectId) remoteAuthSessions.delete(id);
        for (const [id, approval] of pendingDeliveryApprovals) if (approval.projectId === projectId) pendingDeliveryApprovals.delete(id);
        for (const [id, preparation] of pendingCommitPreparations) if (preparation.projectId === projectId) pendingCommitPreparations.delete(id);
      }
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
    let lockedRepositoryId: string | null = null;
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (activeRepositoryMutations.has(binding.repositoryId)) return res.status(409).json({ error: 'Another approved Git operation is already changing this repository. Nothing was staged.' });
      activeRepositoryMutations.add(binding.repositoryId);
      lockedRepositoryId = binding.repositoryId;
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
        selectedPaths: [...approval.selectedPaths], selectedHashes: { ...approval.selectedHashes }, commitMessage: approval.commitMessage,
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
    } finally { if (lockedRepositoryId) activeRepositoryMutations.delete(lockedRepositoryId); res.off('close', abortIfClosed); }
  });


  app.post('/api/jinky/projects/:projectId/git/delivery/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git delivery approval is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const preparationId = typeof req.body?.commitPreparationId === 'string' ? req.body.commitPreparationId : '';
    if (!sessionId || !preparationId) return res.status(400).json({ error: 'An active GitHub session and commit-preparation identifier are required.' });
    expireRemoteAuthSessions(); expireCommitPreparations(); expireDeliveryApprovals();
    const session = remoteAuthSessions.get(sessionId);
    const preparation = pendingCommitPreparations.get(preparationId);
    if (!session || session.projectId !== req.params.projectId) return res.status(401).json({ error: 'The GitHub authentication session is missing or expired. Authenticate again.' });
    if (!preparation || preparation.projectId !== req.params.projectId) return res.status(404).json({ error: 'The commit preparation is missing, expired or belongs to another project. Review and stage the selected files again.' });
    if (pendingDeliveryApprovals.size >= MAX_PENDING_DELIVERY_APPROVALS) return res.status(429).json({ error: 'Too many pending delivery approvals. Try again after an existing approval expires.' });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (binding.id !== preparation.bindingId || binding.repositoryId !== preparation.repositoryId ||
          session.bindingId !== binding.id || session.repositoryId !== binding.repositoryId || session.remoteName !== binding.remoteName) {
        return res.status(409).json({ error: 'The authenticated session, selected remote or repository binding changed. Authenticate and prepare delivery again.' });
      }
      const preflight = await buildPreflight(binding, deps, controller.signal);
      if (!preflight.head || preflight.detachedHead || preflight.branch !== session.defaultBranch ||
          preflight.head !== preparation.head || preparation.head !== session.remoteHeadSha ||
          preflight.changes.conflicted > 0 || preflight.operationState.merge || preflight.operationState.rebase || preflight.operationState.cherryPick) {
        return res.status(409).json({ error: 'This delivery increment requires a named local default branch at the exact authenticated remote HEAD, with no merge/rebase/cherry-pick or conflicts.' });
      }
      const state = await getDiffState(root, deps, controller.signal);
      if (state.head !== preparation.head || state.indexFingerprint !== preparation.indexFingerprint || state.worktreeFingerprint !== preparation.worktreeFingerprint) {
        pendingCommitPreparations.delete(preparationId);
        return res.status(409).json({ error: 'The local HEAD, index or worktree changed after commit preparation. Nothing was delivered; refresh the diff and stage again.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== session.owner.toLowerCase() || identity.repository.toLowerCase() !== session.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The selected remote no longer matches the authenticated GitHub repository. No remote write was performed.' });
      }
      await assertSafeGitHubRemoteConfig(root, deps, controller.signal);
      const staged = await readStagedDeliveryFiles(root, deps, preparation.selectedPaths, preparation.selectedHashes, controller.signal);
      const approvalId = randomUUID();
      const branchName = 'panelforge/delivery/' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + randomUUID().slice(0, 8);
      const expiresAt = Math.min(Date.now() + DELIVERY_APPROVAL_TTL_MS, preparation.expiresAt, session.expiresAt);
      pendingDeliveryApprovals.set(approvalId, {
        id: approvalId, projectId: req.params.projectId, bindingId: binding.id,
        repositoryId: binding.repositoryId, sessionId, preparationId,
        head: preparation.head, indexFingerprint: preparation.indexFingerprint,
        worktreeFingerprint: preparation.worktreeFingerprint, selectedPaths: [...preparation.selectedPaths], selectedHashes: { ...preparation.selectedHashes },
        commitMessage: preparation.commitMessage, owner: session.owner, repository: session.repository,
        defaultBranch: session.defaultBranch, branchName, expiresAt,
      });
      return res.status(201).json({
        approvalId, branchName, baseBranch: session.defaultBranch, remoteHeadSha: session.remoteHeadSha,
        commitMessage: preparation.commitMessage, selectedPaths: [...preparation.selectedPaths],
        stagedFileCount: staged.length, stagedBytes: staged.reduce((sum, file) => sum + file.bytes, 0),
        expiresInMs: Math.max(0, expiresAt - Date.now()), writePerformed: false,
        action: 'create-delivery-commit-push-branch-and-open-pull-request',
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Unable to prepare the approved Git delivery.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.post('/api/jinky/projects/:projectId/git/delivery/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git delivery approval is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A delivery approval identifier and explicit approval decision are required.' });
    }
    expireDeliveryApprovals();
    const approval = pendingDeliveryApprovals.get(req.body.approvalId);
    if (!approval || approval.projectId !== req.params.projectId) {
      return res.status(404).json({ error: 'Delivery approval is missing, expired, already used or belongs to another project.' });
    }
    pendingDeliveryApprovals.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, branchCreated: false, pullRequestCreated: false, writePerformed: false, message: 'Delivery was declined. No remote write was performed.' });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    let lockedRepositoryId: string | null = null;
    let branchCreated = false;
    let remoteObjectCreated = false;
    let commitSha = '';
    let branchUrl = '';
    const compareUrl = 'https://github.com/' + approval.owner + '/' + approval.repository + '/compare/' +
      encodeURIComponent(approval.defaultBranch) + '...' + encodeURIComponent(approval.branchName) + '?expand=1';
    const partial = (message: string) => res.json({
      approved: true, branchCreated, pullRequestCreated: false, writePerformed: remoteObjectCreated || branchCreated,
      commitSha: commitSha || null, branchName: approval.branchName, branchUrl, compareUrl, message,
    });
    try {
      expireRemoteAuthSessions(); expireCommitPreparations();
      const session = remoteAuthSessions.get(approval.sessionId);
      const preparation = pendingCommitPreparations.get(approval.preparationId);
      if (!session || session.projectId !== req.params.projectId || session.expiresAt <= Date.now()) {
        return res.status(401).json({ error: 'The GitHub authentication session expired before delivery. No remote write was performed.' });
      }
      if (!preparation || preparation.projectId !== req.params.projectId || preparation.expiresAt <= Date.now()) {
        return res.status(409).json({ error: 'The commit preparation expired before delivery. No remote write was performed.' });
      }
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (activeRepositoryMutations.has(binding.repositoryId)) return res.status(409).json({ error: 'Another approved Git operation is already changing this repository. No delivery write was performed.' });
      activeRepositoryMutations.add(binding.repositoryId);
      lockedRepositoryId = binding.repositoryId;
      if (binding.id !== approval.bindingId || binding.repositoryId !== approval.repositoryId ||
          session.bindingId !== binding.id || session.repositoryId !== binding.repositoryId ||
          session.remoteName !== binding.remoteName || preparation.bindingId !== binding.id ||
          preparation.repositoryId !== binding.repositoryId || preparation.head !== approval.head ||
          preparation.indexFingerprint !== approval.indexFingerprint || preparation.worktreeFingerprint !== approval.worktreeFingerprint ||
          preparation.commitMessage !== approval.commitMessage ||
          JSON.stringify(preparation.selectedPaths) !== JSON.stringify(approval.selectedPaths) ||
          JSON.stringify(preparation.selectedHashes) !== JSON.stringify(approval.selectedHashes)) {
        return res.status(409).json({ error: 'The repository binding or approved commit preparation changed. No remote write was performed.' });
      }
      const preflight = await buildPreflight(binding, deps, controller.signal);
      if (!preflight.head || preflight.detachedHead || preflight.branch !== approval.defaultBranch ||
          preflight.head !== approval.head || preflight.changes.conflicted > 0 ||
          preflight.operationState.merge || preflight.operationState.rebase || preflight.operationState.cherryPick) {
        return res.status(409).json({ error: 'The local branch, HEAD or operation state changed after delivery approval. No remote write was performed.' });
      }
      const localState = await getDiffState(root, deps, controller.signal);
      if (localState.head !== approval.head || localState.indexFingerprint !== approval.indexFingerprint ||
          localState.worktreeFingerprint !== approval.worktreeFingerprint) {
        pendingCommitPreparations.delete(approval.preparationId);
        return res.status(409).json({ error: 'The local HEAD, index or worktree changed after delivery approval. No remote write was performed; review and stage again.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== approval.owner.toLowerCase() || identity.repository.toLowerCase() !== approval.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The selected remote identity changed after approval. No remote write was performed.' });
      }
      await assertSafeGitHubRemoteConfig(root, deps, controller.signal);
      const staged = await readStagedDeliveryFiles(root, deps, approval.selectedPaths, approval.selectedHashes, controller.signal);
      const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository);
      const [repoResponse, branchResponse, protectionResponse, defaultRulesResponse, deliveryRulesResponse, existingRef] = await Promise.all([
        githubApiGet(apiBase, session.token, deps, controller.signal),
        githubApiGet(apiBase + '/branches/' + encodeURIComponent(session.defaultBranch), session.token, deps, controller.signal),
        githubApiGet(apiBase + '/branches/' + encodeURIComponent(session.defaultBranch) + '/protection', session.token, deps, controller.signal),
        githubApiGet(apiBase + '/rules/branches/' + encodeURIComponent(session.defaultBranch), session.token, deps, controller.signal),
        githubApiGet(apiBase + '/rules/branches/' + encodeURIComponent(approval.branchName), session.token, deps, controller.signal),
        githubApiGet(apiBase + '/git/ref/heads/' + encodeURIComponent(approval.branchName), session.token, deps, controller.signal),
      ]);
      if (repoResponse.status !== 200 || String(repoResponse.data?.full_name || '').toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase() ||
          repoResponse.data?.default_branch !== session.defaultBranch || repoResponse.data?.archived === true ||
          repoResponse.data?.disabled === true || repoResponse.data?.permissions?.push !== true) {
        return res.status(409).json({ error: 'Authenticated repository identity, availability, default branch or account push role could not be revalidated. No remote write was performed.' });
      }
      const remoteHead = branchResponse.data?.commit?.sha;
      if (branchResponse.status !== 200 || branchResponse.data?.name !== session.defaultBranch ||
          remoteHead !== session.remoteHeadSha || remoteHead !== approval.head) {
        return res.status(409).json({ error: 'The remote default branch advanced or changed after authentication. Reauthenticate, refresh and review a new delivery preview; no remote write was performed.' });
      }
      if (protectionResponse.status !== 200 || defaultRulesResponse.status !== 200 ||
          !Array.isArray(defaultRulesResponse.data) || deliveryRulesResponse.status !== 200 ||
          !Array.isArray(deliveryRulesResponse.data)) {
        return res.status(409).json({ error: 'GitHub branch protection or ruleset policy could not be revalidated. No remote write was performed.' });
      }
      if (deliveryRulesResponse.data.length > 0) {
        return res.status(409).json({ error: 'The proposed delivery branch matches active repository rules. This increment does not evaluate branch-creation or update rules, so no remote write was performed.' });
      }
      if (existingRef.status !== 404) return res.status(409).json({ error: 'The generated delivery branch already exists or its absence could not be verified. No remote write was performed; prepare a new approval.' });
      const parentCommit = await githubApiGet(apiBase + '/git/commits/' + approval.head, session.token, deps, controller.signal);
      const baseTree = parentCommit.data?.tree?.sha;
      if (parentCommit.status !== 200 || typeof baseTree !== 'string' || !/^[a-f0-9]{40,64}$/i.test(baseTree)) {
        return res.status(409).json({ error: 'GitHub did not provide a verifiable tree for the authenticated remote HEAD. No delivery write was performed.' });
      }
      const treeEntries: Array<{ path: string; mode: string; type: 'blob'; sha: string | null }> = [];
      for (const file of staged) {
        if (file.content === null) {
          treeEntries.push({ path: file.path, mode: file.mode, type: 'blob', sha: null });
          continue;
        }
        const blob = await githubApiRequest(apiBase + '/git/blobs', session.token, deps, 'POST', {
          content: Buffer.from(file.content, 'utf8').toString('base64'), encoding: 'base64',
        }, controller.signal);
        if (blob.status !== 201 || typeof blob.data?.sha !== 'string' || !/^[a-f0-9]{40,64}$/i.test(blob.data.sha)) {
          return res.status(403).json({ error: 'GitHub did not accept an approved staged file as a remote blob. Check token Contents: write permission. No delivery branch or pull request was created; do not retry this approval.' });
        }
        remoteObjectCreated = true;
        treeEntries.push({ path: file.path, mode: file.mode, type: 'blob', sha: blob.data.sha });
      }
      const tree = await githubApiRequest(apiBase + '/git/trees', session.token, deps, 'POST', { base_tree: baseTree, tree: treeEntries }, controller.signal);
      if (tree.status !== 201 || typeof tree.data?.sha !== 'string' || !/^[a-f0-9]{40,64}$/i.test(tree.data.sha)) {
        return res.status(409).json({ error: 'GitHub did not create the reviewed delivery tree. No delivery branch or pull request was created; do not retry this approval.', writePerformed: remoteObjectCreated });
      }
      remoteObjectCreated = true;
      const commit = await githubApiRequest(apiBase + '/git/commits', session.token, deps, 'POST', {
        message: approval.commitMessage, tree: tree.data.sha, parents: [approval.head],
      }, controller.signal);
      if (commit.status !== 201 || typeof commit.data?.sha !== 'string' || !/^[a-f0-9]{40,64}$/i.test(commit.data.sha)) {
        return res.status(409).json({ error: 'GitHub did not create the reviewed delivery commit. No delivery branch or pull request was created; do not retry this approval.', writePerformed: remoteObjectCreated });
      }
      remoteObjectCreated = true;
      commitSha = commit.data.sha;
      const refBody = { ref: 'refs/heads/' + approval.branchName, sha: commitSha };
      let refCreated = false;
      try {
        const created = await githubApiRequest(apiBase + '/git/refs', session.token, deps, 'POST', refBody, controller.signal);
        refCreated = created.status === 201 && created.data?.object?.sha === commitSha;
      } catch { /* A timed-out ref write is reconciled by read; the write is never retried. */ }
      if (!refCreated) {
        try {
          const verifiedRef = await githubApiGet(apiBase + '/git/ref/heads/' + encodeURIComponent(approval.branchName), session.token, deps, controller.signal);
          refCreated = verifiedRef.status === 200 && verifiedRef.data?.object?.sha === commitSha;
        } catch { /* Unknown remote outcome: report ambiguity and never retry the ref write. */ }
      }
      if (!refCreated) {
        return res.status(409).json({ error: 'The delivery commit was created, but branch creation could not be verified. No push retry was attempted. Reinspect the remote branch before taking further action.', commitSha, branchName: approval.branchName, branchCreated: false, writePerformed: true });
      }
      branchCreated = true;
      branchUrl = 'https://github.com/' + session.owner + '/' + session.repository + '/tree/' + approval.branchName;
      pendingCommitPreparations.delete(approval.preparationId);
      const newline = String.fromCharCode(10);
      const pullBody = {
        title: approval.commitMessage, head: approval.branchName, base: approval.defaultBranch,
        body: '## PanelForge approved delivery' + newline + newline +
          'Created from an explicitly reviewed, one-use-approved Git delivery.' + newline + newline +
          'Commit: ' + commitSha + newline + newline + 'Files:' + newline +
          approval.selectedPaths.map(file => '- ' + file).join(newline),
      };
      let pullRequest: any = null;
      try {
        const createdPull = await githubApiRequest(apiBase + '/pulls', session.token, deps, 'POST', pullBody, controller.signal);
        if (createdPull.status === 201 && createdPull.data?.head?.sha === commitSha &&
            createdPull.data?.base?.ref === approval.defaultBranch) pullRequest = createdPull.data;
      } catch { /* A PR request is not repeated; a read-only lookup below reconciles uncertainty. */ }
      if (!pullRequest) {
        try {
          const candidates = await githubApiGet(apiBase + '/pulls?state=open&head=' +
            encodeURIComponent(session.owner + ':' + approval.branchName) + '&base=' +
            encodeURIComponent(approval.defaultBranch), session.token, deps, controller.signal);
          if (candidates.status === 200 && Array.isArray(candidates.data)) {
            pullRequest = candidates.data.find((item: any) => item?.head?.sha === commitSha &&
              item?.base?.ref === approval.defaultBranch) || null;
          }
        } catch { /* Branch exists; PR state remains unverified. */ }
      }
      if (!pullRequest) {
        return res.json({
          approved: true, branchCreated: true, pullRequestCreated: false, writePerformed: true,
          commitSha, branchName: approval.branchName, branchUrl, compareUrl,
          message: 'The delivery branch was created and verified, but GitHub did not confirm pull-request creation. The branch was retained and the PR request was not blindly retried. Check Pull requests: write permission, then use the compare link if needed.',
        });
      }
      return res.status(201).json({
        approved: true, branchCreated: true, pullRequestCreated: true, writePerformed: true,
        commitSha, branchName: approval.branchName, branchUrl,
        pullRequest: { number: pullRequest.number, url: pullRequest.html_url, title: pullRequest.title },
        baseBranch: approval.defaultBranch, selectedPaths: approval.selectedPaths,
        message: 'The reviewed commit was created on a dedicated delivery branch and the pull request was verified.',
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      if (branchCreated) {
        return res.json({
          approved: true, branchCreated: true, pullRequestCreated: false, writePerformed: true,
          commitSha, branchName: approval.branchName, branchUrl, compareUrl,
          message: 'The delivery branch exists, but the remaining pull-request step failed. No branch deletion or blind write retry was attempted.',
        });
      }
      return res.status(409).json({
        error: error instanceof Error ? error.message : 'Git delivery failed. No delivery branch was verified.',
        writePerformed: remoteObjectCreated, branchCreated: false, commitSha: commitSha || null, branchName: approval.branchName,
      });
    } finally {
      if (lockedRepositoryId) activeRepositoryMutations.delete(lockedRepositoryId);
      res.off('close', abortIfClosed);
    }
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
      const registry = await readRegistry(deps);
      const binding = registry.bindings.find(item => item.projectId === req.params.projectId);
      if (binding && activeRepositoryMutations.has(binding.repositoryId)) return res.status(409).json({ error: 'A Git delivery or staging operation is in progress. Authenticate again after it finishes.' });
      for (const [id, session] of remoteAuthSessions) if (session.projectId === req.params.projectId) remoteAuthSessions.delete(id);
      for (const [id, approval] of pendingDeliveryApprovals) if (approval.projectId === req.params.projectId) pendingDeliveryApprovals.delete(id);
      if (remoteAuthSessions.size >= MAX_REMOTE_AUTH_SESSIONS) return res.status(429).json({ error: 'Too many active GitHub authentication sessions. Clear an existing session or try again after one expires.' });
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
        repositoryId: binding.repositoryId, owner: identity.owner, repository: identity.repository, remoteName: binding.remoteName,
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
    if (activeRepositoryMutations.has(session.repositoryId)) return res.status(409).json({ cleared: false, message: 'A Git delivery is in progress. Revoke the session after the operation finishes.' });
    remoteAuthSessions.delete(req.body.sessionId);
    for (const [id, approval] of pendingDeliveryApprovals) if (approval.sessionId === req.body.sessionId) pendingDeliveryApprovals.delete(id);
    return res.json({ cleared: true, tokenStorage: 'server-memory-only' });
  });

  app.delete('/api/jinky/projects/:projectId/git/binding', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const registry = await readRegistry(deps);
      const existing = registry.bindings.find(item => item.projectId === req.params.projectId);
      if (existing && activeRepositoryMutations.has(existing.repositoryId)) return res.status(409).json({ error: 'A Git delivery or staging operation is in progress. Unlink the repository after it finishes.' });
      registry.bindings = registry.bindings.filter(item => item.projectId !== req.params.projectId);
      for (const [id, session] of remoteAuthSessions) if (session.projectId === req.params.projectId) remoteAuthSessions.delete(id);
      for (const [id, approval] of pendingDeliveryApprovals) if (approval.projectId === req.params.projectId) pendingDeliveryApprovals.delete(id);
      for (const [id, preparation] of pendingCommitPreparations) if (preparation.projectId === req.params.projectId) pendingCommitPreparations.delete(id);
      await writeRegistry(deps, registry);
      return res.json({ removed: true, filesystemChanged: false });
    } catch (error) { return res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to remove Git repository binding.' }); }
  });
}

````


## src/components/jinky/JinkyGitRepositoryPanel.tsx

````text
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
interface DeliveryApproval {
  approvalId: string; branchName: string; baseBranch: string; remoteHeadSha: string;
  commitMessage: string; selectedPaths: string[]; stagedFileCount: number; stagedBytes: number;
  expiresInMs: number; writePerformed: false;
}
interface DeliveryResult {
  approved: boolean; branchCreated: boolean; pullRequestCreated: boolean; writePerformed: boolean;
  commitSha?: string | null; branchName?: string; branchUrl?: string; compareUrl?: string;
  pullRequest?: { number: number; url: string; title: string };
  selectedPaths?: string[]; message?: string;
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
  const [deliveryApproval, setDeliveryApproval] = useState<DeliveryApproval | null>(null);
  const [deliveryResult, setDeliveryResult] = useState<DeliveryResult | null>(null);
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
    setBusy(true); setError(''); setRemotePreflight(null); setDiffCandidates(null); setDiffPreview(null); setStageApproval(null); setDeliveryApproval(null);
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
    setBusy(true); setError(''); setPreflight(null); setRemotePreflight(null); setDiffCandidates(null); setDiffPreview(null); setSelectedTracked([]); setSelectedUntracked([]); setStageApproval(null); setCommitPreparation(null); setDeliveryApproval(null); setDeliveryResult(null);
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
    setBusy(true); setError(''); setDiffPreview(null); setStageApproval(null); setDeliveryApproval(null); setDeliveryResult(null);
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
    setBusy(true); setError(''); setStageApproval(null); setDeliveryApproval(null);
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
      setStageApproval(null); setDeliveryApproval(null);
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
    setBusy(true); setError(''); setRemoteAuth(null); setDeliveryApproval(null); setDeliveryResult(null);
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

  const prepareDelivery = async () => {
    if (!remoteAuth || !commitPreparation) return;
    setBusy(true); setError(''); setDeliveryApproval(null); setDeliveryResult(null);
    beginRun('Prepare remote delivery approval', 'Revalidate the staged index and exact authenticated default-branch HEAD. No remote write occurs until the separate one-use approval is confirmed.');
    try {
      const data = await readApi<DeliveryApproval>(await fetch(base + '/delivery/prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: remoteAuth.sessionId, commitPreparationId: commitPreparation.id }),
      }));
      setDeliveryApproval(data);
      finishRun('One-use delivery approval prepared.', 'success', 'Dedicated branch ' + data.branchName + ' from ' + data.baseBranch + '; ' + data.selectedPaths.length + ' reviewed file(s). No remote write has occurred.');
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Could not prepare remote delivery.';
      setError(message); finishRun('Delivery approval preparation failed.', 'error', message);
    } finally { setBusy(false); }
  };

  const decideDelivery = async (approved: boolean) => {
    if (!deliveryApproval) return;
    setBusy(true); setError('');
    beginRun(approved ? 'Approved GitHub delivery' : 'Decline GitHub delivery', approved ? 'Consume the one-use approval, revalidate local and remote state, create the reviewed remote commit, create one delivery branch and open one pull request. No merge or branch deletion is permitted.' : 'Declining the one-use delivery approval. No remote write will occur.');
    try {
      const result = await readApi<DeliveryResult>(await fetch(base + '/delivery/approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: deliveryApproval.approvalId, approved }),
      }));
      setDeliveryApproval(null);
      if (approved && result.branchCreated) {
        setDeliveryResult(result);
        setCommitPreparation(null);
        if (result.pullRequestCreated) {
          await recordProject('git.repository.delivery.pull-request-created', {
            repositoryId: binding?.repositoryId, branch: result.branchName, commit: result.commitSha,
            pullRequestNumber: result.pullRequest?.number, pullRequestUrl: result.pullRequest?.url,
            files: result.selectedPaths ?? deliveryApproval.selectedPaths, mergePerformed: false, branchDeleted: false,
          }).catch(() => undefined);
          finishRun('Delivery branch and pull request verified.', 'success', result.message || 'The reviewed commit is on a dedicated branch. No merge or branch deletion was performed.');
        } else {
          await recordProject('git.repository.delivery.branch-created-pr-unconfirmed', {
            repositoryId: binding?.repositoryId, branch: result.branchName, commit: result.commitSha,
            files: deliveryApproval.selectedPaths, mergePerformed: false, branchDeleted: false,
          }).catch(() => undefined);
          finishRun('Delivery branch created; pull request not confirmed.', 'error', result.message || 'The branch was retained. No blind PR retry or branch deletion was performed. Use the compare link after checking repository permissions.');
        }
        const refreshed = await readApi<{ preflight: RepositoryPreflight }>(await fetch(base + '/preflight', { cache: 'no-store' }));
        setPreflight(refreshed.preflight);
      } else if (approved) {
        setError('The delivery did not create a verified branch. Review the returned repository state before trying again.');
        finishRun('Delivery did not create a verified branch.', 'error', result.message || 'No verified branch was created. No blind retry was performed.');
      } else {
        finishRun('Delivery approval declined.', 'success', 'No remote write was performed.');
      }
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'The approved delivery could not be completed.';
      setDeliveryApproval(null); setError(message); finishRun('GitHub delivery failed or requires inspection.', 'error', message);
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
      setRemoteAuth(null); setDeliveryApproval(null);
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
      setRemoteAuth(null); setTokenDraft(''); setDeliveryApproval(null); setDeliveryResult(null);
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
                <p className="text-[9px] text-amber-200">This read-only check does not fetch or change refs. Remote delivery is a separate authenticated, one-use-approved operation.</p>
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
                    <p className="mt-1 text-[9px] text-amber-200">Session expires in up to 10 minutes. The token remains only in server memory. Delivery branch and PR creation require a separate one-use approval; default-branch push, merge and branch deletion remain disabled.</p>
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
              <p className="mt-2 text-[9px] text-emerald-200">Only the index was updated. No local commit was created. A later, separate approval is required before a remote commit, branch or pull request can be created.</p>
              {remoteAuth && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/20 pt-2">
                <p className="text-[9px] text-slate-400">G3B-2 requires local HEAD to equal the authenticated remote default-branch HEAD. Token Contents write and Pull requests write permissions are checked only when their respective operations are attempted.</p>
                <button type="button" onClick={() => void prepareDelivery()} disabled={busy} className="rounded border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-[9px] font-medium text-sky-100 disabled:opacity-40">Prepare delivery branch + PR</button>
              </div>}
            </div>
          )}
      {deliveryApproval && (
        <div className="mt-3 rounded border border-sky-500/40 bg-sky-500/5 p-2">
          <p className="text-[10px] font-semibold text-sky-100">One-use remote delivery approval · confirmation required</p>
          <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Approval {deliveryApproval.approvalId} · expires in {Math.ceil(deliveryApproval.expiresInMs / 1000)} seconds</p>
          <p className="mt-2 text-[9px] text-slate-300">Target: {deliveryApproval.baseBranch} → {deliveryApproval.branchName}</p>
          <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Parent HEAD {deliveryApproval.remoteHeadSha}</p>
          <p className="mt-2 text-[9px] text-slate-300">Commit subject: <span className="font-medium">{deliveryApproval.commitMessage}</span></p>
          <p className="mt-1 text-[9px] text-slate-400">Exactly {deliveryApproval.stagedFileCount} staged file(s) · {deliveryApproval.stagedBytes.toLocaleString()} bytes:</p>
          <ul className="mt-1 space-y-1">{deliveryApproval.selectedPaths.map(file => <li key={file} className="break-all font-mono text-[9px] text-slate-300">{file}</li>)}</ul>
          <p className="mt-2 text-[9px] text-amber-200">Approval creates a GitHub commit from the exact staged index, creates only the named delivery branch and opens one PR. If PR permission is denied after branch creation, the branch is retained for inspection. No default-branch push, merge, force-push, cleanup or blind retry occurs.</p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => void decideDelivery(false)} disabled={busy} className="rounded border border-slate-700 px-3 py-1.5 text-[9px] text-slate-300 disabled:opacity-40">Decline</button>
            <button type="button" onClick={() => void decideDelivery(true)} disabled={busy} className="rounded bg-sky-500/20 px-3 py-1.5 text-[9px] font-semibold text-sky-100 disabled:opacity-40">Approve branch + create PR</button>
          </div>
        </div>
      )}
      {deliveryResult && (
        <div className={'mt-3 rounded border p-2 ' + (deliveryResult.pullRequestCreated ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-amber-500/40 bg-amber-500/5')}>
          <p className="text-[10px] font-semibold text-slate-100">{deliveryResult.pullRequestCreated ? 'Pull request created and verified' : 'Delivery branch created · PR not confirmed'}</p>
          {deliveryResult.commitSha && <p className="mt-1 break-all font-mono text-[8px] text-slate-500">Commit {deliveryResult.commitSha}</p>}
          {deliveryResult.branchUrl && <p className="mt-2 text-[9px]"><a href={deliveryResult.branchUrl} target="_blank" rel="noreferrer" className="text-sky-300 underline">Open delivery branch</a></p>}
          {deliveryResult.pullRequest?.url && <p className="mt-1 text-[9px]"><a href={deliveryResult.pullRequest.url} target="_blank" rel="noreferrer" className="text-emerald-300 underline">Open pull request #{deliveryResult.pullRequest.number}</a></p>}
          {!deliveryResult.pullRequestCreated && deliveryResult.compareUrl && <p className="mt-1 text-[9px]"><a href={deliveryResult.compareUrl} target="_blank" rel="noreferrer" className="text-amber-200 underline">Review branch against default branch</a></p>}
          <p className="mt-2 text-[9px] text-slate-300">{deliveryResult.message}</p>
          <p className="mt-1 text-[9px] text-slate-500">The pull request is not merged. No branch deletion was performed.</p>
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

````


## tests/jinky-git-repository-services.test.ts

````text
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
async function prepareApprovedDelivery(base: string, repository: string, localHead: string, token: string) {
  const linked = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
  const linkedBody = await linked.text();
  assert.equal(linked.status, 201, linkedBody);
  const authenticated = await fetch(base + '/remote/authenticate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
  const authBody = await authenticated.text();
  assert.equal(authenticated.status, 201, authBody);
  const auth = JSON.parse(authBody);
  const candidates = await fetch(base + '/diff/candidates');
  assert.equal(candidates.status, 200);
  const preview = await fetch(base + '/diff/preview', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trackedPaths: ['README.md'], untrackedPaths: [] }),
  });
  const previewBody = await preview.text();
  assert.equal(preview.status, 200, previewBody);
  const previewData = JSON.parse(previewBody);
  const stage = await fetch(base + '/stage/prepare', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ previewId: previewData.previewId, selectedPaths: ['README.md'], commitMessage: 'Approved delivery test' }),
  });
  const stageBody = await stage.text();
  assert.equal(stage.status, 201, stageBody);
  const stageData = JSON.parse(stageBody);
  const staged = await fetch(base + '/stage/approve', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ approvalId: stageData.approvalId, approved: true }),
  });
  const stagedBody = await staged.text();
  assert.equal(staged.status, 200, stagedBody);
  const stagedData = JSON.parse(stagedBody);
  assert.equal(stagedData.commitPreparation.commitCreated, false);
  assert.equal(stagedData.commitPreparation.head, localHead);
  const delivery = await fetch(base + '/delivery/prepare', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: auth.sessionId, commitPreparationId: stagedData.commitPreparation.id }),
  });
  const deliveryBody = await delivery.text();
  assert.equal(delivery.status, 201, deliveryBody);
  return { sessionId: auth.sessionId, preparationId: stagedData.commitPreparation.id, approval: JSON.parse(deliveryBody) };
}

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


test('G3B-2 creates a dedicated remote delivery branch and pull request from the exact approved staged index', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-delivery-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
  await fs.writeFile(path.join(repository, 'README.md'), 'approved delivery content\\n');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  const requests: Array<{ url: string; method: string; body: any; authorization: string | null }> = [];
  const commitSha = 'd'.repeat(40);
  const githubApiFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    requests.push({ url, method, body, authorization: new Headers(init?.headers).get('Authorization') });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') {
      return new Response(JSON.stringify({ full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false, permissions: { push: true } }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: 200 });
    if (url.endsWith('/rules/branches/main') || url.includes('/rules/branches/')) return new Response('[]', { status: 200 });
    if (url.endsWith('/git/ref/heads/' + encodeURIComponent('panelforge/delivery/' + url.split('/').pop()))) return new Response('{}', { status: 404 });
    if (url.endsWith('/git/ref/heads/' + requests.find(item => item.url.includes('/git/refs'))?.body?.ref?.replace('refs/heads/', ''))) return new Response('{}', { status: 404 });
    if (url.endsWith('/git/commits/' + localHead)) return new Response(JSON.stringify({ sha: localHead, tree: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.endsWith('/git/blobs') && method === 'POST') return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/trees') && method === 'POST') return new Response(JSON.stringify({ sha: 'c'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/commits') && method === 'POST') return new Response(JSON.stringify({ sha: commitSha }), { status: 201 });
    if (url.endsWith('/git/refs') && method === 'POST') return new Response(JSON.stringify({ ref: body.ref, object: { sha: commitSha } }), { status: 201 });
    if (url.endsWith('/pulls') && method === 'POST') return new Response(JSON.stringify({ number: 17, html_url: 'https://github.com/Whippet-UK/PanelForge/pull/17', title: body.title, head: { sha: commitSha }, base: { ref: 'main' } }), { status: 201 });
    if (url.includes('/git/ref/heads/')) return new Response('{}', { status: 404 });
    return new Response('{}', { status: 404 });
  };
  const { server, base } = await startApi(root, path.join(root, 'application'), true, undefined, githubApiFetch);
  try {
    const beforeHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
    const prepared = await prepareApprovedDelivery(base, repository, localHead, token);
    assert.equal(prepared.approval.baseBranch, 'main');
    assert.equal(prepared.approval.selectedPaths[0], 'README.md');
    assert.equal(prepared.approval.writePerformed, false);
    const delivered = await fetch(base + '/delivery/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approval.approvalId, approved: true }),
    });
    const body = await delivered.text();
    assert.equal(delivered.status, 201, body);
    const result = JSON.parse(body);
    assert.equal(result.branchCreated, true);
    assert.equal(result.pullRequestCreated, true);
    assert.equal(result.commitSha, commitSha);
    assert.equal(result.pullRequest.number, 17);
    assert.ok(result.branchName.startsWith('panelforge/delivery/'));
    assert.match(result.branchName.split('/').pop(), new RegExp('^[0-9]{8}-[a-f0-9]{8}$'));
    assert.ok(requests.some(item => item.url.endsWith('/git/blobs') && Buffer.from(item.body.content, 'base64').toString('utf8') === 'approved delivery content\\n'));
    assert.ok(requests.some(item => item.url.endsWith('/git/trees') && item.body.base_tree === 'a'.repeat(40)));
    assert.ok(requests.some(item => item.url.endsWith('/git/commits') && item.body.parents[0] === localHead));
    assert.ok(requests.some(item => item.url.endsWith('/git/refs') && item.body.ref === 'refs/heads/' + result.branchName));
    assert.equal(requests.filter(item => item.url.endsWith('/pulls') && item.method === 'POST').length, 1);
    assert.ok(requests.every(item => item.authorization === 'Bearer ' + token));
    assert.ok(requests.every(item => !item.url.includes(token)));
    assert.doesNotMatch(body, new RegExp(token));
    assert.equal((await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim(), beforeHead);
    const status = (await run('git', ['status', '--porcelain=v1'], { cwd: repository, encoding: 'utf8' })).stdout;
    assert.ok(status.includes('M  README.md'));
    const replay = await fetch(base + '/delivery/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approval.approvalId, approved: true }),
    });
    assert.equal(replay.status, 404);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

test('G3B-2 invalidates a delivery approval when local staged or worktree state changes', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-delivery-stale-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
  await fs.writeFile(path.join(repository, 'README.md'), 'approved delivery content\\n');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  let writes = 0;
  const githubApiFetch: typeof fetch = async input => {
    const url = String(input);
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') return new Response(JSON.stringify({ full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false, permissions: { push: true } }), { status: 200 });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: 200 });
    if (url.includes('/rules/branches/')) return new Response('[]', { status: 200 });
    if (url.includes('/git/') && !url.endsWith('/git/commits/' + localHead)) writes += 1;
    return new Response('{}', { status: 404 });
  };
  const { server, base } = await startApi(root, path.join(root, 'application'), true, undefined, githubApiFetch);
  try {
    const prepared = await prepareApprovedDelivery(base, repository, localHead, token);
    await fs.writeFile(path.join(repository, 'README.md'), 'changed after approval\\n');
    const response = await fetch(base + '/delivery/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approval.approvalId, approved: true }),
    });
    assert.equal(response.status, 409);
    assert.match(await response.text(), /changed after delivery approval/i);
    assert.equal(writes, 0);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

test('G3B-2 retains a verified delivery branch when Pull requests write is denied and never retries the PR write', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-delivery-pr-denied-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
  await fs.writeFile(path.join(repository, 'README.md'), 'approved delivery content\\n');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  const commitSha = 'd'.repeat(40);
  const requests: Array<{ url: string; method: string }> = [];
  const githubApiFetch: typeof fetch = async (input, init) => {
    const url = String(input); const method = init?.method || 'GET'; requests.push({ url, method });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') return new Response(JSON.stringify({ full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false, permissions: { push: true } }), { status: 200 });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: 200 });
    if (url.includes('/rules/branches/')) return new Response('[]', { status: 200 });
    if (url.endsWith('/git/commits/' + localHead)) return new Response(JSON.stringify({ tree: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.endsWith('/git/blobs') && method === 'POST') return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/trees') && method === 'POST') return new Response(JSON.stringify({ sha: 'c'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/commits') && method === 'POST') return new Response(JSON.stringify({ sha: commitSha }), { status: 201 });
    if (url.endsWith('/git/refs') && method === 'POST') return new Response(JSON.stringify({ object: { sha: commitSha } }), { status: 201 });
    if (url.endsWith('/pulls') && method === 'POST') return new Response(JSON.stringify({ message: 'Resource not accessible by integration' }), { status: 403 });
    if (url.includes('/pulls?state=open')) return new Response('[]', { status: 200 });
    if (url.includes('/git/ref/heads/')) return new Response('{}', { status: 404 });
    return new Response('{}', { status: 404 });
  };
  const { server, base } = await startApi(root, path.join(root, 'application'), true, undefined, githubApiFetch);
  try {
    const prepared = await prepareApprovedDelivery(base, repository, localHead, token);
    const response = await fetch(base + '/delivery/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approval.approvalId, approved: true }),
    });
    assert.equal(response.status, 200);
    const result = await response.json() as any;
    assert.equal(result.branchCreated, true);
    assert.equal(result.pullRequestCreated, false);
    assert.equal(result.writePerformed, true);
    assert.ok(result.compareUrl.includes('/compare/main...'));
    assert.equal(requests.filter(item => item.url.endsWith('/pulls') && item.method === 'POST').length, 1);
    assert.equal(requests.filter(item => item.url.includes('/git/refs') && item.method === 'POST').length, 1);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});


test('G3B-2 stops when Contents write is denied and does not create a branch or PR', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-delivery-content-denied-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
  await fs.writeFile(path.join(repository, 'README.md'), 'approved delivery content\\n');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  const writes: string[] = [];
  const githubApiFetch: typeof fetch = async (input, init) => {
    const url = String(input); const method = init?.method || 'GET';
    if (method === 'POST') writes.push(url);
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') return new Response(JSON.stringify({ full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false, permissions: { push: true } }), { status: 200 });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: 200 });
    if (url.includes('/rules/branches/')) return new Response('[]', { status: 200 });
    if (url.includes('/git/ref/heads/')) return new Response('{}', { status: 404 });
    if (url.endsWith('/git/commits/' + localHead)) return new Response(JSON.stringify({ tree: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.endsWith('/git/blobs') && method === 'POST') return new Response(JSON.stringify({ message: 'Resource not accessible by integration' }), { status: 403 });
    return new Response('{}', { status: 404 });
  };
  const { server, base } = await startApi(root, path.join(root, 'application'), true, undefined, githubApiFetch);
  try {
    const prepared = await prepareApprovedDelivery(base, repository, localHead, token);
    const response = await fetch(base + '/delivery/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approval.approvalId, approved: true }),
    });
    assert.equal(response.status, 403);
    assert.match(await response.text(), /Contents: write permission/i);
    assert.equal(writes.filter(url => url.endsWith('/git/blobs')).length, 1);
    assert.equal(writes.some(url => url.endsWith('/git/trees') || url.endsWith('/git/commits') || url.endsWith('/git/refs') || url.endsWith('/pulls')), false);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

test('G3B-2 delivery routes reject non-local requests without contacting GitHub', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-delivery-local-'));
  let calls = 0;
  const githubApiFetch: typeof fetch = async () => { calls += 1; return new Response('{}', { status: 200 }); };
  const { server, base } = await startApi(root, path.join(root, 'application'), false, undefined, githubApiFetch);
  try {
    const response = await fetch(base + '/delivery/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'x', commitPreparationId: 'y' }) });
    assert.equal(response.status, 403);
    const approve = await fetch(base + '/delivery/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: 'x', approved: true }) });
    assert.equal(approve.status, 403);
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

````


## docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md

````text
# Phase 23 — Jinky Git delivery and recovery implementation plan

**Status:** G1, G2A, G2B, G3A, G3B-1 and G3B-2 are merged to `main`. G3B-2 merged as PR #44 commit `05e125e1f89ac9f6420369ba4404cfcc28a450b7`; exact tested head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394). Post-merge `main` validation run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build. G3 default-branch fast-forward delivery, PR check/review-aware merge and separate branch cleanup remain unimplemented; G4 recovery remains unimplemented.

## Objective

Add a separate, approval-gated Git delivery capability to Jinky. Keep the existing GitHub research inspector read-only. Git operations must act only on an explicitly linked, user-authorised local repository; a managed Jinky project folder is not automatically a Git repository.

## Current architectural finding

The current project workspace services resolve UUID-scoped folders under the configured Jinky project storage root. They provide bounded text/file operations and one-use approvals, but they do not establish a trusted local repository checkout, inspect a Git worktree, resolve remotes, or hold a Git credential context. The GitHub research service is intentionally read-only. Do not treat either service as an existing Git delivery implementation.

## Delivery stages

### G1 — Repository binding and read-only preflight

- Introduce an explicit repository binding record, separate from a Jinky project record. Store only a canonical local path, repository identity, selected remote name, default branch and timestamps; never store credentials or token values.
- Bind only the exact user-selected Git repository root folder; reject subfolder selections. Resolve the real path and reject symlink/junction escape, sensitive locations, managed application directories and paths outside the user's explicitly granted roots.
- Invoke Git only through a fixed executable with argument arrays using execFile or an equivalent API; never use a shell, model-generated command strings, aliases, hooks or arbitrary Git config execution.
- Disable interactive prompts and system/global config where practical. Bound stdout/stderr, execution time, process count and cancellation.
- Preflight reports: canonical repository root, worktree state, current branch/HEAD, remotes (redacted URLs), upstream, default branch, ahead/behind counts, staged/unstaged/untracked summaries, merge/rebase/cherry-pick state, shallow status, and branch protection/remote capability where available.
- Do not expose credential-bearing remote URLs, environment variables, config secrets or file contents.
- Read-only operations only in G1. No fetch, checkout, stash, commit, push, PR, merge, reset, clean, rebase, branch deletion or hook execution.

### G2 — Reviewable change preparation

- Generate a bounded diff preview from tracked changes and explicitly selected untracked text files; omit secrets/binaries and enforce per-file/total byte limits.
- Bind preview to repository ID, HEAD SHA, index/worktree fingerprints and expiry. Invalidate on any mismatch.
- Require explicit one-use approval for staging and commit preparation. Never stage all files implicitly; never include ignored files or secrets.
- Commit message is user-visible and reviewed. No automatic amend or history rewrite.

### G3 — Remote delivery

- Revalidate repository identity, branch, HEAD, worktree, remote URL identity, credentials availability, remote HEAD and protection before every write.
- Never force-push, discard user changes, reset destructively or silently resolve conflicts.
- Push to the default branch only when remote policy permits and the update is a verified safe fast-forward. Otherwise create/update a clearly named delivery branch and open a PR.
- Re-fetch and recompute after stale refs or non-fast-forward rejection. Retry only bounded transient/idempotent operations; never blindly retry a push or other non-idempotent write.
- Monitor required checks and review state. Merge only when repository policy and required checks permit it; verify the resulting default-branch SHA and report it.
- Branch deletion is a separate, explicit cleanup approval after merge verification. Never delete branches with unique commits.

### G4 — Recovery

- Capture a bounded pre-operation snapshot of HEAD, branch, index state and worktree fingerprint before each mutation.
- Provide non-destructive recovery guidance first. Any restore/stash/apply operation requires a fresh preview and one-use approval.
- Never claim recovery from a Git operation unless the resulting refs and worktree are re-read and verified.

## Security and reliability invariants

- Local-only routes; validate the local request boundary on every route.
- Repository binding and approval tickets are user/project-bound, one-use, short-lived and invalidated by repository-state changes.
- No model-generated shell commands, arbitrary executable invocation, hooks, filters, credential helpers or remote URL changes.
- No secrets in logs, UI, diffs, telemetry, errors or audit records.
- Treat repository files, commit messages, branch names and remote responses as untrusted data.
- Use a per-repository mutation lock; re-check HEAD and index/worktree fingerprints immediately before and after writes.
- Fail closed on ambiguous repository identity, dirty-state mismatch, detached HEAD, active merge/rebase, unknown remote, unavailable protection data or insufficient permission.
- GitHub research remains read-only and separate from this capability.

## Test and delivery gates

1. Unit tests for path canonicalisation, repository identity, redaction, argument construction, timeout/cancellation, output bounds and failure classification.
2. Temporary-repository integration tests for clean/dirty/untracked states, detached HEAD, missing remote, divergent branches, stale preview, active merge/rebase, symlink escape and concurrent mutation.
3. Mock remote tests for fast-forward, non-fast-forward, protected branch, auth failure, rate limiting, transient network failure and PR/check gating.
4. Ubuntu and Windows hosted CI must pass before merge.
5. Actual Windows acceptance must verify the installed Git executable, user-selected folder grant, safe preflight and redaction. Do not claim remote push/merge acceptance from mock tests alone.

## Initial G1 coding increment (completed)

G1 repository binding and read-only preflight was implemented and merged. It deliberately excludes push/merge and local shell access. The UI identifies the repository and remote being inspected and distinguishes unknown protection/permission state from a confirmed allow.

## G1 implementation checkpoint — v1.6.192 (2026-12-18)

- Added a separate local repository binding registry, keyed to a Jinky project but independent of its managed workspace files. The binding stores canonical repository path, repository identity, selected remote name, default branch and timestamps; it stores no credential values.
- Added local-only bind, read-binding, read-only preflight and unlink routes. The user pastes an absolute folder path; only the current user's home directory and administrator-configured `JINKY_GIT_ALLOWED_ROOTS` are allowed. The PanelForge application folder, its parent, sensitive system/credential paths, final-component symlinks and folders outside the allowed roots are rejected.
- Git is called only through the configured fixed executable and fixed argument arrays via `execFile`; no shell, model-generated command, hooks, fetch or network request is used. Interactive prompts and global/system config are disabled, optional locks are disabled, and command time/output/concurrency are bounded, and a disconnected client cancels the active Git child process.
- Preflight reports branch/HEAD, remotes with userinfo/query/hash redacted, upstream, local ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow state and active merge/rebase/cherry-pick state. Protection and remote permission are explicitly Unknown.
- Added the Jinky Local Git Repository panel, project-history events and an in-panel Live Action Feed. Removing a binding removes only the registry entry.
- Added Ubuntu/Windows CI coverage for local repository setup, credential redaction, branch/status reporting, path restrictions and local-only API access.
- **Status:** Source written to the feature branch; GitHub Actions validation and PR review pending. No local lint/build or Windows desktop runtime test has been performed in this session.
- **Not implemented:** G2 diff preview/staging approval, G3 push/PR/merge, G4 recovery. No dependencies, models, downloads or external transfers added.

## G1 delivery and acceptance checkpoint — v1.6.194 (2026-12-18)

- **Merged:** PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`.
- **Tested head:** `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- **Hosted CI:** [Run 50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed both Ubuntu and Windows jobs on that exact head, including TypeScript, dedicated G1 preflight tests, configured regression suites and production build.
- **Still required:** Actual Windows desktop runtime acceptance of Git executable discovery, explicit allowed-root repository binding, read-only preflight, credential redaction, path privacy and Live Action Feed. Hosted CI does not replace this manual/runtime check.
- **Gate:** G2 must not start until actual Windows G1 acceptance is recorded. G2 is bounded diff preview/review and approval-controlled staging only; it must not silently expand into G3 push/PR/merge or G4 recovery.
- **Current status:** G1 implementation merged and hosted-CI validated; full user-visible G1 acceptance pending. G2–G4 not implemented.

## G1 acceptance sequencing decision — v1.6.195 (2026-12-18)

The user explicitly deferred all hands-on desktop/runtime testing until the complete PanelForge roadmap build is finished. This includes the outstanding G1 Windows desktop acceptance. It is a sequencing decision, not a test failure, and does not block proceeding with approved implementation phases.

- G1 remains implemented and hosted-CI validated: PR #35 merged as `453e86671df922c56601b46ffd930e1a35abaad9`; exact tested head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu/Windows run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- Proceed to G2 bounded diff preview/review and explicit one-use approval-controlled staging/commit preparation.
- Keep G2 separate from G3 remote push/PR/merge and G4 recovery. No force-push, destructive reset/clean, implicit stage-all, shell or arbitrary command execution.
- Keep automated tests and Ubuntu/Windows CI mandatory for every relevant increment.
- Perform the consolidated desktop acceptance after the full roadmap build; do not claim it has already passed.

### G2 implementation constraints (from approved plan)
- Preview only bounded tracked changes and explicitly selected untracked UTF-8 text files; exclude secrets, binaries, ignored files and oversized content.
- Bind preview to repository ID, HEAD, index/worktree fingerprints and expiry; invalidate on any state mismatch.
- Require explicit one-use, project/repository-bound approval for each staging/commit-preparation operation. Never stage all files implicitly.
- Show and review commit message before commit preparation. No automatic amend or history rewrite.

## G2A — bounded local diff preview (v1.6.196)

- Added local-only candidate discovery for tracked changed paths and untracked files.
- Users explicitly select eligible tracked changes and untracked UTF-8 text files for preview; no file is included implicitly.
- Exclude hidden/secret/credential paths, likely credential/private-key content, unsupported extensions, binary files, symlinks, non-portable paths and oversized content.
- Enforce 20-file, 64 KB/file, 256 KB total and 128 KB selected-untracked source limits.
- Bind the two-minute preview record to repository ID, binding ID, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. Recheck state after preview generation.
- Use fixed Git argument arrays; no shell, external diff, textconv, hooks, network, staging or commit. Detect local clean/smudge/process filter configuration by key name only and fail closed before Git status/diff inspection.
- UI displays candidate files, explicit selection controls and expandable diff text. Activity event records repository ID, HEAD, relative file paths, byte counts and writePerformed=false; no absolute local path or file contents are persisted.
- Dedicated G2A tests and Ubuntu/Windows CI step added; hosted CI pending.
- **Not implemented:** G2B stage approval/commit preparation, G3 remote delivery, G4 recovery.

### Next G2B increment
Implement separate one-use project/repository-bound approval for explicitly selected paths only. Revalidate preview expiry, repository identity, HEAD, index/worktree fingerprints and selected file hashes immediately before staging. Use literal pathspecs, never stage-all, never commit automatically, and require a reviewed commit message for commit preparation.

## G2A — bounded local diff preview (v1.6.196)

- Added local-only candidate discovery for tracked changed paths and untracked files.
- Preview includes eligible tracked text changes; untracked UTF-8 text files require explicit user selection.
- Exclude hidden/secret/credential paths, unsupported extensions, binary files, symlinks, non-portable paths and oversized content.
- Enforce 20-file, 64 KB/file, 256 KB total and 128 KB selected-untracked source limits.
- Bind the two-minute preview record to repository ID, binding ID, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. Recheck state after preview generation.
- Use fixed Git argument arrays; no shell, external diff, textconv, hooks, network, staging or commit.
- UI displays candidate files and expandable diff text. Activity event records repository ID, HEAD, relative file paths, byte counts and writePerformed=false; no absolute local path or file contents are persisted.
- Dedicated G2A tests and Ubuntu/Windows CI step added; hosted CI pending.
- **Not implemented:** G2B stage approval/commit preparation, G3 remote delivery, G4 recovery.

### Next G2B increment
Implement separate one-use project/repository-bound approval for explicitly selected paths only. Revalidate preview expiry, repository identity, HEAD, index/worktree fingerprints and selected file hashes immediately before staging. Use literal pathspecs, never stage-all, never commit automatically, and require a reviewed commit message for commit preparation.

## G2B — explicit staging approval and commit preparation (v1.6.197)

- Added a separate prepare/approve workflow. The first endpoint creates a pending one-use ticket; no repository write occurs. The user must explicitly approve or decline the ticket in the UI.
- Ticket is bound to project ID, repository ID, local binding ID, preview ID, HEAD, index/worktree fingerprints, exact selected paths, selected file snapshots and a one-line commit subject. Expiry cannot exceed the two-minute diff preview.
- Before staging, revalidate repository identity, named branch/HEAD, no active merge/rebase/cherry-pick/conflicts, no configured external content filters, index/worktree fingerprints, selected path eligibility and file snapshots.
- Stage only the exact approved paths with `git add -- :(literal)<path>`. Never use stage-all. No commit command is executed.
- Tracked selected files are limited to 5 MB each; selected staging payload is limited to 20 MB total. Untracked source remains limited to 128 KB.
- A 10-minute in-memory commit-preparation draft records the reviewed subject and staged paths; response explicitly sets `commitCreated: false`.
- Declined tickets are consumed without writes. Approved tickets are consumed once. Stale tickets are rejected; user must regenerate preview and approval.
- Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending.

### G2B safety boundary
Only `git add` for explicitly approved literal paths mutates the index. No `git commit`, amend, fetch, push, PR creation, merge, reset, clean, branch deletion, shell, hooks or arbitrary command execution. G3 and G4 remain separate increments.


## G2B hosted validation and merge checkpoint — v1.6.198 (2026-12-18)

- **Merged:** PR #38 merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`.
- **Hosted CI:** [Run 50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed both Ubuntu and Windows jobs, including TypeScript validation, all configured test suites and production build.
- **Correction history:** The first run identified two test assertions that consumed a response body before subsequently parsing it as JSON. The test assertions were corrected; the exact corrected head passed both platforms.
- **Current status:** G1, G2A and G2B are merged and hosted-CI validated. Interactive desktop acceptance remains deferred until the complete roadmap build.
- **Next:** G3 remote delivery under the approved constraints above. G4 recovery remains a separate later increment.


## v1.6.199 — G3A remote preflight implementation

- Added a local-only G3 remote preflight endpoint for public GitHub remotes. It canonicalizes HTTPS/SSH/SCP remote identity and inspects symbolic remote HEAD with bounded anonymous HTTPS `git ls-remote`.
- Remote transport denies credential helpers and all non-HTTPS protocols, forces TLS verification and disables redirects. Embedded URL credentials and unsafe local HTTP/rewrite/include config are rejected.
- The UI displays remote owner/repository, default branch, remote HEAD and local HEAD comparison. Activity records only repository ID, canonical remote name, branch, SHA and `writePerformed: false`.
- Branch protection and remote permission remain Unknown; no write capabilities are exposed. Private repositories, push, PR, merge and cleanup remain out of scope pending a secure authenticated credential model.
- Dedicated G3A coverage is added to the existing local Git repository test suite and Ubuntu/Windows validation step.


## G3A hosted validation and merge checkpoint — v1.6.200 (2026-12-18)

- **Merged:** PR #40 to `main` as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`.
- **Hosted CI:** [Run 50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed both Ubuntu and Windows jobs, including TypeScript, all configured tests and production build.
- **Current Phase 23 state:** G1, G2A, G2B and G3A are merged and hosted-CI validated. G3B authenticated remote writes and G4 recovery remain unimplemented.
- **Security gate:** Remote permission and branch protection remain Unknown. Do not add push/PR/merge until a short-lived credential flow and authenticated policy checks are in place.

## G3B-1 — short-lived GitHub authentication and policy preflight (v1.6.201)

- A fine-grained GitHub personal access token is submitted only to a local-only PanelForge endpoint. Only the `github_pat_` token family is accepted; classic tokens and credential-bearing remote URLs are rejected.
- The token is retained only in a process-memory session bound to the current project, repository binding and canonical GitHub repository. Sessions expire and are automatically deleted after 10 minutes; an explicit clear endpoint revokes them earlier. Restarting the server clears all sessions.
- Token values are never returned to the UI, persisted to disk, written to project history, settings, Git config, remote URLs, activity feed or error messages. Authentication responses use no-store headers. The request is bounded, HTTPS-only to api.github.com, redirect-disabled and time-limited.
- Authenticated preflight verifies the exact repository identity, default branch, active/non-archived status and authenticated account push permission.
- The authenticated branches API supplies the default-branch SHA directly; G3B-1 does not depend on anonymous `git ls-remote`, so authenticated public and private GitHub repositories are supported.
- It reads legacy branch protection and active branch rulesets. A policy response that is unavailable, denied or 404 is treated as Unknown and blocks the session; 404 is not interpreted as proof that a branch is unprotected because it can also indicate insufficient token permission.
- The token setup guidance lists Metadata read, Contents read/write, Pull requests read/write and Administration read. The non-mutating API cannot prove the token's Pull requests write grant; that remains an explicit prerequisite to the later PR operation and must fail safely if denied.
- **No remote writes are enabled in G3B-1:** no commit, push, branch creation, PR, merge or branch deletion. The authenticated session reports `writeEnabled: false` and all write capabilities false.
- **Next:** G3B-2 must add a separate one-use delivery approval, exact staged/index snapshot verification, safe branch creation and push, then PR creation with post-write verification. It must not merge or delete branches in that increment.
- GitHub API references: [Get branch protection](https://docs.github.com/en/rest/branches/branch-protection) and [Get rules for a branch](https://docs.github.com/en/rest/repos/rules).

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

## G3B-1 merge checkpoint — v1.6.202 (2026-12-18)

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured test suites and production build.
- **Delivered:** Local-only fine-grained PAT session, server-memory-only 10-minute TTL, authenticated repository/branch/policy reads, fail-closed policy handling, private GitHub remote support, UI and tests.
- **Write boundary:** No commit, push, PR, merge or branch deletion capability was enabled. Contents write and Pull requests write token grants remain unverified by non-mutating checks.
- **Next:** G3B-2 safe delivery branch push and PR creation under separate one-use approval. Keep merge and branch cleanup disabled until a separate increment.

## G3B-2 — one-use approved delivery branch and pull request (v1.6.203 implementation in progress)

### Bounded delivery model
- The operation is available only through local-only project Git routes and uses the existing short-lived, project/repository-bound fine-grained PAT session.
- The current increment requires the named local default branch HEAD to equal the exact authenticated GitHub default-branch SHA. Diverged/local-only commits are rejected rather than silently omitted or replayed.
- A delivery approval is one-use, project/repository/binding/session/commit-preparation bound, expires within two minutes and includes the exact generated branch, base branch, reviewed commit subject and selected staged paths. It is invalidated by expiry, repository/session changes or any HEAD/index/worktree fingerprint mismatch.
- The approved remote commit is assembled from the exact Git index blobs through GitHub's Git Data API. It includes only the paths recorded by the G2 staging approval; any extra staged path fails closed. Local HEAD is not committed or moved.
- Regular UTF-8 text files only; existing G2 allowlist/secret screening applies, with a 5 MB per-file and 20 MB aggregate delivery bound. Symlinks, submodules, special modes and binary/secret-like content are rejected.
- The operation creates a dedicated `panelforge/delivery/...` ref based on the authenticated default-branch SHA and opens a PR against that default branch. It does not push to or update the default branch.
- Repository identity, account push role, default-branch SHA, branch protection, active rulesets, delivery-branch rules, remote identity, local state and the exact staged index are revalidated immediately before remote writes. Any active rule matching the generated delivery branch currently fails closed.
- Fine-grained PAT `Contents: write` and `Pull requests: write` remain unverified by read-only preflight. The corresponding API operations are attempted only after one-use approval; permission denial is reported without blind retry. If branch creation succeeds but PR creation cannot be confirmed, the branch is retained and a compare link is returned.
- GitHub object/ref/PR writes are never blindly retried. Ref creation and PR creation are reconciled with read-only lookups. A partial remote result is reported; no automatic branch deletion or rollback occurs.
- A per-repository mutation lock serializes approved staging and delivery operations. Binding changes, token revocation and unlink invalidate pending delivery approvals.

### Explicitly out of scope
- No default-branch push, force-push, local commit, merge, PR merge, branch deletion, destructive recovery or G4 recovery.
- No model-generated shell, arbitrary executable, Git hooks, filters, credential helpers, remote URL mutation or token persistence.
- No desktop/runtime acceptance in this increment; all hands-on desktop checks remain deferred until the complete roadmap build.

### Validation and delivery state
- Added mock GitHub API and temporary-repository coverage for successful branch/PR creation, exact staged-index transfer, one-use replay rejection, stale local-state rejection, Contents write denial, PR write denial/partial delivery and non-local route rejection.
- Hosted Ubuntu/Windows CI, review and merge are pending. No local test/build or desktop runtime acceptance is claimed.
- No dependencies, models, downloads or cross-project transfers changed.

## G3B-2 merge checkpoint — v1.6.203 (2026-12-18)

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Exact tested PR head:** `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e`; Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394) passed TypeScript, all configured test suites and production build.
- **Delivered:** Local-only one-use two-minute delivery approval; exact selected staged content hash verification; GitHub Git Data commit and dedicated `panelforge/delivery/...` ref creation; PR creation and partial-result reconciliation; UI and mock API tests.
- **Boundary:** Requires local default-branch HEAD to equal authenticated remote default-branch SHA. No local commit or default-branch update. No merge or branch deletion capability in PanelForge. Contents/PR write permissions are tested only by their explicitly approved API calls; no blind retries.
- **Post-merge:** Main push CI run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- **Next G3 work:** Safe default-branch fast-forward delivery where policy permits; required-check/review-aware PR merge with verified resulting SHA; branch cleanup under separate approval. G4 recovery remains separate.

````


## docs/project/BUILD_ROADMAP.md

````text
# Jinkymark Studio Build Roadmap

Updated: 2026-12-18 UTC

## How decisions work

Each work item has three choices: `[x] Yes` / `[ ] No` / `[ ] Maybe later`.

- No choice selected means **Undecided**. It authorizes no implementation, transfer, download, dependency install, or setting change.
- **Yes** means the item is approved for implementation in sequence. Normally each phase must be completed and verified before the next starts. For this build, the user explicitly asked to defer the full test pass until implementation is finished, so continue approved implementation work while leaving phases In Progress until final validation; record exact transfers/dependencies before any move or install.
- **No** excludes the item from the build.
- **Maybe later** records it as deferred.
- Items can be edited here. Keep the three choice boxes mutually exclusive.

You approved all seven planned phases on 2026-12-13. Phases 0–3 (including **Phase 2 — RTSS Shared Memory FPS/frame-time telemetry**, confirmed working by the user on 2026-12-14 in `v1.6.69`) are complete. Phase 4–6 implementation is complete and compiled; Phases 4–6 remain In Progress awaiting the user's final runtime test pass. Active maintenance continues under **Phase 7 — Project decision and transfer workflow** (`v1.6.70`–`v1.6.74` multi-GGUF support, Qwen3/Gemma4 thought parsing, isolated slash-command scraper, and launcher dependency hardening). On 2026-12-14, the user deferred **Phase 8** (`Maybe later`) and approved **Phases 9–15** plus **Suggestions S1–S6 (Phase 16)** after reviewing each item, with **Phase 9** starting implementation first. On 2026-12-16 (`v1.6.102`), the application branding became **Jinkymark Studio**, and in `v1.6.104` the render studio was renamed **Jinkymark Render Studio** alongside RTX 3070 Ti optimal support for all 8 installed local GGUFs. On 2026-12-16 (`v1.6.105`), the user approved **Phase 18 (Image Studio)** as a standalone top-level tab (implementation complete; Windows ComfyUI/llama.cpp runtime test pending), while **Phases 19–24** adapted from Gina_AI remain staged for 1-by-1 user exploration. `C:\Gina_AI` files remain untouched in place and are referenced read-only until explicit transfer approval is recorded.

## Goals and fixed requirements

- Use LibreHardwareMonitor (LHM) as the primary hardware sensor source; **Jinkymark Studio permanently excludes all AIDA64 ports, bridges, and features** because its native Sensor Panel app already serves that role.
- Do not fabricate sensor readings. Missing, unsupported, stale, or disconnected readings must be shown as unavailable/offline. No simulator fallback in the live display or sensor list.
- Do not simulate or present placeholder values as real anywhere in the sensor panel or future Jinky activity and metrics. Display unavailable until a real source reports the value/event.
- FPS and frame time must come from a real frame capture source, separate from LHM if needed.
- Keep the current designer and expand its chart, gauge, dial, and display options.
- Build a local coding assistant around the existing Qwen2.5-Coder model, able to inspect and edit files, and distinguish questions from requests to build.
- Show observable AI activity and truthful model/resource/token information. Never label an estimate as a measured value or imply that private model reasoning is visible when it is not.
- **Hardware-First Optimal Default Profiles (`v1.6.103`):** Every current and future model suite (including Phases 18–24) must ship out-of-the-box defaults tuned specifically for this PC (**RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X + 32 GB RAM**) prioritizing **prompt recognition/accuracy**, **output quality**, and **sampling speed** (e.g., verbatim prompts with no hidden style suffixes unless chosen, model-aware sampler/scheduler/CFG/step auto-tuning across SDXL, Lightning, FLUX Q4/FP8, LTX-Video, and Wan 2.1/2.2, plus Flash Attention + model-aware GPU offload & sampling for Qwen2.5-Coder, Qwen3, and Gemma 4).
- Deliver the work in small phases. Track decisions, changes, dependencies, transfers, and validation in project records.

## Hardware and local AI baseline found

- Project notes identify the PC as Ryzen 5 5600X and GeForce RTX 3070 Ti with 8 GB VRAM.
- Gina_AI has the requested `C:\Gina_AI\models\llm\qwen2.5-coder-7b-instruct-q5_k_m.gguf` model (5,444,831,232 bytes, present locally) and `C:\Gina_AI\tools\llama.cpp\llama-server.exe`.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` records 28 GPU layers, a 4096-token context, six CPU threads, and 9.2–10.7 tokens/second on the RTX 3070 Ti. Treat that as a Gina-reported result, not a benchmark I reproduced in PanelForge.
- Although Qwen2.5-Coder advertises up to 128K context, PanelForge should start with a modest configurable context (initial test target 4096) because model weights, KV cache, Windows graphics use, and other GPU workloads share the 8 GB VRAM. Measure before raising context or GPU layers. Leave VRAM headroom for the desktop and Jinkymark Render Studio.
- The GGUF and llama.cpp runtime are in Gina_AI already. Because disk space is limited, the first design should reference the existing model/runtime paths without duplicating them. Any future move or copy remains undecided and must be logged in `CROSS_PROJECT_TRANSFER_LEDGER.md`.

## Proposed phases

### Phase 0 — Real-data foundation

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Implemented a real-data-only mode. Live sensors, widgets, and the display accept only finite values from an active bridge. Startup, missing mappings, stale feeds, and disconnected sources show unavailable/offline states. Manual value injection and workload simulation controls were removed.

**Why:** The old telemetry engine generated workload values (including FPS), and both app and display used those values when bridge data was missing.

**Completion evidence:** `npm run lint` and `npm run build` pass. Code inspection confirms no simulator/manual feed remains in the live sensor path. A focused runtime smoke attempt was blocked before loading project code because Node failed `uv_os_get_passwd` with ENOMEM in this environment; real-hardware bridge validation is included in Phase 1.

### Phase 1 — LibreHardwareMonitor bridge and sensor catalog

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Make LHM the default bridge and discover sensors dynamically from the local LHM feed. Add stable PanelForge bindings, readable names, hardware grouping, filtering, unit selection/conversion, per-source timestamps, and per-sensor missing/stale states. Keep manual overrides out of the real live display.

**Why:** PanelForge already contains a `LibreHardwareMonitor` folder and describes LHM HTTP/JSON and WebSocket feeds, but its fixed sensor definitions and mapping do not cover all values cleanly. Dynamic discovery should surface whatever the installed LHM build and hardware actually report rather than promise every theoretical sensor exists on this PC.

**Files to move from Gina_AI:** None. PanelForge already has its own `LibreHardwareMonitor` runtime folder. Phase 1 will use that existing installation and PanelForge source files only. No dependency install is currently planned. If this changes, the exact source/destination paths and package will be recorded before transfer/install.

**Completion evidence:** The local relay returned HTTP 200 with a live LHM JSON payload. Live-payload validation confirmed CPU SVI2 voltage, GPU core voltage, GPU package power, GPU memory-junction temperature, motherboard fan tachometers, Ethernet 2 upload/download speeds and cumulative totals, and the +3.3 V rail map to real readings. Network values use the stable raw B/s field and convert to Mbps. The separate display visibly updates the pump and radiator widgets from real fan tachometer readings. The live feed does not expose coolant temperature, +12 V, +5 V, or FPS; numbered fan inputs have no semantic names in this motherboard feed. `npm run lint` and `npm run build` pass. FPS is handled in Phase 2.

**Source preference:** Use the existing local LHM copy and its local HTTP/JSON endpoint through PanelForge's same-PC server relay. If a stable, maintainable feed cannot be used, assess a small dedicated Windows bridge against the installed `LibreHardwareMonitorLib` before deciding to add or download anything. Do not copy Gina's AIDA64 telemetry bridge as the sensor source. No files were moved from Gina_AI; no dependencies were installed or downloaded.

### Phase 2 — Real FPS and frame-time provider

**Decision: Yes · Status: Complete (2026-12-14, `v1.6.69` — RTSS verified by user)**

**What:** Provide real application FPS (`gpu.fps`) and frame-time (`gpu.frametime`) metrics using **RivaTuner Statistics Server (`RTSSSharedMemoryV2`)** as the default live source on Windows (auto-following active hooked 3D processes or a selected hooked PID without ETW permissions, with a 3.5-second freshness check so paused/stopped apps stay `Unavailable`), while retaining the official **PresentMon 2.6.1 x64** portable console (with v2 `FrameTime` CSV support restored) as a selectable fallback source.

**Why:** LHM does not supply a game's real FPS. PresentMon 2.6.1 captures in `v1.6.25`–`v1.6.32` previously produced zero frame samples because `server.ts` looked only for PresentMon v1 column names (`MsBetweenDisplayChange`/`MsBetweenPresents`) instead of PresentMon 2.6.1's `FrameTime` column. Per user request on 2026-12-13 to resume Phase 2 and switch to RTSS, PanelForge now reads RTSS shared memory by default and also fixes PresentMon 2.6.1 `FrameTime` parsing.

**Completion evidence:** User verified `v1.6.69` locally on Windows (`C:\PanelForge`) and confirmed `"ok rtss is working."` on 2026-12-14. A real 3D game running alongside RTSS yields non-simulated FPS and frame-time values in PC Bridge, Sensors, Designer, and Display Window; when RTSS is closed or no 3D app is submitting fresh frames, PanelForge shows `Unavailable`.

**Dependency decision:** Zero new npm packages or bundled binaries added for RTSS support (reads user-installed Windows `RTSSSharedMemoryV2` via built-in Windows `.NET` `MemoryMappedFile`). Existing approved PresentMon 2.6.1 x64 binary remains at `tools/PresentMon/PresentMon-2.6.1-x64.exe` for fallback mode.

### Phase 8 — Dedicated provider for sensors absent from LHM

**Decision: Maybe later (`[ ] Yes` / `[ ] No` / `[x] Maybe later`) · Status: Deferred (2026-12-14)**

**What:** Research whether the user should build a separate, small local sensor provider/adapter for readings the installed LHM source does not report (currently coolant temperature, PSU +12 V/+5 V rails, and any other explicitly requested missing hardware readings). Compare project size and difficulty, confirm all required tools/dependencies are free, and provide step-by-step build instructions if the user chooses to proceed. First identify exact device/firmware interfaces and access constraints; use only readings actually exposed by hardware or its supported software API.

**Why:** The existing LHM feed does not expose every requested item on this PC. A separate provider may access a supported AIO or PSU interface, but it cannot create a physical sensor where none exists.

**Decision options:** `[ ] Yes` / `[ ] No` / `[x] Maybe later`. Deferred on 2026-12-14 by user request (`"phase 8 will be another date"`).

**Files/dependencies/transfers:** None selected. Keep current sensor integrations modular so a future provider can supplement or replace LHM without breaking widget bindings. Prefer linking to installed supported software; only add a local helper or dependency after confirming the free toolchain and exact device API, source, destination, and requirements, then getting phase approval. If the user builds an app, provide step-by-step instructions and help with all coding elements.

### Phase 3 — Designer and visualisation expansion

**Decision: Yes · Status: Complete (2026-12-13)**

**What:** Retain the existing template/widget designer and add more configurable visual options: vertical/horizontal graphs, line/area/bar history, orientation, range, duration, smoothing, labels, grid/ticks, warning bands, unit formatting, transparent surfaces, and multi-sensor comparisons where meaningful. Give the 100-state gauge factory a broad, categorized style catalog and an explicit transparent/opaque background choice that preserves alpha through preview and export. Use the inspected Gina_AI gauge work as a design reference only; implement native PanelForge styles and keep those source files unchanged. Ensure every displayed metric selects a real sensor binding and supports its relevant options.

**Why:** The current designer supports useful widget types, templates, and customization but needs more ways to view a dense set of live readings. Gina_AI's AIDA64 suite suggests feature areas (live bindings, gauge factory, 100-state export, telemetry pods, and canvas assembly) to evaluate; use those as inspiration and design a native PanelForge implementation rather than transplanting its AIDA64-specific UI.

**Completion evidence:** Graphs support horizontal and vertical layouts, line/area/bar styles, timestamp-based selectable history windows, visual smoothing, selectable sensor binding, optional threshold bands, axis labels, configurable grid divisions, and up to two additional real sensor traces normalized to each sensor's own range. Existing display unit conversion controls remain available to graph widgets. Templates save and reload complete `PanelTemplate` objects through IndexedDB, preserving graph settings and bindings. The native gauge matrix contains 100 variations across five geometries, five indicator styles, two scales, and two themes; it supports style-default, opaque, and transparent backgrounds. Transparent preview uses a checkerboard, and generated SVG gauge frames retain alpha when saved in a pack. `npm run lint` and `npm run build` pass.

**Completed work (2026-12-13):** Added multi-sensor graph comparisons and a three-mode gauge background choice (`Use style default`, `Opaque canvas`, or `Transparent`). All gauge frames remain native PanelForge SVG/data-URI assets; no Gina_AI files or dependencies were transferred.

### Phase 4 — Local Qwen inference service

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Connect PanelForge to a local llama.cpp server using the existing Qwen2.5-Coder GGUF path; stream model output and collect usage/timing/resource metadata. Keep the service bound to localhost by default. Add model/context/offload controls only after a baseline memory and speed measurement.

**Why:** The model/runtime already exist under Gina_AI, avoiding a duplicate multi-gigabyte download. The reported 28-layer, 4K configuration is a useful starting point; full GPU offload or very long context is not assumed to fit alongside other desktop GPU work.

**Completion evidence:** PanelForge can check the local server/model status, send a prompt, stream the response, report actual runtime metrics available from the server, and recover clearly from server/model errors.

**Work started (2026-12-13):** Confirmed the existing Qwen GGUF (5,444,831,232 bytes) and llama.cpp server (version `0.1.1-dev`, build `10472`) in `C:\Gina_AI`. Added a localhost-only process controller/API and a minimal Jinky service workspace; the model is started only after an explicit user action. The workspace reports real process-to-ready elapsed time when a managed model reaches readiness. No files were copied from Gina_AI and no dependency was installed.

### Phase 5 — Prompt workspace and live activity panel

**Decision: Yes · Status: In Progress (2026-12-13)**

**What:** Build a dedicated prompt/chat page with streaming output, prompt history, clear/stop controls, scroll-follow that pauses when the user scrolls up, and a live activity/log panel. Show actual events such as request queued, intent selected, project scan, file read, model generation, tool call, command run, file diff, validation, and completion/failure. Show tokens in/out, tokens/second, time to first token, total latency, context capacity/usage if the runtime reports it, active model, GPU layers/context configuration, and last error.

**Why:** Gina_AI's legacy standalone streaming-chat HTML demonstrates a useful fixed-height streaming layout, scroll interruption detection, and a compact telemetry strip. Its current demo produces scripted text and hard-coded/simulated token-speed values; reuse interaction ideas only. In PanelForge, all fields must be connected to measured backend events and the assistant is named Jinky. Local inference has no per-token API bill; show `$0 API charge` for local inference, and separate any optional estimated electricity cost or cloud-provider cost from measured token counts.

**Reasoning transparency:** Show the model's visible streamed output and concise task/status summaries. Do not promise to reveal hidden chain-of-thought. For “researching,” show the actual search/source events; for “editing,” show the planned file, diff, and result.

**Completion evidence:** Each activity entry is timestamped and tied to a real request/tool event; validation output and status come from actual allowlisted project commands. No decorative fake tokens, fake costs, or fake background tasks.

**Work started (2026-12-13):** Replaced the single-prompt check with a persistent local conversation, in-card Clear conversation, per-message Remove, `Include chat history` fresh-turn toggle, recent prompt recall, Copy controls, stop controls, scroll-follow that pauses when the reader scrolls up, and a session activity panel driven by actual service/request events. Added a closable/adjustable **Live App Preview** split pane (`JinkyCodePreviewPanel`, side-docked or bottom-docked, drag-resizable width and height, Expand/Restore modal, Preview/Source tabs, Save `.html`) that auto-opens when Jinky outputs a standalone HTML/CSS/JS/SVG app, plus Tavily search/source activity events and clickable verified source links when `TAVILY_API_KEY` is configured. Activity also tracks patch draft, Git preflight, user approval, file update, and validation command events. Usage tokens and tokens/second are shown only when the runtime reports token usage; browser-measured request timing remains separate. Context usage is explicitly unavailable because the current stream does not report it. Final runtime testing on Windows is pending.

### Phase 6 — Task understanding and coding agents

**Decision: Yes · Status: In Progress — implementation complete; final runtime test pass pending (2026-12-13)**

**What:** Add explicit request routing for Q&A, explanation, research, plan-only, and build/edit tasks. Ask a short clarification when intent or target workspace is ambiguous. For build work, use controlled role profiles: request analyst/planner, repository explorer, frontend specialist, backend/sensor specialist, implementer, and verifier/reviewer. Start with one model and deterministic role prompts/tool permissions; do not assume that several agent names create more model capability.

**Why:** Qwen2.5-Coder 7B can generate and edit code, but reliable long multi-step autonomous work is more demanding than code completion. A deterministic host loop, scoped tools, checkpoints, and explicit validation make the system more dependable than asking the model to decide every action freely. Gina_AI has relevant examples in `AutonomousAgentEngine.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentWorkspaceManager.ts`, `AgentContextManager.ts`, `AgentRunManager.ts`, `GinaAgentPanel.tsx`, and `AgentExecutionTrace.tsx`; review dependencies and compatibility before selecting files to transfer.

**Completion evidence:** Questions receive answers without file changes; build requests first identify a target and plan, then show scoped edits/diffs and validation. Destructive actions, installs, moves, and out-of-workspace writes require explicit user approval.

**Implementation completed (2026-12-13):** Added explicit/automatic `question`, `explanation`, `research`, `plan`, and `build` routing with deterministic single-model role prompts (`analyst`, `planner`, `repository-explorer`, `frontend-specialist`, `backend-sensor-specialist`, `implementer`, `verifier-reviewer`). Embedded strict coding/review rules (`JINKY_CODING_REVIEW_RULES`) and symmetric execution-trace/verdict verification (`JINKY_VERIFIER_REVIEW_FORMAT`), confirmed by user runtime tests for `PF-007` (`fetchWithRetry` zero-false-positive review and `getAverage` bug verdict/fix). Added optional server-side **Tavily** web search (`TAVILY_API_KEY` in `.env`) for `research` / Web Search requests with safe `http:`/`https:` source citation links (or a clear `.env` setup notice when unconfigured). Added standalone single-file HTML/SVG preview generation and auto-opening side/bottom **Live App Preview** pane (`v1.6.59`–`v1.6.60`). Added localhost-only project browser with credential/binary/symlink exclusions (`PF-006`), up to 5 files (12,000-char limit), SHA-256 checks, plan-before-patch guardrails, unified diff review (`git apply --check`), confirmation-gated patch apply, and allowlisted `npm run lint` / `npm run build` validator. `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) pass; final Windows end-to-end acceptance tests (workspace patch round-trip, Live App Preview side split/resize, and live Tavily search) remain pending.

### Phase 7 — Project decision and transfer workflow

**Decision: Yes · Status: In Progress — active phase (2026-12-13)**

**What:** Keep this roadmap editable and track each phase's status, rationale, dependencies/downloads, source paths, destination paths, and validation. A blank choice remains undecided. Record future Gina_AI file/model/runtime transfers in `CROSS_PROJECT_TRANSFER_LEDGER.md` before doing them, and update it after the operation.

**Why:** Work is large and must not consume disk or install dependencies before the relevant decision is made.

**Current Phase 7 work (2026-12-13):** Existing `CROSS_PROJECT_TRANSFER_LEDGER.md` and `DEPENDENCIES_AND_DOWNLOADS.md` confirm zero `C:\Gina_AI` files were transferred or modified and no new dependencies were installed across Phases 4–6 (`v1.6.35`–`v1.6.61`). `PHASE_DELIVERY_LOG.md` maps changelog entries to phase file lists and tracks the uncommitted GitHub upload batch. Next steps in Phase 7 are verifying the Windows local `git status --short --branch`, confirming `PF-008` launcher behavior (`Start-PanelForge.bat`), running the deferred Phase 4–6 user test pass, and preparing the manual GitHub upload.

### Phase 9 — Fix real context usage & KV cache reporting

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.76`, 2026-12-14)**

**What:** Replace `"Not reported by runtime"` / `"Not reported by the current stream API"` in Jinky's metrics strip and Runtime Details card with real context-window occupancy derived from `llama-server.exe` (`/slots`, `/props` on Refresh and after each reply finishes) paired with measured `usage.prompt_tokens + usage.completion_tokens` against the active `n_ctx` ceiling (e.g., `1,420 / 4,096 (35%)`) plus a yellow/red high-usage warning badge above 80% / 92%. Keep `"Unavailable"` whenever the server is stopped or does not report usage.

**Implementation completed (`v1.6.76`):** Added `probeJinkyContextTelemetry()` (`/slots` + `/props` probing) and passive SSE `usage`/`timings` capture (`jinkyLastUsage`) in `server.ts`, plus real `used / n_ctx (%)` formatting, `>80%` amber / `>92%` red pressure badges, and automatic post-turn status refresh in `src/components/jinky/JinkyServiceWorkspace.tsx`. Windows `llama-server.exe` runtime verification remains pending.

**Why:** Right now `POST /api/jinky/chat` only enables `stream_options: { include_usage: true }`, which provides end-of-turn token counts without tracking how full the active `llama.cpp` context slot (`n_ctx`) is. Users on 4,096-token local models need truthful visibility before context silently truncates.

---

### Phase 10 — AI token/context savings & agent improvements

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows verification pending (`v1.6.77`, 2026-12-14)**

**What:** Maximize inference speed and cut token/context waste on local 4K–8K GGUFs while keeping the UI completely uncluttered (all secondary controls compact/collapsible):
- **Targeted line-range & plain-text file attachments:** Replace JSON-escaped full-file dumps (`JSON.stringify(workspaceContext)`) with clean plain-text code blocks and optional line-range slices inside the existing file panel, cutting attachment token overhead substantially before requesting full files for unified diff patching.
- **Smart history trimming & budget guard:** Cap `Include chat history` cleanly (default `Last 6` turns, selectable `4 / 6 / 12 / All`), auto-strip bulky `<think>` and raw `<untrusted_web_context>` dumps from older turns, and warn before sending when history + files approach `n_ctx`.
- **Slimmer prompts, reply-length control & diff retry:** Trim redundant coding/review boilerplate on non-coding questions while preserving `PF-007` review safety, add compact reply-length control (`Auto / Concise / Detailed`), improve model-aware routing + auto `Think: Off` hints, and allow a clean unified-diff retry when `git apply --check` rejects a formatting glitch.

**Implementation completed (`v1.6.77`):** Updated `server.ts` and `src/components/jinky/JinkyServiceWorkspace.tsx` (`JINKY_PROMPT_POLICY_VERSION` `v1.6.77`) with optional `startLine`/`endLine` slicing on `POST /api/jinky/workspace/read` and `attachedFiles`, plain-text `=== File: ... ===` and compact Tavily context formatting, task-scoped system prompt trimming preserving `PF-007` review rules, inline history window cap (`Last 4/6/12/All`), `<think>`/`<untrusted_web_context>` stripping on older turns, `Reply` length control (`Auto/Concise/Detailed`), non-coder patch hint, large-payload warning bar, and 1-click **"Ask Jinky to fix diff formatting"** recovery.

**Why:** Local 7B–9B models running in 8 GB VRAM with 4,096-token context fill up fast when full JSON file payloads, multi-turn history, and verbose system/thinking blocks stack together.

---

### Phase 11 — Live action feed & per-turn action history

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.80`, 2026-12-14)**

**What:** Upgrade Jinky's execution log into a **single unified, non-duplicated** Live Action Feed + compact Action History view (no duplicate side/inline log mirrors), auto-scrolling to the latest event while running (pausing if scrolled up) and remaining always accessible without clogging the workspace:
- **Live Action Feed:** Show measured turn timers (`Worked for X.Xs`, and `Thought for X.Xs` only when real `<think>` / `reasoning_content` streamed), live collapse/uncollapse at any moment, auto-collapse into the summary line upon completion, expandable grouped items (`Read N files`, `Searched web`, `Ran /command`, `Validated build`), and a live step checklist for multi-step build/patch flows.
- **Action History Summary Card:** Compact collapsible `Action history` card (`Edited N files >`, `Built >`, `Checked diff >`) expanding on click to show exact changed files and validation outcomes.

**Implementation completed (`v1.6.80`):** Replaced Jinky's reverse-ordered Activity list in `src/components/jinky/JinkyServiceWorkspace.tsx` with a single chronological, auto-scrolling **Live Action Feed** featuring live Collapse/Expand + optional `Auto-collapse`, expandable grouped entries (`Read N files`, `Searched web`, `Ran /command`, `Checked diff`, `Edited N files`, `Validated npm run lint/build`), a live Build step checklist, measured `Worked for X.Xs` and conditional `Thought for X.Xs` timers, and per-turn collapsible `Action history` cards inside Conversation turns with zero duplicate logs. Windows live `llama-server.exe` verification remains pending.

**Why:** Eliminates duplicated logs while keeping live step-by-step progress and compact post-turn action history crisp and scannable.

---

### Phase 12 — Unified debug log bar & support export

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.81`, 2026-12-14)**

**What:** Add a **fixed bottom-docked Debug Log bar/drawer** that stays pinned to the bottom of the viewport across page scrolls (collapsed to a slim 1-line bar when closed, expanding upward when opened) backed by a clearable, redacted backend ring buffer (~150–200 entries + capped `logs/panelforge-debug.log` on disk) covering `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `Slash Scraper`, `Workspace Patch`, and browser errors:
- Includes subsystem & severity (`Info`/`Warn`/`Error`) filters, search, auto-scroll, **Clear**, **Copy Errors Only**, and full **Export Support Bundle**.

**Implementation completed (`v1.6.81`):** Added redacted 200-entry backend ring buffer and capped `logs/panelforge-debug.log` disk persistence in `server.ts`, instrumented subsystem transition/error events across LHM, RTSS/PresentMon FPS, SD WebUI Forge, Jinky / llama-server, Slash Scraper, Workspace Patch, and Server, added local-only `/api/debug/logs`, `/api/debug/client-error`, `/api/debug/clear`, and `/api/debug/support-bundle` routes, created `src/utils/debugLog.ts` and fixed bottom-docked `src/components/debug/DebugLogBar.tsx` with browser `error`/`unhandledrejection` capture in `src/App.tsx`. Also defaulted transparent backgrounds ON across Designer widgets (`newWidgetsTransparent = true`), new templates, Gauge Matrix presets/customiser (`backgroundMode: 'transparent'`), and Vector Bezel center fill (`transparentInner: true`). Windows runtime verification remains pending.

**Why:** Keeps diagnostics one click away without shifting during page scroll or dumping 500 noisy info lines when only error logs are needed.

---

### Phase 13 — `PROJECT_FEATURE_CATALOG.md`, offline help drawer & mouseover tooltips

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.82`, 2026-12-14)**

**What:**
- **`PROJECT_FEATURE_CATALOG.md`:** Create a comprehensive master project reference file containing structured tables of **every** PanelForge workspace, widget/bezel element, sensor category, Jinky task mode & specialist role/agent, slash command, API route, and launcher tool—with detailed **What it is**, **What it does**, **How to use it**, and **Examples**.
- **Closable In-App Help Drawer (`? Help` in Top Nav):** Searchable offline guide (0 AI tokens, 0 permanent screen space) synced with the feature catalog and troubleshooting guides.
- **Mouseover Info Tooltips:** Accessible `?` hover + keyboard-focus tooltips (~200 ms hover delay) placed on non-obvious controls across Jinky, PC Bridge, Sensors, Designer, Gauges, and Render Studio.

**Implementation completed (`v1.6.82`):** Created `/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `src/components/help/HelpDrawer.tsx`, and viewport-clamped `src/components/help/InfoTooltip.tsx`; wired `? Help` trigger + slide-over drawer into `src/App.tsx`; and placed accessible `?` hover/focus tooltips across Jinky, PC Bridge, Sensors, Designer, Gauge Studio, and Jinkymark Render Studio. Zero AI tokens required; Windows runtime verification pending.

**Why:** Makes every feature, command, and agent self-explanatory both inside the app and in repository documentation.

---

### Phase 14 — Bezels, frames & trim update + custom image upload/swap

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.83`, 2026-12-14)**

**What:** Expand Designer structural trim (`panel_box` / `WidgetRenderer.tsx`), Vector Studio shapes, and custom design asset workflows while keeping all `Add Widgets` sections (`Sensor & Gauge Elements`, `Named Sensor Quick Adds`, `Bezels, Frames & Trim`, `Uploaded Assets`) cleanly collapsible:
- **5 new native Designer frame/trim pieces:** HUD Corner Brackets, Octagonal/Hex Bezel, Riveted Chassis Plate, Angled Header Trim Bar, and Double-Rim LED Frame (defaulting to transparent center when `Transparent backgrounds` is ticked).
- **Context-only trim inspector controls:** Collapsible chamfer/bevel, rim thickness, corner fastener (`None / Bolts / Rivets`), accent line, and transparent interior controls shown only when a frame/bezel is selected.
- **Vector Studio shape expansion:** Rectangular Chamfer, Rounded HUD, and Octagonal bezel templates alongside circular dials.
- **Custom Bezel/Frame/Panel/Image upload + 1-click preset image swap:** Upload custom Bezels, Frames, Trim strips, Panels, or Decals directly into Designer (with optional alpha background removal) and **easily replace the default image** on any existing preset image widget, plate, or background without losing X/Y/W/H or zIndex.

**Implementation completed (`v1.6.83`):** Extended `PanelBoxStyle` and `PanelWidget` in `src/types/panel.ts`, added 5 procedural frames (`corner_brackets`, `hex_bezel`, `riveted_plate`, `angled_header`, `double_rim_led`) + fastener/chamfer/accent controls in `WidgetRenderer.tsx`, made all Designer `Add Widgets` categories collapsible with `Uploaded Assets` gallery, context-only `Trim & Fasteners` inspector, and 1-click image/plate replacement preserving layout coordinates in `DesignerWorkspace.tsx`, and added `rect-chamfer`, `rounded-hud`, and `octagonal` SVG/DXF silhouettes in `vectorBezelEngine.ts` + `VectorTextureStudioWorkspace.tsx`. Windows runtime verification remains pending.

**Why:** Keeps the Designer sidebar clutter-free with collapsible categories while letting users mix native procedural frames with custom uploaded artwork.

---

### Phase 15 — Designer updates, `VRAM Used/Free` & LHM preset sensor linkage audit

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.84`, 2026-12-15)**

**What:**
- **`VRAM Used` & `VRAM Free` Quick Adds + Full LHM Sensor Linkage Audit:** Add built-in `gpu.vram_used` and `gpu.vram_free` sensors (defaulting to **GB** with a per-widget `GB` / `MB` switcher) mapped to LHM's `GPU Memory Used` / `GPU Memory Free`, add both to **Named Sensor Quick Adds (`RIGHT · GPU`)**, and audit every quick-add preset and template sensor binding against LHM default/fallback labels so live sensors link automatically.
- **More screen resolution presets & starter templates:** Add `3840×1100`, `3440×1440`, `1920×720`, `1280×400`, `480×1920`, and `1440×2560` presets plus ready-to-edit **8.8" Case Bar (`1920×480`)** and **Vertical Tower (`480×1920`)** starter templates.
- **Collapsible Telemetry Pods, Style Themes & Alignment Helpers:** 1-click pre-aligned multi-widget clusters (`CPU`, `GPU+VRAM`, `RTSS FPS`, `Dual Net`, `4-Drive Rack`), visual theme presets (*Crimson Carbon*, *Cyan Reactor*, *Amber Telemetry*, *Stealth Mono*), and compact Align / Distribute / Snap helpers.

**Implementation completed (`v1.6.84`):** Added built-in `gpu.vram_used` / `gpu.vram_free` GB sensors with LHM default mappings, `MB <-> GB` widget switcher (`vramUnit`), and audited fallback labels (`cpu.clock`, `cpu.package_temp`, `gpu.clock`, `gpu.mem_clock`, `gpu.temp`, `gpu.hotspot`, `gpu.power`, `gpu.vram_used`, `gpu.vram_free`, `net.download`, `net.upload`, `psu.12v`, `psu.5v`) across `telemetryEngine.ts`, `storage.ts`, `crimsonCarbonSensorTemplates.ts`, and `DesignerWorkspace.tsx`. Added 6 display resolution presets + transparent-default Case Bar (`1920×480`) and Vertical Tower (`480×1920`) templates in `defaultTemplates.ts`, plus collapsible Telemetry Pods, Visual Themes, and multi-select Align/Distribute helpers in `DesignerWorkspace.tsx`. Windows LHM runtime verification remains pending.

**Why:** Ensures VRAM and all quick-add presets bind accurately to LHM out of the box and speeds up building panels for secondary PC monitors.

---

### Phase 16 — Approved roadmap extensions (`S1`–`S6`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.85`, 2026-12-15)**

Each extension below was explicitly approved on 2026-12-14 and remains kept compact/collapsible or drawer-based:

- **Suggestion S1 — Full Workspace Export/Import Bundle (`.panelforge-workspace.json`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — One-click backup and restore of all user Templates, Custom Gauge Packs, Uploaded Fonts/Images, Alert Rules, and Bridge Mappings stored in browser `IndexedDB`/`localStorage`.
- **Suggestion S2 — Live Threshold Alert Rules:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Configurable per-sensor warning/critical thresholds (e.g., CPU > 85 °C, VRAM > 90%, Drive Free < 10%) that visually highlight affected widgets on the Designer and Display Window.
- **Suggestion S3 — Jinky Launch Profile & Gemma 4 Vision (`--mmproj`) Switcher:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Collapsible presets for `llama-server.exe` flags (`--ctx-size`, `--n-gpu-layers`, flash-attention, and optional companion `mmproj*.gguf` projector path for Gemma 4 E4B multimodal understanding) without manual `.env` edits.
- **Suggestion S4 — Multi-Page / Auto-Cycle Display Mode:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Optional Display Window page cycler or hotkey switcher to rotate cleanly between 2+ saved templates (e.g., Gaming FPS view <-> Full System Diagnostics view).
- **Suggestion S5 — Local Telemetry Slash Commands for Jinky (`/lhm`, `/fps`, `/forge`):** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Zero-token/low-token read-only slash commands letting Jinky inspect current live PanelForge LHM sensors, RTSS FPS, or Forge status when troubleshooting or designing layouts.
- **Suggestion S6 — Render Studio-to-Designer Direct Cutout Bridge:** `[x] Yes` / `[ ] No` / `[ ] Maybe later` — Direct action in Jinkymark Render Studio to remove flat backgrounds / apply alpha cutouts and send plates, bezels, or backdrops straight onto the active Designer canvas.

**Implementation completed (`v1.6.85`):** Implemented `buildWorkspaceBundle` / `parseWorkspaceBundle` backup & restore (`storage.ts`, `DesignerWorkspace.tsx`, `App.tsx`); `SensorThresholdRule` rules, `evaluateCustomRuleStatus`, crisp transparent-preserving alert rims in `WidgetRenderer.tsx`, and Sensors threshold manager (`SensorsWorkspace.tsx`); Jinky Launch Profile (`n_ctx`, `-ngl`, `--threads`, `--flash-attn`, `--mmproj`) in `server.ts` & `JinkyServiceWorkspace.tsx`; hover-revealed Display Window Page Cycler HUD + hotkeys in `FullscreenDisplay.tsx`; 0-token offline `/lhm`, `/fps`, `/forge` slash probes + optional `--ask` AI framing in `scraper.ts` & `server.ts`; Render Studio `Cutout & Add Layer` + `contain` widget fit in `PanelForgeRenderStudio.tsx` & `App.tsx`; and synced catalog docs (`PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`). Windows runtime verification remains pending.

---

### Phase 17 — Local offline voice chat script (`Jinky / llama-server.exe + faster-whisper + kokoro-onnx`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Implementation complete; Windows runtime verification pending (`v1.6.79`, 2026-12-14)**

**What:** Provide a complete, self-contained single-file Python script (`tools/jinky_voice_chat.py`) for local voice-enabled chat wired directly to PanelForge's existing Jinky backend (`C:\Gina_AI\tools\llama.cpp\llama-server.exe` on `http://127.0.0.1:8080/v1/chat/completions`, supporting your local `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M.gguf`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M.gguf`, and `qwen2.5-coder-7b-instruct-q5_k_m.gguf` models) on an 8 GB VRAM / 32 GB RAM PC:
- **`USE_MIC = False` top toggle:** Uses standard terminal `input()` when `False`, or `sounddevice` microphone capture with RMS silence detection + CPU `faster-whisper` (`base`, `int8`, 0 VRAM) when `True`.
- **Direct Jinky / `llama-server.exe` integration:** Connects to a running Jinky server on `127.0.0.1:8080` (configurable via `JINKY_HOST`/`JINKY_PORT`) or optionally auto-launches `llama-server.exe` (`AUTO_START_LLAMA_SERVER = False`, `--ctx-size 4096`, `--n-gpu-layers 28`, `--threads 6`). Disables Qwen3 thinking and filters any inline `<think>...</think>` or Gemma 4 `<|channel>thought...<channel|>` blocks.
- **Sentence-by-sentence streaming + parallel CPU TTS:** Streams OpenAI-compatible SSE tokens from `llama-server.exe` with a spoken-style system prompt, splits completed sentences on `.`, `!`, `?`, or newline into a `queue.Queue`, strips markdown (`*`, `#`, `` ` ``) and emojis, and plays each sentence sequentially on a dedicated `kokoro-onnx` CPU worker thread via `sounddevice`.
- **100% offline setup documentation:** Includes exact `pip install` commands and official `kokoro-onnx` v1.0 model/voice download URLs (`kokoro-v1.0.onnx` and `voices-v1.0.bin`).

**Implementation completed (`v1.6.79`):** Replaced `tools/ollama_voice_chat.py` with `tools/jinky_voice_chat.py` targeting `llama-server.exe` and documented declared optional Python packages and Kokoro ONNX release assets in `DEPENDENCIES_AND_DOWNLOADS.md`.

---

### Proposed Gina_AI-Inspired Expansion Stages (Phases 18–24 · Undecided — Explore 1 by 1)

*All stages below remain **Undecided** (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) and are staged for stage-by-stage discussion with the user. Zero code edits, package installs, model downloads, or `C:\Gina_AI` file transfers happen until each phase is individually reviewed and approved. Consistent with project rules, **AIDA64 ports and features are permanently excluded**.*

### Phase 18 — Image Creation Studio (`ImageStudioWorkspace` + `ImageInputDeck` + `ImageSettingsTabs` + `ImageInpaintCanvas` + `109 Visual Styles`)

**Decision: Yes ([x] Yes / [ ] No / [ ] Maybe later) · Status: Implementation complete; Windows ComfyUI/llama.cpp runtime test pending (`v1.6.105`)**

- **Top-Level Navigation Workspace (`Image Studio`):** Built as its own **top-level workspace tab** in Jinkymark Studio (separate from `Jinkymark Render Studio`, which remains available inside `Sensor Panel -> Vector & Textures`).
- **4-Tab Settings Panel (`Setting` / `Style` / `Model` / `Advanced`):**
  - **Performance Presets:** `Quality` (25 steps), `Speed` (12), `Extreme Speed` (8), `Lightning` (4), `Hyper-SD` (6).
  - **14 Aspect Ratios & Sizing:** Presets including `1024×600` (LCD widescreen), `Image Number` batch count, Random/Fixed Seed, Negative Prompt, and custom Width/Height toggle.
  - **Full Local Model Coverage (All 8 Installed GGUFs + Diffusion Checkpoints):** Supports all locally installed ComfyUI diffusion checkpoints/quantizations (`FLUX.1 Dev Q4_K_M`, `Juggernaut-XL v9` SDXL, `RealVisXL Lightning`, etc.) AND all 8 installed GGUF models for prompt engineering / vision describe (`Qwen2.5-VL-7B-Instruct-Q4_K_M`, `Qwen3.5-9B-Q4_K_M`, `Qwen3.5-9B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `Gemma-4-E4B-Uncensored-HauhauCS-Aggressive-Q4_K_M`, `gemma-3-12b-it-Q4_K_M`, `Huihui-Qwen3-8B-abliterated-v2.i1-Q4_K_M`, `Huihui-OmniCoder-9B-abliterated.Q4_K_M`, and `qwen2.5-coder-7b-instruct-q5_k_m`), with automatic RTX 3070 Ti 8 GB offload & companion `--mmproj` matching.
  - **109 Visual Styles Library (`ginaImageStyles.ts`):** Searchable & filterable across 11 categories (`traditional`, `core`, `photo`, `digital`, `classic`, `alternative`, `medium`, `material`, `photography`, `lighting`, `color`) plus Image Intent Profiles (`Photoreal`, `Transparent Cutout`, `Watermark Logo`, `Reference Edit img2img`).
  - **Multi-LoRA Stack & Fine Controls:** Per-slot enable toggle + LoRA model + weight, plus CFG, Steps, Sampler, Scheduler, Denoise, and Sharpening.
- **Input Image Tools (`GinaImageInput`) & Inpaint Canvas (`GinaInpaintCanvas`):**
  - **4-Slot Reference System:** Independent mode selector per slot (`ImagePrompt`, `FaceSwap`, `PyraCanny`, `CPDS`).
  - **Vary & Upscale:** `Disabled`, `Vary (Subtle)`, `Vary (Strong)`, `Upscale (1.5x)`, `Upscale (2x)`, `Upscale (Fast 2x)` plus processing order (`Before First Enhancement` / `After Last Enhancement`).
  - **Interactive Mask Canvas:** Brush/Eraser, brush size, mask overlay color (`Magenta` / `Red` / `Cyan`), Undo, Clear, Invert Mask, pixel coverage `%` readout, and Inpaint method (`Default`, `Improve Detail`, `Modify Content`).
  - **Describe Image (`Qwen VL` / Multimodal Vision) & Flat Background Remover:** Upload an image, choose `Photo` or `Anime` mode to auto-draft prompt + tune sampler/quality settings; plus standalone Flat Background Remover (`Target Color` picker, `Tolerance`, `Feather`).
- **Asset Strip & Live Telemetry:** Clickable history gallery with **Stage as Reference** plus collapsible per-run measured **VRAM History Graph**.

### Phase 19 — Video Studio (FINAL IMPLEMENTATION STAGE — ON STANDBY)

**Decision: Deferred by user (2026-12-17) · Status: Standby — final implementation stage only; requirements and hardware architecture discussion required before approval**

**Execution-order override:** Although this feature retains its original Phase 19 identifier for traceability, Video Studio is explicitly moved to the very end of the implementation schedule. Do not begin Video Studio implementation, install video dependencies, download video models, or activate video-generation workflows while other approved phases remain. Revisit it only after the other project phases have been implemented and reviewed, and after a dedicated hardware-capability and architecture discussion with the user.

**Hardware-aware design gate (mandatory before any future approval):** The current project baseline is an RTX 3070 Ti with 8 GB VRAM and Ryzen 5 5600X. The design discussion must establish realistic short-clip limits, long-video segmentation/stitching strategy, resolution/FPS/frame-count ceilings, RAM/VRAM peaks, model-loading/offload policy, CPU fallback trade-offs, interpolation cost, disk/cache growth, and recovery from CUDA OOM. Use measured hardware telemetry and small controlled benchmarks before setting defaults; do not promise long-video generation or label an untested preset as safe. Heavy models must not be loaded concurrently. Prefer bounded segments, resumable stages, configurable limits and explicit preflight estimates. The final implementation must be designed around the user's actual limits rather than assuming the original proposed targets are achievable.

**Deferred feature scope (not approved for implementation yet):**

- **Selectable Video Engine:** Switch between locally owned video model presets (`1s–5s` durations, `896×512`, `848×480`, `512×512` RTX 3070 Ti 8 GB VRAM safe targets).
- **Motion & Camera Controls:** Frames, FPS, Motion Scale, Camera Motion presets (pan, zoom, static tripod, drone sweep, etc.), Steps, CFG, and Random/Fixed Seed.
- **Post-Gen Tools & Safety:** Optional RIFE `1×` / `2×` / `4×` interpolation pass, 1-click ComfyUI Wan diagnostic (`/api/diagnostics/wan21` checking missing custom nodes & model weights), pre-queue VRAM Purge, real ComfyUI log **CUDA OOM Error Overlay** (instant acknowledge + VRAM purge), **Save to Asset Library**, and **Stitch with Audio**.

### Phase 20 — Music Suite (`MusicStudio`)

**Decision: Yes (`[x] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Standalone Phase 20 implementation complete; Windows runtime validation pending**

The user approved Phase 20 on 2026-12-17. Stage 20.3 connected the existing local ACE-Step 1.5 API and implemented singing, AudioCraft/Demucs jobs and local Jinky lyric writing. Stage 20.4 adds ACE-Step `cover`, `complete` and `repaint` task routing for imported source audio, with cover strength and selected repaint range controls. The request uses `src_audio_path` for cover/repaint and `reference_audio_path` for continuation, then polls the documented asynchronous `/query_result` workflow. All task execution remains explicit and loopback-only. Stage 20.5 adds local track discovery and guarded audio playback routes so imported files, generated WAVs and stems are restored from project storage after workspace reload and can be reused as source audio. Stage 20.6 adds the planned 24 genre, 16 mood, 12 vocal-style and 8 BPM presets plus an Instrumental-only control that explicitly bypasses ACE-Step singing and routes to MusicGen. Stage 20.7 adds Basic and Expert Text to Song workspaces: Basic keeps common prompt/preset/duration controls compact; Expert exposes engine/model, vocal detail, negative style, guidance and temperature. All standalone Music Studio modes and controls in the approved Phase 20 scope are implemented in source. The Video Studio stitch handoff and StreamInject BGM handoff remain deferred until Phases 19 and 22 are individually reviewed and approved. Windows runtime validation is pending. Existing Gina_AI files, Python environments and model folders remain read-only optional fallbacks; no files or environments are modified.

- **Dual Backend Engines:** **ACE-Step** (lyrics-based singing) and **AudioCraft** (`musicgen-small`, `musicgen-medium`, `audiogen-medium`) with read-only local cache/weights inspection and offline-only execution; missing weights are reported and no downloader is included. The 1.5B Medium models route to CPU by default on the RTX 3070 Ti 8 GB profile.
- **8 Studio Modes:** `Text to Song` (`Basic` & `Expert`), `Song Cover` (ACE-Step `cover` with source strength), `Extend` (ACE-Step `complete` with source reference audio), `Edit` (ACE-Step `repaint` between Start Sec & End Sec), `AI Lyrics Generator` (local Jinky), `Sound Effects` (AudioGen), `Stem Remover / Separator` (Demucs vocals/instrumental split), and `Track Library`.
- **Musical Controls & Routing:** `24 #Genre`, `16 #Moods`, `12 #Voices`, `8 #Tempos` BPM presets, Instrumental toggle, Vocal Type (`Surprise Me` / specific), Vocal Language, Negative Style, Duration, Guidance Scale, Temperature, inline waveform audio player, **Send to StreamInject BGM**, and **Stitch onto Video**.

### Phase 21 — Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2)

**Decision: Approved by user (2026-12-17) · Status: Stage 21.1 backend foundation implemented in source and committed; build/lint, API and Windows runtime validation pending. Later stages remain gated.**

The next development stage after the standalone Music Studio work is Phase 21. The repository-level implementation plan is now documented in [Phase 21 UnifiedAudioDeck Implementation Plan](../PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md). The user approved the plan on 2026-12-17. Stage 21.1 now provides the initial shared asset registry, Music Studio publishing and AudioDeck project storage APIs. This is not a user-facing AudioDeck release; voice engines, script/timeline UI, conversions and later stages have not started. Review exact engine licensing/terms, local model availability, CPU/GPU placement and memory requirements before selecting or acquiring any engine. On the RTX 3070 Ti 8 GB baseline, do not assume Bark and XTTS v2 can share VRAM or run concurrently; establish a sequential engine policy and test CPU fallback/offload options before selecting defaults. Preserve explicit opt-in for voice cloning and keep speaker samples and voice-library metadata local. No model downloads or dependency changes are authorised by this review status.

**Repository discovery (2026-12-17):** PanelForge already contains a separate Jinky conversation voice path: `tools/jinky_voice_sidecar.py` provides CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT, `src/utils/jinkyVoice.ts` handles streaming sentence playback/microphone capture, and `JinkyServiceWorkspace.tsx` exposes the Jinky Voice Mode controls. This is not the planned standalone `UnifiedAudioDeck`; the recursive repository file tree contains no Bark or XTTS implementation. Preserve the existing Jinky voice-chat path and avoid duplicating or breaking it.

**Model and licence findings (official sources checked 2026-12-17):**
- **Bark:** Suno's official repository states MIT licensing and commercial availability. The full model requires about 12 GB VRAM; the small-model/offload settings are the documented route for lower-VRAM systems, including 8 GB cards. Bark generations are typically limited to roughly 13–14 seconds and Bark does not provide custom voice cloning. This makes it a candidate for expressive short segments, not a complete long-form narration solution. See [official Bark README](https://github.com/suno-ai/bark).
- **XTTS v2:** The model weights use the Coqui Public Model License (CPML), which restricts use of both the model and its outputs to non-commercial purposes. This restriction is separate from the code licence. The model must not be silently treated as commercially reusable or redistributed as an unrestricted dependency. See [XTTS v2 model licence](https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt) and [CPML terms](https://coqui.ai/cpml.txt).
- **Decision gate:** Before selecting XTTS v2, confirm that the intended use is compatible with CPML. If commercial-use freedom is required, do not use XTTS v2; evaluate a suitably licensed alternative instead. Any optional engine must have its own explicit model/licence notice, user-controlled local acquisition, offline inventory check, and measured hardware profile.

**Phase 21 proposed architecture principles (review only):** Keep `UnifiedAudioDeck` separate from Jinky chat voice controls; share only carefully factored audio utilities where safe. Use one active heavy voice engine at a time, never load Bark and XTTS together on the 8 GB GPU, and preserve CPU-only Kokoro as a lightweight fallback. Design script rows/speakers, per-row engine selection, preview/regenerate, take/seed management, timeline ordering, export and a local voice library around resumable short chunks. Voice cloning must require an explicit user action and a locally stored reference sample; do not ship, upload, or automatically share voice samples. No implementation or model download has started.

- **Dual Voice Engines:** **Bark** (quick-insert expressive tags: `[laughter]`, `[sighs]`, `[whispers]`, `[music]`, `[gasps]`, `♪`) and **XTTS v2** (16 languages + zero-shot `.wav` voice cloning).
- **Standard vs Hybrid / Stitched Timeline:** Multi-row dialogue script builder mixing Bark and XTTS v2 rows, speakers, and languages into one unified `WAV` / `MP3` / `FLAC` output.
- **Batch Mode & Voice Library:** Iterate Seeds (audition takes) or Iterate Voices across speaker database (`System` / `Cloned` / `Community`, favorites, gender/age/accent metadata editor) plus inline Python/audio dependency diagnostics.

### Phase 22 — StreamInject Studio (`gina_motion_physics_engine.py` + `stream_inject.py`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Visual Motion & Broadcast Compositor:** Interactive `1920×1080` / `9:16` drag-and-drop canvas for positioning media, overlays, captions, and animated badges without coding FFmpeg filtergraphs by hand.
- **Physics Motion, Text & PiP:** Keyframe-free physics motion layers (spring/drift/pulse), animated text overlays, Dual Picture-in-Picture windows, and audio-reactive/pulsing profile circles.
- **6-Track Headless Pipeline:** OpenCV / FFmpeg headless compositor supporting chroma-key removal, watermark branding, `.srt`/`.ass` caption burn-in, and auto-ducking BGM audio mixdown.

### Phase 23 — Workspace, Agent & Local LLM Upgrades (`StudioWorkspace` + `LocalLlmStudio` + `GinaAgentPanel`)

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **5 Studio Modes:** `General Chat`, `Uncensored Direct`, `Coding Workbench`, `App Builder`, and `Web Research`.
- **Draggable Live Telemetry Matrix:** Measured performance readout with `<10 tok/s` stall watchdog and optional configured UK Day/Night tariff `£/hr` electricity estimator (distinct from real hardware counters and `$0` API cost).
- **RAG, Checkpoints, MCP & GitHub Workflow:** `LocalRagKnowledgePanel` (local folder/doc indexing), `AgentExecutionCheckpointStore` (resumable agent states), `AutonomousRepairLoop` (`lint`/`build` repair passes), `McpServerAdapter`, GitHub repo lifecycle tools, and Profile Shortcodes.

### Phase 24 — Assets Library, Global Shell, Observability & System Hub

**Decision: Undecided (`[ ] Yes` / `[ ] No` / `[ ] Maybe later`) · Status: Proposed for 1-by-1 exploration**

- **Unified `AssetLibraryPanel`:** Central filterable gallery for generated images, videos, stems, voices, and renders with 1-click routing back into Image/Video/StreamInject/Designer.
- **Global Shell Ergonomics:** Draggable/resettable navigation tabs, Dark/Light theme toggle, live `% (step/total)` job indicator + ComfyUI status badge directly on browser/workspace tabs.
- **Observability & VRAM Discipline:** Live `ComfyUINodeGraph` visualizer, Model Pre-Warm Panel, **VRAMGuard Breath** (`5s` cooldown between heavy model swaps on 8 GB VRAM), `ObservabilityStudio` (Prometheus `/metrics` + OpenAPI/Swagger inspector), `SystemHub`, and `DevelopmentModePanel`.

> **RTX 3070 Ti 8 GB & Native Feature Baseline:** All models in Phases 18–24 must ship with optimal RTX 3070 Ti (8 GB) + Ryzen 5 5600X default profiles (auto-tuned sampler/scheduler/CFG/steps/CLIP/sampling per model for highest prompt accuracy, quality, and speed), run heavy engines strictly on explicit user selection (never loaded concurrently), and leave **Sensor Panel** (100% AIDA64-free) and **Jinkymark Render Studio** intact.

## Gina_AI files inspected for coding-assistant direction

Read-only review found:

- Gina_AI standalone legacy streaming-chat HTML — design reference only; includes status/latency/token strip and scroll-follow interruption handling. The visible demo content and rate values are simulated and must not be presented as real Jinky activity.
- `C:\Gina_AI\docs\setup\LOCAL_LLM_SETUP.md` — local model/runtime settings and reported RTX 3070 Ti performance.
- `C:\Gina_AI\docs\setup\GINA_AGENT_CODING_LOOP.md` — request understanding, workspace inspection, relevant-file reading, minimal edits, validation, diff review, and reporting loop.
- `C:\Gina_AI\server\agent\AutonomousAgentEngine.ts`, `AgentWorkspaceManager.ts`, `AgentToolSelector.ts`, `AgentToolCatalog.ts`, `AgentPromptPolicy.ts`, `AgentModelRouter.ts`, `AgentRunManager.ts`, `AgentContextManager.ts`.
- `C:\Gina_AI\src\components\GinaAgentPanel.tsx`, `AgentExecutionTrace.tsx`, and `AiStudioSuite.tsx`.
- Existing LHM integration locations in Jinkymark Studio: `server.ts`, `src/components/bridge/BridgeWorkspace.tsx`, `src/engine/telemetryEngine.ts`, `src/components/sensors/SensorsWorkspace.tsx`, and `src/components/display/FullscreenDisplay.tsx`.

No files from Gina_AI were changed or transferred.

## Research links

- [LibreHardwareMonitor project](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) — free, open-source Windows hardware monitoring library/application.
- [LibreHardwareMonitor HTTP server source](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/blob/master/LibreHardwareMonitor.Windows.Forms/Utilities/HttpServer.cs) — exposes JSON sensor data and Prometheus metrics in its local web server implementation.
- [PresentMon project](https://github.com/GameTechDev/PresentMon) and [PresentMon Service/SDK guide](https://github.com/GameTechDev/PresentMon/blob/main/README-Service.md) — Windows frame timing collection and client API.
- [Qwen2.5-Coder 7B model card](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) — model capabilities/context information.
- [Qwen2.5-Coder GGUF listing](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF) — Q5_K_M size listing.
- [llama.cpp server documentation](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md) — local server and GPU-layer controls.


## Project-wide licensing and compliance requirements (v1.6.115)

**Decision:** Apply MIT to PanelForge-owned application source code and CC BY 4.0 to original project documentation. Keep third-party code, models, weights, voice packs, fonts, binaries, datasets and assets under their own licences. The root licence does not relicense them.

Mandatory documentation:
- `LICENSE`, `LICENSES/DOCUMENTATION-LICENSE.md`, `MODEL_AND_ENGINE_LICENSES.md`, `THIRD_PARTY_NOTICES.md`, `OUTPUT_AND_CONTENT_RIGHTS.md`, `PRIVACY_AND_DATA_HANDLING.md`, and `SECURITY.md`.
- Every feature Help entry and model/engine selection surface must link to its relevant licence record.
- Before download, import, activation or generation, show the exact artefact, licence name, commercial-use status, restrictions, authoritative link and date checked.
- Non-commercial-only models must have a prominent warning before activation and use. Unverified models must never be described as commercially cleared.
- Track model code, weights, tokenizer, VAE, LoRA, voice pack, dataset and output terms separately.
- Maintain a full third-party dependency audit and SBOM for release readiness. No SBOM tooling/dependencies are to be installed without approval.
- Keep user media and voice samples local unless the user explicitly authorises a named external service; disclose remote processing before submission.
- Re-audit licence terms whenever an artefact revision or provider changes.

**Current audit state:** Documentation foundation established; the exact versions/licences of several existing model weights, fonts, binaries and transitive npm dependencies remain explicitly Unverified. The register must be completed before making broad commercial-clearance claims. In-app pre-download/activation warning UI is a tracked implementation requirement, not yet claimed as implemented by this documentation-only change.


## v1.6.116 — Runtime model licence warnings

The first shared runtime warning layer is implemented for Image Studio, GIF Story's ComfyUI model settings, and Music Studio. The warning panel shows the active artefact name, current status, plain-language commercial-use note, and a licence/register link. Unknown files default to **Unverified — do not assume permission**; only explicit canonical Bark and XTTS v2 identifiers are recognised. This is not an exact file-hash or revision audit and does not yet intercept downloads/imports or require a generation acknowledgement. Do not treat the UI as a blanket commercial clearance. Continue the exact artefact audit and extend the warning system to Jinkymark Render Studio, Jinky GGUF/vision assets, fonts, voice assets, extensions and third-party binaries.

## v1.6.117 — Extend runtime licence warnings

Extended the shared warning component to Jinkymark Render Studio (active checkpoint, refiner and enabled LoRAs), Jinky local inference (selected GGUF and optional mmproj), Jinky Voice Sidecar (Kokoro model, voice pack, selected voice and Faster-Whisper model), and Font Studio (per-font card before activation). Unknown assets remain Unverified. Exact artefact audits and any download/import interception or mandatory generation acknowledgement remain open.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

**Decision:** Agreed architecture direction; documentation/design only. Runtime implementation is not started by this entry.

PanelForge is to operate as a connected creative production environment. Compatible text, images, vector artwork, GIF/animation, audio, music, voice, effects and (eventually) video outputs must be reusable across studios. The central architecture contract and full implementation handover are documented in [CONNECTED_CREATIVE_ECOSYSTEM.md](../CONNECTED_CREATIVE_ECOSYSTEM.md).

### Architectural requirements
- Establish a shared asset registry/library with stable IDs, exact versions, content hashes, provenance, technical metadata and availability state.
- Preserve originals and native studio projects. Cross-studio use references an exact version; copying, conversion and replacement are explicit operations that create traceable derived versions.
- Each studio declares supported media families, formats, constraints and import/reference/edit/export capabilities.
- Standardise Send to / Open with / Insert existing asset / Import copy / Create converted copy / Replace with version actions.
- Introduce a Creative Project that groups specialist studio projects and exact asset references without replacing native project formats.
- Track asset dependencies and warn before destructive operations; never silently update downstream projects or regenerate them.
- Provide explicit conversion with source preservation, provenance, settings, truthful logs and failure recovery.

### Delivery order and phase alignment
1. Architecture contract and schemas are designed before Phase 21 implementation.
2. Phase 21.1 should provide the minimum reusable asset-reference/registry foundation needed by AudioDeck and Music Studio; avoid a bespoke incompatible AudioDeck library.
3. Phase 21.7 should prove a real Music Studio ↔ AudioDeck hand-off, save/reopen and exact-version retention.
4. Phase 24 remains the proposed full Asset Library/global integration phase and remains **Undecided** until separately approved. Its full UI and Creative Project orchestration are not authorised by this documentation.
5. Image Studio, GIF Story, Designer and other studios integrate through the same contract in their approved work.
6. Phase 19 Video Studio remains the final implementation stage on standby; no video implementation, model/dependency downloads or activation are authorised.

### Current status and constraints
- This entry is a design baseline and handover record, not evidence of implementation or runtime support.
- Phase 21 remains in design/review and is not implementation-approved by this entry.
- Phase 24 remains undecided.
- Phase 19 remains deferred and last.
- Preserve RTX 3070 Ti 8 GB / Ryzen 5 5600X / 32 GB RAM resource controls, serial heavy GPU scheduling, resumable workloads and truthful Live Action Feed.
- Keep Gina_AI read-only and untouched. No transfers, dependencies, models or downloads are part of this documentation-only change.
- Licensing work remains deferred to the dedicated later stage.

See `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` for the complete specification, work packages, acceptance checklist and restart instructions.


## v1.6.119 — Mandatory suggestion and session handover continuity

**Decision:** The user requires every material project suggestion/recommendation and resulting decision/action to be documented as work progresses, so the exact last state can be recovered in a later conversation.

- This is a mandatory workflow rule, not merely an optional end-of-phase summary.
- Record material suggestions with rationale and status; distinguish user approval/rejection/deferral from recommendations.
- Each work batch records inspected/changed files, branch/commit, completed/deferred work, dependencies/downloads/transfers, validation evidence, blockers and exact next action.
- docs/WORK_SESSION_HANDOVER.md is the session recovery record and resume checklist. AGENTS.md makes the rule mandatory.
- This does not approve Phase 21 implementation, Phase 24 implementation, Video Studio or licensing work. Existing phase gates remain unchanged.


## Project-wide UI clarity and discoverability requirement — approved 2026-12-17
**Decision:** The user approved a project-wide requirement to explain what tabs, sections, settings, buttons, selectors and workflows do. Many existing tabs currently lack sufficient descriptions.

- Canonical standard: `docs/UI_EXPLANATION_STANDARDS.md`.
- Choose between short tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help and fuller guides according to complexity; not every explanation belongs in the Help drawer.
- Apply to all new UI and improve existing UI incrementally when touched. A systematic existing-UI discoverability audit remains outstanding; do not claim it is complete.
- The Local GGUF Model Selector tooltip supplied by the user is the reference example.
- This is a cross-project quality requirement, not a new numbered feature phase and does not alter existing phase order or deferred boundaries.


## Phase 21.2 — Script and Speaker Management (v1.6.124)
**Status:** Source implementation committed; runtime validation deferred to the final test window.
- Added project-persisted script rows and richer reusable speaker metadata.
- Added the AudioDeck top-level workspace with project create/open, scenes/chapters, script row editing, speaker library and speaker assignment.
- UI explanations are included for workspace purpose, production type, scenes, script rows and speaker profiles. The UI clearly identifies that voice generation and timeline editing are not available yet.
- No voice engine, model, dependency or download was added. Stage 21.3 remains unstarted; Phase 19 Video Studio, Phase 24 full Asset Library and licensing retain their deferred status.


## Phase 21.2 — Script and Speaker Management close-out candidate (v1.6.125)
- Source now includes script-row ordering, pronunciation overrides, draft/ready status, scene rename/reorder/delete, speaker assignment safeguards and backend integrity validation.
- UI explanations cover the main workspace, project save, scenes, script rows, pronunciation guidance, readiness status and speaker profiles.
- Stage 21.2 source scope is implemented; it remains pending final implementation-wide validation and any fixes found then. Stage 21.3 engine adapters remain the next development stage; no models or engines are acquired in this checkpoint.


## Phase 21 — Unified AudioDeck autonomous implementation (user-authorised 2026-12-17)
**Status:** Active implementation. The user has authorised continuation through full AudioDeck completion and readiness for Phase 22, with the assistant making and documenting sensible implementation decisions without per-feature confirmation.
- Stage 21.1 shared asset/project foundation: source implemented; final validation pending.
- Stage 21.2 Script Studio/Speaker Library: source implemented; final validation pending.
- Stage 21.3 engine discovery/resource preflight: initial source checkpoint v1.6.126; adapter execution and scheduling remain.
- Stage 21.4 generation queue/chunk/take management: not yet implemented.
- Stage 21.5 non-destructive timeline: not yet implemented.
- Stage 21.6 export/recovery: not yet implemented.
- Stage 21.7 cross-studio integration and documentation: shared asset foundation exists; complete end-to-end workflow remains.
**Constraints:** Kokoro model/voice-pack exact artefacts remain Unverified; display warning and do not claim commercial clearance. Do not add engines/models or dependencies without checking source, hardware fit and dependency records. Licensing implementation remains deferred. Jinky voice chat is not modified. Video Studio remains deferred until last; Phase 24 full Asset Library remains undecided. Comprehensive tests are deferred until implementation is complete.

## Phase 21 — Unified AudioDeck full source implementation checkpoint (v1.6.127)
Status: Stages 21.1–21.7 source implementation complete; final validation pending. The user has authorised autonomous continuation through this phase without per-feature confirmation.

- 21.1 Shared assets/project foundation: local versioned registry, lineage, project storage, safe atomic saves and shared asset references.
- 21.2 Script Studio/Speaker Library: scene/row ordering, pronunciation overrides, readiness state, speaker profiles and consent-gated local reference samples.
- 21.3 Engine adapters/resource management: typed adapter contract; existing Kokoro CPU adapter; persistent resource modes; shared serial scheduler; actual RAM and engine telemetry.
- 21.4 Generation/takes: unique jobs/takes, input snapshots, sequential chunking, local checkpoints, restart recovery, retry, PCM WAV assembly and shared asset registration.
- 21.5 Audio timeline: non-destructive multitrack editing, exact-version audio insertion/import, trim/move/split/duplicate, gain/fades, mute/solo/lock, undo/redo, decoded waveforms and synchronized mix preview.
- 21.6 Export/recovery: WAV master, track and clip exports; MP3/FLAC only when detected; portable ZIP bundle export/import; validated project backup restore; persistent export queue and recovery.
- 21.7 Connected workflows: Music Studio to AudioDeck handoff, direct local audio import, shared registry reuse and updated documentation/help.

Known boundaries: Kokoro CPU is the only implemented speech engine. No Bark/XTTS downloads, no voice cloning, no automatic sidecar lifecycle changes, no Phase 24 full Asset Library UI, no Video Studio and no licensing audit/implementation. Exact model/voice rights remain Unverified. Portable ZIP bundles are uncompressed and limited to 512 MB; timeline browser preview is limited to 40 MB unique source audio.
Validation: GitHub source read-back and static review only. Build, lint, API, FFmpeg, ZIP round-trip, Windows runtime, model and hardware tests remain deferred until the agreed final test window. Phase 22 is the next roadmap phase after this final validation gate; it has not been started.


## Phase 21 final audit follow-up — v1.6.128
- Fixed a stale-editor-state risk in speech generation: Generate take now saves the project first and queues only after successful persistence.
- Corrected the pronunciation override explanation to match the implemented case-insensitive whole-word replacement.
- Phase 21 remains source-implemented but not validated. Do not mark Phase 21 complete or start Phase 22 until final TypeScript/build/API/FFmpeg/ZIP/Windows/model/hardware acceptance checks pass.


## Phase 21 final capability clarity — v1.6.129
The AudioDeck UI now explicitly distinguishes saved production notes from active engine controls: current Kokoro synthesis uses supported voice ID/language and pronunciation substitutions; free-text accent and delivery notes remain metadata only. Final validation is still pending.


## Phase 21 final voice selection safeguard — v1.6.130
Generation now validates a selected/default Kokoro voice ID against the live local inventory when available and rejects unknown IDs before creating a take. Runtime validation remains pending.


## Phase 21 validation automation — v1.6.131
Added `.github/workflows/panelforge-validation.yml` to run the repository's TypeScript check and production build on main pushes/pull requests, with a manual dispatch option. Workflow is enabled but has no run result yet. This does not replace Windows, FFmpeg, model, ZIP or hardware integration testing.


## Phase 21 automated validation checkpoint — v1.6.132
- Added API integration tests for project validation, save/reopen, installed voice validation, mock-local Kokoro WAV generation, shared asset registration and portable ZIP export/import.
- Fixed `package-lock.json` to match the already-declared `playwright-core` dependency and corrected a generation job licence-status literal type.
- GitHub Actions run `50006448839` passed `npm ci`, TypeScript validation, all 5 AudioDeck API tests and the Vite production build; npm audit reported 0 vulnerabilities.
- This is a Linux CI pass, not Windows/runtime acceptance. Phase 21 remains gated on actual local Kokoro, FFmpeg, ZIP/recovery, hardware and regression validation.


## Phase 21 API validation expanded — v1.6.133
The AudioDeck integration suite now also tests invalid timeline positions and missing exact asset references. GitHub Actions run `50006735059` passed `npm ci`, TypeScript, all 6 tests and production build; npm audit reported 0 vulnerabilities. Phase 21 is not yet Windows/runtime validated.


## Phase 21 dual-platform CI checkpoint — v1.6.134
- Validation now runs on Linux and Windows. Windows testing exposed and fixed export-service `realpath`/managed-directory comparisons; project and download containment checks now use canonical roots and relative-path validation.
- GitHub Actions run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on each runner.
- Actual local Windows runtime/model/FFmpeg/hardware/regression acceptance is still required before Phase 22.


## Phase 21 Windows acceptance handover — v1.6.135
Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` as the no-PowerShell final local validation guide. CI concurrency is platform-specific at job scope. Latest fully verified Linux/Windows run `50007868789` passed both OS jobs, including all six API tests and production build. Actual local Kokoro, FFmpeg, hardware and regression acceptance remains the final gate before Phase 22.


## Phase 21 latest dual-platform CI — v1.6.136
Latest run `50008231138` passed on both Ubuntu and Windows after the final workflow/checklist changes: clean install, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the only Phase 21 gate before Phase 22.


## Phase 21 FFmpeg export CI — v1.6.137
The CI workflow now installs FFmpeg on ephemeral runners and tests master WAV export/download, plus MP3/FLAC when encoders are detected. Latest run `50008687699` passed on Ubuntu; Windows FFmpeg matrix job remains pending. No FFmpeg package is added to the user's project installation.


## Phase 21 final hosted CI checkpoint — v1.6.138
Run `50009256331` passed Ubuntu and Windows jobs, including clean dependency install, TypeScript, six API integration tests with mock Kokoro generation, FFmpeg master WAV export/download, portable project bundle round-trip and production build. npm audit 0 vulnerabilities on both. Actual local Windows acceptance remains the final gate before Phase 22.


## Phase 21 documentation consistency — v1.6.139
Reconciled stale README, feature catalogue and Connected Creative Ecosystem status text that still described the early backend/script-only checkpoint. Current docs now describe the implemented generation, timeline, export, recovery and Music Studio integration while keeping the Phase 24 general Asset Library undecided. Hosted CI passes; actual local acceptance remains pending.


## Phase 23 approved extension — Jinky Creative Orchestration, Modular Web Studio & Project Continuity (2026-12-17)

**Status:** Architecture/specification approved; implementation not started. Full specification: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`.

- User-facing behaviour: the user describes the outcome (build a game/app/website, create an asset/effect, add music/voice, etc.); Jinky automatically understands intent, plans the workflow, and selects the smallest suitable tools and specialist roles. Manual tool selection is not required for ordinary requests. Explicit user instructions such as "use Blender" take precedence.
- Creative Orchestrator and capability catalogue: route by supported operations, input/output formats, health, permissions, resource class and rights metadata. Specialist agents initially run as roles/prompts on the existing Jinky model; do not load multiple LLMs or duplicate inference services by default.
- Blender tool family: operation-aware 2D/3D modelling, materials, lighting, rigging, animation, effects, rendering and export; safe project-contained outputs; transparent PNG and GLB/combined modes; shared Creative Asset Registry integration; CPU rendering when GPU pressure requires it.
- Project/app builder tools: safe project-scoped read/write/list operations, 2D Canvas and 3D Three.js templates, sandboxed app/game preview and exact-version asset wiring.
- Modular web studio: 2D-only main shell, Chat, Live Preview, Agent Flow and Image/Mask Studio. Three.js/WebGL is lazy-loaded only in the active 3D inspector/isolated preview and disposed on close. Reuse existing PanelForge React/TypeScript/Vite/Tailwind shell where practical.
- Automatic multi-studio composition: generated image, sprite, Blender model, music, narration, audio, animation and other compatible outputs can be reused in projects through exact-version shared asset references and recorded lineage.
- Project History Agent: each project stores original prompts, ordered sessions, plans, approved/rejected decisions, constraints, tool arguments/results, file changes, assets, errors, validation, milestones and exact next action. Continue Project reconstructs only relevant context, verifies actual files/assets, and resumes after chat clearing/deletion.
- History controls: search, session-level deletion with confirmation/impact warning, export/backup/restore. Deleting history never deletes project files/assets; preserve unique project brief/decision records unless explicitly deleted with warning.
- Context efficiency is mandatory: compact global prompt, lazy retrieval of relevant capability descriptors/tool schemas, staged project context, measured token budgets, deduplicated references, persisted full tool logs and concise prompt summaries. Never load every tool, agent, file or history record by default.
- Preserve the existing llama.cpp/Jinky inference and streaming pipeline. Extend the existing Node/Express bridge first; introduce FastAPI only if a concrete Python service boundary requires it. Native tool calling is conditional on active model/template compatibility; structured JSON fallback is required.
- Security/resource requirements: managed project path containment, no unrestricted shell tool, constrained Blender execution with real isolation limits, sandboxed iframe, local-first data handling, resource-aware job queue, CPU render fallback and no unnecessary GPU/WebGL contexts.
- The specification itself does not authorise new packages, models or a second inference server. A subsequent explicit user approval on 2026-12-17 authorised staged implementation of the project/history foundation. The source audit and dependency check remain mandatory for each later capability; update dependency records before adding packages.
- Phase sequencing is unchanged: Phase 21 local acceptance gate and existing Phase 22 sequence remain. This extension expands the existing Phase 23 scope; it does not silently reorder prior phases. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.


## Phase 23 approved extension — Multi-project workspace, website reference builder and repository research (2026-12-17)

- Add explicit General Assistant and Project Workspace modes. General Assistant supports questions/research/repository inspection without implicitly creating a project.
- Add New Project, Load Project and Save Project controls, recent-project picker, dirty/saved state, safe checkpointing and isolated per-project files/assets/history. Switching projects checkpoints the outgoing project and verifies the incoming project's actual files/assets and history. General chats can be explicitly promoted with selected context only.
- Add Website Reference & Builder: inspect user-supplied public URLs, derive a bounded design brief, honour instructions about what to emulate/change/avoid, inspect only user-authorised local asset folders, and build an original responsive site. Public visibility is not reuse permission; record asset provenance/licences and avoid copying protected code, copy, images, logos, fonts or distinctive branding without appropriate rights.
- Add GitHub and technical repository research: inspect repository metadata, trees, manifests, scripts, targeted source, commits, diffs, issues and PRs using connected permissions; cite paths/commits and keep read-only by default. No repository code execution, dependency installation, commits or other mutations without explicit authorisation.
- Apply the same context efficiency principle: targeted tree and file inspection, bounded excerpts, metadata caching and on-demand source retrieval; never inject entire repositories or all research into the model context.
- Full details and acceptance criteria: `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. This extends Phase 23 only; existing Phase 21/22 sequencing remains unchanged.


## Phase 23 implementation checkpoint — Stage 1 project workspace and history foundation (2026-12-17)

**User approval:** Following the repository audit and implementation recommendation, the user explicitly approved starting Jinky implementation in PanelForge. Existing Phase 21 local acceptance and Phase 22 status are not marked complete or silently waived.

**Implemented on main:**
- New local-only project API in jinky-project-services.ts: create/list/open/save, isolated project roots, session creation/listing, exact history events, latest checkpoints and history-session deletion.
- Each project owns workspace/, assets/, metadata, sessions and checkpoints. Project path and subdirectory containment checks reject invalid IDs and symlink escapes.
- Existing Jinky workspace browsing, reading, attachment, diff preview and approved patch application now use the active project's workspace when a project is selected; General Assistant retains the configured general workspace.
- New JinkyProjectManager UI adds General Assistant / Project Workspace, New Project, Load, Save, Continue, session switching and session deletion. Save creates a resumable checkpoint; deleting a source session warns that exact original prompts/decisions will be removed, while preserving project files/assets.
- Jinky chat now stores exact user prompts, completed assistant responses and turn/patch events in the selected project's session. Project summary/brief/next action are supplied as compact project context; Continue restores the checkpoint session where available, checks current root and src/ inventory and attaches up to five standard entry files within the context budget.
- Added tests/jinky-project-services.test.ts, npm run test:jinky-projects, and the Linux/Windows validation workflow step.
- Updated README and both in-app/offline feature catalogues to describe implemented behaviour and identify remaining Phase 23 work accurately.

**Dependencies and models:** No new runtime dependency, model, download, FastAPI server, WebSocket server or second inference process was added. package.json adds only the test script. Existing llama.cpp, streaming, model lifecycle and voice code are preserved.

**Validation:** GitHub Actions run 50026827373 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint tests and production builds. Local Windows runtime, actual local model, project-switch UX and hardware acceptance remain unverified.

**Still outstanding:** project export/backup/restore and local asset import; shared asset registry and cross-studio hand-offs; automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; complete Live Preview/3D inspection; website reference builder; GitHub repository research; resource scheduling and full Phase 23 acceptance.

**Next implementation step:** add safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic orchestration/tool contract while keeping tool/context retrieval lazy.


## Phase 23 storage privacy hardening — v1.6.143 (2026-12-17)

- Added `storage/jinky-projects/` to `.gitignore` so user project files, assets, history and checkpoints are not accidentally committed.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example`; when unset, the existing local default remains `storage/jinky-projects/`.
- No runtime logic, dependency or model changed. The storage root remains local-only and path-contained.
- This is a security/documentation follow-up to v1.6.142 Stage 1, not a new studio capability.


## Phase 23 implementation checkpoint — Stage 2 shared project assets (2026-12-17)

- Jinky now reuses the existing global Creative Asset Registry; no parallel registry was created. Each project stores exact asset ID/version references in its own metadata.
- Project Assets supports local file imports (image, GIF animation, audio, video, font, text/Markdown and PDF; 50 MB per file), validates signatures, stores a project copy, registers SHA-256 metadata and marks user imports Unverified by default.
- Existing registry outputs from other studios can be linked to a Jinky project by exact version without copying their source files. Removing a project link never deletes the shared asset. Project asset operations are recorded in the active history session. Projects are limited to 500 asset references.
- Tests cover local import, signature/extension rejection, project asset metadata, registry project filtering, linking a Music Studio asset and unlinking without source deletion.
- GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/checkpoint/shared-asset tests and production builds.
- Remaining: project archive export/backup/restore; directory/folder import; automated output routing and launch actions across every studio; preview/edit support for every media family; automatic intent/tool orchestration; Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspector, website reference builder and GitHub research.
- Next: implement a safe project backup/export/restore format, then continue with automatic intent/tool orchestration and studio asset routing. No new dependencies or models have been added; existing inference remains intact.


## Phase 23 implementation checkpoint — Stage 3 portable project backup and restore (2026-12-17)

- Added jinky-project-archive-services.ts and registered it from server.ts. Project Manager now offers Export Backup and Restore Backup; export saves a checkpoint first.
- Portable PanelForge ZIP includes project metadata, workspace files, project-local assets, exact-version copies of linked shared assets, history session metadata/event logs and checkpoints.
- Restore creates a new project and never overwrites the source. It remaps project ID, session project ownership, checkpoint project IDs and asset IDs/versions, then re-registers restored asset bytes in the shared Creative Asset Registry while preserving rights and source studio metadata.
- Security controls: stored ZIP only (no encrypted/compressed/ZIP64 entries), CRC and SHA-256 validation, path containment, Windows-safe names, no symlinks, strict manifest matching, credential-file exclusion and build/cache directory exclusion. Limits: 500 MB uncompressed payload, 5,000 entries, 500 asset references. Common .env/credential/key files are intentionally excluded.
- Tests now cover a complete export/restore round-trip with workspace files, history, checkpoint, local and shared assets, asset remapping, source preservation, secret-file exclusion and invalid archive rejection.
- GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds.
- Implemented in this increment: bounded website design-reference inspection via the existing local Playwright browser, including automatic routing for website build/recreation requests with a public URL and explicit `/site` command. The inspector supplies untrusted design observations to the existing local model; it does not copy protected assets or code.
- Implemented in this increment: an explicit browser folder picker in the Jinky project asset tray imports supported image, animation, audio, video and font files from only the user-selected folder. Unsupported files are skipped; file size and project asset-count limits are checked before upload; relative paths are retained in project history. No drive-wide scan or background local-file discovery occurs.
- Still outstanding: original website generation workflow, asset candidate selection/design-to-project mapping and responsive preview/review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automated asset routing from every studio; resource scheduling and full Phase 23 acceptance.
- No new runtime dependency, model, download, FastAPI server, WebSocket service or inference process. Existing llama.cpp, voice and model lifecycle remain unchanged.


## Phase 23 checkpoint — v1.6.157 project tool API integration (2026-12-18)

- **Implemented in source:** registered the missing local-only `/api/jinky/projects/:projectId/tools/run` endpoint; connected the project workspace browser to it for list/read/create; extended the explicit allowlist with create-only text-file creation. File creation retains existing project path containment, hidden-path/extension/size checks and exclusive-create semantics, so existing files are never overwritten.
- **Tests added:** filesystem runner round-trip and HTTP integration/local-request denial tests; both are included in the Ubuntu/Windows validation workflow.
- **Not implemented:** model-driven tool planning/dispatch, cancellation, bounded retries, live job progress, Agent Flow, general-purpose write/patch tools or shell execution. Existing llama.cpp streaming remains unchanged.
- **Validation:** CI triggered by the v1.6.157 source commit; pending until the run is checked. Actual Windows UI/runtime acceptance remains pending.
- **Next:** implement the structured tool-planning/dispatch loop over the allowlisted tools, with lazy schema discovery, explicit approval for writes/destructive/external actions, cancellation and real persisted activity events.


## Phase 23 — bounded automatic project context reads (v1.6.159, 2026-12-18)

- Implemented the first read-only stage of structured JSON-fallback tool planning. On project-scoped coding/build/plan turns, Jinky lists the active project's managed workspace and reads the governance documents that exist there before composing the response.
- The governance read set prioritises AI_START_HERE.md, AGENTS.md, the current handover, roadmap, changelog, issue register and feature catalogue; dependency/transfer ledgers and Phase 21/23/shared-asset/UI specifications are added when relevant and present. The planner may request up to three additional listed files.
- All reads are allowlisted, path-checked against the workspace listing, bounded to 12 files and 24,000 context characters, with a 7-second planner timeout. Planner failure skips optional reads and does not block the normal answer. No model-directed writes, shell, arbitrary code or external actions are exposed.
- Actual file paths, character counts and elapsed times are emitted as an SSE activity event and persisted to the active project history; file contents are not copied into event logs.
- Remaining: explicit approval workflow for write/destructive/external actions, richer cancellation for long-running tools, retry policy and full Agent Flow. Existing llama.cpp streaming remains the final response path.


## Source organisation and Jinky execution safety — v1.6.162 (2026-12-18)

- The 22 server-only TypeScript modules have been consolidated under `server/services/`. Root TypeScript is intentionally limited to `server.ts` and `vite.config.ts`, which remain required application/build entry points.
- All server, React component, shared-type and test imports must use the current paths documented in `docs/reference/SOURCE_CODE_LAYOUT.md`. Do not create new root service modules.
- Jinky project workspace reads remain automatic and read-only. The local UI's `workspace.create` operation now requires a short-lived, project-bound, one-use approval ticket and an explicit confirmation dialog. The generic run endpoint rejects write tools. No model-directed write, destructive, shell, arbitrary-code or external tool is enabled.
- Next: add bounded cancellation and retry semantics to any future long-running tool jobs, then extend approval-gated tools only with narrow schemas and explicit user confirmation. Do not broaden automatic dispatch beyond read-only operations.


## v1.6.163 — Bounded tool cancellation/retry

- Project workspace list/read operations now support request cancellation and one bounded retry for transient local I/O contention. Writes are explicitly excluded from retries.
- The automatic planner remains read-only. Project file creation remains separately gated by one-use user approval.
- Next: verify CI run `50202237968`, then assess whether the Phase 23 builder needs an approval-gated typed patch action. Any such action must show exact changed paths/diff, bind approval to the exact patch, reject stale source hashes and never enable shell/arbitrary code. No implementation until that safety review is complete.


## v1.6.164 — Exact approval for reviewed patches

- Reviewed patch application now uses a project-bound, two-minute, one-use ticket containing the exact diff, target paths and source hashes. The UI shows paths and patch SHA-256 before asking for approval.
- The server dry-runs the patch before ticket creation, consumes the ticket once, rechecks source hashes and validates again before writing. Declined, expired, replayed, unknown, cross-project or stale-source tickets cannot apply.
- Added unit tests and a dedicated CI step. Automatic model-directed tools remain read-only.
- Next: verify run `50203122840`; then continue Phase 23 tool families only after explicit permission, capability, cancellation, resource and recovery contracts are designed.


## Phase 23 increment — bounded GitHub repository activity (v1.6.165)

- Extended the existing approved read-only GitHub repository research capability with a compact activity snapshot: up to five recent commits, five open pull requests and five open issues (excluding pull requests from issue results).
- The report includes bounded commit subjects, authors/dates, pull-request draft state, issue labels and GitHub links. It continues to inspect only the selected repository ref for tree/source context; activity endpoints are read-only and separately bounded.
- No clone, download, code execution, dependency installation, branch change, commit, push or repository setting mutation. Existing cancellation, response-size caps, sensitive-path exclusions and short-lived cache remain in force.
- Code was merged in PR #4. GitHub Actions PR run 50204726306 and merge-commit run 50204778957 both passed on Ubuntu and Windows. Documentation/archive follow-up is in PR #5; its latest validation is pending. No new dependencies, models, downloads or external transfers.


### Phase 23 — bounded GitHub pull request review (v1.6.168)
- **Implemented:** /github accepts pull request URLs and produces a bounded read-only review snapshot: PR metadata, commit sequence, changed-file stats and limited patch excerpts, plus up to six issue references found in the PR body/commit messages.
- **Safety:** Sensitive-path patch excerpts are withheld; content remains untrusted; no clone, execution, dependency install, review/comment, commit, push or repository mutation. Evidence and inferred architecture impact must be distinguished.
- **Validation pending:** Unit tests and hosted Ubuntu/Windows CI are required before this increment is considered validated. No local desktop runtime acceptance is claimed.


## Phase 23 extension — project-wide Jinky operator and final CUA stage (2026-12-18)

**User decision:** Approved in chat on 2026-12-18. Extend Phase 23 from a coding/creative assistant into a natural-language operator across all supported PanelForge features.

- Establish a feature-registerable capability catalogue and task orchestrator; route to existing studio APIs/services before considering CUA.
- Add measured hardware/resource profiling and sequential scheduling that protects final quality and avoids concurrent VRAM exhaustion.
- Expand managed project file operations and authorised external transfers with explicit folder grants, path containment, backup/versioning, integrity checks, audit and bounded recovery.
- Add a separate, permissioned Git delivery capability with preflight, classified error recovery, safe main fast-forward only when permitted, and automated PR/CI/merge fallback. The in-app GitHub research feature remains read-only.
- Make CUA the final implementation stage of this extension, with independent action validation, redaction, emergency interruption, high-stakes confirmation and replayable audit.
- First implementation checkpoint v1.6.170: typed capability registry plus measured CPU/RAM/display profile. GPU/VRAM remains unknown until an authoritative provider is connected. No dependencies/models/downloads/transfers added.

**Sequencing unchanged:** Phase 21 local acceptance remains outstanding; Phase 22 StreamInject Studio remains undecided and unstarted; this Phase 23 extension does not waive either recorded gate. Phase 24 remains undecided. Video Studio remains last/on standby. CUA is last within this Phase 23 operator extension. See docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md section 22.

## Phase 23 operator implementation checkpoint — v1.6.171 (2026-12-18)

- Merged foundation: v1.6.170 capability registry and truthful host hardware profile merged through PR #7 as c47b92bb9b25c47daa932826c03344fba86d4eaf. PR-head CI run 50216470047 and post-merge main run 50216874326 passed Ubuntu and Windows.
- Current increment: v1.6.171 adds strict typed task-plan parsing/validation, dependency-cycle detection and deterministic topological ordering, permission-review requirements, partial/health warnings and declared resource metadata. Plans are capped at 12 nodes and 16,000 JSON characters.
- Not enabled: task execution, engine health probing, resource reservation/scheduling, direct studio adapters, file/transfer APIs, Git mutation/recovery and CUA. A valid plan is not execution permission.
- Next: complete the task-plan contract with the first direct, non-destructive studio service adapter and its cancellation/progress/error contract; keep execution approval-gated. File/Git capabilities follow later and CUA remains last.
- Validation: hosted Ubuntu/Windows CI pending for v1.6.171. No local build/test or Windows desktop runtime acceptance is claimed.

## Phase 23 studio adapter checkpoint — v1.6.172 (2026-12-18)

- Added the first direct studio-service adapter for ComfyUI: read-only service status, checkpoint discovery, optional GPU/VRAM metadata, progress callbacks, cancellation, bounded timeout and stable typed errors.
- Added a local-only Image Studio inspection endpoint and connected the image-studio capability to the adapter's health probe. The task-plan validator does not execute health probes.
- No generation, uploads, model changes, VRAM purge, output writes or task execution are performed by this adapter. Existing Image Studio generation routes remain separate.
- Tests added for URL validation, read-only request shape, model sorting, GPU metadata, upstream failures, malformed catalogues and pre-aborted cancellation. Hosted Ubuntu/Windows CI pending.
- Next: integrate this read-only adapter with an approval-gated operation contract for a user-requested generation, without bypassing the existing generation validation/cancellation pipeline.


## Phase 23 task execution checkpoint — v1.6.173 (2026-12-18)

- Added an approval-gated sequential task execution contract. Plans are revalidated at dispatch, approvals must exactly match the non-read nodes, every node must have a registered direct executor, and live health preflight completes before any handler starts.
- Nodes run in deterministic dependency order; dependency results are passed forward, progress is emitted, and cancellation/failure stops subsequent work. No implicit retries or parallel dispatch.
- This is the execution framework only. No generation handler is registered and no automatic image generation/UI trigger has been enabled. The existing Image Studio generation route remains authoritative and must be reused by a future adapter.
- Added focused regression tests and wired them into Ubuntu/Windows CI. No dependencies, models, lockfiles, or external transfers changed.
- Next: connect the first approval-gated image-generation adapter to the existing Image Studio validation, cancellation and output pipeline, then expose a user-confirmed execution action. File/transfer and Git delivery stages follow; CUA remains last.


## Phase 23 — server-side one-use task approvals (v1.6.174, 2026-12-18)

- **Implemented:** Added local-only task-plan prepare/approve routes backed by a short-lived, project-independent, one-use ticket that stores the exact sanitized validated preview. The approve route consumes the ticket and derives the approved node IDs from server-held state; a client cannot grant itself approval by posting an arbitrary node-ID list.
- **Execution:** The route delegates to the existing sequential executor, propagates client-disconnect cancellation and records real progress/error events in the existing debug log.
- **Fail-closed state:** No direct studio executor is registered in this increment. A valid plan and explicit approval still cannot execute an operation without a registered handler and successful capability preflight. No image generation is started.
- **Tests:** Ticket creation, approval, decline, expiry and replay rejection are covered by a focused suite included in Ubuntu/Windows CI.
- **Next:** add operation-specific bounded task inputs and a first direct Image Studio adapter that reuses the established generation route, cancellation and output pipeline; then expose an explicit review/approve experience in Jinky. Continue with measured resource scheduling, managed file/transfer operations, safe Git delivery and final-stage CUA. Keep Phase 21, Phase 22, Video Studio and Phase 24 gates unchanged.
- **Validation:** Hosted Ubuntu/Windows CI pending. No local runtime acceptance claimed.


## Phase 23 — first approval-gated studio operation (v1.6.175, 2026-12-18)

- **Implemented:** Task nodes now carry bounded plain-JSON operation inputs. Validation limits nested depth, object/array sizes, string lengths and total serialized size; rejects prototype-pollution keys and non-plain objects. The server-side one-use approval ticket preserves the exact inputs shown in the preview.
- **Image Studio:** Registered `image-studio:generate` as an approval-required operation. Its direct adapter calls the existing local generation route rather than building a second ComfyUI workflow. It limits the first Jinky operation to one PNG, 256–1536 pixel dimensions, up to 50 steps, and bounded prompt/CFG/seed/sampler settings. It explicitly disables automatic VRAM purge and calls the existing cancel route if the task is cancelled.
- **UI:** Jinky's creative route planner can prepare a one-image plan, show the exact prompt/settings/resource metadata, and require an explicit Approve and generate click. The generated PNG is previewed and can be saved. No task starts during route suggestion or plan preparation.
- **Not yet complete:** Generated outputs are returned to the planner but are not yet published into the shared Creative Asset Registry or pinned to a project. The UI does not yet stream the Image Studio's detailed per-step telemetry into Agent Flow. Other studio operations remain without executors and fail closed.
- **Next:** publish the exact generated PNG as a versioned shared asset with provenance and integrity verification; add actual per-step task progress and resource preflight/scheduling using authoritative measurements. Then continue with safe managed file/transfer operations, separate Git delivery/recovery, other direct studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or local Windows UI acceptance claimed.


## Phase 23 — generated output shared-asset registration (v1.6.176, 2026-12-18)

- **Implemented:** Successful approval-gated Image Studio generation now registers the returned PNG bytes in registry-managed storage. The new helper verifies PNG signature, enforces an 18 MB limit, creates unique immutable files under the registry root with realpath containment, hashes the stored bytes and records source studio/operation, dimensions and an explicit unverified licence status.
- **Handoff:** The task result includes the generated preview, public asset record and exact `{assetId, version}` reference. Jinky shows the asset ID/version and SHA-256. Existing Creative Asset Registry APIs can list and resolve the exact version for downstream studios.
- **Project boundary:** The asset is shared globally but is not silently attached to the active project. Project pinning remains a separate explicit action through the existing project asset-link API.
- **Next:** add explicit project pinning from the result panel (with project context and exact version), integrate detailed per-step Image Studio telemetry into Agent Flow, and add measured resource preflight/scheduling. Then continue with safe managed-file/transfer operations, Git delivery/recovery, other studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or actual downstream studio consumption claimed.


## Phase 23 — explicit project pinning of generated assets (v1.6.177, 2026-12-18)

- **Implemented:** The Jinky chat result panel receives the current project ID. After an image is generated and registered in the shared registry, the user may separately click "Link this exact version to active project". This calls the existing project asset-reference API and records only the exact asset ID/version.
- **Consent boundary:** Generation approval registers a shared asset but does not silently change project metadata. Project linking is a second, independent user action. Without an active project, the UI says the asset remains global.
- **Validation:** Existing project-service tests already cover exact-version linking, project asset listing, shared asset preservation and unlink semantics. Hosted Ubuntu/Windows CI pending.
- **Next:** stream detailed Image Studio progress into Agent Flow; add authoritative measured GPU/VRAM preflight and scheduling; then managed file/transfer operations, safe Git delivery/recovery, additional studio executors and final-stage CUA.


## Phase 23 — measured resource preflight (v1.6.178, 2026-12-18)

- **Implemented:** Task execution now performs a fresh host RAM preflight using measured free memory and a conservative reserve. A plan whose declared sequential peak RAM demand exceeds measured headroom is blocked before dispatch. A declared VRAM demand is compared only when fresh authoritative free-VRAM telemetry is present; unknown GPU/VRAM remains unknown and is surfaced as a warning. Stale telemetry is advisory, and non-sequential plans are rejected.
- **Result:** Execution returns the resource assessment; the local approval API reports resource blocks as service unavailable. No resource reservation or parallel scheduler is claimed.
- **Validation:** New deterministic resource scheduler tests are wired into Ubuntu/Windows CI. Await PR-head CI and post-merge main CI.
- **Next:** stream actual per-node Image Studio progress/results into the Agent Flow view; then add authoritative GPU/VRAM probes and job lifecycle/reservation semantics before enabling concurrent heavy studio work.


## Phase 23 — live task progress and Agent Flow foundation (v1.6.179, 2026-12-18)

- **Implemented:** Added a local SSE approval-stream endpoint that publishes actual execution preflight, node progress, completion and failure events. Existing JSON approval/decline API remains compatible. Client disconnect cancellation propagates through the task executor to the active studio adapter.
- **UI:** The Jinky creative task panel displays a live Agent Flow timeline from server events and offers a Stop task control. It identifies the actual stage/node and completion count; no simulated agent activity is shown.
- **Coverage:** Local HTTP integration test uses a registered test capability/executor to verify streamed preflight, executor progress and result payload.
- **Limits:** This is the first one-node Image Studio workflow surface, not the full multi-agent canvas, persistent job queue/recovery or telemetry for every studio. No live ComfyUI generation or Windows UI runtime acceptance claimed.
- **Next:** Build multi-node graph presentation and persistent cancellable task/job records; then expand direct studio adapters and managed-file/Git operations.


## Phase 23 — live ComfyUI VRAM preflight (v1.6.180, 2026-12-18)

- **Implemented:** Added optional engine-specific resource probes to capability metadata. Image Studio's probe reads the existing read-only ComfyUI `/system_stats` adapter and reports measured GPU name, total VRAM and free VRAM. Execution preflight samples this after capability health and before dispatch.
- **Safety:** Known insufficient free VRAM blocks dispatch. Missing device/free-memory fields remain unknown and warn; no configured model size or target-hardware assumption is substituted. The probe does not queue work, upload files, switch models or purge VRAM.
- **Coverage:** Test asserts Image Studio resource-probe registration and a low-VRAM injected provider prevents executor invocation. Ubuntu/Windows CI required.
- **Limits:** First ComfyUI device only; no provider for SD WebUI Forge, ACE-Step, MusicGen, Blender or other engines, and no resource reservation/queue for concurrent jobs. No live local GPU acceptance claimed.
- **Next:** Add per-engine probes and multi-GPU selection, then persistent resource-aware job lifecycle and the remaining studio adapters.


## Phase 23 — persistent task history foundation (v1.6.181, 2026-12-18)

- **Implemented:** Every approved task gets a UUID job record persisted before executor dispatch. Local list/detail endpoints expose recent jobs and ordered lifecycle events. Jinky UI shows recent history and refreshes after task completion/failure.
- **Data minimisation:** Stores generic summary, capability/node IDs, timestamps, state, completed IDs and up to 300 progress events. Does not persist prompts/inputs, base64 output or generated file bytes; shared outputs remain in Creative Asset Registry.
- **Retention:** Keeps up to 100 completed/recent records; running jobs are not pruned. Atomic temp-file/rename persistence and per-job mutation serialization avoid progress-event loss.
- **Limits:** No background queue, restart resumption, stale-running reconciliation or cross-process lock yet. Hosted Ubuntu/Windows CI required.
- **Next:** Add stale-job reconciliation and cancellation recovery, then multi-node Agent Flow graph view and durable task queue semantics.


## Phase 23 — interrupted task reconciliation (v1.6.182, 2026-12-18)

- **Implemented:** Persistent job records include the originating server process ID. Reading a job marked running from a different process reconciles it to failed with `server-restarted`, records that the final engine state could not be confirmed and persists the terminal event.
- **Safety:** Does not claim the external engine was cancelled, does not retry or kill processes, and tells the user to inspect the studio before retrying. Current-process jobs remain running.
- **Coverage:** Added a deterministic test using a persisted previous-process record; Ubuntu/Windows CI required.
- **Limits:** No continuation/resume after restart and no engine-specific reconciliation or resource reservation.
- **Next:** Add per-engine cancellation/recovery status where providers expose it, then complete multi-node Agent Flow graph and remaining studio adapters.


## Phase 23 — pannable Agent Flow graph canvas (v1.6.183, 2026-12-18)

- **Implemented:** Added a read-only SVG DAG canvas for validated task plans, using server execution order and explicit dependency edges. The user can pan the graph background, zoom and reset. Nodes display capability/operation/purpose and reflect actual server progress status.
- **Integration:** The Image Studio approval preview renders the graph and updates it from SSE task events. The pure layout function supports multiple layers and fan-in/fan-out graphs.
- **Coverage:** Deterministic layout tests cover dependencies, sibling placement, edges and empty/unknown dependencies; Ubuntu/Windows CI required.
- **Limits:** Current planner still creates one Image Studio node; no node editing/reconnection, agent-role planning, resource lanes, replay or multi-run compare. No browser/desktop visual acceptance claimed.
- **Next:** Add graph editing and multi-node plan generation/approval, then specialist role planning and studio adapters.


## Phase 23 — exclusive GPU task coordination (v1.6.184, 2026-12-18)

- **Implemented:** A process-wide FIFO lease serializes task nodes whose registered capability declares `exclusiveGpu`. The task executor acquires before calling the handler and releases in a `finally` block.
- **Fairness/cancellation:** Waiting nodes preserve FIFO order, emit a waiting progress event, can be cancelled through the existing request abort signal and have a ten-minute maximum queue wait. Queue timeout is reported as a resource-unavailable task error.
- **Isolation:** CPU/non-exclusive tasks do not take the lease. Existing measured resource preflight and capability health probes remain unchanged.
- **Limit:** The lock is scoped to one PanelForge server process; multiple PanelForge processes or independently launched engines are not coordinated by this primitive.
- **Next:** add provider-level GPU reservation/queue visibility where supported, continue multi-node Agent Flow authoring and specialist roles, then expand studio adapters and managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — user-authored multi-step Agent Flow plans (v1.6.185, 2026-12-18)

- **Implemented:** Jinky can now author a one-to-four-node sequential Image Studio graph. Each node has its own prompt and an explicit dependency on the previous node. Users can add/remove steps and review the complete graph/prompt set before approval.
- **Execution:** Reuses the same validated one-use task approval gateway and existing Image Studio executor for each node. The server runs nodes sequentially; each result is registered as a shared asset. The UI aggregates all previews/assets and task history retains the plan summary.
- **Safety:** Prompt input is bounded to 6000 characters per node; maximum four nodes. No model-generated plan execution, no parallel GPU work, no new engine route and no implicit approval.
- **Next:** add specialist-role plan proposals that emit inert validated graph data; then support multi-studio nodes only when a direct executor, tests and explicit approvals exist. Follow with graph editing/reconnection and managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending; no live generation or visual desktop acceptance claimed.


## Phase 23 — approved, version-backed workspace editing (v1.6.186, 2026-12-18)

- **Implemented:** Existing managed text files can be edited through a separate `workspace.update` tool. The Jinky Workspace Browser shows the selected file and opens an edit panel.
- **Optimistic concurrency:** Update preparation captures the current SHA-256. Execution rechecks it under a per-file write lock; if the file changed since preview, the update is rejected and the user must reload/review.
- **Version safety:** Before replacement, prior text and its verified hash are stored as a version record in managed project history. The new file is staged beside the target and atomically renamed. Writes are never retried automatically.
- **Access controls:** 128 KB text limit, allowlisted text extensions, sensitive credential/key exclusions, local-only API and one-use explicit approval. Realpath/symlink containment and cancellation checks remain in force.
- **Backup/restore:** Project ZIP export/import includes validated workspace version records and remaps them to the restored project ID.
- **Next:** add separately approved copy/move/rename and quarantine delete, then explicit folder grants and bounded upload/download/transfer workflows with checksums. Git mutation/recovery and final-stage CUA remain later gates.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — approved no-overwrite workspace copy (v1.6.187, 2026-12-18)

- **Implemented:** The Workspace Browser can copy an existing managed text file to a new relative path within the same project. Source content is read from the exact previewed SHA-256; stale source versions are rejected.
- **Destination safety:** Destination parent must exist; destination uses exclusive create-only semantics. Existing content is never overwritten. A failed attempt does not remove a pre-existing destination.
- **Approval:** Copy requires a distinct one-use approval ticket and confirmation. The original file is unchanged.
- **Limits:** Allowlisted text extensions, 128 KB maximum, realpath/symlink containment, sensitive credential/key exclusions, no automatic write retry.
- **Next:** approved move/rename with source-version preservation, then reversible quarantine delete and restore; afterwards explicit folder grants and bounded upload/download/transfer workflows.
- **Validation:** hosted Ubuntu/Windows CI pending.


## Phase 23 — approved managed workspace move and rename (v1.6.188, 2026-12-18)

- **Implemented in this branch:** Workspace Browser supports moving a selected file to another existing folder and renaming it within its current folder.
- **Approval:** Both actions carry the source preview SHA-256 and require a separate project-bound one-use approval. Direct write execution remains forbidden.
- **No-overwrite/recovery boundary:** Destination creation is exclusive. The source inode and hash are rechecked before unlink; if verification fails, the original is retained and only the newly created destination is cleaned up.
- **Limits:** Allowlisted regular text files under 128 KB; same project workspace; existing destination parent; sensitive paths, links, directories, hidden/parent/absolute paths and cross-project operations rejected.
- **Next:** reversible quarantine delete and restore with durable metadata, approval, retention and recovery tests. Then folder grants and bounded import/export.
- **Validation:** Hosted Ubuntu/Windows CI pending.


## Phase 23 — approved reversible workspace quarantine and restore (v1.6.189, 2026-12-18)

- **Implemented in this branch:** The Workspace Browser can move a selected text file into recoverable quarantine and list retained records; restore puts it back at the original path.
- **Approval:** Quarantine and restore each require separate project-bound one-use approval tickets. Direct tool execution remains read-only except for quarantine metadata listing.
- **Durability and integrity:** File contents, source path, timestamp, mode, size and SHA-256 are written to managed project history before source unlink. Restore validates the record and file hash, creates the destination exclusively and removes the record only after verification.
- **No overwrite:** An existing original path blocks restore. Missing original folders must be recreated by the user first. No permanent, recursive or directory deletion.
- **Bounds:** Allowlisted regular UTF-8 text files under 128 KB; maximum 500 quarantine records per project.
- **Portable backups:** Quarantine records are validated on export/import and rebound to the restored project's new ID.
- **Next:** Add project-folder creation with explicit grants and then bounded import/export. Git delivery/recovery and final-stage CUA remain later gates.
- **Validation:** Ubuntu and Windows CI passed, including TypeScript, regression suites and production build (run 50235806858). PR #30 merged to main.

 
## Phase 23 — approved managed workspace folder creation (v1.6.190, 2026-12-18)

- **Implemented:** The Workspace Browser can create exactly one folder inside the active project's managed workspace. The parent folder must already exist; nested parent creation is not recursive. Existing folders are not reused or overwritten.
- **Approval:** `workspace.mkdir` is a project-write tool with a local-only, project-bound, one-use approval ticket. Direct execution remains read-only; the confirmation summary identifies the path and explicitly states that no recursion or overwrite occurs.
- **Path safety:** Relative paths only; hidden, parent, absolute, sensitive, reserved build/cache and Windows device-name segments are rejected. Parent traversal uses managed-root realpath/symlink checks. Folder creation uses exclusive non-recursive filesystem semantics and the existing workspace write lock.
- **Discovery:** `workspace.list` now returns bounded folder paths as well as files (500 combined entries, five levels deep), so empty folders are visible in the Workspace Browser.
- **Portable backups:** Project archive manifests now carry optional validated `folders` metadata. Empty workspace folders survive export/import; old schema-version-1 backups without this field remain supported. Import rejects traversal, hidden/reserved paths, file/folder collisions and excessive folder counts.
- **Tests:** Workspace primitive and listing, runner validation/dispatch, direct-write denial, one-use HTTP approval/replay rejection, and empty-folder project backup/restore.
- **Limits:** No recursive folder creation, folder move/rename/delete, arbitrary filesystem access, upload/download or external transfer.
- **Next:** Bounded workspace file import/export with strict formats, size limits, checksums and explicit approval; keep external network transfer and shell access excluded pending separate design.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## Phase 23 — approved bounded workspace text import and export (v1.6.191, 2026-12-18)

- **Import:** The Workspace Browser accepts a user-selected local UTF-8 text file up to 128 KB and imports it to a chosen relative path inside the active project workspace.
- **Approval and no-overwrite:** `workspace.import` is a project-write tool requiring a local-only, project-bound, one-use approval. The confirmation summary shows destination, byte size and SHA-256. Import creates a new file only; the parent must already exist and existing files are never overwritten.
- **Export:** `workspace.export` is a local-only read tool available only through the explicit user action. It exports a selected regular UTF-8 text file under 128 KB. The server computes SHA-256 from exact stored bytes and requires it to match the preview hash; the browser independently verifies the digest before initiating the download.
- **Formats and boundaries:** Reuses the strict allowlist of text extensions. Relative workspace paths only; symlinks, hidden/sensitive/parent/absolute paths, Windows device names, unsupported/binary files and files over 128 KB are rejected. No arbitrary local path access or server-side directory browsing.
- **Network boundary:** File selection and download occur in the user's browser. No external upload service, remote transfer, shell, executable-code or automatic background import/export is added.
- **Tests:** Import validation and create-only semantics, exact UTF-8 content and checksum, export size/encoding bounds, direct-write denial, one-use approval/replay rejection and local export route.
- **Next:** Design bounded Git delivery/recovery around reviewable diffs and explicit per-operation approval. Keep push, merge, branch deletion and remote mutation gated; no model-generated shell or arbitrary command execution.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## Phase 23 — Jinky local Git repository binding and read-only preflight (v1.6.192, 2026-12-18)

- **Implemented in source:** A separate project-bound local Git repository binding registry and local-only API for explicit folder linking, binding inspection, read-only preflight and unlinking.
- **Path and process safety:** Only folders inside the current user's home directory or administrator-configured `JINKY_GIT_ALLOWED_ROOTS` are eligible. PanelForge's own application directory, sensitive system/credential folders and symlink selections are blocked. Git runs through a fixed executable and argument arrays with no shell or model-generated commands, disabled prompts/global config, bounded output/concurrency, a ten-second timeout and cancellation when the client disconnects.
- **Preflight:** Reports canonical repository identity/path, branch/HEAD, credential-redacted remote, upstream, local ahead/behind counts, staged/unstaged/untracked/conflict counts, shallow state and merge/rebase/cherry-pick state. Branch protection and remote permission remain Unknown; no remote request is made.
- **UI:** Added Local Git repository panel to Jinky Project Workspace, project-history events and a Live Action Feed. Unlinking removes only the binding record and leaves repository files unchanged.
- **Strict boundary:** No fetch, stage, commit, push, PR creation, merge, reset, clean, checkout, stash, shell or arbitrary command execution. G2 reviewable diff preparation, G3 remote delivery and G4 recovery remain unimplemented.
- **Validation:** Dedicated tests added to Ubuntu/Windows CI; PR-head CI pending. No local lint/build or actual Windows desktop acceptance claimed.
- **Dependencies/models/downloads/transfers:** None.


## Phase 23 — G1 Git repository preflight follow-up (v1.6.193, 2026-12-18)

- **UI acceptance alignment:** The Local Git Repository Live Action Feed now appends events oldest-to-newest and exposes the active stage, measured elapsed time while an operation is running, severity, expandable details, Clear and Collapse/Expand controls.
- **Remote redaction hardening:** Recognised HTTP(S), SSH and Git remote formats retain only safe host/repository identity with credentials and query fragments removed. Unsupported or malformed transport formats now display a generic redacted label instead of the raw value.
- **Tests:** Added a regression case for an unsupported custom remote containing a token-like query value.
- **Validation:** The earlier PR-head Ubuntu/Windows run passed before this follow-up. Re-run PR-head CI after these changes; do not treat G1 as fully accepted until the separate actual-Windows runtime check is completed.
- **Next:** Complete G1 CI/review and Windows acceptance; only then begin G2 reviewable diff preparation. G3 delivery and G4 recovery remain deferred.


- **Privacy hardening (v1.6.193):** The absolute local repository path remains in the local-only binding and local UI, but is no longer copied into portable Jinky project-history events. History records only the repository name, opaque identity, selected remote name and read-only status.

## Phase 23 — G1 Git preflight hosted validation and merge checkpoint (v1.6.194, 2026-12-18)

- PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; merged PR head: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed on the exact merged PR head. Both Ubuntu and Windows jobs passed TypeScript validation, the dedicated Jinky local Git preflight suite, configured regression tests and production build.
- G1 source remains local-only and read-only. G2 diff review/staging, G3 remote delivery and G4 recovery are not implemented.
- **Outstanding:** Actual interactive Windows desktop acceptance (Git executable discovery, allowed folder binding, read-only preflight, redaction and Live Action Feed) must still be performed and recorded. Hosted CI does not satisfy this runtime gate.
- **Next:** Complete G1 Windows runtime acceptance. Begin G2 only after that gate is satisfied.

## Phase 23 — G1 hosted validation and roadmap-wide desktop acceptance plan (v1.6.195, 2026-12-18)

- PR #35 merged to `main` as `453e86671df922c56601b46ffd930e1a35abaad9`; exact tested head: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed Ubuntu and Windows on that exact head, including TypeScript, G1 preflight tests, configured regression suites and production build.
- **User decision:** Defer all hands-on desktop/runtime testing, including G1 Windows acceptance, until the complete PanelForge roadmap build is finished. This is a sequencing deferral, not a failed test or a blocker to subsequent approved implementation phases.
- **Next implementation:** Proceed with G2 bounded diff preview/review and explicit approval-controlled staging. Continue G3 and G4 as separate scoped increments after G2, retaining all automated tests, Ubuntu/Windows CI and approval/state-integrity gates.
- **Final acceptance:** At roadmap completion, execute the consolidated desktop acceptance checklist across the completed workflows and record observed outcomes. Do not claim runtime acceptance before then.
- **Scope boundaries:** G2 must not silently expand into G3 remote push/PR/merge or G4 recovery. No force-push, destructive reset/clean or implicit staging.

## Phase 23 — Jinky G2A bounded local diff preview (v1.6.196, 2026-12-18)

- **Implemented on feature branch:** Local-only endpoints discover eligible tracked text changes and eligible untracked UTF-8 text candidates; user must explicitly select untracked files before they appear in the preview.
- **Preview safety:** Hidden/secret/credential paths and likely secret-bearing content, unsupported, binary, symlink, non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB per diff, 256 KB total, and 128 KB for each selected untracked source file.
- **Stale-state protection:** Preview expires after two minutes and is bound to repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The state is rechecked after preview generation. Repositories with configured external clean/smudge/process filters are rejected before inspection to avoid executing filter commands.
- **UI:** Local Git panel offers candidate discovery, explicit tracked/untracked selection and expandable per-file diff review. Preview is read-only; no staging or commit occurs.
- **Automated tests:** Added dedicated G2A suite and Ubuntu/Windows workflow step. CI pending for this branch.
- **Next:** G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. No stage-all, commit execution, remote push/PR/merge or recovery in G2A.

## Phase 23 — Jinky G2A bounded local diff preview (v1.6.196, 2026-12-18)

- **Implemented on feature branch:** Local-only endpoints discover eligible tracked changed paths and untracked files; the user explicitly selects both tracked and untracked files before they appear in the preview.
- **Preview safety:** Hidden/secret/credential, unsupported, binary, symlink, non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB per diff, 256 KB total, and 128 KB for each selected untracked source file.
- **Stale-state protection:** Preview expires after two minutes and is bound to repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. The state is rechecked after preview generation.
- **UI:** Local Git panel offers candidate discovery, explicit untracked selection and expandable per-file diff review. Preview is read-only; no staging or commit occurs.
- **Automated tests:** Added dedicated G2A suite and Ubuntu/Windows workflow step. CI pending for this branch.
- **Next:** G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. No stage-all, commit execution, remote push/PR/merge or recovery in G2A.

## Phase 23 — G2A merged; G2B explicit staging approval in progress (v1.6.197, 2026-12-18)

- **G2A merged:** PR #37 is in `main` as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu/Windows run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, configured test suites and production build.
- **G2B branch:** `phase-23/jinky-git-stage-approval` implements one-use, project/repository-bound approval for staging only explicitly previewed paths, followed by a reviewed commit-message preparation record.
- **Staging safety:** Two-step prepare/approve; ticket expires no later than preview expiry; revalidate HEAD, index/worktree fingerprints, binding identity and selected file snapshots; stale ticket consumed and rejected. Only literal pathspecs for approved paths are passed to `git add --`.
- **Bounds:** 5 MB per selected tracked file, 20 MB total staging payload; selected untracked files retain the 128 KB G2A limit. No stage-all.
- **Commit preparation:** Stores a 10-minute in-memory draft. No commit is created and no remote operation occurs.
- **Automated validation:** Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending for G2B.
- **Next:** Validate and merge G2B. Then proceed to G3 remote delivery, followed by G4 recovery, each separately gated. Desktop/runtime acceptance remains deferred until full roadmap completion.


## Phase 23 — G2B merged and hosted-CI validated (v1.6.198, 2026-12-18)

- **Merged:** PR #38, [Phase 23 G2B: one-use Git staging approval](https://github.com/Whippet-UK/PanelForge/pull/38), merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Exact tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`; [run 50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed Ubuntu and Windows TypeScript, configured test suites and production build.
- **Capability:** Two-step, project/repository/binding-bound one-use approval for staging only explicitly selected literal paths from a valid G2A preview. Stale repository state or selected-file changes reject the approval. Decline consumes the ticket without a write.
- **Commit preparation only:** A reviewed one-line commit subject and 10-minute in-memory preparation record are produced; `commitCreated: false`. No commit or remote operation occurs.
- **Limits:** 5 MB per selected tracked file, 20 MB total selected staging payload, and 128 KB per selected untracked source file. No stage-all.
- **Validation correction:** Initial CI exposed a test-only double-read of response bodies; assertions were corrected and the exact final head passed both platforms.
- **Next:** G3 remote delivery, implemented as a separate scoped increment. G4 recovery remains separate. Desktop/runtime acceptance stays deferred until the full roadmap build.


## Phase 23 — G3A public GitHub remote preflight (v1.6.199, 2026-12-18)

- **Implemented on branch:** `phase-23/jinky-git-remote-preflight`.
- **Scope:** Separate read-only endpoint verifies the identity and advertised HEAD of a public GitHub repository. Supports canonical HTTPS, standard SSH and SCP-style GitHub URLs.
- **Credential safety:** Rejects embedded URL credentials, query/hash and non-GitHub hosts. Remote inspection uses anonymous HTTPS only with `credential.helper=`, TLS verification enabled, redirects disabled and all non-HTTPS protocols denied. Fails closed if local Git config contains URL rewrites, HTTP credential headers, proxy/cookie/client-certificate settings or included config.
- **No mutation:** Uses bounded `git ls-remote --symref --exit-code`; does not fetch, update refs, stage, commit, push, create PRs or merge.
- **Result:** Returns canonical GitHub owner/repository, symbolic default branch, remote HEAD SHA and whether local HEAD matches. Branch protection and remote write permission remain Unknown; every write capability is false.
- **Tests:** Added route coverage for HTTPS/SSH normalization, remote HEAD parsing, embedded-credential rejection, unsupported hosts, unsafe local HTTP configuration, local-state preservation and local-request enforcement. Existing local Git repository CI step covers the G3A tests on Ubuntu and Windows.
- **G3B remains gated:** Authenticated remote writes and policy inspection are not implemented. A secure credential-provisioning model must be selected and reviewed before any push/PR/merge capability can be enabled.


## Phase 23 — G3A merged and hosted-CI validated (v1.6.200, 2026-12-18)

- **Merged:** PR #40 merged to `main` as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Exact tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`.
- **Hosted CI:** [Run 50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed Ubuntu and Windows TypeScript validation, all configured test suites (including the combined local/remote Git preflight tests) and production build.
- **G3A:** Anonymous public GitHub remote identity and symbolic HEAD inspection. Credential helpers disabled; HTTPS-only; TLS verified; redirects disabled; unsafe local config and embedded URL credentials rejected. No fetch or write.
- **G3B:** Authenticated remote write operations are not implemented. Branch protection and remote permission remain Unknown. A secure credential flow and authenticated policy inspection are mandatory before push/PR/merge.
- **G4:** Recovery remains a later separate increment. Desktop acceptance remains deferred until complete roadmap build.

## Phase 23 — G3B-1 authenticated GitHub policy preflight (v1.6.201, 2026-12-18)

- **Implemented on feature branch:** Fine-grained PAT authentication for the explicitly linked GitHub repository, using a local-only API route and an in-memory session bound to project, repository binding and remote identity.
- **Credential lifetime:** Maximum 10 minutes, auto-deleted at expiry, explicit revoke, and cleared on repository unlink. No token persistence, history, settings, Git config, URL, logs or UI echo; responses use no-store.
- **Policy checks:** Authenticated repository identity/default branch and account push permission; read-only branch SHA, protection and active ruleset checks. Unknown/404/denied policy responses fail closed rather than being interpreted as unprotected.
- **Private repositories:** Unlike anonymous G3A, authenticated G3B-1 obtains the default-branch head through the GitHub API and does not require anonymous `git ls-remote`; public and private GitHub repositories are supported.
- **UI:** Password input for fine-grained token, explicit token permission guidance, authenticated policy result and clear-session control. Token is cleared from the input immediately on submission.
- **No remote writes:** This increment does not create commits/branches, push, open PRs, merge or delete branches. All write capability flags remain false.
- **Tests added:** Token never echoed or persisted in returned payload; authenticated headers/redirect policy; exact repository and push permission; branch policy fail-closed; local-only route; explicit session revoke; local worktree unchanged.
- **Validation:** Source and tests committed to feature branch; hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime test performed.
- **Dependencies/models/downloads/transfers:** None.
- **Next:** Review current branch CI, correct findings, then deliver G3B-1 through PR. G3B-2 remains safe branch push and PR creation under a separate one-use approval; merge remains a later separately approved operation.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## Phase 23 — G3B-1 merge and hosted validation (v1.6.202, 2026-12-18)

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu/Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured tests and production build.
- **G3B-1 complete:** Fine-grained PAT input, 10-minute memory-only session, authenticated GitHub repository/default-branch/policy preflight, private repository support, UI and mock API coverage.
- **No remote writes:** Push, commit, branch, PR, merge and branch deletion remain disabled. Token Contents write and Pull requests write scopes remain unverified.
- **Next:** G3B-2 explicitly approved delivery branch push and PR creation; merge remains separately scoped.

## Phase 23 — G3B-2 approval-gated branch and PR delivery (v1.6.203, implementation in progress)

- Add local-only one-use delivery approval bound to the authenticated session, repository binding, commit-preparation record, exact local HEAD, index/worktree fingerprints, selected staged paths, reviewed subject, generated delivery branch and default base branch.
- Require local named default branch HEAD to equal authenticated remote default-branch SHA. Reject divergent or stale local/remote state rather than silently omitting local commits or changing the default branch.
- Create a GitHub commit from exact selected staged index blobs through the Git Data API, create a dedicated `panelforge/delivery/...` ref and open a PR against the default branch. Do not change local HEAD or update the remote default branch.
- Revalidate repository identity, push role, remote head, branch protection/rulesets, selected remote, local state and staged paths immediately before writes. Fail closed when delivery-branch rules apply or policy cannot be read.
- Contents write and Pull requests write token grants remain unverified by read-only checks. Handle denied writes explicitly; do not blindly retry non-idempotent ref/PR writes. If the branch exists but PR creation is unconfirmed, retain the branch and expose a compare link.
- No merge, default-branch push, force-push, branch deletion or G4 recovery. Desktop acceptance remains deferred until the complete roadmap build.
- Source, UI and tests are being prepared on `phase-23/jinky-git-delivery-branch-pr`; Ubuntu/Windows CI and PR review are pending.

## Phase 23 — G3B-2 merged: approved delivery branch and PR creation (v1.6.203, 2026-12-18)

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Validation:** Exact PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- G3B-2 creates a remote GitHub commit from exact selected staged blobs, a dedicated `panelforge/delivery/...` branch and a PR against the default branch, all under a one-use approval. Local HEAD and remote default branch are not changed.
- Exact staged content hashes are captured during the original staging approval and rechecked before remote delivery. Extra staged paths, stale state, unsupported modes, binary/secret-like content and active delivery-branch rules fail closed.
- No PanelForge default-branch push, PR merge, force-push or branch deletion capability. Next G3 increments must separately add safe fast-forward delivery, check/review-aware merge and explicit cleanup. G4 recovery remains separate.

````


## docs/project/PROJECT_ISSUES_AND_FIXES.md

````text
# Project issues and fixes

Additive record. Prior entries remain in git history.

## GIF-STORY-001 — Procedural fallback / ComfyUI offline (2026-12-15)

- **Symptom**: GIF Story Generate Panel shows green concentric procedural art; UI reports Procedural Fallback (ComfyUI Offline).
- **Evidence**: `gif-story-maker/backend/ai_engine.py` falls back when ComfyUI at `127.0.0.1:8188` is offline; Gina hosts ComfyUI under `C:\\Gina_AI`.
- **Attempted fix (v1.6.87)**: Added Start GIF Story Services toolbar + server `/api/gif-story/services/start` to launch Gina ComfyUI; App wiring via bootstrap self-heal.
- **Status**: **Attempted / unconfirmed** — awaiting user runtime confirmation that the button starts ComfyUI and real panels generate.

## GIF-STORY-002 — "Windows cannot find '-'" when starting ComfyUI (2026-12-15)

- **Symptom**: Clicking Start GIF Story Services pops a dialog titled "-": *Windows cannot find '-'. Make sure you've typed the name correctly.*
- **Root cause**: `spawn('cmd.exe', ['/c','start','"<title>"', ...])` — Node re-quotes each argv entry on Windows (embedded quotes become `\"`), which cmd does not understand, so `start` mis-parses the title/program. The earlier "empty title" attempt (`'""'` as a JS string) is mangled the same way.
- **Fix**: build the command line ourselves and pass it with `windowsVerbatimArguments: true`: `cmd /d /s /c "start "ComfyUI" /D "<dir>" cmd /k "<Start_ComfyUI.bat>""`. Applied in `server.ts` bootstrap, `scripts/apply-gif-story-services.mjs` and `scripts/server.gifstory-services.patch` (the latter two previously re-introduced the bug when run).
- **Status**: Patcher output verified to parse/apply; **not run on Windows** — awaiting user runtime confirmation.

## GIF-STORY-003 - Generated panels were stills, not animation (2026-12-15)

- **Symptom**: Prompt "a whippet turns its head and winks" produced one static image; badge in the studio header kept saying "Procedural Fallback (ComfyUI Offline)" after ComfyUI was ready.
- **Root cause**: `ai_engine._try_comfyui_generate` is a single-frame txt2img workflow (`batch_storyboard`/`continue_panel` also forced `media_type: image`). Motion presets are only ffmpeg zoom/pan at export. The header badge read a health snapshot taken once at page load.
- **Fix**: after the still, `_try_comfyui_animate` uploads it to ComfyUI and runs LTX-Video image-to-video (LTXVImgToVideo + distilled 8-step sigmas, core nodes only), encodes the frames to MP4 with ffmpeg and returns a `video` panel. If anything fails the still is kept and `animation_error` is shown in the UI. Bridge timeouts for generation raised (3 min -> 15 min / 60 min). Studio polls health every 6 s.
- **Config**: `GIFSTORY_ANIMATE`, `GIFSTORY_ANIM_SECONDS`, `GIFSTORY_ANIM_FPS`, `GIFSTORY_ANIM_LONG_SIDE`, `LTXV_CHECKPOINT`, `LTXV_TEXT_ENCODER`, `LTXV_SIGMAS` (see `.env.example`).
- **Status**: Verified against a mock ComfyUI (workflow wiring, upload, frame fetch, MP4 encode, fallback path). **Not yet run against the real ComfyUI / RTX 3070 Ti** - awaiting user confirmation. Needs a T5 text encoder in `models/text_encoders`.

## GIF-STORY-004 - Stop services, ComfyUI terminal would not close, no visibility into generation (2026-12-15)

- **Symptoms**: no way to stop ComfyUI from the app; Ctrl+C in the ComfyUI window did not close it; nothing showed what the pipeline was doing.
- **Root causes**: (1) the launcher used `cmd /k`, which deliberately keeps the window open after ComfyUI exits, and a .bat prompts "Terminate batch job (Y/N)?" on Ctrl+C; (2) ComfyUI was started detached, so PanelForge kept no handle on it; (3) the bridge only returns one JSON result per call, so nothing could stream.
- **Fix**: new `gif-story-services.ts` module (wired in by `scripts/gif-story-patch-lib.mjs`):
  - ComfyUI runs as a *managed hidden process*; Stop Services kills the whole process tree (`taskkill /T /F`), with a safe fallback that finds the python process listening on port 8188. PanelForge also kills it on Ctrl+C / console close / exit (and now exits within 2 s of Ctrl+C).
  - Live stream (`GET /api/gif-story/live/stream`, SSE): ComfyUI console output, node-by-node progress and step counts, live latent previews (ComfyUI websocket, `preview_method: auto` sent with each prompt), and engine stages (still / animate / encode) posted by the Python bridge to `/live/ingest`.
  - UI: Stop Services, Cancel Generation (ComfyUI `/interrupt` + queue clear; the engine aborts cleanly instead of falling back to a placeholder), and a Live drawer (preview, progress, stage chips, filterable log).
- **Config**: `GIFSTORY_COMFY_CONSOLE=1` for a visible console window; live previews/steps need Node.js 22+ (built-in WebSocket).
- **Status**: Verified against mock ComfyUI (websocket/SSE/preview), a fake ComfyUI process (start, log capture, stop, Ctrl+C cleanup) and the real PanelForge server booted through the bootstrap. **Not yet run on Windows with the real ComfyUI** - awaiting user confirmation.

## LAUNCHER-001 — Windows launch runs bootstrap restore and exits with `EADDRINUSE: 0.0.0.0:3000` (2026-12-16)

- **Symptom**: Running `Start-PanelForge.bat` prints `[bootstrap] App.tsx GIF Story Start toolbar ready ...`, `[bootstrap] Restoring server.ts ... Restarting...`, and then crashes with `Error: listen EADDRINUSE: address already in use 0.0.0.0:3000` (`Exit code 1`).
- **Evidence / Root cause**:
  1. Local `C:\PanelForge\server.ts` still contained the legacy `Temporary bootstrap` stub (`server.bootstrap-backup.ts`), which overwrote `server.ts` from older GitHub SHA `4574114f...` and spawned a child `tsx server.ts` process.
  2. Another `node.exe` / PanelForge instance was already listening on port `3000`, while `Start-PanelForge.bat` did not check or clear stale Node listeners on port `3000` before `call npm run dev` and `server.ts` had no `httpServer.on('error', ...)` handler.
- **Attempted fix (v1.6.91)**:
  - Updated `Start-PanelForge.bat` (`:open_browser`) to warn if `server.ts` contains `Temporary bootstrap` and to inspect TCP port `3000` before `npm run dev` — automatically stopping stale `node` listeners on port `3000` or aborting cleanly with the conflicting process name/PID if held by another app.
  - Added an `httpServer.on('error', ...)` handler in `server.ts` to log a clear port-in-use message and exit cleanly instead of throwing an unhandled `EventEmitter` exception.
- **Affected files**: `Start-PanelForge.bat`, `server.ts` (`v1.6.91`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing the updated files into `C:\PanelForge` (replacing the old bootstrap `server.ts`) and re-testing `Start-PanelForge.bat` on Windows.

## APP-001 — Browser opens `http://localhost:3000` with title and dark background, but UI is completely blank (2026-12-16)

- **Symptom**: After syncing updated files into `C:\PanelForge`, `http://localhost:3000` loads `index.html` (`PanelForge Telemetry` tab title and dark `#0A0C10` canvas) with an empty blank screen and no error banner.
- **Evidence / Root cause**: `src/App.tsx` in the repository was still the truncated 493-line stub ending in `return null;` (`// NOTE: remainder of App.tsx continues unchanged from repository main...`). Previously, the legacy `server.ts` bootstrap stub had masked this by downloading `4ec96918335ce0f90cbd81ce8dc61f96138e2273/src/App.tsx` at server startup; once `server.ts` was updated to the real server, `src/App.tsx` remained `return null;` so React mounted nothing.
- **Attempted fix (v1.6.92)**: Restored the full 989-line `src/App.tsx` (via `scripts/fix-app-gif-toolbar.mjs` from commit `4ec96918335ce0f90cbd81ce8dc61f96138e2273`, preserving `GifStoryServicesToolbar` and `JinkyServiceWorkspace` routing).
- **Affected files**: `src/App.tsx` (`v1.6.92`).
- **Status**: **Attempted / unconfirmed** — awaiting user copying the restored `src/App.tsx` into `C:\PanelForge\src\App.tsx` and confirming the UI renders in the browser.

## VOICE-001 — Jinky runs and shows sidecar online, but does not speak and Voice Mode started off (2026-12-16)

- **Symptom**: After loading Jinky (`llama-server.exe` `Ready`), the user still had to click `Voice Mode` manually, and Jinky still did not speak; the Local Voice Sidecar card showed green `Online` alongside small text `Install Python packages: pip install kokoro-onnx faster-whisper numpy`.
- **Evidence / Root cause**:
  1. `tools/jinky_voice_sidecar.py` reported `ttsReady: false` (`kokoro_onnx` / `numpy` not installed in the resolved `python` interpreter — user synced updated files without re-running `Install-PanelForge.bat`, or packages lived in another Python such as `py -3`), yet `JinkyServiceWorkspace.tsx` displayed green `Online` instead of an amber setup warning and had no in-app installer button.
  2. `readStoredVoiceMode()` defaulted `voiceMode` to `false` and persisted `'false'` to `localStorage` on first visit, forcing users to press `Voice Mode` manually even after starting Jinky.
- **Attempted fix (v1.6.93)**:
  - Defaulted `voiceMode` to ON (`panelforge.jinky.voice-mode.v2 !== 'false'`) and ensured the CPU voice sidecar auto-starts whenever Jinky LLM is already active/loading (respecting manual stop).
  - Updated `server.ts` to probe `JINKY_VOICE_PYTHON` / `.venv-voice` / `venv` / `python` / `py -3` for `kokoro_onnx` and added `POST /api/jinky/voice/install` (`pip install --upgrade kokoro-onnx faster-whisper numpy` + automatic sidecar restart).
  - Updated `JinkyServiceWorkspace.tsx` to show an amber `Setup required` state when `!ttsReady` with one-click **Install Voice Packages** and **Test Voice** buttons, and updated `Install-PanelForge.bat` (`[5b/7]`) with `py -3` fallback and strict post-install import verification.
- **Affected files**: `server.ts`, `src/utils/jinkyVoice.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `Install-PanelForge.bat` (`v1.6.93`).
- **Status**: **Confirmed fixed** together with **VOICE-002** (`Install Voice Packages` installed Python packages and user confirmed live Kokoro speech playback on Windows: `"ok she is talking now"`).

## VOICE-002 — `/api/jinky/tts` and `/api/jinky/stt` silently abort before calling sidecar on Node 18+/22+/26+; no inline install/test feedback (2026-12-16)

- **Symptom**: After clicking `Install Voice Packages` (`Test Voice` button appeared), clicking `Test Voice` or sending a prompt produced no speech audio and no visible error; user also saw no visible progress/result feedback inside the Local Voice Sidecar card during install.
- **Evidence / Root cause**:
  1. Both `POST /api/jinky/tts` and `POST /api/jinky/stt` in `server.ts` attached `req.on('close', abortUpstream)`. On Node.js 18+/22+/26+ (user running Node v26.14.0), once `express.json()` finishes reading the JSON body, `req` immediately emits `'close'` while `res.writableEnded` is still `false`. That invoked `controller.abort()` before `fetch(sidecar/tts)` completed, and `if (controller.signal.aborted) return;` exited the handler without sending an HTTP response (leaving browser `fetch('/api/jinky/tts')` hanging with zero audio or error).
  2. `notice` was only rendered below the prompt composer at the bottom of the workspace, off-screen when interacting with the top Local Voice Sidecar card.
- **Attempted fix (v1.6.94)**:
  - Replaced `req.on('close', abortUpstream)` with `res.on('close', abortUpstream)` / `res.off('close', abortUpstream)` on `/api/jinky/tts` and `/api/jinky/stt`, added distinct `clientDisconnected` and `timedOut` flags (returning HTTP `504`/`503` instead of hanging), and logged upstream failures to `DebugLog`.
  - Added inline `voiceCardFeedback` inside the Local Voice Sidecar card showing pip install progress/result, `Test Voice` synthesis status, and any TTS/playback errors directly next to the controls.
- **Affected files**: `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx` (`v1.6.94`).
- **Status**: **Confirmed fixed** — user synced `v1.6.94` to `C:\PanelForge` and confirmed Kokoro speech playback works (`"ok she is talking now"`).

## GIF-STORY-005 — Separate `Live` preview/log drawer above workspace; LTX-Video preview panel appeared stuck on still frame (2026-12-16)

- **Symptom**: In GIF Story, clicking `Generate Panel` auto-opened a separate `Live` preview + console log panel above the workspace, while the original preview output panel sat paused on frame 0 even after LTX-Video finished (`media_type: "video"`, `3.04s`), leaving the user unsure whether the preview updated to the animated LTX-Video clip.
- **Evidence / Root cause**:
  1. `GifStoryServicesToolbar.tsx` auto-opened `GifStoryLiveDrawer` (separate 320px preview + log panel) instead of routing live previews and stage progress into `GifStoryStudio.tsx`'s main Program Monitor.
  2. In `GifStoryStudio.tsx`, the `<video>` element only passed `autoPlay={playing}` on initial mount with no `videoRef` or `.play()`/`.pause()`/`playbackRate`/`currentTime` sync — so when a panel mounted while `playing` was `false`, clicking **Play** advanced `playheadSec` while keeping `<video>` frozen on frame 0.
  3. `activeSegment` used `playheadSec >= s.start && playheadSec <= s.end`, locking to Panel 1 at exact boundary transitions (`playheadSec = seg.end`), and `handleGenerateFromPrompt` did not advance `playheadSec` or auto-play newly generated LTX-Video panels.
- **Attempted fix (v1.6.96)**:
  - Removed `GifStoryLiveDrawer` and the `Live` toggle from `GifStoryServicesToolbar.tsx` so it stays a compact single-row toolbar (`AI` status, `Start`/`Stop`, `Cancel`, inline stage summary).
  - Wired `useGifStoryLive` directly into `GifStoryStudio.tsx`'s original Monitor Frame Stage (showing live still/ComfyUI sampling previews, `Still` / `LTX Animate` / `MP4` stage badges, step progress bar, elapsed time, and Cancel inside the original preview panel).
  - Emitted the finished Stage 1 still URL (`_emit("preview", ...)` in `ai_engine.py`, handled in `gif-story-services.ts`) so the original monitor updates smoothly from Stage 1 still -> live LTX denoising -> final MP4.
  - Added `videoRef` + full HTML5 `<video>` play/pause/`playbackRate`/`currentTime` + Ping-Pong loop sync, fixed `activeSegment` boundary matching, added auto-jump & auto-play on generated `video` panels, and added truthful `LTX-Video MP4 · Playing/Paused` / `Still Image` media badges plus timeline `LTX MP4` / `STILL` tags.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.96`).
- **Status**: **Attempted / unconfirmed** — awaiting user syncing updated files to `C:\PanelForge` and confirming live generation + LTX playback in the original preview panel.

## GIF-STORY-006 — ComfyUI rejects `Wan T2V` + `RIFE 2x` on `RIFE VFI` node `21` (`torch_compile`, `dtype`, `batch_size` missing) and banner labels procedural fallback as still image (2026-12-16)

- **Symptom**: Running GIF Story with `Wan2_1-T2V-1_3B_fp8_e4m3fn` and `RIFE 2x` (`v47`) triggered a ComfyUI HTTP 400 validation error on node `21`: `"node_errors": {"21": {"errors": [{"type": "required_input_missing", "details": "torch_compile"}, {"type": "required_input_missing", "details": "dtype"}, {"type": "required_input_missing", "details": "batch_size"}]}}`, causing the generator to fall back to a procedural canvas placeholder while displaying `"Panel created as a still image - animation skipped: ..."` in the warning banner.
- **Evidence / Root cause**:
  1. In `_try_comfyui_wan_t2v` (`gif-story-maker/backend/ai_engine.py`), node `21` is `RIFE VFI` (`ComfyUI-Frame-Interpolation`). `_maybe_attach_rife_vfi` built a fixed 7-key input dict (`ckpt_name`, `frames`, `clear_cache_after_n_frames`, `multiplier`, `fast_mode`, `ensemble`, `scale_factor`) without checking ComfyUI `/object_info/RIFE VFI` for newer required inputs (`torch_compile`, `dtype`, `batch_size`).
  2. In `GifStoryStudio.tsx` (`handleGenerateFromPrompt`), any panel warning without a video path used the prefix `"Panel created as a still image - animation skipped: "`, even when `ai_provider` indicated procedural fallback after an upstream Wan T2V failure.
- **Attempted fix (v1.6.100)**:
  - Added `_fill_required_defaults(info, inputs, candidates)` in `gif-story-maker/backend/ai_engine.py` to query ComfyUI `/object_info/<Node>` live required inputs, populate any missing required fields from node defaults / first combo choices / type defaults, and force `torch_compile` disabled (`False`/`off`/`disable`) to avoid Windows Triton compilation failures.
  - Updated `_maybe_attach_rife_vfi` and loader/conditioning builders (`UNETLoader`, `UnetLoaderGGUF`, `CLIPLoader`/`CLIPLoaderGGUF`, `DualCLIPLoader`/`DualCLIPLoaderGGUF`, `VAELoader`, `LTXVImgToVideo`, `WanImageToVideo`, `EmptyHunyuanLatentVideo`) to apply `_fill_required_defaults`.
  - Updated `GifStoryStudio.tsx` to prefix procedural fallback warnings with `"ComfyUI generation failed (procedural fallback shown): "`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.100`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live Wan T2V + RIFE 2x test.

## GIF-STORY-007 — Heavy models (Wan 2.1 14B / Flux) cause multi-minute step slowdowns on 8 GB GPUs due to Stage 1->2 VRAM retention & system RAM offload (2026-12-16)

- **Symptom**: `SDXL + LTX-Video` runs cleanly with no slowdown, whereas switching to heavier models (such as `Juggernaut-XL` -> `wan2.1-i2v-14b-480p-Q4_K_M`) takes ~7+ minutes for just 6/20 steps while ComfyUI logs `loaded partially; 3738.93 MB usable, 3624.86 MB loaded, 7318.37 MB offloaded` on an 8 GB RTX 3070 Ti.
- **Evidence / Root cause**:
  1. `generate_panel_media` (`gif-story-maker/backend/ai_engine.py`) did not call `/free` (`unload_models`) between Stage 1 (Still, e.g. 6.5 GB SDXL) and Stage 2 (Video), leaving ~4+ GB of VRAM occupied/fragmented (`3,738 MB usable` out of `8,192 MB`), and `DEFAULT_COMFY_SETTINGS.pre_purge_vram` defaulted to `false`.
  2. 14B parameter Wan models (`~10.9 GB` even at Q4_K_M) exceed 8 GB physical VRAM, forcing ComfyUI to stream ~7.3 GB of weights across system RAM/PCIe every sampler step—compounded by default `720px / 3s / 20 steps` presets and picking `14B` ahead of `1.3B` models.
  3. Fallback `main.py` spawning in `gif-story-services.ts` passed `--lowvram` unconditionally, and `POST /comfyui/free` returned `{ ok: true }` without `purged: true`, causing manual VRAM Purge clicks to log a warning banner.
- **Attempted fix (v1.6.101)**:
  - Added `_get_gpu_vram_mb()` and inter-stage `/free` VRAM purging (with 0.45s CUDA settle pause) inside `gif-story-maker/backend/ai_engine.py` so Stage 1's still model is unloaded before Stage 2 (`wan_i2v` / `ltxv` on <=10 GB GPUs or when `pre_purge_vram` is enabled).
  - Defaulted `pre_purge_vram` to `true`, tuned Wan/Flux presets for <=10 GB GPUs (preferring `1.3B`/`5B`, `Q4`/`Q5`/`fp8`, `512px`, `2s`, `10–12 steps`, and auto-matching installed speed LoRAs like `lightx2v`/`causvid`), and added a live **GPU VRAM Fit & Speed Advisory** banner + **Optimize for 8 GB GPU** button inside `ComfyModelsModal.tsx`.
  - Updated `gif-story-services.ts` to warn clearly in the Live Action Feed whenever ComfyUI reports `>= 1500 MB` system RAM offload, removed hardcoded `--lowvram` from fallback `main.py` launch, and added `purged: true` to `POST /comfyui/free`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (`v1.6.101`).
- **Status**: **Attempted / unconfirmed** — `py_compile`, `npm run lint`, and `npm run build` passed; awaiting user sync to `C:\PanelForge` and live test with Wan / Flux on RTX 3070 Ti.

## GIF-STORY-008 — `Animating with Wan I2V` stayed stuck at `Worked for 71m 16s` after ComfyUI finished, with no measured `it/s` readout (2026-12-16)

- **Symptom**: After ComfyUI logged `Prompt executed in 00:15:56` / `Prompt finished in 956.6s`, the GIF Story Monitor overlay, top toolbar, and Live Action Feed stayed stuck in active running state (`Worked for 71m 16s` / `Animating with Wan I2V` + Cancel spinner) indefinitely, and neither GIF Story nor PanelForge Render Studio showed measured `it/s` or step ETA.
- **Evidence / Root cause**:
  1. In `gif-story-maker/backend/ai_engine.py`, `ANIM_TIMEOUT_SEC` was `900s` (below the `956.6s` Wan 2.1 14B 8 GB offload run), and in `server.ts`, `continue_panel` timed out at `900_000ms` (15 min) while leaving `gif-story-services.ts`'s `live.run.active = true` stuck whenever the Node bridge timed out, errored, or lost the final `stage("finalize", "done")` event.
  2. Clicking `Cancel` set `cancelling = true` without force-resetting an already dead/timed-out ComfyUI/Python run, and `monitorTimer` had no orphan-run watchdog.
  3. Neither `gif-story-services.ts` (ComfyUI WS `progress` node events) nor `PanelForgeRenderStudio.tsx` (`/sdapi/v1/progress`) tracked sliding-window step timestamps to compute real measured `it/s` (`s/it`) and remaining step ETA.
- **Attempted fix (v1.6.102)**:
  - Raised `STILL_TIMEOUT_SEC` (`300 -> 600`) & `ANIM_TIMEOUT_SEC` (`900 -> 2400`) in `gif-story-maker/backend/ai_engine.py`, added frame-download/FFmpeg encode diagnostics and explicit `_stage("finalize", "done", ...)`, and raised `continue_panel` (`900s -> 2700s`) / `batch_storyboard` (`3600s -> 5400s`) in `server.ts`.
  - Wired `notifyBridgeStarted`/`notifyBridgeFinished` in `gif-story-services.ts` and `server.ts` so `live.run.active` always clears cleanly on bridge exit/timeout/error, added `POST /api/gif-story/live/reset` (**Force Reset** UI button when `cancelling`), and added orphaned-run auto-recovery in `monitorTimer` when ComfyUI queue is idle (`running=0`, `pending=0`).
  - Added measured sliding-window `iterPerSec`, `secPerIter`, and `stepEtaSec` tracking in `gif-story-services.ts` (surfaced in `useGifStoryLive.ts`, `GifStoryStudio.tsx`, `MonitorLiveFeed.tsx`, and `GifStoryServicesToolbar.tsx`) plus `POST /api/local-sd/progress` 800 ms polling with real `it/s` & ETA in `PanelForgeRenderStudio.tsx`.
- **Affected files**: `gif-story-maker/backend/ai_engine.py`, `gif-story-services.ts`, `server.ts`, `gif-story-maker/frontend/src/useGifStoryLive.ts`, `gif-story-maker/frontend/src/api.ts`, `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx`, `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx`, `gif-story-maker/frontend/src/components/GifStoryStudio.tsx`, `src/components/vector/PanelForgeRenderStudio.tsx` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime confirmation during a Wan I2V / SDXL generation.

## LOGS-001 — LHM default threshold alerts flood `Debug Log` (`176 err / 24 warn`) while background FFmpeg/GIF Story events are missing (2026-12-16)

- **Symptom**: `DebugLogBar` saturated at `200/200 (176 err · 24 warn)` with `[LHM] [sensors] CRITICAL threshold triggered on lhm.sensor...ethernet.2.throughput.upload.speed` and `used.space.instance-2`, masking real logs, while FFmpeg scene splitting, audio muxing, renders, and ComfyUI events did not appear in the Debug Log.
- **Evidence / Root cause**:
  1. `extractDiscoveredBridgeSensors` in `src/engine/telemetryEngine.ts` fell back to `max = 100` for unrecognized units (`KB/s`, `MB/s`, `B/s`) and assigned `85% / 97%` warn/crit thresholds to every discovered `lhm.*` sensor (including network throughput, cumulative `Data` counters, storage `Used Space`, clocks, voltages, and fans). `App.tsx` then forwarded every threshold state change via `pushWorkspaceActivity` -> `reportClientDebugLog`.
  2. `DebugLogSubsystem` lacked `'GIF Story / ComfyUI'` and `'FFmpeg Export'`, ring buffer capped at `200`, and `gif-story-maker/backend/ffmpeg_engine.py` / `server.ts` did not emit FFmpeg or ComfyUI events into the Debug Log.
- **Attempted fix (v1.6.102)**:
  - Added `disableDefaultAlerts?: boolean` to `SensorDefinition` (`src/types/telemetry.ts`) and disabled default auto-alerts on noisy `lhm.*` throughput, cumulative `Data`, `Used Space`, clocks, voltages, fans, and unknown units in `src/engine/telemetryEngine.ts` (while keeping temperatures, % load, and custom user `SensorThresholdRule` rules active).
  - Added `'GIF Story / ComfyUI'` & `'FFmpeg Export'` subsystems (`server.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`), raised ring buffer to `500`, routed ComfyUI/bridge lifecycle events via `gif-story-services.ts`, and instrumented `gif-story-maker/backend/ffmpeg_engine.py` (`split_video_scenes`, `mux_audio_track`, `RenderQueueManager`) + `server.ts` upload/stitch/storyboard/export handlers.
- **Affected files**: `src/types/telemetry.ts`, `src/engine/telemetryEngine.ts`, `src/utils/debugLog.ts`, `src/components/debug/DebugLogBar.tsx`, `server.ts`, `gif-story-services.ts`, `gif-story-maker/backend/ffmpeg_engine.py` (`v1.6.102`).
- **Status**: **Attempted / unconfirmed** — awaiting Windows sync and runtime verification.


## MUSIC-001 — Phase 20 Music Studio engine execution and truthful capability boundaries (2026-12-17)

- **Observed state**: The Music Studio workspace exposed seven modes and three engine labels, but the original UI only checked ACE-Step health/model inventory. AudioCraft and Demucs generation were not wired to a backend job lifecycle.
- **Evidence / root cause**: The existing music-studio-services.ts only exposed a read-only ACE-Step /health and /v1/model_inventory proxy. The existing music-studio-engine.py provided offline MusicGen/AudioGen and Demucs worker commands but no Express endpoints, model inventory UI, job status, cancellation, or output delivery.
- **Implementation attempt (v1.6.108)**: Added local model inventory, offline worker execution, import storage, sequential heavy-job guard, job status/log polling, cancellation, WAV delivery, MusicGen/AudioGen UI controls, Demucs stem workflow, and Help/documentation updates. ACE-Step singing now uses the local asynchronous release_task/query_result API. The AI Lyrics Generator is now connected to the configured local Jinky/llama-server model; cover, extend and region-edit task workflows remain pending.
- **Affected files**: music-studio-services.ts, src/components/musicStudio/MusicStudioWorkspace.tsx, server.ts, src/utils/debugLog.ts, src/data/featureCatalog.ts, PROJECT_FEATURE_CATALOG.md, README.md, BUILD_ROADMAP.md, .env.example, .gitignore.
- **Hardware refinement**: The existing worker now routes 1.5B MusicGen Medium and AudioGen Medium models to CPU by default on the 8 GB profile; MusicGen Small may use CUDA. AudioCraft's official AudioGen guide specifies a 16 GB GPU target for the Medium model.
- **Status**: **Implemented in source / unverified at runtime**. npm lint/build, Python package/checkpoint detection, mocked endpoint/worker tests and Windows GPU runtime verification remain pending. Do not treat as confirmed until validation is performed.


## MUSIC-002 — Music Studio Song Cover, Extend and Edit modes were visible but not executable (2026-12-17)

- **Symptom**: Song Cover, Extend and Edit appeared in the Music Studio mode selector but were explicitly disabled; the backend accepted only lyrics-based ACE-Step `text2music` jobs.
- **Evidence / root cause**: `src/components/musicStudio/MusicStudioWorkspace.tsx` displayed unavailable-mode copy and omitted source-track/time-range controls. `music-studio-services.ts` only submitted singing requests and did not pass source audio paths or task types to `/release_task`.
- **Implementation attempt (v1.6.109)**: Added local-only ACE-Step task routing for `cover`, `complete` and `repaint`. Cover/repaint pass an imported source as `src_audio_path`; continuation passes it as `reference_audio_path`. Added source-track selection, cover-strength control, continuation duration and repaint start/end inputs, request validation, task lifecycle logging, and output WAV registration. Updated in-app help, master catalog, README and roadmap.
- **API contract**: ACE-Step 1.5 documents `task_type` values including `cover`, `complete` and `repaint`, and documents `src_audio_path`, `reference_audio_path`, `audio_cover_strength`, `repainting_start` and `repainting_end`. See the upstream API documentation linked in the phase record.
- **Status**: **Implemented in source / unverified at runtime**. TypeScript lint/build, endpoint tests, real ACE-Step task acceptance, audio playback, cover quality, continuation boundaries and repaint preservation remain pending. Do not describe these workflows as runtime-confirmed until tested on Windows.


## MUSIC-003 — Music Studio Track Library was session-only and generated outputs could not be reused as source tracks (2026-12-17)

- **Symptom**: The Track Library was held only in React state. Reopening Music Studio lost the visible track list even though imported/generated audio remained on disk. Source-audio modes and Demucs also depended on the current session's in-memory track entries.
- **Evidence / root cause**: `MusicStudioWorkspace.tsx` created object URLs and populated the library only during the current mount/job lifecycle. `music-studio-services.ts` had no local track discovery or guarded persistent-file playback endpoint.
- **Implementation attempt (v1.6.110)**: Added loopback-only `GET /api/music-studio/tracks` discovery for imported/generated/stem folders, a guarded file-serving endpoint that accepts only files within Music Studio storage, startup library hydration, stable local playback URLs, refresh after job completion, and reuse of discovered track paths for ACE-Step cover/complete/repaint and Demucs. The file-serving guard resolves real paths and rejects symlinks escaping the Music Studio storage root. Updated in-app Help, master catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify persistence after workspace reload/restart, local file playback, imported/generated source selection, and path traversal rejection during final Windows validation.


## MUSIC-004 — Music Studio musical controls lacked the approved preset catalog and explicit instrumental routing (2026-12-17)

- **Symptom**: Text to Song exposed free-text genre, mood and tempo fields, had no vocal-style selector, and relied on users to infer instrumental routing from engine selection.
- **Evidence / root cause**: The Phase 20 roadmap specifies 24 genre, 16 mood, 12 voice and 8 tempo presets plus an Instrumental toggle. The workspace did not expose those controls.
- **Implementation attempt (v1.6.111)**: Added 24 genre, 16 mood, 12 vocal-style and 8 BPM presets. Added Instrumental-only routing that clears lyrics, switches to automatic MusicGen routing, and prevents the ACE-Step singing branch from being selected. `Surprise Me` does not get sent as a literal vocal instruction. Follow-up source review also corrected the Text to Song enable condition so a lyrics-only ACE-Step request can start without requiring redundant prompt text. Updated in-app Help, master feature catalog, README and roadmap.
- **Status**: **Implemented in source / unverified at runtime**. Verify preset selection, ACE-Step vocal-style handling, Instrumental-to-MusicGen routing and 8 GB hardware defaults during final Windows validation.


## MUSIC-005 — Text to Song lacked the approved Basic and Expert workspaces (2026-12-17)

- **Symptom**: Text to Song exposed one flat control surface instead of the approved Basic and Expert modes.
- **Evidence / root cause**: Phase 20's roadmap explicitly lists Text to Song (`Basic` & `Expert`), but the workspace did not provide a mode switch or progressively disclosed advanced controls.
- **Implementation attempt (v1.6.112)**: Added Basic/Expert mode selection. Basic presents the common prompt, musical presets, instrumental toggle, lyrics and duration. Expert additionally exposes engine/model selection, vocal detail, negative style, guidance and temperature. Updated in-app Help, master catalog, README and roadmap.
- **Follow-up correction**: Returning to Basic resets engine selection to Automatic so hidden Expert-only engine choices cannot silently block Basic generation.
- **Status**: **Implemented in source / unverified at runtime**. Verify mode switching, retained control values and both generation routes during final Windows validation.


## PLAN-001 — Video Studio deferred to final implementation stage due to hardware limits (2026-12-17)

- **Decision**: The user explicitly directed that Video Studio be the last feature implemented and remain on standby. Current hardware makes long-video production difficult, so the architecture must be discussed in depth before implementation.
- **Execution order**: Keep the original Phase 19 identifier for traceability, but move its implementation to after all other project phases. Do not start Video Studio coding, install video dependencies, download video models, or enable its workflows while it is on standby.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. This is a planning baseline, not a claim that any proposed model or duration is safe.
- **Mandatory design review**: Measure VRAM/RAM and disk peaks; define short-clip limits; plan long-video segmentation, resumable rendering and stitching; set resolution/FPS/frame-count ceilings; evaluate sequential model loading, CPU fallback/offload and interpolation costs; add preflight estimates and CUDA OOM recovery. Defaults must be based on measured results, not assumptions.
- **Next stage**: Phase 21 Voice Audio Generation (`UnifiedAudioDeck` — Bark + XTTS v2) is the next requirements-review stage. It is not marked approved for implementation; review licensing, local availability, resource use, sequential engine operation and local-only voice sample handling first.
- **Status**: **Video Studio deferred / final stage. Phase 21 review next.** No Video Studio dependencies or models were installed or downloaded as part of this decision.


## PLAN-002 — Phase 21 voice-engine selection requires hardware and licence review (2026-12-17)

- **Review scope**: Begin the next planned stage, Phase 21 `UnifiedAudioDeck` (Bark + XTTS v2), without treating the proposed engines as approved for installation or implementation.
- **Repository evidence**: Existing Jinky conversation voice support is already present: `tools/jinky_voice_sidecar.py` runs Kokoro ONNX TTS and Faster-Whisper STT on CPU; `src/utils/jinkyVoice.ts` implements streaming sentence playback/microphone capture; `src/components/jinky/JinkyServiceWorkspace.tsx` exposes the existing Jinky Voice Mode. Recursive repository inspection found no Bark or XTTS implementation. The standalone `UnifiedAudioDeck` remains unbuilt.
- **Bark findings**: Official Suno documentation states MIT licensing/commercial availability, around 12 GB VRAM for the full model, and small-model/CPU-offload settings for lower-VRAM cards. Typical generations are around 13–14 seconds; Bark does not support custom voice cloning. Treat it as an expressive short-segment engine, not a proven long-form narration engine. Source: https://github.com/suno-ai/bark
- **XTTS v2 findings**: Model weights are under the Coqui Public Model License (CPML), which limits model and output use to non-commercial purposes. Source: https://huggingface.co/coqui/XTTS-v2/blob/main/LICENSE.txt and https://coqui.ai/cpml.txt. Do not select XTTS unless the user's intended use is compatible with this restriction; otherwise evaluate an alternative with suitable terms.
- **Hardware baseline**: RTX 3070 Ti 8 GB VRAM + Ryzen 5 5600X. Proposed policy is one heavy voice engine at a time, no simultaneous Bark/XTTS GPU residency, measured CPU fallback/offload and memory tests, short-chunk generation with resumable stitching, and Kokoro CPU as the existing lightweight fallback.
- **Privacy/safety**: Keep voice samples and voice-library metadata local. Voice cloning requires explicit user action and must not upload or share reference samples automatically.
- **Status**: **Requirements review in progress; no Phase 21 implementation, dependency installation, model download or model selection approved yet.** User confirmation is needed on whether XTTS's non-commercial restriction is acceptable or whether all selected engines must permit commercial use.


## PLAN-003 — Project-wide licensing, attribution and rights visibility (2026-12-17)

- **Requirement:** User requested recommended licences for PanelForge and clear warnings where a feature/model is restricted to non-commercial use, plus licence documentation linked from relevant features.
- **Decision:** PanelForge-owned source code uses MIT; original project documentation uses CC BY 4.0. Third-party components retain their own terms. This does not grant commercial rights to model weights, voices, fonts, datasets or generated outputs.
- **Evidence:** GitHub's licensing guidance explains that a public repository without a licence does not grant general reuse rights. Official Bark documentation identifies MIT; XTTS v2 uses CPML with non-commercial restrictions.
- **Implemented documentation foundation (v1.6.115):** Added root `LICENSE`, documentation licence, model/engine register, third-party notices, output/content rights, privacy/data handling and security policy. Linked the material from README and master feature catalogue; added Help reference and roadmap requirements.
- **Outstanding audit:** Exact revisions and terms for existing Kokoro assets, Faster-Whisper stack, ACE-Step, AudioCraft/MusicGen/AudioGen, Demucs weights, SD/SDXL/FLUX/Wan/LTX assets, Qwen models, fonts, binaries, extensions and transitive npm dependencies are not all verified. They remain labelled Unverified in the register.
- **Outstanding implementation:** Add actual in-app licence status metadata and mandatory pre-download/pre-activation warnings to model pickers and generation flows. This documentation commit does not claim those runtime controls already exist.
- **Dependencies/downloads/transfers:** None added or downloaded. No Gina_AI files, environments or models copied or modified.
- **Status:** Documentation foundation committed; full artefact audit and runtime warning UI remain open.


## LIC-001 — Runtime model licence warnings and conservative unknown handling

- **Observed gap:** v1.6.115 established the licence documentation and Help references, but selected local models were not yet shown a licence status in the workspaces.
- **Evidence / scope:** Image Studio selects checkpoints, UNET/GGUF models, CLIP encoders, VAEs and LoRAs; GIF Story selects still/video ComfyUI artefacts; Music Studio selects AudioCraft or ACE-Step models.
- **Attempted fix (v1.6.116):** Added `src/utils/modelLicensing.ts` with exact-identifier-only known entries and an Unverified default, plus `src/components/common/ModelLicenseNotice.tsx`. Wired warnings into Image Studio's Model tab, GIF Story's ComfyUI model settings modal and Music Studio's active engine/model surface. Updated in-app Help and licence/roadmap documentation.
- **Status:** Implemented in GitHub source; not build-tested or runtime-confirmed. Existing exact model revisions and hashes remain unaudited. Download/import interception and mandatory generation acknowledgement are not yet implemented. Do not mark this issue confirmed until tested on the user's Windows installation.

## DOC-ARCH-001 — Master exact-source archive append failed for large archive file

- **Observed symptom:** The attempt to append the v1.6.116 exact snapshots to the 8.29 MB `PROJECT_CODE_CHANGE_ARCHIVE.md` failed at the GitHub connector transport layer (`error reading a body from connection`); no successful commit was returned for that master-archive update.
- **Evidence / root cause:** The existing master archive is approximately 8.29 million characters. The full-file replacement request failed; the cause is recorded as a connector/payload limitation hypothesis, not a confirmed GitHub API limit.
- **Workaround attempted:** Created and refreshed `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md`, containing the complete exact snapshots for all source, Help and project-record files changed in v1.6.116.
- **Status:** Versioned exact archives `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` and `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` are committed. The required append to the master `PROJECT_CODE_CHANGE_ARCHIVE.md` remains outstanding and must not be represented as complete. Revisit with a Git-data workflow that can safely preserve the existing blob without sending the entire multi-megabyte file through the contents updater.

## LIC-002 — Extend runtime licence status to remaining active model and asset selectors

- **Observed gap:** The v1.6.116 shared warning covered Image Studio, GIF Story and Music Studio but not Render Studio, Jinky GGUF/vision, the Kokoro/Whisper voice sidecar or Font Studio.
- **Attempted fix (v1.6.117):** Reused the shared conservative warning panel in Render Studio's active checkpoint/refiner/LoRA controls, Jinky's selected GGUF/mmproj area, the Jinky voice settings card, and each Font Studio card before activation. Updated in-app Help and compliance documentation.
- **Status:** Implemented in GitHub source; no build or Windows runtime validation run. All newly covered third-party assets remain Unverified until exact versions, sources and hashes are audited.

## PLAN-004 — Phase 21 UnifiedAudioDeck implementation plan prepared (2026-12-17)

- **Intent:** Convert the existing Phase 21 requirements and Connected Creative Ecosystem baseline into a repository-specific, staged implementation plan before any application code or model/dependency work.
- **Repository evidence reviewed:** `AGENTS.md`, current changelog and handover, `BUILD_ROADMAP.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`, Music Studio UI/backend/worker, `server.ts`, feature catalogue and Jinky voice client path. The inspected main baseline was `9e231e712a2174070145e490def0b249b59ca134`.
- **Recommended plan:** `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`. It defines the minimum shared asset contract/registry, Music Studio publishing and AudioDeck consumption, project/script/speaker/job/take/timeline models, candidate engine adapter strategy, hardware/resource gates, staged 21.1–21.7 delivery, target files and acceptance/regression tests.
- **Important constraints:** AudioDeck remains separate from Jinky chat voice. Bark/XTTS/Kokoro remain candidates pending exact compatibility, licence, local availability and measured hardware review. XTTS v2 CPML non-commercial terms must be visible if selected. No engine is selected or downloaded by this plan.
- **Approval:** User explicitly approved the plan on 2026-12-17. Stage 21.1 implementation is authorised; later stages remain separately gated.
- **Stage 21.1 action (v1.6.122):** Added shared asset contracts and local registry, safe registration/hash verification, Music Studio generated/imported output publishing, AudioDeck project types/storage APIs, server route registration, storage ignore rules and environment-variable documentation.
- **Status:** Stage 21.1 backend foundation committed; build/lint, automated API tests and Windows runtime validation pending. No dependency/model downloads or cross-project transfers. Phase 24 full Asset Library remains undecided; Phase 19 Video Studio remains final-stage standby; licensing work remains deferred.


## UI-DISC-001 — Missing or unclear explanations across tabs and controls
- **Reported:** 2026-12-17 by the user. Many PanelForge tabs and controls do not explain what they are or what they do.
- **Evidence:** User identified the Local GGUF Model Selector tooltip as a positive example; broader UI audit has not yet been performed.
- **Decision:** Approved project-wide UI explanation/discoverability standard in `docs/UI_EXPLANATION_STANDARDS.md`.
- **Required approach:** Use concise tab/section descriptions, inline helper text, mouseover/focus tooltips, contextual Help or fuller guides depending on the item. Do not force every explanation into Help. Avoid clutter and do not rely on hover-only content for essential warnings/instructions.
- **Current status:** Standard documented; existing UI audit and implementation remain outstanding. Apply the standard to every new UI element and improve existing areas incrementally when touched.
- **Validation:** Documentation write/read-back only; no UI source changes or runtime validation in this checkpoint.


## Phase 21.2 — Script and Speaker Management delivery record (v1.6.124)
- **Scope:** Introduce project-persisted script rows, speaker metadata, and a first AudioDeck workspace UI for project/scene/script/speaker management.
- **Implementation:** Source changes are recorded in v1.6.124. Older schema-v1 projects read with an empty scriptRows collection; opening alone does not rewrite project files.
- **Known limitation:** Speech generation, voice cloning, engine loading, audio timeline and export are not implemented in this stage and are explicitly described as unavailable in the UI.
- **Validation status:** GitHub writes/read-back only. Build, lint, API tests and Windows runtime behaviour remain unverified until the final test window.


## v1.6.125 — AudioDeck script integrity and editing safeguards
- **Observed gap:** The initial editor could not reorder script rows, edit pronunciation overrides or reorder/rename/delete scenes. The project API validated the outer project shape and shared asset references but did not verify scene and speaker relationships inside script rows.
- **Change attempted:** Added editor controls and server-side checks for unique scene/row/speaker IDs, valid scene and speaker references, valid status/pause/override data, bounded text fields, and continuous scene/row ordering. Scene/speaker deletion now explains and confirms the related in-memory changes.
- **Files:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `unified-audio-deck-services.ts`.
- **Status:** Implemented in source; not runtime-confirmed. Build/API/runtime testing is deferred to the agreed final test window.


## v1.6.126 — AudioDeck engine inventory and resource preflight
- **Observed gap:** AudioDeck had engine/resource type placeholders but no live inventory or host resource preflight. Source review also found an unescaped apostrophe in the AudioDeck feature catalogue how-to string.
- **Change attempted:** Added a read-only local Kokoro sidecar health adapter and resource endpoint. The adapter validates loopback-only endpoints, reports real sidecar readiness and actual voice IDs, marks exact model/voice rights Unverified, and leaves GPU metrics null pending a real probe. Added a visible Engines & Resources tab and corrected the catalogue string quoting.
- **Files:** `audiodeck-engine-services.ts`, `src/types/unifiedAudioDeck.ts`, `server.ts`, `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/data/featureCatalog.ts`.
- **Status:** Implemented in source and queued for final validation; not runtime-confirmed. No Jinky sidecar source changes.

## v1.6.127 — AudioDeck generation, timeline, export and cross-studio implementation
- Observed gaps: AudioDeck had script/speaker editing and engine discovery but no runnable speech adapter, generation lifecycle, non-destructive timeline, export, portable bundle round-trip, backup restore or direct Music Studio handoff.
- Changes attempted: Added a typed local Kokoro CPU adapter; persistent serial scheduler and resource modes; snapshot-based chunked speech generation with local recovery/retry; WAV assembly and registry publishing; track/clip timeline editing and validation; Web Audio synchronized preview and decoded waveforms; local audio import; master/track/clip export with encoder detection; stored ZIP project bundle export/import with CRC/path/reference checks; backup restore; Music Studio handoff; asset licensing metadata propagation.
- Important limitations: Only Kokoro CPU is implemented. Voice cloning and other candidate engines are not implemented. Exact model/voice rights remain Unverified. No dependencies or models were added.
- Affected files: see the v1.6.127 section in PHASE_DELIVERY_LOG.md.
- Status: Implemented in source and GitHub read-back verified; not runtime-confirmed. No build, lint, API, FFmpeg, ZIP round-trip, Windows or model synthesis tests have been run. Retain as pending final validation.


## v1.6.128 — AudioDeck generation used stale saved script content
- **Observed gap:** The Generate take action submitted a request against the server's saved project without first saving the current editor state. Unsaved script text, readiness, speaker, language or pronunciation changes could therefore be rejected or ignored, making the generated take differ from what the editor displayed.
- **Evidence/root cause:** `generateRow` posted directly to `/api/unified-audio-deck/projects/:id/script-rows/:rowId/generate`; unlike export, it did not call the existing project save routine first. The server intentionally reads the persisted row and snapshots that exact data into the take.
- **Fix attempted:** Generation now saves the current project first and only queues the take if the save succeeds. The pronunciation tooltip now accurately states that whole-word, case-insensitive replacements are applied before synthesis.
- **Affected file:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Status:** Source change committed/read back; runtime confirmation pending final test window.


## v1.6.129 — Clarify metadata-only voice direction fields
- **Observed gap:** Speaker accent/voice notes and script delivery notes were displayed next to generation controls without clearly stating that the current Kokoro adapter does not use free-text direction or accent conditioning. This could imply those notes changed the generated performance.
- **Evidence/root cause:** The speech adapter request accepts text, voice ID, language and speed only; `runSpeechJob` does not pass delivery/accent notes to the sidecar.
- **Change:** Added contextual tooltips to both fields explaining that they are preserved as project metadata and do not alter current Kokoro synthesis. Updated the Phase 21 specification and README.
- **Affected files:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`, `src/data/featureCatalog.ts`, `README.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`.
- **Status:** Source/documentation change committed; runtime UI confirmation pending final test window.


## v1.6.130 — Reject unavailable AudioDeck voice IDs before queueing
- **Observed gap:** Speaker profiles allow a manually entered Kokoro voice ID. An unknown ID could be accepted into the generation queue and fail later inside the sidecar, after a job/take had already been created.
- **Change:** The generation API now compares the selected/default voice ID against the live engine inventory when that inventory provides voice IDs. It returns a clear 400 response before creating a job if the voice is not installed/available. When the sidecar does not report a voice list, the adapter's normal synthesis error remains authoritative.
- **Affected file:** `unified-audio-deck-services.ts`.
- **Status:** Source committed/read back; runtime validation pending.


## v1.6.131 — Add repeatable repository validation workflow
- **Observed gap:** The repository had no GitHub Actions workflow to run its existing TypeScript validation (`npm run lint`) and production build (`npm run build`) after source changes.
- **Change:** Added `.github/workflows/panelforge-validation.yml` for pushes and pull requests targeting `main`, plus manual `workflow_dispatch`. It uses Node.js 22, `npm ci`, `npm run lint` and `npm run build`. Permissions are read-only and concurrency cancels superseded runs.
- **Status:** Workflow file committed and enabled. GitHub reports no workflow runs yet; no passing CI result is claimed. The current connector could not dispatch a run.


## v1.6.132 — Final CI validation and AudioDeck API test coverage
- **Observed issues from automated validation:** (1) `npm ci` initially failed because `package.json` declared `playwright-core@^1.66.0` while the lockfile root dependency and package entry were missing; (2) after lock correction, TypeScript identified the widened `engineLicenseStatus: 'unverified'` literal in the generation job object; (3) new integration-test runs exposed test-harness omissions (the Creative Asset routes were not registered in the test Express app) and a missing test response type field.
- **Fixes:** Added the exact registry integrity entry for the already-declared Playwright Core package to `package-lock.json`; preserved the licence status as a literal with `as const`; registered Creative Asset routes in the integration-test harness; corrected the imported-project test type.
- **New automated coverage:** Project creation; rejection of a missing scene reference; valid script/speaker save and reopen; rejection of an unavailable voice ID; local adapter synthesis through a mock loopback Kokoro sidecar; generated WAV registration/content resolution; portable ZIP bundle export/import including generated asset remapping.
- **Final evidence:** GitHub Actions run `50006448839` completed successfully: `npm ci`, `npm run lint`, `npm run test:audiodeck` (5 tests, 5 passed, 0 failed), and `npm run build`. npm audit reported 0 vulnerabilities in that run.
- **Status:** Linux CI checks pass. Windows runtime, actual installed Kokoro model synthesis, FFmpeg encoder/export, actual user project storage, RTX/RAM behaviour and Jinky/Music Studio regression remain untested on the user's PC.


## v1.6.133 — Expand AudioDeck timeline and asset integrity test coverage
- **Change:** Extended the AudioDeck API integration suite to verify rejection of negative timeline positions and rejection of references to missing exact asset versions.
- **Evidence:** GitHub Actions run `50006735059` completed successfully: `npm ci`, TypeScript validation, AudioDeck API tests (6 tests total, 6 passed, 0 failed) and production build all passed; npm audit reported 0 vulnerabilities.
- **Status:** Automated Linux checks pass. Actual Windows, model, FFmpeg and hardware integration remain pending.


## v1.6.134 — Windows project-bundle path validation
- **Observed gap:** The first Windows CI run passed TypeScript and the API setup tests but failed the project-bundle export/import subtest with `Project file resolved outside its managed directory.` Linux passed. The export service compared `fs.realpath(file)` directly with a `path.resolve` path; Windows canonical paths may differ in representation (including extended-length prefixes/casing). The download path guard also used string `startsWith`, which is not a safe cross-platform containment check.
- **Fix:** Resolve the managed project/export roots with `fs.realpath`, compare project files to the expected direct child using `path.relative` with Windows case handling, and use a path-relative containment check for export downloads. Symlink/path-escape protection remains enforced.
- **Verification:** GitHub Actions run `50007494174` passed on both `ubuntu-latest` and `windows-latest`: npm ci, TypeScript, 6/6 API tests, production build; npm audit reported 0 vulnerabilities on both runners.
- **Status:** Cross-platform CI passes. Actual user-PC Windows runtime, Kokoro model, FFmpeg, GPU and Jinky/Music Studio regression remain outstanding.


## v1.6.135 — Platform-specific CI concurrency and Windows acceptance handover
- **Observed issue:** A first attempt to include the matrix OS in workflow-level concurrency failed because the matrix context is not available at workflow scope; GitHub created a failed run with no jobs. A later run using a unique run ID worked but allowed redundant platform runs to overlap.
- **Fix:** Moved concurrency to the matrix job, where the OS context is available, and keyed it by branch/ref plus OS. Linux and Windows jobs no longer cancel each other, while stale runs for the same platform are superseded.
- **Added:** `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` with no-PowerShell steps for actual local Kokoro, script/speaker, generation, timeline, Music Studio handoff, exports, bundle import, recovery, Jinky regression and hardware checks.
- **Evidence:** GitHub Actions run `50007868789` passed both Linux and Windows jobs. The latest workflow concurrency layout also completed both jobs successfully on run `50007868789` before this documentation-only checklist was added.


## v1.6.136 — Confirm latest per-platform workflow run
- **Change:** Re-ran the final workflow after moving concurrency into the matrix job. Both platform jobs completed successfully on the archive/checklist commit.
- **Evidence:** GitHub Actions run `50008231138` completed with overall conclusion `success`; Ubuntu and Windows jobs both passed npm ci, TypeScript validation, 6/6 AudioDeck API tests and production build. npm audit reported 0 vulnerabilities on both runners.
- **Status:** Latest source/docs checkpoint passes hosted Linux and Windows CI. Actual local Windows acceptance remains pending.


## v1.6.137 — Exercise AudioDeck FFmpeg master export in CI
- **Change:** The cross-platform workflow now installs FFmpeg only on ephemeral GitHub runners. The AudioDeck API test adds a generated WAV to a timeline, checks the live encoder inventory, exports and downloads a master WAV, and conditionally exercises MP3/FLAC when those encoders are reported available.
- **Evidence:** Latest run `50008687699` has completed Ubuntu successfully, including npm ci, TypeScript, all six API tests and production build. Its Windows matrix job is still queued/pending; do not claim the new FFmpeg export test passed on Windows yet. The previous Windows run `50008231138` passed the non-FFmpeg extended suite.
- **Status:** Linux FFmpeg master WAV path passed. Windows FFmpeg export test pending. No FFmpeg package was added to PanelForge or installed on the user's PC.


## v1.6.138 — FFmpeg export integration passes on both platforms
- **Evidence:** GitHub Actions run `50009256331` completed successfully on both Ubuntu and Windows. Each job passed npm ci, TypeScript, all six AudioDeck API tests (including mock-sidecar generation, generated WAV registry, FFmpeg master WAV export/download and portable project bundle round-trip), and production build. npm audit reported 0 vulnerabilities on both runners.
- Windows CI installed FFmpeg only on the ephemeral hosted runner through Chocolatey; Ubuntu used apt. No FFmpeg installation or project dependency was added to the user's PC.
- **Status:** Cross-platform hosted CI now covers the FFmpeg master WAV path. MP3/FLAC export is exercised conditionally when the installed encoder inventory reports support. Actual user-PC encoders/audio playback and hardware remain pending.


## v1.6.139 — Reconcile stale AudioDeck status in project guides
- **Observed gap:** README and feature/architecture catalogues retained historical Stage 21.1/21.2 wording claiming there was no user-facing AudioDeck, no speech generation, no timeline and no export. Those statements contradicted the current v1.6.127–v1.6.138 implementation.
- **Change:** Rewrote the current-status sections to describe the full source implementation, distinguish the still-undecided Phase 24 general Asset Library, and accurately separate hosted CI passes from the remaining actual-PC acceptance gate. Historical v1.6.122/1.6.124 checkpoints are explicitly labelled historical/superseded rather than deleted.
- **Affected files:** `README.md`, `PROJECT_FEATURE_CATALOG.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md`.
- **Status:** Documentation reconciled; runtime acceptance still pending.


## v1.6.157 — Jinky project workspace tool endpoint was not registered

- **Observed symptom:** `JinkyWorkspaceBrowser` posted list/read requests to `/api/jinky/projects/:projectId/tools/run` and create requests to a project workspace `/files` endpoint, but the current backend did not register either route. The component therefore could not complete its advertised workspace actions.
- **Evidence/root cause:** Read-back of `server.ts` and `jinky-project-services.ts` showed project and history routes but no project-tool route. Repository code search also found no registration for the requested endpoint. The v1.6.156 tests exercised the runner in isolation and did not cover the UI-to-HTTP integration.
- **Fix attempted in v1.6.157:** Added `jinky-project-tool-services.ts`, registered it from `server.ts`, and routed list/read/create through the local-only allowlisted API. Added create-only `workspace.create` to the runner and changed the UI to use the registered endpoint for file creation.
- **Tests added:** real managed-project create/list/read/no-overwrite test and HTTP integration test including rejection of non-local requests. CI validation is pending at the time of this record.
- **Affected files:** `jinky-project-tool-services.ts`, `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`.
- **Status:** Hosted validation passed in GitHub Actions run `50197672890` on Ubuntu and Windows, including the new runner/API integration tests and production builds. The actual Windows workspace browser has not been exercised on the user's machine, so user-visible runtime behaviour remains unconfirmed.


## v1.6.160 — Jinky planner validation fixes and bounded large-document reads

- **Issue:** CI run `50199841309` exposed an unescaped apostrophe in the project policy system-prompt string. Fixed in commit `263af7578d5fab664e57c7ff07928e3399a981ba`.
- **Issue:** The next TypeScript run `50200273048` found the planner used `latestQuery` before its declaration and logged to an unregistered debug subsystem. Fixed in commit `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9`; the planner now uses the already-available raw prompt and has an explicit `Jinky / Project tools` category.
- **Guidance-read gap:** The 128 KB per-file limit prevented the current project changelog from being read. `readWorkspaceText` now returns the latest bounded 128 KB tail for Markdown/text files up to 2 MB, while retaining the 128 KB cap and rejecting large non-Markdown/text files. Added a filesystem regression test.
- **Validation:** Run `50200498392` completed successfully on Ubuntu and Windows. Both passed TypeScript, all existing and new Jinky regression tests (including the new large-document and JSON planner tests), and production builds.
- **Status:** Resolved. No dependencies, models, downloads, external transfers or Gina_AI files changed. No local Windows UI/runtime acceptance is claimed.


## v1.6.161 — Source reorganisation exposed stale imports (2026-12-18)

- **Symptom:** TypeScript validation failed immediately after moving the 22 root server modules into `server/services/`.
- **Evidence:** CI run `50201569520` reported missing `./src/types/creativeAssets.ts` from the moved archive service and missing root-level imports in `JinkyCreativeRoutePlanner.tsx`, `JinkyGameStarter.tsx`, `JinkyWebsiteAssetPlanner.tsx` and `JinkyWebsitePreview.tsx`. The resulting implicit-any errors were downstream type-resolution failures.
- **Cause:** The initial relocation updated server entry and test imports but missed frontend consumers and one service-to-shared-types relative path.
- **Fix attempt:** Updated the four component imports to `../../../server/services/` and the archive service type import to `../../src/types/` in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`.
- **Status:** Resolved by the import corrections; CI run `50201831086` passed on Ubuntu and Windows. The final combined validation run `50202323542` also passed both platforms, including TypeScript and production builds.

## v1.6.162 — Workspace writes require explicit approval

- **Risk:** The local project tool API previously exposed create-only workspace writes on the same direct run endpoint as read-only tools.
- **Change:** Direct run endpoint now permits only list/read. Create requests use a prepare/approve sequence with a project-bound, short-lived, one-use server ticket and explicit UI confirmation. Preparation does not write; cancellation and replay do not write.
- **Coverage:** API integration test covers prepare/no-write, cancel, replay rejection, approved creation and non-local denial. CI run `50201831086` passed on Ubuntu and Windows. The later full run `50202323542` also passed both platforms.
- **Status:** Source and CI validation passed. No destructive or external tools were added.


## v1.6.163 — Cancellation and retry validation

- **Implementation:** Added AbortSignal support to workspace listing and reads, propagated HTTP response disconnects to the operation signal, and bounded transient read retries to one cancellable 100 ms retry. Writes are never retried.
- **Validation evidence:** GitHub Actions run `50202323542` passed on Ubuntu and Windows, including TypeScript, all configured Jinky tests and production builds.
- **Status:** Source and CI validation passed. Actual user-machine UI cancellation behaviour has not been manually acceptance-tested.


## v1.6.164 — Reviewed patch approval boundary

- **Previous behaviour:** Patch apply required local access and a client-supplied `approved: true`, with a UI confirmation dialog. This was a UI gate but the server did not bind approval to a specific reviewed patch.
- **Change:** Added a server-issued ticket containing the exact validated patch, target file paths and base hashes. Ticket expires after two minutes, is project-bound and single-use. Apply consumes the ticket and rechecks source hashes immediately before writing.
- **No-write cases:** Prepare/dry-run, cancellation, expired ticket, replay, wrong project, stale base hashes and invalid patch all leave source files unchanged.
- **Tests:** Added tests for exact payload, single-use consumption, project binding, cancellation and expiry. CI run `50203122840` pending.
- **Status:** Implemented; awaiting CI. No destructive/external tool family added.


## v1.6.164 — Patch approval UI type correction

- **Symptom:** CI run `50203122840` failed TypeScript validation because the declined-patch activity event used severity `warning`, while `recordActivity` accepts only `normal`, `success` or `error`.
- **Fix:** Changed the severity to `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`. Full corrected component snapshot appended to the v1.6.164 archive.
- **Status:** Corrected in source; replacement CI pending.


## v1.6.164 — Patch approval ticket CI validation

- **Initial CI failure:** Run `50203122840` identified unsupported `warning` activity severity in the declined-patch UI branch. Fixed to `normal` in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- **Final validation:** Run `50203454695` passed on Ubuntu and Windows, including TypeScript, all configured regression tests (including patch approval tickets) and production builds.
- **Status:** Resolved at source and CI level. No local desktop UI acceptance test was performed.


## v1.6.165 — Bounded GitHub activity summaries

- **Gap:** Existing Jinky GitHub research reported repository metadata, tree structure and selected source files, but did not summarise recent commits, open pull requests or open issues despite those being within the approved Phase 23 research scope.
- **Change:** Added bounded read-only activity retrieval and normalization: five commits, five open pull requests and five open issues; issue results exclude pull requests. Commit subjects/authors/dates, draft state, labels and GitHub links are capped and normalized.
- **Safety:** Uses the existing HTTPS GitHub API client, request AbortSignal, response-size limit and short-lived cache. No clone, repository code execution, dependency installation or mutation. GitHub-provided content remains untrusted.
- **Tests:** Added pure helper coverage for bounds, malformed entries, PR exclusion and link validation. Cross-platform CI pending.
- **Status:** Implemented on `phase-23/github-research-activity`; merged in PR #4; PR run 50204726306 and merge-commit run 50204778957 passed on Ubuntu and Windows. Documentation/archive PR #5 is pending CI. No local test or Windows runtime acceptance performed.


## WORKFLOW-001 — AI contributor left routine merge to user (2026-12-18)

- **Symptom:** The user had to manually merge a project branch after the assistant completed the code/documentation work and asked the user to merge the remaining PR. This violated the intended hands-off delivery workflow.
- **Evidence / root cause:** The prior handover explicitly asked the assistant to seek user approval before merging PR #5, and the assistant followed that outdated instruction instead of owning routine Git delivery. The project rules did not yet clearly state that the AI contributor must perform ordinary commits, pushes and merges.
- **Corrective action (v1.6.166):** Added a mandatory Git delivery ownership section to `AGENTS.md`. The rule requires the AI agent to manage branch/commit/push/PR/check/merge lifecycle, verify the resulting `main` SHA, and ask the user only for genuine product/scope/risk decisions or report hard capability/permission blockers.
- **Status:** Rule committed to the working branch; PR #5 updated-head Windows validation pending at time of entry. Behavioural compliance will be demonstrated by completing PR #5 merge without asking the user to merge it.


**Resolution (v1.6.167):** PR #5 was merged by the AI agent into `main` as `7a5ebbeb76ac0c77824c60440e72247e2bd4acad` after GitHub Actions run `50205923339` passed on Ubuntu and Windows. The Git-delivery rule is confirmed present on `main`; the specific prior handoff failure is resolved for this delivery. Ongoing compliance remains a standing requirement for future work.


## GH-RESEARCH-002 — Pull request diffs unavailable in Jinky repository research (2026-12-18)

- **Symptom:** The existing /github repository report listed open PR metadata but could not inspect a selected PR's commit sequence, changed files, patch excerpts or related issue references.
- **Evidence / root cause:** v1.6.165 intentionally bounded the first increment to repository metadata/tree/key files and recent activity; full PR diffs were explicitly deferred in the Phase 23 specification.
- **Attempted fix (v1.6.168):** Added a read-only PR URL parser and inspector using GitHub PR, files, commits and issue endpoints. Added bounded patch and commit summaries, textual issue-reference resolution, sensitive-path patch withholding, /github PR routing and regression tests.
- **Status:** **Validated and merged** — final PR-head run 50207073870 passed on Ubuntu and Windows; post-merge main run 50207297424 also passed on both. TypeScript validation, GitHub research regression tests and production builds passed. Local Windows desktop runtime acceptance remains unperformed. A final security hardening pass also escapes a repository-supplied untrusted-context closing delimiter before the report is passed to Jinky.


## JINKY-CAP-001 — Capability route order changed by registry sorting (2026-12-18)

- **Symptom:** The first PR-head CI run failed the existing mixed-deliverable routing regression. The expected website → music → narration capability order was returned alphabetically instead.
- **Evidence / root cause:** The new registry's public listing is intentionally sorted by stable ID, but the operation resolver reused that sorted listing. The existing route-planner API has a tested registration/route order contract.
- **Attempted fix (v1.6.170):** Kept deterministic alphabetical ordering for registry catalogue listing while changing operation resolution to preserve feature registration order. Refreshed the exact-source archive.
- **Validation:** Initial run 50216219040 failed the creative-capability test on Ubuntu; TypeScript and earlier test steps passed. Corrective commit 048d33d67bd9081071ee75fafb69b96d53e71320; archive refresh commit e5b24412d1a67c8f415b097264915f4f70146bb1. Corrected PR run 50216351173 is pending.
- **Status:** Corrective source change committed; awaiting Ubuntu/Windows CI confirmation.

### JINKY-CAP-001 validation close-out — 2026-12-18

- Validation result: Corrected PR-head workflow run 50216470047 and post-merge main run 50216874326 both passed Ubuntu and Windows.
- Status: Resolved; the registry preserves the existing mixed-deliverable route order while catalogue listing remains sorted.

## JINKY-PLAN-001 — Malformed task-plan asset references must fail safely (2026-12-18)

- Symptom: During source review of the new task-plan validator, a null item in an inputAssets array could be recorded as invalid and then still be dereferenced while building the normalized preview.
- Root cause: Validation and normalization were not gated by the same per-field validity result.
- Fix attempt (v1.6.171): Normalize exact-version asset references only after every reference passes object/key/ID/version validation; added a null-reference regression case.
- Status: Corrective source/test change committed on phase-23/task-plan-contracts; hosted Ubuntu/Windows CI pending. Do not mark validated until both jobs pass.

## JINKY-STUDIO-001 — Direct studio inspection must be read-only and cancellable (2026-12-18)

- **Risk:** A first direct engine integration could accidentally reuse generation side effects or leave upstream requests running after the UI disconnects.
- **Fix:** Added a dedicated ComfyUI inspection adapter restricted to `GET /system_stats` and `GET /object_info/CheckpointLoaderSimple`, with strict URL validation, caller cancellation, bounded timeout, progress stages and typed errors. The local-only API route aborts on response disconnect.
- **Regression coverage:** Verifies only the two read-only endpoints are requested, checkpoint choices are normalized, GPU metadata is parsed, malformed catalogues/upstream failures are surfaced, an already-aborted signal prevents requests, request deadlines time out, and caller cancellation aborts an in-flight request.
- **Status:** Implemented on `phase-23/comfyui-readonly-adapter-clean`; hosted Ubuntu/Windows CI pending.


## JINKY-EXEC-001 — Task plans must not bypass approval or dispatch safety (2026-12-18)

- **Risk:** A validated task graph could otherwise be treated as permission to run model-selected operations, dispatch unsupported handlers, or continue after a failed dependency.
- **Fix:** Added a separate execution boundary that revalidates the plan, requires an exact approval set for non-read nodes, checks direct executor registration and live capability health before dispatch, then runs sequentially with dependency outputs, progress and cancellation. Missing adapters, unavailable capabilities, approval mismatches and altered preview order fail closed.
- **Regression coverage:** Tests explicit approval, deterministic dependency order, dependency result passing, fail-stop behavior, live health preflight before dispatch, altered preview rejection, cancellation and missing executor handling.
- **Protected boundary:** No generation executor or user-facing execution trigger is enabled yet. Existing Image Studio generation remains authoritative; the next adapter must reuse its validation/cancellation/output pipeline.
- **Status:** Implemented on `phase-23/approval-gated-task-execution`; hosted Ubuntu/Windows CI pending.


## JINKY-EXEC-002 — Client-supplied approval lists must not be an API trust boundary (2026-12-18)

- **Risk:** The execution library accepts approved node IDs as an internal argument. Exposing that argument directly through an API would let a caller self-assert approval.
- **Fix:** Added server-held, short-lived, one-use task approval tickets. The prepare route stores a sanitized validated preview; the approve route requires an explicit decision, consumes the ticket before execution, and derives approved node IDs exclusively from the stored preview. Client-supplied approval lists are not accepted.
- **Additional safeguards:** Local-request guard, expiry/replay/decline rejection, request-disconnect cancellation and fail-closed missing-executor handling.
- **Regression coverage:** Ticket lifecycle tests cover successful consumption, single-use enforcement, decline, expiry and unknown IDs.
- **Status:** Implemented on `phase-23/server-task-approval-gateway`; hosted Ubuntu/Windows CI pending. No direct studio executor is registered yet.


## JINKY-EXEC-003 — Task node operation inputs need a strict data boundary (2026-12-18)

- **Risk:** Typed task plans previously carried purpose, asset references and output formats but no operation-specific values. Adding arbitrary inputs without bounds could admit oversized payloads, prototype-pollution keys or unexpected structures.
- **Fix:** Added bounded plain-JSON `inputs` to task nodes with limits on nesting depth, object/array size, string length and total serialized length. Reject custom prototypes and dangerous keys. Approval tickets preserve the sanitized inputs.
- **Image Studio adapter:** Applies a narrower operation-specific allowlist and validates prompt, dimensions, steps, CFG, seed, sampler and scheduler. It forces a single image and disables automatic VRAM purge. Calls the existing generation/cancel routes only.
- **Regression coverage:** Valid and invalid input values, unsafe JSON keys, oversize prompt, dimensions/steps validation, loopback-only adapter origin, existing-route reuse, cancellation and output response handling.
- **Status:** Implemented on `phase-23/image-studio-task-adapter`; hosted Ubuntu/Windows CI pending. Live engine generation and Windows UI runtime remain unverified.


### JINKY-EXEC-003 regression coverage extension
- Added local HTTP integration coverage for the prepare/approve routes, including exact input retention, explicit ticket approval, replay rejection and executor-unavailable fail-closed response. Hosted Ubuntu/Windows validation pending.


## JINKY-ASSET-001 — Generated outputs need exact-version shared asset records (2026-12-18)

- **Risk:** Returning only a base64 preview leaves a generated result outside the shared Creative Asset Registry, preventing safe cross-studio handoff and integrity verification.
- **Fix:** Added bounded PNG buffer registration. Bytes are validated, written with unique create-only names inside registry-managed storage, registered with SHA-256, source studio/operation, dimensions and unverified licence metadata. Failure removes the newly written file; existing assets are never overwritten.
- **Adapter:** The approved Image Studio executor validates the PNG data URL, registers the bytes and returns the exact asset ID/version to the UI. It does not automatically pin the asset to a project.
- **Regression coverage:** Valid registration and exact-byte resolution, SHA-256, MIME/provenance, invalid signature, empty buffer and unsupported origin.
- **Status:** Implemented on `phase-23/creative-asset-output-registration`; hosted Ubuntu/Windows CI pending.


## JINKY-ASSET-002 — Project attachment must be a separate explicit decision (2026-12-18)

- **Risk:** Automatically adding a generated shared asset to the active project as a side effect of generation would conflate consent to create an asset with consent to modify project metadata.
- **Fix:** Added a distinct project-link action to the Jinky result panel. It sends the exact shared asset ID/version to the existing local project reference API only after the user clicks the link action. No project context means no project write.
- **Regression coverage:** Existing project-service integration tests cover exact-version linking, project asset listing, preservation of shared asset bytes and unlink semantics.
- **Status:** Implemented on `phase-23/project-asset-linking-ui`; hosted Ubuntu/Windows CI pending.


## JINKY-RESOURCE-001 — Prevent task dispatch beyond measured host headroom (2026-12-18)

- **Risk:** Declared task resource estimates were displayed in the preview but were not compared with current host measurements before an approved executor started. Unknown GPU/VRAM could be mistaken for available capacity.
- **Fix:** Added a fresh execution-time resource assessment. Known RAM demand is compared with measured free RAM after a 1.5 GB / 12% reserve; known free VRAM is compared only when supplied by an authoritative provider. Insufficient known capacity and non-sequential plans block dispatch. Unknown/stale telemetry is explicitly warned about, never fabricated.
- **Regression coverage:** Deterministic tests cover sufficient RAM with unknown VRAM, RAM shortage, VRAM shortage, stale telemetry and non-sequential plans.
- **Status:** Implemented on `phase-23/measured-resource-preflight`; hosted Ubuntu/Windows CI pending. No local GPU runtime acceptance claimed.


## JINKY-FLOW-001 — Show actual task stages and propagate cancellation (2026-12-18)

- **Risk:** The approved task API returned only a final JSON response; the workspace showed no per-node progress while an engine task was running, and users had no explicit cancellation control on the approval stream.
- **Fix:** Added a local SSE execution endpoint that forwards the executor's real progress events. Disconnecting the client aborts the server execution signal; the Image Studio adapter already maps that signal to its existing cancel route. The UI renders a truthful timeline and Stop task action.
- **Regression coverage:** Local HTTP test registers a test-only capability/executor and verifies streamed preflight, running progress and final output.
- **Status:** Implemented on `phase-23/live-task-progress-agent-flow`; hosted Ubuntu/Windows CI pending. Full Agent Flow canvas, multi-node job persistence and local Windows UI acceptance remain outstanding.


## JINKY-RESOURCE-002 — Use live engine VRAM instead of permanently unknown GPU capacity (2026-12-18)

- **Risk:** The host profile correctly left GPU/VRAM unknown, but Image Studio had a read-only ComfyUI system-statistics endpoint that could provide actual device free memory. The scheduler could not yet consume capability-specific telemetry.
- **Fix:** Added an optional capability resource-probe contract and wired Image Studio to the existing ComfyUI inspection result. Execution preflight checks the reported free VRAM before dispatch; insufficient known capacity blocks, and missing values remain unknown.
- **Regression coverage:** Capability metadata test verifies the Image Studio probe is registered; task-execution test injects low free VRAM and proves no executor is called.
- **Status:** Implemented on `phase-23/comfyui-vram-resource-probe`; hosted Ubuntu/Windows CI pending. No live local GPU acceptance claimed.


## JINKY-FLOW-002 — Retain approved task audit history across server restarts (2026-12-18)

- **Risk:** Live SSE progress disappeared when the browser closed or the server restarted; completed/failed task outcomes were not available as a recent history list.
- **Fix:** Added a bounded local persistent job store, UUID list/detail APIs and a recent-history view. Job records contain only generic task/capability/node metadata and bounded stage events; task input payloads and base64 outputs are excluded.
- **Regression coverage:** Store tests verify ordered concurrent progress writes, completed status, bounded metadata and absence of prompt/base64 content. HTTP integration test verifies streamed task completion can be retrieved from history.
- **Status:** Implemented on `phase-23/persistent-task-history`; hosted Ubuntu/Windows CI pending. Restart resumption and stale-running reconciliation remain open.


## JINKY-FLOW-003 — Avoid stale running task status after server restart (2026-12-18)

- **Risk:** A persisted job could remain marked running indefinitely after PanelForge restarted, even though the original HTTP execution process no longer existed. The external engine's state may nevertheless be unknown.
- **Fix:** Store the originating server process ID and reconcile a still-running record from a previous process to failed with `server-restarted`. Record explicitly says completion/cancellation could not be confirmed and asks the user to inspect the studio before retrying.
- **Safety:** No automatic retry, no process kill, no claim of engine cancellation, and no output deletion.
- **Regression coverage:** Previous-process job fixture is loaded and verified as a terminal failed record with a persisted recovery event.
- **Status:** Implemented on `phase-23/task-history-reconciliation`; hosted Ubuntu/Windows CI pending.


## JINKY-FLOW-004 — Visualize validated task dependencies and live node state (2026-12-18)

- **Risk:** The initial Agent Flow surface was only a textual progress timeline; dependency order and relationships were not visible as a graph.
- **Fix:** Added a deterministic DAG layout and pannable/zoomable SVG graph with dependency edges. Node status is driven by actual server progress events. The first Image Studio task now displays its approved plan graph.
- **Regression coverage:** Pure layout tests cover dependency layers, sibling rows, fan-in edges and empty/unknown dependency handling.
- **Status:** Implemented on `phase-23/agent-flow-graph-canvas`; hosted Ubuntu/Windows CI pending. Graph editing and multi-node planner UI remain open.


## JINKY-RESOURCE-002 — Concurrent task plans can contend for an exclusive GPU (2026-12-18)

- **Risk:** Sequential execution inside one plan does not prevent two separately approved plans from entering the same GPU-backed engine simultaneously.
- **Fix:** Added a process-wide FIFO lease acquired around each task node whose capability declares exclusive GPU use. Lease release is guaranteed on success, handler failure and cancellation.
- **Queue behaviour:** Cancellation removes a waiting plan; queue wait is bounded to ten minutes; timeout is surfaced as `resource-unavailable`. CPU/non-exclusive work bypasses the lease.
- **Tests:** FIFO handoff, cancelled waiter, non-GPU independence and end-to-end task executor serialization.
- **Limit:** Does not coordinate multiple server processes or other applications using the GPU. Provider-native reservation/queue telemetry remains future work.
- **Status:** Implemented on `phase-23/exclusive-gpu-lease`; hosted Ubuntu/Windows CI pending.


## JINKY-FLOW-001 — The Agent Flow preview was single-node only (2026-12-18)

- **Risk:** A graph canvas over a hard-coded one-node plan demonstrates progress but not an actual multi-step workflow.
- **Fix:** Added a bounded pure builder and editable Jinky step list for one-to-four sequential Image Studio generation nodes. Each node has its own user-authored prompt and explicit predecessor dependency. The complete graph is prepared and approved as one one-use ticket.
- **Execution:** Reuses the existing Image Studio executor per node; nodes remain sequential and all outputs are registered as versioned shared assets. The result panel aggregates previews/assets and task history stores the plan summary.
- **Tests:** Plan defaults, stable IDs, dependency chain, prompt trimming, empty/overlong prompts and max-step bound. Existing task-execution tests cover deterministic sequential execution and cancellation.
- **Limit:** Specialist-role planning, graph edge editing, multi-studio orchestration and model-authored plan execution remain future work.
- **Status:** Implemented on `phase-23/multi-node-agent-flow-planning`; hosted Ubuntu/Windows CI pending.


## JINKY-FILES-001 — Workspace editing needs compare-and-swap and recoverable versions (2026-12-18)

- **Risk:** A direct text replacement could overwrite changes made after the user previewed a file, and could destroy the previous contents.
- **Fix:** Added `workspace.update` requiring the preview SHA-256. Execution serializes same-file writes and rechecks the hash before replacing. Stale edits fail without overwriting.
- **Recovery:** Prior text is stored in a durable version record with project ID, original path, timestamp and verified SHA-256 before an atomic staged replacement. Project archive export/restore preserves and remaps these records.
- **Safety:** Separate one-use approval; 128 KB limit; allowlisted text types; sensitive credentials/keys excluded; realpath/symlink containment; cancellation; no write retries.
- **Tests:** Update API approval, stale-hash rejection, cancellation, content backup, sensitive file exclusion and archive restore of previous versions.
- **Status:** Implemented on `phase-23/approved-workspace-editing`; hosted Ubuntu/Windows CI pending.


## JINKY-FILES-002 — Workspace copy must not overwrite or mutate the source (2026-12-18)

- **Risk:** A naive copy could overwrite a destination or accidentally remove an existing file if exclusive creation failed.
- **Fix:** Added `workspace.copy` with exact source SHA-256 validation, managed relative source/destination paths, existing parent requirement and exclusive `wx` destination creation. Cleanup removes a partial file only after this operation itself successfully created it.
- **Approval:** Separate one-use project-bound approval ticket; direct write endpoint remains denied. Source is never changed.
- **Tests:** Exact copy bytes, stale source hash, same-path rejection, existing destination preservation, runner dispatch and API approval.
- **Status:** Implemented on `phase-23/approved-workspace-copy`; hosted Ubuntu/Windows CI pending.


## JINKY-FILES-003 — Workspace file organisation needs safe move and rename (2026-12-18)

- **Risk:** Moving or renaming after a user preview could relocate a newer file version or silently replace a destination.
- **Fix:** Added source-preview SHA-256 compare, exact relative paths, existing destination-parent requirement, exclusive destination creation and post-copy source identity/hash checks before source unlink.
- **Approval:** Move and rename use separate project-bound one-use approval tickets; direct tool execution remains read-only.
- **Tests:** Stale hash, destination collision, cross-folder move, folder-local rename, tool dispatch and HTTP approval.
- **Limit:** No delete/quarantine/restore or directory operations in this increment.
- **Status:** Implemented on \`phase-23/approved-workspace-move-rename\`; hosted Ubuntu/Windows CI pending.


## JINKY-FILES-004 — Workspace deletion must remain recoverable (2026-12-18)

- **Risk:** Permanent deletion would bypass the workspace's version history and make accidental destructive actions unrecoverable.
- **Fix:** \`workspace.quarantine\` stores UTF-8 contents and integrity metadata in managed project history before removing the source. Quarantine and restore require separate one-use approvals.
- **Restore guarantees:** Restore validates project ownership and SHA-256, never overwrites an existing file, and removes the quarantine record only after successful restoration.
- **Portable backup:** Quarantine records are included in project archives, validated on import and rebound to the new project ID.
- **Bounds:** Allowlisted regular UTF-8 text files under 128 KB; 500 records per project. No permanent, recursive or directory deletion.
- **Tests:** Service, runner, API approval, cross-project isolation, collision handling and portable archive restore.
- **Status:** Merged to main via PR #30 (`fb28ae94794155bf0661b05504ab8500285cc4d2`); Ubuntu and Windows CI passed.

 
## JINKY-FILES-005 — Workspace folder creation and empty-folder backup

- **Risk:** Users could create files only inside pre-existing directories, and empty folders were omitted from portable project backups.
- **Fix:** Added `workspace.mkdir` for exactly one new folder with an existing parent. Creation is relative-path-only, non-recursive, create-only and uses managed-root containment checks.
- **Approval:** Local-only, project-bound, one-use confirmation. Direct execution remains denied.
- **Discovery:** Workspace listing returns bounded folder paths, including empty folders.
- **Backup/restore:** Optional manifest folder metadata preserves empty workspace folders. Import validates path safety, collisions and bounds; previous version-1 archives remain compatible.
- **Tests:** Folder primitive, invalid/reserved paths, listing, runner dispatch, direct-write denial, one-use approval and empty-folder archive round trip.
- **Limit:** No recursive folder creation, folder delete/move/rename, upload/download or external transfer.
- **Status:** Merged to main via PR #31 (`fd924ce3c3fdc8d1a61a51d6800728469f3a1223`); Ubuntu and Windows CI passed on run 50237681979.

 
## JINKY-FILES-006 — Workspace import/export must be bounded and integrity-checked

- **Risk:** Arbitrary uploads/downloads could bypass workspace path boundaries, overwrite project files or transfer untrusted binary content without a verifiable identity.
- **Fix:** Added browser-mediated `workspace.import` and `workspace.export` for allowlisted UTF-8 text files under 128 KB only.
- **Import approval:** Local-only, project-bound, one-use ticket. Exact relative destination, byte size and SHA-256 are shown before approval. Import is create-only; parent must exist; no overwrite.
- **Export integrity:** Server requires the preview SHA-256 to still match, hashes exact stored bytes and the browser independently verifies the digest before initiating download. Export is read-only and local-only.
- **Boundaries:** Reject invalid UTF-8, unsupported extensions, hidden/sensitive/parent/absolute paths, Windows device names, trailing-dot/space segments, symlinks and oversized files. No binary/media uploads, arbitrary local paths, external transfer, shell or executable code.
- **Tests:** Runner schema, UTF-8/size validation, no-overwrite import, exact export content/hash, local API route and one-use approval/replay.
- **Status:** Merged to main via PR #32 (`0482e417dcb49af5019469f6d6cc85765cc842b9`); Ubuntu and Windows CI passed on run 50239843875.


## JINKY-GIT-001 — G1 activity feed and unknown remote redaction

- **Observed:** The initial G1 panel feed listed newest events first and showed only timestamp/message, omitting the project-wide live elapsed timer, current stage, severity detail and expandable event context. The remote URL redaction fallback could retain raw text for an unrecognised custom transport format.
- **Evidence/root cause:** The first feed implementation prepended entries and stored no measured run start/duration or stage/detail metadata. The remote redaction fallback attempted partial string replacement for any unparseable URL instead of failing closed.
- **Fix attempt (v1.6.193):** Feed entries now append chronologically; active operations expose the current stage and a timer measured from request start; each event includes severity and expandable details, retaining Clear and Collapse/Expand. Remote sanitisation now allowlists HTTP(S), SSH and Git URL schemes and returns a generic redacted label for unsupported/malformed formats. Added an unsupported custom-remote token-query regression test.
- **Validation:** Previous PR-head CI run 50254367595 passed before this follow-up. The updated PR must rerun Ubuntu/Windows CI. Runtime acceptance remains pending.
- **Status:** Implemented in the open G1 PR branch; follow-up CI pending. No G1 write capability was added.


## JINKY-GIT-002 — Do not persist absolute local repository paths in portable project history

- **Observed:** The G1 link event included the full local repository path in Jinky project history. Project history can be included in portable project backups, which could disclose the user's Windows account/folder layout when an archive is shared.
- **Fix attempt (v1.6.193):** The persisted link event now stores only repository name, opaque repository identity, selected remote name and read-only status. The canonical path remains only in the local binding registry and the local Git panel where it is needed for inspection.
- **Validation:** Source change made on the G1 PR branch; updated PR-head CI pending. No actual Windows runtime acceptance performed.
- **Status:** Implemented in source; validation pending.

### JINKY-GIT-001 — hosted validation update (v1.6.194)

- **Validation evidence:** PR #35 was merged as `453e86671df922c56601b46ffd930e1a35abaad9`. GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed both Ubuntu and Windows jobs on the exact merged PR head `526fd09b201897cb314bd3e5ea69257aad5353d5`, including the dedicated G1 tests and production build.
- **Status:** Hosted CI validation confirmed. Actual interactive Windows desktop behavior is still unverified; do not mark full G1 user acceptance complete until the running app is checked.

### JINKY-GIT-002 — hosted validation update (v1.6.194)

- **Validation evidence:** The path-privacy change is included in the exact PR head covered by passing Ubuntu/Windows run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), and PR #35 is merged to main.
- **Status:** Hosted CI validation confirmed. Actual Windows desktop runtime acceptance remains outstanding.

### JINKY-GIT-001 — validation and acceptance sequencing update (v1.6.195)

- **Hosted validation:** G1 implementation, including the activity feed and fail-closed remote redaction, is merged via PR #35. Exact tested head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu and Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- **Runtime acceptance:** Per the user's explicit sequencing decision, interactive Windows desktop acceptance is deferred until the complete PanelForge roadmap build. It is not an interim blocker and is not marked as passed.
- **Current status:** Implemented and hosted-CI validated; consolidated desktop acceptance pending roadmap completion.

### JINKY-GIT-002 — validation and acceptance sequencing update (v1.6.195)

- **Hosted validation:** The absolute-path privacy change is included in the exact PR #35 head covered by passing Ubuntu/Windows run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- **Runtime acceptance:** User deferred desktop verification until the complete roadmap build.
- **Current status:** Implemented and hosted-CI validated; consolidated desktop acceptance pending roadmap completion.

## JINKY-GIT-003 — bounded diff preview must be safe and reviewable (2026-12-18)

- **Risk:** Showing raw repository changes could disclose credentials, binary payloads or unsafe file paths, or produce an unbounded response. A preview could also become stale while the worktree changes.
- **G2A implementation attempt (v1.6.196):** Added local-only changed-file discovery and diff preview. Tracked and untracked text changes are included only when explicitly selected. Hidden/secret/credential paths, likely credential/private-key content, unsupported extensions, binary content, symlinks, non-portable names and oversized files are excluded. Limits are 20 files, 64 KB per file, 256 KB total and 128 KB per selected untracked source.
- **Stale-state controls:** Preview records expire after two minutes and bind repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. State and selected content are rechecked after preview generation. Git diff disables external diff and textconv; configured clean/smudge/process filters are detected by reading local config key names only and cause inspection to fail closed before status/diff commands; no shell or network.
- **Tests added:** Candidate filtering, explicitly selected tracked and untracked diff output, size/fingerprint metadata, non-local request rejection and verification that preview does not stage or alter repository files.
- **Validation attempts:** Run [50261207018](https://github.com/Whippet-UK/PanelForge/actions/runs/50261207018) failed TypeScript because a dense spread-based request validation expression did not parse; split it into explicit array/count/type guards. Run [50261698955](https://github.com/Whippet-UK/PanelForge/actions/runs/50261698955) then exposed an unescaped apostrophe in the initial-commit error string; changed the string delimiter. Both failures were corrected on the branch; fresh CI for the current head is required. No local tests/build or desktop runtime test performed.
- **Status:** Implemented in source; confirmation awaits Ubuntu/Windows CI. G2B staging approval/commit preparation remains unimplemented.

## JINKY-GIT-003 — bounded diff preview must be safe and reviewable (2026-12-18)

- **Risk:** Showing raw repository changes could disclose credentials, binary payloads or unsafe file paths, or produce an unbounded response. A preview could also become stale while the worktree changes.
- **G2A implementation attempt (v1.6.196):** Added local-only changed-file discovery and diff preview. Tracked text changes are shown; untracked text is included only when explicitly selected. Hidden/secret/credential paths, unsupported extensions, binary content, symlinks, non-portable names and oversized files are excluded. Limits are 20 files, 64 KB per file, 256 KB total and 128 KB per selected untracked source.
- **Stale-state controls:** Preview records expire after two minutes and bind repository/binding identity, HEAD, index fingerprint, worktree fingerprint and selected untracked content hashes. State and selected content are rechecked after preview generation. Git diff disables external diff and textconv; all invocations use fixed argument arrays, no shell and no network.
- **Tests added:** Candidate filtering, tracked plus explicitly selected untracked diff output, size/fingerprint metadata, non-local request rejection and verification that preview does not stage or alter repository files.
- **Validation:** Automated test and workflow step added; current branch CI pending. No local tests/build or desktop runtime test performed.
- **Status:** Implemented in source; confirmation awaits Ubuntu/Windows CI. G2B staging approval/commit preparation remains unimplemented.
- **Test-harness correction:** The non-local request test originally attempted repository binding with the local-request guard already disabled, so setup failed before its cleanup block and left the test HTTP server open. The test now binds locally, toggles the guard off, and then asserts both diff routes return 403. Server connections are explicitly closed in test cleanup.
- **G2A CI finding:** Windows run [50262896921](https://github.com/Whippet-UK/PanelForge/actions/runs/50262896921) exposed that the content scanner did not recognise `API_TOKEN` assignment syntax; the untracked secret fixture appeared as an eligible candidate. Added `api[_-]?token` to the secret assignment detector. The other four G2A tests passed on Windows. The first G2A test then failed only because `git status --porcelain=v1` reported an untracked directory as `?? docs/` rather than `docs/notes.md`; the assertion now reflects Git's compact directory reporting. Fresh Ubuntu/Windows validation is required.

## JINKY-GIT-004 — staging must be explicit, bounded and one-use approved (2026-12-18)

- **Risk:** A reviewed diff could become stale before staging, an approval could be replayed or used for another project/repository, or a broad pathspec could stage unrelated files.
- **G2B implementation attempt (v1.6.197):** Added a two-step ticket workflow: prepare a staging approval, then explicitly approve or decline it. Tickets are one-use, project/repository/binding-bound, expire no later than the two-minute diff preview, and bind HEAD, index/worktree fingerprints, exact selected paths, selected file snapshots and a reviewed one-line commit subject.
- **Revalidation:** Immediately before staging, revalidate repository binding, branch/HEAD, active operation/conflict state, index/worktree fingerprints, candidate eligibility and selected file snapshots. Stale approval is consumed and rejected without staging.
- **Mutation limit:** `git add --` receives only `:(literal)` pathspecs for the explicitly approved paths. No stage-all, commit, amend, remote operation, reset, clean, shell or arbitrary command. Selected tracked files are limited to 5 MB each and 20 MB total; untracked files retain the 128 KB cap.
- **Commit preparation:** Store only a 10-minute in-memory draft with message and staged paths. No commit is created; response explicitly reports `commitCreated: false`.
- **Tests added:** Exact selected paths only, no staging before approval, one-use replay rejection, stale worktree rejection, project binding, decline and non-local request rejection.
- **CI finding:** Ubuntu run [50265771362](https://github.com/Whippet-UK/PanelForge/actions/runs/50265771362) passed TypeScript but the first three G2B tests failed because the test helper eagerly read a response body as an assertion message before parsing JSON. Added an `expectStatus` helper that reads the body only on failure. The latest head requires fresh Ubuntu/Windows CI. No local tests/build or desktop runtime test performed.
- **Status:** Implemented on feature branch; awaiting Ubuntu/Windows hosted CI.

### JINKY-GIT-003 — final G2A hosted validation (v1.6.197)

- PR #37 merged to main as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows hosted CI run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, all configured tests and production build. G2A is merged and hosted-CI validated; desktop runtime acceptance remains deferred until full roadmap completion.

### JINKY-GIT-004 — G2B status update (v1.6.197)

- One-use approval, explicit literal-path staging and commit preparation are implemented on `phase-23/jinky-git-stage-approval`. Dedicated tests and Ubuntu/Windows workflow step are present. Hosted CI pending for this branch; no local or desktop test performed.


### JINKY-GIT-004 — G2B final hosted validation and merge (v1.6.198)

- **Merge:** PR #38 merged as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Validation:** Exact corrected head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu and Windows hosted CI run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556), including the G2B suite and production build.
- **CI correction:** Two assertions in the stale-approval and project-bound-approval tests read the response body for an assertion message, then attempted to parse the same body as JSON. They now assert status without consuming the body; subsequent JSON parsing succeeds. No product runtime defect was indicated by this failure.
- **Status:** Implemented, merged and hosted-CI validated. Desktop/runtime acceptance remains deferred until the complete roadmap build.
- **Next:** G3 remote delivery, separately scoped from G2 staging and G4 recovery.


## v1.6.199 — G3A public GitHub remote preflight

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.199.md) — public GitHub remote identity parsing, anonymous remote HEAD inspection, UI, regression tests and CI integration.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.199.md) — G3A scope, transport safety, unknown protection/permission state and G3B authentication gate.


### Jinky Git remote preflight (G3A) — merged and validated

G3A is merged in PR #40 and passed Ubuntu/Windows CI run 50268871324. Jinky verifies public GitHub remote identity, symbolic default branch and remote HEAD using anonymous HTTPS, with credential helpers disabled and TLS verification enforced. It rejects embedded credentials and unsafe local HTTP/rewrite/include configuration. No fetch or write is performed. Branch protection and remote write permission remain unknown; G3B authenticated delivery is not enabled.

### JINKY-GIT-006 — short-lived authenticated GitHub policy preflight (2026-12-18)

- **Risk:** G3 remote writes require a credential bound to the selected repository and authoritative policy checks. Persisted tokens, credential helpers, URL credentials, request logging or treating a policy 404 as unprotected could expose credentials or bypass branch protections.
- **Mitigation (v1.6.201):** Added fine-grained PAT authentication through a local-only route. Token is held only in server memory for at most 10 minutes, automatically deleted, explicitly revocable and removed when the repository binding is unlinked. No token is returned or persisted to project history/settings/logs/Git config/remote URLs.
- **Policy checks:** Verify authenticated repository identity, default branch, branch SHA and account push permission; read branch protection and active rulesets. Treat 404, denied or unavailable policy responses as Unknown and block the session. The token's Pull requests write grant cannot be proven through a non-mutating request and remains a prerequisite for the later PR operation.
- **Private repository support:** Authenticated branch SHA comes from the GitHub branches API; no anonymous `git ls-remote` is required. G3A remains anonymous/public-only.
- **Current boundary:** Authenticated preflight only. No commit, push, PR, merge or branch deletion. All write capability flags remain false.
- **Validation:** Dedicated mock API tests added; hosted Ubuntu/Windows CI pending. No local or desktop runtime validation claimed.
- **Next:** G3B-2 may implement separate one-use approval for exact commit/delivery branch push and PR creation only after CI validates this preflight. Merge remains separately scoped.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

### JINKY-GIT-006 — G3B-1 merge and validation status (2026-12-18)

- **Merged:** PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Validation:** Exact tested head `bdf533c302a8d6c0bc40a4d1c205c3387275bc67` passed Ubuntu/Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019), including TypeScript, all configured tests and production build.
- **Remaining boundary:** No remote write operations are enabled. Contents write and Pull requests write token scopes remain unverified and must be handled by later explicit operations.

### JINKY-GIT-007 — G3B-2 approval-gated remote branch and PR delivery (2026-12-18)

- **Observed gap:** G3B-1 authenticates and inspects GitHub policy, while G2B prepares a short-lived staged commit record. There was no approved operation to create a remote delivery commit, branch or PR.
- **Security/root-cause context:** Fine-grained PAT `Contents: write` and `Pull requests: write` cannot be confirmed by read-only API calls. A write path must therefore use an exact one-use approval, verify the repository and policy again, handle permission denial, and never blindly retry a non-idempotent ref or PR write.
- **Implementation attempt (v1.6.203, validation pending):** Add local-only delivery prepare/approve routes; require local HEAD to equal authenticated remote default-branch SHA; read only exact approved staged index blobs; create a dedicated branch and PR through GitHub Git Data/Pulls APIs; revalidate state and branch rules; retain a branch if PR creation cannot be confirmed; add mutation lock and invalidation on binding/session changes.
- **Affected source:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`.
- **Tests added:** Successful branch/PR path, exact staged content, replay rejection, stale worktree invalidation, Contents write denial, PR write denial/partial delivery and local-only request boundary.
- **Current status:** Implementation branch `phase-23/jinky-git-delivery-branch-pr`, based on `316bd16b0af937378909c0f5b45156e177f82dce`. Hosted Ubuntu/Windows CI and PR review pending. Do not mark confirmed until those checks pass; desktop/runtime acceptance remains deferred.
- **Remaining limits:** No default-branch push, local commit, merge, branch deletion, force-push, automatic rollback or G4 recovery.

### JINKY-GIT-007 — G3B-2 approved remote delivery branch and PR (merged 2026-12-18)

- **Merged:** PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Validation:** Exact PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, all configured tests and production build. Post-merge run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- **Delivered:** Local-only one-use delivery approval, exact staged content hash revalidation, GitHub Git Data commit/ref creation, dedicated delivery branch, PR creation, explicit UI and partial-result handling.
- **Safety:** No local commit, default-branch update, merge, force-push, branch deletion or blind retry. Active delivery-branch rules fail closed. If PR creation cannot be confirmed after branch creation, retain the branch and return a compare URL.
- **Remaining G3:** Safe fast-forward default-branch push, required-check/review-aware PR merge and resulting SHA verification, separate branch cleanup approval. G4 recovery remains unimplemented.

````


## docs/project/PHASE_DELIVERY_LOG.md

````text
# Phase delivery log

See repository history for prior phases. Current batch appended below.

## Uncommitted / current batch — v1.6.87 (2026-12-15) GIF Story Start Services

### Intent
Add a one-click **Start GIF Story Services** control that launches Gina ComfyUI so GIF Story stops using procedural fallback when diffusion is available.

### Files in this batch
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (created)
- `gif-story-maker/frontend/src/api.ts` (startServices / getServicesStatus)
- `src/App.tsx` (wired toolbar; self-healed by server bootstrap if truncated)
- `server.ts` (bootstrap: restores ComfyUI service routes + App toolbar on launch)
- `gif-story-maker/.env` / `.env.example` (Gina ComfyUI paths)
- `scripts/fix-app-gif-toolbar.mjs`, `scripts/fix-panel-forge.bat`, `scripts/apply-gif-story-services.mjs`, `scripts/RESTORE_GIF_STORY_SERVICES.md`
- `PROJECT_CHANGELOG.md` entry v1.6.87 (pending full archive append on next local sync)

### Status
Pushed to GitHub `main`. Runtime confirmation still required from user (button starts ComfyUI; Generate Panel uses real diffusion).

## Uncommitted / current batch — v1.6.88 (2026-12-16) Jinky Local Voice (Kokoro TTS + Whisper STT, CPU-only)

### Intent
Integrate local CPU-pinned Kokoro TTS (`bf_emma`, `en-gb`, `models/voice/kokoro-v1.0.onnx`, `models/voice/voices-v1.0.bin`) and future-proof `faster-whisper` (`base`, `int8`) STT into Jinky Local Inference with sentence-by-sentence streaming, `<think>` stripping, instant interruption (`Stop`, `Clear`, `Escape`, new turn), and `USE_MIC` silence detection.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (created)
- `src/utils/jinkyVoice.ts` (created)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.gitignore` (modified — ignores `models/`)
- `.env.example` (modified)
- `Install-PanelForge.bat` (modified — Python pip voice packages only)
- `Start-PanelForge.bat` (modified — optional CPU sidecar startup)
- `DEPENDENCIES_AND_DOWNLOADS.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (created/updated)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; build/lint/py_compile verification run in workspace. Live Windows Kokoro TTS playback and Whisper microphone capture pending host confirmation (model weights under `models/` remain untracked).

## Uncommitted / current batch — v1.6.89 (2026-12-16) Auto-Start Jinky CPU Voice Sidecar & Persist Voice Mode

### Intent
Automatically start the CPU-only Jinky voice sidecar on app/server load and persist the user's Voice Mode toggle across reloads.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `.env.example` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.90 (2026-12-16) Start Voice Sidecar With Jinky LLM Start/Stop

### Intent
Start the CPU voice sidecar only when the user selects/loads an LLM model and starts Jinky (and stop it when Jinky stops), rather than on app boot or page load.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Start-PanelForge.bat` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified.

## Uncommitted / current batch — v1.6.91 (2026-12-16) Launcher Port 3000 Pre-Flight & `EADDRINUSE` Guard

### Intent
Prevent `Start-PanelForge.bat` from crashing on `EADDRINUSE: 0.0.0.0:3000` when an older PanelForge `node` process is still holding port `3000`, warn if a stale bootstrap `server.ts` is present, and handle `httpServer` bind errors cleanly in `server.ts`.

### Files in this batch
- `Start-PanelForge.bat` (modified)
- `server.ts` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.92 (2026-12-16) Restore Full `src/App.tsx` (Fix Blank Screen)

### Intent
Fix the blank browser screen at `http://localhost:3000` caused by `src/App.tsx` still containing the legacy truncated `return null;` stub.

### Files in this batch
- `src/App.tsx` (modified — restored full 989-line shell with `GifStoryServicesToolbar` & `JinkyServiceWorkspace`)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows browser confirmation pending host sync.

## Uncommitted / current batch — v1.6.93 (2026-12-16) Auto-Enable Voice Mode, Python Probe & One-Click Voice Package Install

### Intent
Start Voice Mode automatically (`true` by default), truthfully report missing `kokoro-onnx`/`numpy` Python packages instead of green `Online`, probe multiple Python interpreters (`python` / `py -3` / `.venv-voice`), and provide a one-click **Install Voice Packages** + **Test Voice** button in Jinky.

### Files in this batch
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `Install-PanelForge.bat` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` and `npm run build` verified; Windows voice package install & playback test pending host sync.

## Uncommitted / current batch — v1.6.94 (2026-12-16) Fix `/api/jinky/tts` & `/api/jinky/stt` Premature Abort & Inline Voice Card Feedback

### Intent
Fix silent hanging of `/api/jinky/tts` and `/api/jinky/stt` caused by `req.on('close')` firing right after `express.json()` parses the body on Node 18+/22+/26+, and show install/test/error feedback directly inside the Local Voice Sidecar card.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Confirmed working on Windows (`"ok she is talking now"`).

## Uncommitted / current batch — v1.6.95 (2026-12-16) Jinky UI Voice Selector, Speed, Volume & Playback Controls

### Intent
Expose Voice selector (populated from `voices-v1.0.bin`), Accent/Language selector, Speed slider (`0.70x`–`1.50x`), Volume slider (`0%`–`100%`), inline Stop, and Reset controls directly in Jinky's Local Voice Sidecar card with `localStorage` persistence.

### Files in this batch
- `tools/jinky_voice_sidecar.py` (modified)
- `server.ts` (modified)
- `src/utils/jinkyVoice.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live UI control test pending host sync.

## Uncommitted / current batch — v1.6.96 (2026-12-16) Unified GIF Story Monitor Panel & Fixed LTX-Video Playback

### Intent
Eliminate the separate `Live` preview/log drawer above GIF Story so live ComfyUI still/LTX-Video progress runs inside the original preview output panel, and fix `<video>` playback/scrubbing/auto-play so generated LTX-Video clips animate unmistakably in place.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows live GIF Story generation & playback test pending host sync.

## Uncommitted / current batch — v1.6.97 (2026-12-16) Full ComfyUI Model Discovery & Workflow Settings

### Intent
Expose ComfyUI checkpoints, UNET/GGUF diffusion models, single/dual CLIP encoders, VAEs, CLIP Vision, LoRAs, samplers/schedulers, and LTX-Video / Wan 2.1 / Wan 2.2 (I2V & T2V) engines directly inside GIF Story Studio.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (created)
- `gif-story-services.ts` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows ComfyUI model discovery & Wan/SDXL/Flux/LTX generation test pending host sync.


## Uncommitted / current batch — v1.6.98 (2026-12-16) Full Gina GIF Studio Feature Port + Project-Wide Live Activity Logs

### Intent
Port all Gina-AI-Assistant GIF Studio features (RIFE VFI, Sequential I2V Continuity, VRAM Purge & CUDA OOM Guard, Thermal Governor, Live GPU Stats, Resolved Workflow JSON Inspector, Frame Trim, Loop Count, Draggable Meme Text, Quick Export, Mux Audio) and enforce project-wide Jinky-style Live Action Logs docked inside preview windows or dedicated log panels.

### Files in this batch
- `src/utils/liveActivityLog.ts` (created)
- `src/components/common/LiveActivityLogPanel.tsx` (created)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (created)
- `AGENTS.md` (modified)
- `src/App.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/components/gauges/GaugeLibraryWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/components/designer/DesignerWorkspace.tsx` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/backend/db.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/bridge_cli.py` (modified)
- `gif-story-maker/backend/main.py` (modified)
- `gif-story-maker/frontend/src/types.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/AdvancedRenderDrawer.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified; Windows host sync & live testing pending.


## Uncommitted / current batch — v1.6.99 (2026-12-16) Consolidated Sensor Panel Hub Tab & AIDA64 Exclusion

### Intent
Consolidate all PC sensor and panel-design tools (Designer, Sensors, Gauge Studio 100-state maker, Vector & Textures, Font Studio, PC Bridge) under a single **Sensor Panel** workspace tab with internal sub-tabs, and formally exclude all AIDA64 ports/features.

### Files in this batch
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `CROSS_PROJECT_TRANSFER_LEDGER.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `tsc --noEmit` (`npm run lint`) and `vite build` (`npm run build`) verified cleanly; Windows host sync & browser check pending.

## Uncommitted / current batch — v1.6.100 (2026-12-16) Auto-Fill Required ComfyUI Node Inputs (`RIFE VFI` Fix)

### Intent
Fix ComfyUI node `21` (`RIFE VFI`) prompt validation failure when running `Wan T2V` + `RIFE 2x` by auto-filling required schema defaults from `/object_info` (including `torch_compile=False`, `dtype`, and `batch_size`), and clarify the procedural fallback banner when upstream ComfyUI generation fails.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan T2V + RIFE 2x live test pending.

## Uncommitted / current batch — v1.6.101 (2026-12-16) Inter-Stage VRAM Purge, 8 GB GPU Speed Presets & Heavy Offload Detection

### Intent
Eliminate Stage 1 -> Stage 2 VRAM starvation on 8 GB GPUs, warn immediately when heavy models (e.g. Wan 14B) spill to system RAM over PCIe, and add a 1-click **Optimize for 8 GB GPU** control plus `1.3B`/`GGUF`/`fp8`-first presets.

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows host sync & Wan/Flux runtime confirmation pending.

## Uncommitted / current batch — v1.6.102 (2026-12-16) Fix Stuck Wan I2V Run, Live Measured `it/s`, Full Background Logs, LHM Alert Flood Fix, `Jinkymark Studio` Branding & Gina-AI Phases 18–24

### Intent
Fix the stuck `Animating with Wan I2V` state and timeouts, add real measured `it/s` + ETA readouts to GIF Story and PanelForge Render Studio, eliminate the LHM threshold flood masking `DebugLogBar` while routing all ComfyUI/FFmpeg/bridge logs, rename the app to **Jinkymark Studio** (preserving **PanelForge Render Studio**, `metadata.json` name, localStorage keys, and launcher filenames), and stage Gina-AI Phases 18–24 in `BUILD_ROADMAP.md` (with permanent AIDA64 exclusion).

### Files in this batch
- `gif-story-maker/backend/ai_engine.py` (modified)
- `gif-story-maker/backend/ffmpeg_engine.py` (modified)
- `gif-story-services.ts` (modified)
- `server.ts` (modified)
- `gif-story-maker/frontend/src/useGifStoryLive.ts` (modified)
- `gif-story-maker/frontend/src/api.ts` (modified)
- `gif-story-maker/frontend/src/components/MonitorLiveFeed.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryServicesToolbar.tsx` (modified)
- `gif-story-maker/frontend/src/components/GifStoryStudio.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/types/telemetry.ts` (modified)
- `src/engine/telemetryEngine.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/components/debug/DebugLogBar.tsx` (modified)
- `index.html` (modified)
- `src/main.tsx` (modified)
- `src/App.tsx` (modified)
- `src/components/display/FullscreenDisplay.tsx` (modified)
- `src/components/help/HelpDrawer.tsx` (modified)
- `src/components/sensors/SensorsWorkspace.tsx` (modified)
- `src/components/bridge/BridgeWorkspace.tsx` (modified)
- `src/utils/storage.ts` (modified)
- `src/data/crimsonCarbonSensorTemplates.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/jinky/JinkyCodePreviewPanel.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; awaiting final build/lint/runtime verification pass and Windows host sync.

## Uncommitted / current batch — v1.6.103 (2026-12-16) RTX 3070 Ti 8 GB + Ryzen 5600X Optimal Model Profiles & Prompt-Accuracy Defaults

### Intent
Ensure every active model suite (GIF Story ComfyUI, PanelForge Render Studio Forge, Jinky Local LLM, and Roadmap Phases 18–24 requirements) defaults to RTX 3070 Ti 8 GB + Ryzen 5 5600X settings tuned for prompt accuracy, quality, and speed, with automatic tuning on model switch and zero hidden prompt rewrites.

### Files in this batch
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `gif-story-maker/backend/ai_engine.py` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `py_compile`, `npm run lint`, and `npm run build` verified cleanly; Windows runtime test pending host sync.

## Uncommitted / current batch — v1.6.104 (2026-12-16) Rename to `Jinkymark Render Studio`, Full 8-GGUF RTX 3070 Ti Support & Phase 18 Top-Level Decisions

### Intent
Rename UI/doc references from `PanelForge Render Studio` to **Jinkymark Render Studio**, support all 8 installed user GGUFs with RTX 3070 Ti GPU offload counts + vision `--mmproj` auto-pairing/clearing, and record the user's Phase 18 decisions (top-level `Image Studio` tab + all local models) in `BUILD_ROADMAP.md`.

### Files in this batch
- `server.ts` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/vector/VectorTextureStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `README.md` (modified)
- `AGENTS.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and dev server verification verified.

## Uncommitted / current batch — v1.6.105 (2026-12-16) Phase 18: Image Studio (ComfyUI + Local Vision + Inpaint + 109 Styles)

### Intent
Implement Phase 18 (`Image Studio`) as a standalone top-level navigation tab backed by local ComfyUI (`/api/image-studio/*`) and Jinky local Vision `--mmproj`, including the 4-tab settings panel, 109 visual styles, 4-slot references, Vary & Upscale, interactive Inpaint canvas, Describe Image, Flat BG Remover, VRAM History Graph, History Strip, and docked Live Action Feed.

### Files in this batch
- `src/types/imageStudio.ts` (created)
- `src/data/imageStudioStyles.ts` (created)
- `image-studio-services.ts` (created)
- `src/components/imageStudio/ImageInpaintCanvas.tsx` (created)
- `src/components/imageStudio/ImageInputDeck.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (created)
- `src/components/imageStudio/ImageStudioWorkspace.tsx` (created)
- `server.ts` (modified)
- `src/utils/debugLog.ts` (modified)
- `src/utils/liveActivityLog.ts` (modified)
- `src/utils/backgroundRemoval.ts` (modified)
- `src/App.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)

### Status
Local uncommitted changes; `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), and local Express `/api/image-studio/*` checks pending verification pass; Windows ComfyUI/llama.cpp live generation test pending user host test.


## Phase 20 — v1.6.106 foundation (branch upload)

- `src/App.tsx` modified
- `src/components/musicStudio/MusicStudioWorkspace.tsx` created
- `PROJECT_CHANGELOG.md` updated
- `PHASE_DELIVERY_LOG.md` updated
- `PROJECT_CODE_CHANGE_ARCHIVE.md` pending (large file retrieval failed)

Foundation only; engine integration and validation pending. Changes on phase-20-music-studio, not merged to main.


## Current batch — v1.6.107 (2026-12-17) Phase 20.1 ACE-Step Local API Connection & Read-Only Model Inventory

### Intent
Connect PanelForge Music Studio to the user's already-running local ACE-Step API without starting the service, initialising models, allocating GPU memory, downloading weights, or modifying Gina_AI.

### Files in this batch
- `music-studio-services.ts` (created — loopback-only, read-only ACE-Step health and model inventory endpoint)
- `server.ts` (modified — register Music Studio service)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — connection status, inventory, manual refresh, polling, and real activity feed)
- `src/utils/liveActivityLog.ts` (modified — add Music Studio activity scope)
- `BUILD_ROADMAP.md` (modified — Phase 20 approved and staged)
- `PROJECT_CHANGELOG.md` (modified — v1.6.107 record)
- `PROJECT_CODE_CHANGE_ARCHIVE.md` (modified — exact complete source snapshots)
- `PHASE_DELIVERY_LOG.md` (modified — this batch record)

### Status
Source and normal-sized project records committed to GitHub branch `phase-20-ace-step-connection`; not merged into `main`. The exact-source append to `PROJECT_CODE_CHANGE_ARCHIVE.md` is pending because the GitHub connector rejected the approximately 8.6 MB replacement payload before creating a commit; existing archive content remains intact. No dependencies changed. No cross-project files transferred. Build and Windows runtime verification pending local sync. The connection check is read-only; generation is not enabled in this stage.


## Current batch — v1.6.108 (2026-12-17) Phase 20.3 Full Music Studio Engine & Workspace Integration

### Intent
Connect the already-present offline AudioCraft/Demucs Python worker to Music Studio with model inventory, audio import, sequential job execution, real logs, cancellation, output playback and documentation. Preserve read-only ACE-Step health/inventory checks and add explicit user-triggered singing task execution and integrate ACE-Step singing through the local release_task/query_result task API while keeping unsupported cover, extend and edit modes visibly unavailable; the separate AI Lyrics Generator is wired to the configured local Jinky model.

### Files in this batch
- music-studio-engine.py (modified — medium 1.5B models CPU-routed by default for the 8 GB RTX 3070 Ti profile)
- music-studio-services.ts (modified — local model inventory, imports, worker jobs, cancellation and output routes)
- src/components/musicStudio/MusicStudioWorkspace.tsx (modified — ACE-Step lyrics routing, local Jinky lyric writer, AudioCraft/AudioGen/Demucs controls, job UI and Track Library)
- server.ts (modified — Music Studio Debug Log subsystem and local Jinky lyric-generation endpoint)
- src/utils/debugLog.ts (modified — Music Studio Debug Log subsystem)
- src/data/featureCatalog.ts (modified — in-app Help entry)
- PROJECT_FEATURE_CATALOG.md (modified — master feature catalog entry)
- README.md (modified — Music Studio capability, safety and 8 GB VRAM profile documentation)
- BUILD_ROADMAP.md (modified — Phase 20.3 status)
- .env.example (modified — optional model/output/Python path settings)
- .gitignore (modified — exclude local Music Studio imports, generated WAVs and stems)
- PROJECT_CHANGELOG.md (modified — v1.6.108 entry)
- PROJECT_ISSUES_AND_FIXES.md (modified — MUSIC-001 implementation status)
- PHASE_DELIVERY_LOG.md (modified — this entry)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.108.md (created — complete exact-source companion snapshots for this batch; canonical 8.3 MB archive left untouched because the available GitHub update route rejected the oversized blob)

### Status
Source updates and the exact-source companion archive committed directly to GitHub main. The canonical PROJECT_CODE_CHANGE_ARCHIVE.md was not modified because the available GitHub route rejected the oversized archive blob; no existing history was overwritten. No pull request or user-side merge required. No dependencies installed and no model weights downloaded. Existing C:\\Gina_AI Python/model locations are only optional read-only fallbacks; no Gina_AI files, environments or weights were copied or modified. TypeScript lint/build, Python worker checks, endpoint tests, and Windows GPU runtime verification are pending. ACE-Step singing and local Jinky AI lyric generation are implemented in source; cover, extend and edit task flows remain incomplete.


## Current batch — v1.6.109 (2026-12-17) Phase 20.4 ACE-Step Cover, Extend & Edit

### Intent
Enable the three remaining Music Studio source-audio modes through the documented ACE-Step 1.5 task API. Preserve the existing local-only execution model, import-path validation, sequential job guard, actual job logs and output handling. Synchronize in-app help, master catalog, README, roadmap, issue history and exact-source archive.

### Files in this batch
- `music-studio-services.ts` (modified — ACE-Step cover/complete/repaint task routing, source/reference path selection, validation and output retrieval)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — source track selection, cover strength, continuation duration, repaint range and job controls)
- `src/data/featureCatalog.ts` (modified — in-app Help descriptions)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio operation guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.4 status and API task details)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-002 implementation attempt)
- `PROJECT_CHANGELOG.md` (modified — v1.6.109 record)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.109.md` (created — exact-source companion snapshots)

### Status
Source and normal-sized documentation updates committed directly to GitHub `main`. No dependencies, models or binaries changed; no downloads; no Gina_AI files, environments or models copied or modified. TypeScript lint/build, mocked endpoint tests, real ACE-Step cover/complete/repaint task acceptance, and Windows playback/quality validation remain pending. This is implementation in source, not runtime-confirmed functionality.


## Current batch — v1.6.110 (2026-12-17) Phase 20.5 Persistent Music Studio Track Library

### Intent
Make the Music Studio library persistent across workspace reloads and allow stored generated tracks/stems to be selected as source audio. Add local-only track discovery and guarded file playback without changing dependencies or copying external assets.

### Files in this batch
- `music-studio-services.ts` (modified — local library discovery and guarded playback route)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — startup hydration, stable audio URLs, refresh after jobs and source reuse)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — persistent library guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.5 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-003)
- `PROJECT_CHANGELOG.md` (modified — v1.6.110)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.110.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build, API route/path-safety tests and Windows persistence/playback validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.111 (2026-12-17) Phase 20.6 Musical Presets & Instrumental Routing

### Intent
Complete the approved Music Studio musical-control presets and make instrumental routing explicit, without adding dependencies or changing the local-only engine policy.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — 24 genre, 16 mood, 12 vocal-style and 8 BPM presets; Instrumental-only routing)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — Music Studio controls)
- `BUILD_ROADMAP.md` (modified — Phase 20.6 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-004)
- `PROJECT_CHANGELOG.md` (modified — v1.6.111)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.111.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.112 (2026-12-17) Phase 20.7 Basic & Expert Text to Song Workspaces

### Intent
Add the approved two-level Text to Song workspace, keeping common generation controls accessible while disclosing advanced engine and sampling controls in Expert mode.

### Files in this batch
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified — Basic/Expert mode switch and progressive control disclosure)
- `src/data/featureCatalog.ts` (modified — in-app Help)
- `PROJECT_FEATURE_CATALOG.md` (modified — master feature catalog)
- `README.md` (modified — workspace guide)
- `BUILD_ROADMAP.md` (modified — Phase 20.7 status)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — MUSIC-005)
- `PROJECT_CHANGELOG.md` (modified — v1.6.112)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.112.md` (created — exact-source companion snapshots)

### Status
Source and documentation committed directly to GitHub `main`. No dependencies, models, binaries, downloads or cross-project transfers. TypeScript lint/build and Windows runtime validation remain pending. Implementation is not yet runtime-confirmed.


## Current batch — v1.6.113 (2026-12-17) Development Order Update: Video Studio Standby

### Intent
Record the user's instruction that Video Studio must be the final implementation stage and remain on standby because current hardware makes long-video production difficult. Establish a mandatory hardware-aware design review before any future Video Studio implementation, and proceed to Phase 21 as the next requirements-review stage.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 19 moved to final execution stage; standby and hardware design gate; Phase 21 designated next review)
- `README.md` (modified — development order and deferred Video Studio note)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-001 decision record)
- `PROJECT_CHANGELOG.md` (modified — v1.6.113)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.113.md` (created — exact-source companion snapshots)

### Status
Documentation and execution-order update committed directly to GitHub `main`. Video Studio remains deferred; no Video Studio implementation, dependencies, model downloads or runtime workflows were started. Phase 21 is the next requirements-review stage, not yet approved for implementation. No dependencies, binaries, models, downloads or cross-project transfers. No Gina_AI files, environments or models copied or modified.


## Current batch — v1.6.114 (2026-12-17) Phase 21 Voice Audio Generation Requirements Review

### Intent
Begin Phase 21 discovery without prematurely approving model installation or implementation. Inspect existing Jinky voice functionality, compare the proposed Bark and XTTS v2 engines against the RTX 3070 Ti 8 GB hardware baseline, and record licence constraints.

### Findings
- Existing Jinky conversation voice support already uses CPU-only Kokoro ONNX TTS and Faster-Whisper CPU-int8 STT. It is not the planned standalone `UnifiedAudioDeck`.
- No Bark or XTTS implementation was found in the repository tree.
- Bark's official Suno repository documents MIT licensing/commercial availability, a ~12 GB full-model VRAM requirement, small-model/offload options for 8 GB GPUs, ~13–14 second typical output lengths, and no custom voice cloning.
- XTTS v2 model weights use CPML, which restricts model and output use to non-commercial purposes. User confirmation is required before selecting it.
- Proposed architecture: separate UnifiedAudioDeck from Jinky chat voice; one heavy voice engine at a time; keep Kokoro CPU as fallback; generate resumable short chunks for timeline stitching; keep reference voice samples local and require explicit cloning actions.

### Files in this batch
- `BUILD_ROADMAP.md` (modified — Phase 21 repository discovery, Bark/XTTS licensing and architecture gate)
- `README.md` (modified — current voice system and next-stage licensing summary)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-002)
- `PROJECT_CHANGELOG.md` (modified — v1.6.114)
- `PHASE_DELIVERY_LOG.md` (modified — this entry)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.114.md` (created — exact-source companion snapshots)

### Status
Requirements review only. No Phase 21 application implementation, dependency installation, model downloads or cross-project transfers. XTTS v2 selection is blocked pending user confirmation that CPML non-commercial terms are acceptable. Video Studio remains on standby as the final implementation stage.


## v1.6.115 — 2026-12-17 — Project Licensing & Compliance Documentation Foundation

### Intent
Establish recommended licences for PanelForge-owned code and documentation, a per-model/engine compliance register, attribution notices, output rights guidance, privacy baseline and security reporting policy.

### Files in this batch
- Created: `LICENSE` (MIT for PanelForge-owned application source)
- Created: `LICENSES/DOCUMENTATION-LICENSE.md` (CC BY 4.0 for original project documentation)
- Created: `MODEL_AND_ENGINE_LICENSES.md`
- Created: `THIRD_PARTY_NOTICES.md`
- Created: `OUTPUT_AND_CONTENT_RIGHTS.md`
- Created: `PRIVACY_AND_DATA_HANDLING.md`
- Created: `SECURITY.md`
- Modified: `package.json` (SPDX licence metadata)
- Modified: `README.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `src/data/featureCatalog.ts`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.115.md`

### Status
Documentation and Help-catalogue foundation committed to GitHub `main`. This does not claim that the exact licence of every existing model asset or transitive package has been audited, nor that runtime model-picker warnings are already implemented. Those are tracked follow-up requirements.

Dependencies: none added. Downloads: none. Cross-project transfers: none.


## v1.6.116 — Runtime Model Licence Warnings

### Intent
Surface a clear per-artefact licence status before users proceed with selected local models, and default unknown model files to Unverified rather than implying commercial permission.

### Files in this batch
- `src/utils/modelLicensing.ts` (created)
- `src/components/common/ModelLicenseNotice.tsx` (created)
- `src/components/imageStudio/ImageSettingsTabs.tsx` (modified)
- `src/components/musicStudio/MusicStudioWorkspace.tsx` (modified)
- `gif-story-maker/frontend/src/components/ComfyModelsModal.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.116.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No runtime/build tests run; Windows validation remains pending. Exact model-file revisions and hashes remain unverified. Complete exact snapshots are in the versioned archive; appending to the 8.29 MB master archive failed at the connector transport layer and remains outstanding (issue `DOC-ARCH-001`).

## v1.6.117 — Extended Runtime Model & Asset Licence Warnings

### Intent
Extend the shared pre-use licence warning system to the remaining active model and asset selectors: Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio.

### Files in this batch
- `src/components/common/ModelLicenseNotice.tsx` (modified)
- `src/components/vector/PanelForgeRenderStudio.tsx` (modified)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (modified)
- `src/components/fonts/FontStudioWorkspace.tsx` (modified)
- `src/data/featureCatalog.ts` (modified)
- `MODEL_AND_ENGINE_LICENSES.md` (modified)
- `BUILD_ROADMAP.md` (modified)
- `PROJECT_ISSUES_AND_FIXES.md` (modified)
- `PHASE_DELIVERY_LOG.md` (modified)
- `PROJECT_CHANGELOG.md` (modified)
- `README.md` (modified)
- `PROJECT_FEATURE_CATALOG.md` (modified)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.117.md` (created)

### Status
Committed to GitHub `main`. No dependencies, models or binaries added/downloaded. No build/lint/runtime tests run. All newly surfaced artefacts remain Unverified pending exact-source audit. Exact snapshots are in the versioned archive; the master archive append remains outstanding under `DOC-ARCH-001`.

## v1.6.118 — Connected Creative Ecosystem architecture baseline

### Intent
Record the agreed platform-wide requirement that compatible outputs from every PanelForge studio can be reused in other studios, and preserve a detailed implementation/handover plan in the repository.

### Files in this batch
- `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (created — complete architecture and restart handover)
- `AGENTS.md` (modified — mandatory shared-asset implementation rules)
- `BUILD_ROADMAP.md` (modified — phase alignment and decision/status record)
- `PROJECT_FEATURE_CATALOG.md` (modified — planned ecosystem capability entry)
- `README.md` (modified — architecture reference and current status)
- `PHASE_DELIVERY_LOG.md` (modified — this record)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.118.md` (created — exact snapshots of created/modified non-self-referential project files)

### Status
Documentation baseline committed to GitHub main. No runtime implementation was started. Phase 21 remains design/review and is not implementation-approved by this entry; Phase 24 remains undecided; Phase 19 Video Studio remains final-stage standby. Licensing remains deferred.

Dependencies/downloads/transfers: none. Gina_AI remains untouched.

Validation: Documentation cross-references and repository writes checked through GitHub responses. No build, lint, automated tests or Windows runtime tests were run or claimed. The 8 MB master archive append remains subject to the existing DOC-ARCH-001 transport limitation; exact v1.6.118 snapshots are preserved in the versioned archive file.


## v1.6.119 — Mandatory suggestion and session handover continuity

### Intent
Make repository documentation continuous throughout development, not just at feature completion. Every material recommendation, decision and action must be recoverable after a conversation interruption.

### Files in this batch
- docs/WORK_SESSION_HANDOVER.md (created — workflow, current status and resume checklist)
- AGENTS.md (modified — mandatory continuity rule)
- BUILD_ROADMAP.md (modified — decision/status/next-action record)
- PHASE_DELIVERY_LOG.md (modified — this delivery record)
- PROJECT_CHANGELOG.md (modified — versioned summary)
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.119.md (created — exact snapshots of non-self-referential files)

### Status
Documentation-only workflow update committed to GitHub main. No feature implementation, dependencies, models, downloads or cross-project transfers. No build, lint, automated tests or Windows runtime tests run.

### Handover
Last completed: v1.6.118 Connected Creative Ecosystem architecture baseline, followed by this v1.6.119 continuity-rule update.
Next action: prepare the exact Phase 21 repository implementation plan from current source and architecture records; present it for approval before implementation.
Deferred: Phase 19 Video Studio (final stage/standby), Phase 24 full Asset Library (undecided), licensing work (deferred).


## v1.6.120 — Universal AI project-work continuity rule

### Intent
Make the same PanelForge documentation, approval, source-of-truth and handover requirements mandatory for every AI the user chooses, not only ChatGPT or one coding environment.

### Files in this batch
- `AGENTS.md` (modified — universal AI participation and coordination rules)
- `docs/WORK_SESSION_HANDOVER.md` (modified — universal AI continuity and recovery requirements)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PHASE_DELIVERY_LOG.md` (modified — this delivery record)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.120.md` (created — exact snapshots of modified non-self-referential files)

### Status
Documentation-only update committed to GitHub main. Applies to ChatGPT, Codex, local/cloud models, IDE/coding agents and other AI services used on the project. No application code, AI integrations, dependencies, models, downloads or cross-project transfers were made. No build, lint, automated tests or Windows runtime tests run.

### Handover
Last completed: universal AI continuity policy recorded in AGENTS.md and docs/WORK_SESSION_HANDOVER.md.
Next action remains: prepare the exact Phase 21 UnifiedAudioDeck repository implementation plan; present it for approval before implementation or model/dependency downloads.
Deferred: Phase 19 Video Studio (final stage/standby), Phase 24 full Asset Library (undecided), licensing work (deferred).


## v1.6.121 — Phase 21 UnifiedAudioDeck implementation plan

### Intent
Prepare a repository-specific implementation plan from the current source and Connected Creative Ecosystem architecture before any application implementation or engine/dependency/model acquisition.

### Files in this batch
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (created — proposed file-by-file plan, data contracts, stages, gates and tests)
- `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (modified — link to the Phase 21 plan and approval status)
- `BUILD_ROADMAP.md` (modified — Phase 21 plan/status and approval gate)
- `PROJECT_ISSUES_AND_FIXES.md` (modified — PLAN-004)
- `docs/WORK_SESSION_HANDOVER.md` (modified — exact stopping point and next action)
- `PHASE_DELIVERY_LOG.md` (modified — this delivery record)
- `PROJECT_CHANGELOG.md` (modified — versioned summary)
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.121.md` (created — exact snapshots of all modified/created non-self-referential files)

### Status
Documentation and planning only. Plan is **proposed / awaiting explicit user approval**. The request to prepare the plan does not authorise implementation. No application code, dependencies, Python packages, models, binaries, downloads or cross-project transfers changed. Gina_AI remains untouched. Phase 24 remains undecided; Phase 19 Video Studio remains final-stage standby; licensing remains deferred.

### Validation
Repository source and documentation were inspected at `9e231e712a2174070145e490def0b249b59ca134`. GitHub writes and resulting main head will be verified. No build, lint, automated tests, model diagnostics or Windows runtime tests were run or claimed.


## v1.6.122 — Phase 21.1 shared asset and AudioDeck project foundations

### User approval
The user explicitly approved the Phase 21 implementation plan on 2026-12-17. This delivery implements only the first Stage 21.1 backend foundation. It does not authorise later stages or engine/model acquisition.

### Files in this batch
- Created: `src/types/creativeAssets.ts` (shared asset contracts)
- Created: `src/types/unifiedAudioDeck.ts` (AudioDeck project, job/take/event and resource-gate contracts)
- Created: `creative-asset-services.ts` (local registry, safe registration, metadata/content/verification APIs)
- Created: `unified-audio-deck-services.ts` (local project create/list/read/update and atomic backup storage)
- Modified: `server.ts` (register local-only services)
- Modified: `music-studio-services.ts` (publish generated/imported Music Studio outputs)
- Modified: `.env.example` (document optional storage roots)
- Modified: `.gitignore` (exclude local registry/project data)
- Modified: `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md` (approval and implementation checkpoint)
- Modified: `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` (implementation checkpoint)
- Modified: `BUILD_ROADMAP.md` (approval and active stage status)
- Modified: `PROJECT_FEATURE_CATALOG.md` (accurate backend availability note)
- Modified: `README.md` (accurate implementation status)
- Modified: `PROJECT_ISSUES_AND_FIXES.md` (PLAN-004 approval and status)
- Modified: `docs/WORK_SESSION_HANDOVER.md` (resume point)
- Modified: `PHASE_DELIVERY_LOG.md` (this entry)
- Modified: `PROJECT_CHANGELOG.md` (v1.6.122)
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.122.md` (exact snapshots)

### Implementation boundary
No AudioDeck UI, script editor, speaker UI, voice engine adapter, generation queue, timeline, export workflow, conversion pipeline or full Asset Library UI was implemented. No npm/Python dependency, model, binary or download changed. Jinky conversational voice and Gina_AI were not modified.

### Validation
GitHub source writes and read-back are verified. No build, lint, automated API tests, Windows runtime tests, model diagnostics or real Music Studio integration tests were run. Per the user's stated preference, the comprehensive test pass is deferred until implementation is complete. Stage 21.1 remains in progress until remaining foundation work and final validation are complete.


## v1.6.123 — Project-wide UI explanations and discoverability standard
**Status:** Documentation requirement approved and recorded; no UI implementation or full audit claimed.

### Files
- Created: `docs/UI_EXPLANATION_STANDARDS.md`
- Modified: `AGENTS.md`
- Modified: `docs/WORK_SESSION_HANDOVER.md`
- Modified: `BUILD_ROADMAP.md`
- Modified: `PROJECT_ISSUES_AND_FIXES.md`
- Modified: `PHASE_DELIVERY_LOG.md`
- Modified: `PROJECT_FEATURE_CATALOG.md`
- Modified: `README.md`
- Modified: `PROJECT_CHANGELOG.md`
- Created: `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.123.md`

### Delivery boundary
Documentation-only. No UI components, feature behaviour, dependencies, models, binaries or downloads changed. Existing UI descriptions have not yet been comprehensively audited or implemented.

### Validation
GitHub source writes and read-back verified. No build, lint, automated tests or Windows runtime tests run. This does not count as UI behaviour validation.


## v1.6.124 — Phase 21.2 Script and Speaker Management
**Status:** Initial source implementation committed; runtime validation pending and Stage 21.2 remains in progress.

### Created
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `unified-audio-deck-services.ts`
- `src/App.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.124.md`

### Delivered behaviour
- Top-level AudioDeck navigation and workspace.
- Local project create/open, scene/chapter creation and selection, script row editing, speaker profile creation/editing, row speaker assignment, explicit speaker-removal dependency confirmation, and manual project save through the existing atomic backup API.
- In-app explanations for the workspace, production type, project selector, scenes/chapters, script rows and speaker library.
- Backward-compatible read normalisation for schema-v1 projects created before scriptRows existed.

### Explicitly not delivered
No voice engine, model, cloning, generation queue, timeline, audio processing or export. No dependencies/downloads/transfers. Jinky conversational voice and Music Studio remain separate.

### Validation
GitHub write/read-back only. No build, lint, automated API tests or Windows runtime tests; deferred to the agreed final test window.


## v1.6.125 — Phase 21.2 script editing and integrity safeguards
**Status:** Source implementation complete for the current Stage 21.2 scope; final validation pending.

### Modified
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `unified-audio-deck-services.ts`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md`

### Added / improved
- Reorder scenes and script rows with stable, continuous order values.
- Rename and delete scenes; deletion confirms and removes associated script rows in the unsaved editor state.
- Edit pronunciation mappings and mark script rows Draft/Ready.
- Confirm speaker deletion when assigned and clear the assignments in the unsaved editor state.
- Validate IDs, references, bounds, statuses, pauses, override maps and continuous ordering on the server before save.
- Expanded contextual UI explanations and feature catalogue text.

### Not included
No generation engine, model, download, dependency, audio timeline, export, licensing work, Video Studio or Gina_AI change.

### Validation
Source reviewed and GitHub writes/read-back verified only. Build, lint, automated API and Windows runtime tests remain pending final implementation-wide test window.


## v1.6.126 — Phase 21.3 engine inventory/resource preflight
**Status:** Initial source implementation committed; runtime validation pending.

### Created
- `audiodeck-engine-services.ts`
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.126.md`

### Modified
- `src/types/unifiedAudioDeck.ts`
- `server.ts`
- `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`
- `src/data/featureCatalog.ts`
- `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`
- `BUILD_ROADMAP.md`
- `PROJECT_FEATURE_CATALOG.md`
- `README.md`
- `PROJECT_ISSUES_AND_FIXES.md`
- `PHASE_DELIVERY_LOG.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `PROJECT_CHANGELOG.md`

### Delivered
- Read-only Kokoro sidecar inventory via loopback `/health`; no sidecar lifecycle control.
- Actual readiness/voice inventory/language mapping and explicit Unverified licence warning.
- Host RAM preflight and truthful null GPU telemetry.
- Loopback-only endpoint enforcement.
- AudioDeck Engines & Resources tab with clear status and licence explanation.
- Corrected malformed quote in the AudioDeck feature-catalogue help text.

### Not delivered
No generation queue/worker, engine startup, models, packages, downloads, audio timeline, export or licensing implementation.

### Validation
GitHub write/read-back only. Build, lint, automated API and Windows runtime validation pending final test window.

## v1.6.127 — Phase 21.3–21.7 AudioDeck full source implementation
Status: Source implementation committed to main; final validation pending. No runtime success is claimed.

### Created
- audiodeck-engine-adapters.ts
- audiodeck-resource-manager.ts
- audiodeck-export-services.ts
- src/components/unifiedAudioDeck/AudioTimelineTransport.tsx
- src/components/unifiedAudioDeck/AudioWaveform.tsx
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md

### Modified
- unified-audio-deck-services.ts
- audiodeck-engine-services.ts
- creative-asset-services.ts
- server.ts
- src/types/unifiedAudioDeck.ts
- src/types/creativeAssets.ts
- src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx
- src/components/musicStudio/MusicStudioWorkspace.tsx
- src/App.tsx
- src/data/featureCatalog.ts
- .env.example
- docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md
- docs/CONNECTED_CREATIVE_ECOSYSTEM.md
- BUILD_ROADMAP.md
- PROJECT_FEATURE_CATALOG.md
- README.md
- PROJECT_ISSUES_AND_FIXES.md
- PHASE_DELIVERY_LOG.md
- docs/WORK_SESSION_HANDOVER.md
- PROJECT_CHANGELOG.md

### Delivered
- Typed local Kokoro speech adapter and adapter registry; loopback-only, no lifecycle control over Jinky.
- Shared serial CPU scheduler for speech generation and FFmpeg export; persistent Conservative/Balanced/Performance resource mode setting.
- Snapshot-based generation jobs, chunk checkpoints, invalid-checkpoint regeneration, restart recovery, failed-job retry with new take IDs, WAV validation/assembly and shared asset output with measured audio metadata.
- Exact-version non-destructive multitrack timeline, direct audio import, source trims, clip move/split/duplicate/remove, gain/fades, mute/solo/lock, undo/redo, decoded waveform/seek and synchronized mix preview.
- FFmpeg capability discovery and master/track/clip exports; MP3/FLAC only when encoders are detected.
- Portable uncompressed ZIP bundle with project JSON, asset manifest, exact media versions, licensing metadata, CRC/path validation and asset-ID remapping on import. Bundle limit 512 MB.
- Project .bak inspection and validated restore.
- Music Studio to AudioDeck direct handoff.
- Unverified licence warnings on takes/exports and derived licensing status propagation.
- Contextual UI descriptions, feature catalogue and documentation updates.

### Not included / deferred
- No new npm/Python dependency, model, binary or download.
- No Bark/XTTS adapter, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library.
- Licensing implementation/audit remains deferred; exact Kokoro rights are Unverified.
- Jinky sidecar source, Gina_AI and local models are untouched.

### Validation
GitHub write/read-back and static source review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, audio synthesis or hardware stress tests. Comprehensive testing remains deferred until implementation is complete.


## v1.6.128 — AudioDeck generation stale-state safeguard
**Status:** Source fix committed; runtime validation pending.
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`: save the current project before generating a take; corrected pronunciation override tooltip.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.128.md` with exact snapshots.
- No dependency, model, download or transfer changes. No tests run; local checkout was unavailable due network DNS restrictions in this execution environment.


## v1.6.129 — Honest voice-direction capability descriptions
- Modified `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx` to explain that accent and delivery notes are descriptive metadata, not current Kokoro synthesis controls.
- Modified `src/data/featureCatalog.ts`, `README.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/WORK_SESSION_HANDOVER.md`, `BUILD_ROADMAP.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.129.md`.
- No engine/model/dependency/download or transfer changes. No tests run; validation remains pending.

- Modified `PROJECT_FEATURE_CATALOG.md` to document that accent/delivery notes are metadata only with current Kokoro.


## v1.6.130 — AudioDeck voice inventory guard
- Modified `unified-audio-deck-services.ts`: validate selected/default voice ID against the live Kokoro inventory when available, before creating a generation job.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.130.md`.
- No dependencies, models, downloads or transfers. No Jinky/Gina_AI source change. Runtime tests pending.


## v1.6.131 — Add automated TypeScript/build gate
- Created `.github/workflows/panelforge-validation.yml` for Node 22, `npm ci`, `npm run lint`, `npm run build`; triggers on push/PR to main and supports manual dispatch.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `BUILD_ROADMAP.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.131.md`.
- Workflow is active; no run result available yet. Windows integration tests remain outstanding.


## v1.6.132 — AudioDeck API tests and passing Linux CI
**Status:** Automated source/API/build checks passed on GitHub Actions; Windows/runtime acceptance remains pending.

### Added
- `tests/unified-audio-deck-api.test.ts` — project CRUD and validation, mock local Kokoro adapter generation, generated WAV registry/content, portable bundle export/import and exact asset remapping.

### Modified
- `package.json` — `test:audiodeck` script.
- `package-lock.json` — synchronized existing Playwright Core package declaration/registry integrity.
- `unified-audio-deck-services.ts` — preserve the `unverified` licence status literal type.
- `.github/workflows/panelforge-validation.yml` — run AudioDeck API tests.
- `README.md`, `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.132.md`.

### Verified
GitHub Actions run `50006448839`: npm ci success; TypeScript success; AudioDeck tests 5/5 passed; production build success; npm audit 0 vulnerabilities.

### Not yet verified
Windows runtime, actual Kokoro engine/model, FFmpeg, real-media ZIP round-trip, backup/restart recovery, hardware/resource behaviour and Music Studio/Jinky regression.


## v1.6.133 — Expand AudioDeck timeline and asset validation tests
- Modified `tests/unified-audio-deck-api.test.ts` to verify negative timeline positions and missing exact-version asset references are rejected.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.133.md`.
- CI run `50006735059`: npm ci, TypeScript, 6/6 API tests, Vite production build passed; npm audit 0 vulnerabilities.


## v1.6.134 — Windows export path compatibility and dual-platform CI
- Modified `audiodeck-export-services.ts`: canonicalize managed roots with `realpath`; validate project-file direct-child location using `path.relative` and Windows case handling; replace export download `startsWith` path guard with relative containment.
- Modified `.github/workflows/panelforge-validation.yml` to run Linux and Windows matrix jobs with per-run concurrency identity.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.134.md`.
- CI run `50007494174` passed both OS jobs: npm ci, TypeScript, 6/6 API tests, production build; npm audit 0 vulnerabilities on each runner.


## v1.6.135 — Windows acceptance checklist and platform-scoped CI
- Created `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md` with no-PowerShell actual-PC validation steps.
- Modified `.github/workflows/panelforge-validation.yml`: matrix platform concurrency is scoped at job level to avoid cross-cancelling Ubuntu and Windows jobs.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `README.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.135.md`.
- Last fully verified dual-platform run `50007868789`: both OS jobs passed npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both.
- Phase 21 awaits actual local Windows acceptance; Phase 22 remains gated.


## v1.6.136 — Latest dual-platform CI confirmation
- No source changes; recorded final validation after the Windows acceptance checklist and workflow concurrency correction.
- GitHub Actions run `50008231138` passed Ubuntu and Windows jobs: npm ci, TypeScript, 6/6 AudioDeck API tests and production build; npm audit 0 vulnerabilities on both.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.136.md`.
- Actual local Windows acceptance remains pending.


## v1.6.137 — Add FFmpeg master export integration tests
- Modified `.github/workflows/panelforge-validation.yml` to install FFmpeg on temporary hosted runners only.
- Modified `tests/unified-audio-deck-api.test.ts` to create a timeline from generated WAV, query encoders, export/download master WAV and conditionally test MP3/FLAC.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.137.md`.
- Run `50008687699`: Ubuntu job passed; Windows job pending at handover. No claim of Windows FFmpeg pass. No project dependency or user-PC FFmpeg installation.


## v1.6.138 — Dual-platform FFmpeg export integration pass
- No additional source changes; recorded final CI result for the FFmpeg-enabled workflow and API tests.
- Run `50009256331` passed Ubuntu and Windows: npm ci, TypeScript, 6/6 AudioDeck API tests including FFmpeg master WAV export/download and portable bundle round-trip, production build; npm audit 0 vulnerabilities on both.
- FFmpeg installed only on ephemeral CI runners. MP3/FLAC tests run only when encoder inventory reports support.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.138.md`.
- Actual local Windows/Kokoro/hardware/regression acceptance remains pending.


## v1.6.139 — Reconcile AudioDeck documentation status
- Modified `README.md`, `PROJECT_FEATURE_CATALOG.md`, `docs/CONNECTED_CREATIVE_ECOSYSTEM.md` to replace stale script-only/unimplemented statements with current Phase 21 source status; early checkpoints retained and labelled historical.
- Modified `PROJECT_ISSUES_AND_FIXES.md`, `docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md`, `BUILD_ROADMAP.md`, `docs/WORK_SESSION_HANDOVER.md`, `PHASE_DELIVERY_LOG.md`, `PROJECT_CHANGELOG.md`.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.139.md`.
- No source/dependency/model/download/transfer changes. Actual local Windows acceptance remains pending.


## v1.6.140 — Phase 23 Jinky Creative Orchestration and Studio Specification

### Intent
Record the approved automatic creative intent routing, Blender capability/tool family, modular 2D studio, API bridge, context/token efficiency and per-project history/Continue Project requirements before implementation.

### Created
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` — full architecture, tool contracts, security/resource requirements, project continuity model and acceptance gates.

### Modified
- `BUILD_ROADMAP.md` — approved Phase 23 extension and sequencing boundaries.
- `docs/WORK_SESSION_HANDOVER.md` — approval, decisions, current state and exact next action.
- `PROJECT_CHANGELOG.md` — versioned change record.
- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.140.md` — exact complete snapshots of all non-self-referential files in this batch.

### Dependencies, models and transfers
None. No package installed or declared, no model downloaded, no cross-project file transferred, and no Jinky/Gina_AI inference source modified.

### Validation
GitHub repository writes and read-back only. No implementation, build, lint, tests, Blender runtime, Windows runtime or hardware tests.

### Status and next action
Architecture/specification approved; implementation not started. Next: verify current main head, inspect relevant source integration points and produce a file-level implementation/dependency audit. Existing Phase 21 local acceptance and Phase 22 sequencing gates remain unchanged.


## v1.6.141 — Phase 23 multi-project workspace, website reference builder and repository research

### Intent
Extend the approved Phase 23 specification with General Assistant vs Project Workspace, New/Load/Save and project switching, URL-based website design research with rights-aware original implementation, and GitHub/technical repository inspection.

### Modified
- `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` — sections 14–17 and added acceptance gates.
- `BUILD_ROADMAP.md` — approved scope extension and sequencing.
- `docs/WORK_SESSION_HANDOVER.md` — user decisions and current handover.
- `PROJECT_CHANGELOG.md` — versioned change record.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.141.md` — exact snapshots of all modified non-self-referential files.

### Dependencies, models and transfers
None. Documentation only. No package installation, model download, source-code implementation or Jinky inference modification.

### Validation
GitHub repository write/read-back verification only. No builds, tests, Blender execution, Windows runtime or hardware validation.

### Status and next action
Requirements extension documented and approved. Continue file-level implementation planning and environment/dependency audit while preserving Phase 21/22 gates.


## v1.6.142 — Jinky Stage 1 project workspace and history foundation

### Implemented
- Local-only isolated project APIs and per-project workspace/assets roots.
- Project-scoped existing workspace browse/read/patch preview/apply.
- General Assistant and Project Workspace UI with New/Load/Save/Continue and independent history sessions.
- Exact prompt/assistant-response/turn/patch event history; save-created checkpoints; source-session deletion warning; project file/asset preservation.
- Continue restores checkpoint session where available, checks current root/src inventory and attaches a bounded set of standard source files.
- In-app/offline feature catalogue, README, roadmap, handover and tests/CI updated.

### Created
- jinky-project-services.ts
- src/components/jinky/JinkyProjectManager.tsx
- tests/jinky-project-services.test.ts
- PROJECT_CODE_CHANGE_ARCHIVE_v1.6.142.md

### Modified
- server.ts; src/components/jinky/JinkyServiceWorkspace.tsx; package.json; .github/workflows/panelforge-validation.yml
- README.md; PROJECT_FEATURE_CATALOG.md; src/data/featureCatalog.ts
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; BUILD_ROADMAP.md; docs/WORK_SESSION_HANDOVER.md; PROJECT_CHANGELOG.md; PHASE_DELIVERY_LOG.md

### Dependencies / models / transfers
No new runtime packages, model downloads, additional inference process, FastAPI or WebSocket service. No model or project files transferred between repositories.

### Validation
Hosted CI run 50026827373 passed Ubuntu and Windows TypeScript, AudioDeck tests, Jinky project/history/checkpoint tests and production build. Local Windows/model/hardware validation not performed.

### Next
Project export/backup/restore and authorised local asset import/registry; then automatic intent/tool orchestration, Blender, Agent Flow, Image/Mask Studio, Live Preview/3D inspection, website reference builder, GitHub research and resource scheduling.


## v1.6.143 — Jinky project storage privacy hardening

- Modified `.gitignore` to exclude `storage/jinky-projects/` from Git.
- Added optional `JINKY_PROJECTS_DIR` to `.env.example` and documented the default local storage path.
- Updated README, Phase 23 specification, roadmap and handover.
- Created `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md` with exact snapshots of all modified files.
- No runtime code, dependency, model or inference logic changed.


## v1.6.144 — Jinky project asset tray and shared registry references

- Integrated Jinky project metadata with the existing shared Creative Asset Registry using exact asset ID/version references.
- Added local asset import (50 MB per file) with extension/signature validation, project-local storage, SHA-256 registration and Unverified rights default.
- Added shared asset linking/unlinking endpoints and project asset tray UI; unlinking preserves shared source files.
- Added projectId registry filtering and test coverage for local import, invalid signatures, Music Studio asset linking and source preservation.
- Updated README, feature catalogues, Phase 23 specification, roadmap and handover.
- Created PROJECT_CODE_CHANGE_ARCHIVE_v1.6.144.md with exact snapshots.
- No new dependencies/models or inference changes. CI run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky asset/history tests and production builds.


## v1.6.145 — Jinky portable project backup and restore

- Added portable PanelForge project ZIP export and safe restore as a separate project.
- Backup contains project metadata, workspace, assets, linked shared asset bytes, history sessions/events and checkpoints.
- Restore remaps project/session/checkpoint IDs and exact asset references; restored assets are re-registered. Original project and source assets are preserved.
- Added Export Backup and Restore Backup UI; export checkpoints the project first.
- Added ZIP/CRC/SHA-256/path validation, credential/cache exclusions and size/file-count limits.
- Added full backup/restore round-trip tests including local/shared assets, history, checkpoints and secret-file exclusion.
- Updated README, feature catalogues, Phase 23 specification, roadmap and handover. Created PROJECT_CODE_CHANGE_ARCHIVE_v1.6.145.md.
- No new dependencies/models/inference changes. CI run 50033419405 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/asset/backup-restore tests and production builds.

## v1.6.146 — Jinky automatic website design reference inspection

- Modified `scraper.ts`: added bounded `/site` design observation using the existing safe local Playwright browser path; added website-build URL intent matcher.
- Modified `server.ts`: automatically routes matching website build/recreation requests into the existing scrape-context pipeline without changing the llama.cpp inference engine.
- Modified `package.json` and `.github/workflows/panelforge-validation.yml`: added focused website-reference routing tests to cross-platform CI.
- Created `tests/jinky-website-reference.test.ts` covering positive matches, punctuation, ordinary-question exclusions and invalid/missing URLs.
- Updated README, project feature catalogue, in-app feature catalogue, roadmap, Phase 23 specification and work handover.
- No new dependency/model/download or inference/voice/GPU changes. Hosted CI and actual Windows browser runtime validation pending.

## v1.6.147 — Jinky explicitly selected local folder asset import

- Modified `src/components/jinky/JinkyProjectManager.tsx` to add an explicit browser folder picker beside individual file import.
- Supported image, animation, audio, video and font files are imported sequentially. Unsupported files are skipped; per-file size and project asset-count limits are checked before upload.
- The selected relative path is preserved in project history; absolute local paths are not persisted. No drive-wide scan occurs.
- Updated README, project feature catalogue, in-app feature catalogue, roadmap, Phase 23 specification and handover.
- No new dependencies/models/downloads or inference changes. Cross-platform CI and local Windows folder-picker acceptance pending.

## v1.6.148 — Jinky website asset planning

- Created: jinky-website-assets.ts, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, tests/jinky-website-assets.test.ts.
- Modified: src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/WORK_SESSION_HANDOVER.md, PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md and code archive records.
- Implemented role compatibility filtering, exact-version references and explicit session-history save/restore. Tests added; hosted and local runtime validation pending. No dependency or model changes.

### v1.6.149 — Jinky website builder foundation

- Main: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md and PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md. Validation pending; no local upload batch.

### v1.6.150 — Website draft preview

- Main: jinky-website-builder.ts, tests/jinky-website-builder.test.ts, src/components/jinky/JinkyWebsitePreview.tsx, src/components/jinky/JinkyWebsiteAssetPlanner.tsx, src/components/jinky/JinkyProjectManager.tsx, package.json, .github/workflows/panelforge-validation.yml, README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md, PHASE_DELIVERY_LOG.md, PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md. Validation pending.

### v1.6.151 — Jinky website proposals and export

Source implementation: local model structured copy proposal with review, pinned media preview, responsive viewport scrolling and static ZIP export. Validation pending; Phase 23 is not fully complete. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## v1.6.157 — Project tool API integration

- Created: `jinky-project-tool-services.ts`, `tests/jinky-project-tool-services.test.ts`, `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- Modified: `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `README.md`, `PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/WORK_SESSION_HANDOVER.md`, `PROJECT_ISSUES_AND_FIXES.md`, `PROJECT_CHANGELOG.md`.
- Fixes the missing `/api/jinky/projects/:projectId/tools/run` route and routes create-only workspace writes through the strict allowlist. No shell or arbitrary code execution.
- GitHub Actions run `50197672890` passed on Ubuntu and Windows, including TypeScript validation, all Jinky regression/runner/API integration tests and production builds. Local Windows runtime acceptance remains pending. No dependency/model/download changes.


## v1.6.159 — Structured Jinky project context reads

- Added strict JSON read-plan parsing and tests. Jinky now performs bounded project workspace listing and read-only context loading before project-scoped coding/build/plan responses, prioritising governance files and relevant project specifications.
- The model may select up to three additional files from the real workspace listing; server validation rejects unlisted paths, duplicates, extra JSON keys and excessive calls. The operation is limited to 12 files, 24,000 characters and a 7-second planner timeout.
- SSE activity reports actual files, elapsed time and character counts; the frontend records these events in project history without copying file contents. llama.cpp streaming is preserved. No automatic writes, shell, arbitrary code, external actions or dependencies/models.
- Files: `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`; documentation: Phase 23 spec, roadmap, feature catalogue, changelog, delivery log and handover.


## v1.6.160 — Validation fixes and AI documentation entry points

- Fixed TypeScript failures found by CI, added bounded latest-tail reading for large Markdown project guidance, and added the filesystem regression test.
- Ensured project guidance reads are not skipped just because voice mode or web search is active. Registered a dedicated project-tools debug category.
- Simplified root README into a navigation pointer; moved the full product overview to `docs/PROJECT_OVERVIEW.md` and linked it from both documentation indexes.
- CI run `50200498392` passed on Ubuntu and Windows: TypeScript, full configured regression suite, planner tests and production builds.


## v1.6.161 — Server TypeScript source reorganisation

- Moved: 22 server service modules from repository root into `server/services/`: `audiodeck-engine-adapters.ts`, `audiodeck-engine-services.ts`, `audiodeck-export-services.ts`, `audiodeck-resource-manager.ts`, `creative-asset-services.ts`, `gif-story-services.ts`, `github-research-services.ts`, `image-studio-services.ts`, `jinky-blender-presets.ts`, `jinky-creative-capabilities.ts`, `jinky-game-starter.ts`, `jinky-project-archive-services.ts`, `jinky-project-services.ts`, `jinky-project-tool-services.ts`, `jinky-tool-planner.ts`, `jinky-tool-runner.ts`, `jinky-website-assets.ts`, `jinky-website-builder.ts`, `jinky-workspace-tools.ts`, `music-studio-services.ts`, `scraper.ts`, `unified-audio-deck-services.ts`.
- Modified: `server.ts`; 12 tests under `tests/`; `src/components/jinky/JinkyCreativeRoutePlanner.tsx`, `JinkyGameStarter.tsx`, `JinkyWebsiteAssetPlanner.tsx`, `JinkyWebsitePreview.tsx`; source-layout and AI instruction documents.
- Root TypeScript entry points intentionally retained: `server.ts`, `vite.config.ts`.
- Dependency/configuration files unchanged: `package.json`, `package-lock.json`, `tsconfig.json`, CI workflow. No dependency/model/download/transfer changes.
- Source move commit: `b1747c1f113a85f0e4fdb4d2c7043b62e0d4f1de`; import fixes: `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. First CI run `50201569520` failed on stale import paths; corrections included in the latter commit. Corrected CI run `50201831086` is pending at the time of this entry.

## v1.6.162 — Explicit approval gate for project workspace creation

- Modified: `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-project-tool-services.test.ts`.
- `workspace.create` can no longer run through the generic tools/run route. UI must prepare an exact request, show the path and size, then submit explicit approval. Approval tickets are local-only, project-bound, single-use, expire after two minutes and are capped at 100 pending tickets.
- API regression coverage includes no write before approval, cancellation, replay rejection, successful approved creation and non-local request denial. Existing path containment and exclusive-create rules remain in force.
- No dependencies, models, downloads or Gina_AI files changed. Validation is pending CI run `50201831086`.


## v1.6.163 — Bounded cancellation and retry for project reads

- Modified: `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- Workspace listing and text reads now accept AbortSignal, check cancellation between traversal/read stages, and stop after client disconnect. Read-only tools retry once after a 100 ms cancellable wait for a bounded transient I/O error; create/write operations never retry.
- Added cancellation/retry-boundary tests and records declined write approval in project history. CI run `50202237968` pending.
- No dependency/model/download/transfer changes.


## v1.6.161–v1.6.163 — Archive and validation close-out

- Exact source/document snapshots completed and indexed:
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md` — initial relocation snapshots at commit `b1747c1f113a85f0e4fdb4d2c7043b62e0d4f1de`.
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md` — corrected imports, approval-gated workspace creation and associated AI/source-layout records at commit `e3126dde0d7dd1fcd8ecb95966180f6a8f469c73`.
  - `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md` — cancellable reads, bounded retry and project records at commit `ecf5085fc4b5ec773adcfd35de56d0be81d931bf` / `ba96bb1095d105adff217e40ec2e78a8e36f1f04`.
- **Validation:** GitHub Actions run `50202323542` passed Ubuntu and Windows. Both passed TypeScript, all configured tests and production builds. No local Windows UI/runtime acceptance performed.
- **Current root TypeScript:** only `server.ts` and `vite.config.ts`; 22 service modules under `server/services/`.


## v1.6.164 — Reviewed patch approval tickets

- Added `server/services/jinky-patch-approval-services.ts` and `tests/jinky-patch-approval.test.ts`.
- Modified `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, and `.github/workflows/panelforge-validation.yml`.
- The new prepare route validates a unified diff against the selected source files and hashes, runs a dry-run check and stores the exact patch in a two-minute project-bound ticket. The apply route accepts only the ticket ID and explicit decision, consumes it once, rechecks the source hashes and then applies the stored patch. The UI displays changed paths and patch SHA-256 before asking the user.
- Cancelled, expired, replayed and cross-project approvals cannot apply a patch. Existing path restrictions and git-apply validation remain in force.
- No new npm package, model, download, transfer or Gina_AI change. CI run `50203122840` pending.


### v1.6.164 validation correction

- CI run `50203122840` caught unsupported `warning` activity severity in the declined-patch path. Corrected to `normal` in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- Corrected full validation pending.


## v1.6.164 — Patch approval validation

- Exact code snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md`; exact active-document snapshots: `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md`.
- GitHub Actions run `50203454695` passed Ubuntu and Windows: TypeScript, all configured regression tests (including the new patch-approval ticket suite) and production builds.
- No dependency/model/download/transfer changes.


## v1.6.165 — Bounded GitHub repository activity

- Modified: `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`.
- Modified project records: `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, and the archive index.
- Adds bounded recent commit, open pull-request and open-issue summaries to existing read-only Jinky GitHub research. No new tool family, repository write, shell, code execution or dependency.
- Source/test batch merged by PR #4 (`36d7b3504472f2ec0335e340b8f3b533940f0c07`); PR run `50204726306` and merge-commit run `50204778957` passed on Ubuntu and Windows. Documentation/archive follow-up is PR #5; latest docs CI pending. No local tests/build or Windows runtime acceptance performed.


## v1.6.166 — AI-managed Git delivery to main (2026-12-18)

### Intent
Make routine Git delivery the responsibility of the AI agent so the user is not asked to commit, push, open or merge branches/PRs.

### Files in this batch
- `AGENTS.md` (modified — mandatory end-to-end Git delivery rule)
- `docs/project/PROJECT_CHANGELOG.md` (modified)
- `docs/project/PROJECT_ISSUES_AND_FIXES.md` (modified — WORKFLOW-001)
- `docs/project/PHASE_DELIVERY_LOG.md` (modified)
- `docs/WORK_SESSION_HANDOVER.md` (modified)
- `docs/retrospective/code-archives/README.md` (modified)
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md` (modified — exact AGENTS.md snapshot)

### Status
Pushed to the Phase 23 working branch as commit `8128ba57b759ccd44d1099a56bd3897592621430` for `AGENTS.md`; the documentation records are being completed in the same PR batch. Ubuntu validation for the updated head passed; Windows validation was still in progress at the time of writing. Not yet merged to `main`.


## v1.6.167 — PR #5 merged to main (2026-12-18)

### Delivery result
- PR #5: https://github.com/Whippet-UK/PanelForge/pull/5 — **merged**.
- Merge commit on `main`: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`.
- GitHub Actions run `50205923339`: Ubuntu **passed**; Windows **passed**. Both ran TypeScript validation, the configured regression suites (including GitHub repository research tests), and production build.
- Verified `AGENTS.md` contains the mandatory AI-managed Git delivery rule and the handover is present on `main`.
- No dependencies, models, downloads or application runtime files changed in the closeout.


## v1.6.168 — Read-only GitHub pull request diff intelligence (2026-12-18)

### Intent
Extend approved Phase 23 GitHub research from repository activity summaries to bounded, evidence-linked pull request review without enabling repository mutation or code execution.

### Files in this batch
- server/services/github-research-services.ts (modified)
- server/services/scraper.ts (modified)
- tests/jinky-github-research.test.ts (modified)
- src/data/featureCatalog.ts (modified)
- docs/project/PROJECT_FEATURE_CATALOG.md (modified)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md (modified)
- docs/project/BUILD_ROADMAP.md (modified)
- docs/project/PROJECT_CHANGELOG.md (modified)
- docs/project/PROJECT_ISSUES_AND_FIXES.md (modified)
- docs/project/PHASE_DELIVERY_LOG.md (modified)
- docs/WORK_SESSION_HANDOVER.md (modified)
- docs/retrospective/code-archives/README.md (modified)
- docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md (created)
- docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md (created)

### Delivery and validation result
- PR #6: https://github.com/Whippet-UK/PanelForge/pull/6 — merged to main.
- Merge commit: 90d753176fcc24f7ec88bda1753072d0f758c01f.
- Final PR-head CI run 50207073870: Ubuntu passed; Windows passed.
- Post-merge main CI run 50207297424: Ubuntu passed; Windows passed.
- TypeScript validation, configured regression tests (including Jinky GitHub repository research tests) and production builds passed on both platforms in both runs.
- No dependencies/models/downloads/transfers. No local Windows desktop runtime acceptance. A prompt-boundary hardening pass escapes a repository-supplied untrusted-context closing delimiter before wrapping research evidence. The exact-source archive is refreshed to include this final code.


## v1.6.169 — GitHub pull request research merged (2026-12-18)

- PR #6: https://github.com/Whippet-UK/PanelForge/pull/6 — merged to main.
- Merge commit: 90d753176fcc24f7ec88bda1753072d0f758c01f.
- Final PR-head run 50207073870 passed on Ubuntu and Windows.
- Post-merge main run 50207297424 passed on Ubuntu and Windows.
- TypeScript, configured regression tests (including GitHub research) and production builds passed on both platforms.
- No local Windows desktop runtime acceptance; no dependencies/models/downloads/transfers.


## v1.6.170 — Jinky capability registry and measured hardware profile

### Intent
Create the first shared capability-discovery and hardware-measurement foundation for the approved project-wide Jinky operator. This is registry/profile groundwork only, not a claim of end-to-end task orchestration.

### Files in this batch
- server/services/jinky-capability-registry.ts (created)
- server/services/jinky-hardware-profile.ts (created)
- server/services/jinky-creative-capabilities.ts (modified; existing route planner now resolves registry-backed metadata)
- tests/jinky-capability-registry.test.ts (created)
- tests/jinky-hardware-profile.test.ts (created)
- package.json (modified; adds both test suites to the existing creative-capability test command)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md, docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_FEATURE_CATALOG.md, docs/project/PROJECT_CHANGELOG.md, docs/WORK_SESSION_HANDOVER.md (updated)
- Versioned exact source/documentation archives and archive index (created/updated)

### Dependencies, models and transfers
None. Existing Node.js OS APIs only. No npm dependency, model, download, binary, Gina_AI transfer or inference change. GPU/VRAM is explicitly unknown in the profile.

### Status
Source uploaded to working branch; CI and merge pending. No local Windows runtime acceptance claimed. Automatic task execution, live health adapters, file/transfer/Git services and CUA remain future increments.


### CI correction note — v1.6.170
The first PR run (50216219040) caught an ordering regression in the existing route-planner test. The resolver now preserves registration order while the registry catalogue remains alphabetically sorted. Fix commit 048d33d67bd9081071ee75fafb69b96d53e71320; exact-source archive refresh e5b24412d1a67c8f415b097264915f4f70146bb1. Corrected-head run 50216351173 is pending on both platforms.

### v1.6.170 delivery close-out — PR #7

- PR #7 merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- PR-head run 50216470047 and post-merge run 50216874326 both passed Ubuntu and Windows TypeScript, configured tests and production build.
- Complete PR #7 source/documentation file list remains recorded in the preceding v1.6.170 batch. No local Windows desktop runtime acceptance.

## v1.6.171 — Typed Jinky task-plan validation

### Files in this batch
- server/services/jinky-task-orchestrator.ts (created)
- tests/jinky-task-orchestrator.test.ts (created)
- package.json (modified: task-plan suite added to existing planner test command)
- docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md (modified)
- docs/project/BUILD_ROADMAP.md (modified)
- docs/project/PROJECT_CHANGELOG.md (modified)
- docs/project/PROJECT_ISSUES_AND_FIXES.md (modified)
- docs/project/PHASE_DELIVERY_LOG.md (modified)
- docs/project/PROJECT_FEATURE_CATALOG.md (modified)
- docs/WORK_SESSION_HANDOVER.md (modified)
- docs/retrospective/code-archives/README.md (modified)
- docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.171.md (created)
- docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.171.md (created)

### Scope and safety
Strictly validates a typed task graph against the capability registry. No engine calls, execution, health probes, resource reservations, permission grants, file/transfer operations, Git writes or CUA. No dependency/model/download/transfer changes.

### Status
Source and tests uploaded to phase-23/task-plan-contracts. Hosted Ubuntu/Windows CI pending; no local test/build or Windows desktop runtime acceptance claimed.

## v1.6.172 — Read-only ComfyUI studio adapter

### Files in this batch
- `server/services/jinky-studio-adapters.ts` (created)
- `tests/jinky-studio-adapters.test.ts` (created)
- `server/services/image-studio-services.ts` (modified: local-only cancellable inspection route)
- `server/services/jinky-creative-capabilities.ts` (modified: Image Studio health probe)
- `package.json` (modified: adapter test command)
- Phase 23 specification, roadmap, changelog, issue register, handover, archive index and exact-source/documentation archives (modified/created)

### Scope and protected boundary
The adapter performs read-only ComfyUI service/model inspection only. No generation, upload, model mutation, VRAM purge, output write, execution scheduler, dependency or lockfile change. Existing Image Studio generation flow remains unchanged.

### Validation
Focused automated tests, including timeout and in-flight cancellation, are committed and wired into the Ubuntu/Windows validation workflow. Hosted CI is pending. No local test/build or Windows desktop runtime acceptance is claimed.


## v1.6.173 — Approval-gated sequential task execution

### Files in this batch
- `server/services/jinky-task-execution.ts` (created)
- `tests/jinky-task-execution.test.ts` (created)
- `package.json` (modified: focused test script)
- `.github/workflows/panelforge-validation.yml` (modified: Ubuntu/Windows test step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact source and documentation archives for v1.6.173 (created)

### Scope and safety
Execution revalidates the task plan, requires exact per-node approvals, fails closed for missing executors or unavailable capabilities, and dispatches sequentially with dependency outputs, progress and cancellation. No parallel dispatch, implicit retries, generation handler, UI/API execution trigger, dependency, model or lockfile change. Existing Image Studio generation remains on its established route.

### Validation
Focused tests are wired into the hosted Ubuntu/Windows workflow. CI is pending; no local test/build, live ComfyUI generation or Windows desktop runtime acceptance is claimed.


## v1.6.174 — Server-side one-use task approvals

### Files in this batch
- `server/services/jinky-task-approval-services.ts` (created)
- `server/services/jinky-task-services.ts` (created)
- `tests/jinky-task-approval.test.ts` (created)
- `server.ts` (task routes registered)
- `package.json` (focused test script)
- `.github/workflows/panelforge-validation.yml` (Ubuntu/Windows test step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.174 code and documentation archives (created)

### Scope and safety
The local API stores the validated preview server-side, requires an explicit approve/decline decision, consumes the ticket once, and derives approvals internally. Disconnects cancel in-flight execution. No direct task executor is registered; all unimplemented operations continue to fail closed. No image generation, file mutation, external transfer, Git write, CUA, dependency, model or lockfile change.

### Validation
Ticket lifecycle tests are wired into the hosted Ubuntu/Windows workflow. CI pending; no local test/build, live engine execution or Windows desktop runtime acceptance claimed.


## v1.6.175 — Approval-gated Image Studio generation adapter

### Previous delivery close-out
PR #12 (v1.6.174) merged to main as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head run `50221493189` and post-merge run `50221674375` passed on Ubuntu and Windows, including TypeScript, all configured tests and production builds.

### Files in this batch
- `server/services/jinky-task-orchestrator.ts` (bounded operation inputs)
- `tests/jinky-task-orchestrator.test.ts` (input and unsafe-object validation)
- `server/services/jinky-task-approval-services.ts` (preserve reviewed inputs)
- `tests/jinky-task-approval.test.ts` (ticket input integrity)
- `server/services/jinky-creative-capabilities.ts` (declare Image Studio generate operation)
- `server/services/jinky-image-studio-task-adapter.ts` (created; direct existing-route adapter)
- `tests/jinky-image-studio-task-adapter.test.ts` (created)
- `server.ts` (register adapter)
- `package.json` and `.github/workflows/panelforge-validation.yml` (test script and Ubuntu/Windows step)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (plan review, explicit approval, result preview/save)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.175 source and documentation archives (created)

### Scope and safety
The first executable creative operation is a one-image Image Studio generation adapter. It reuses the established local generation and cancellation routes, requires server-side one-use approval, limits dimensions/steps/prompt settings, disables automatic VRAM purge, and returns the generated PNG preview. No other studio executor is enabled. Generated output is not yet registered in the shared asset registry. No dependencies, models, downloads, external transfers, Git mutation or CUA.

### Validation
Focused tests are wired into Ubuntu/Windows CI. CI pending; no local test/build, live ComfyUI generation, asset publication or Windows desktop UI runtime acceptance claimed.


### API boundary regression coverage addition
- `tests/jinky-task-services.test.ts` (created): local HTTP route integration verifies one-use ticket consumption, preserved operation inputs, replay rejection and missing-executor fail-closed response.
- `package.json` and `.github/workflows/panelforge-validation.yml` updated with a dedicated test script/step. Hosted CI remains pending.


### Jinky chat mounting correction
- `src/components/jinky/JinkyServiceWorkspace.tsx` now mounts the creative route planner after a completed assistant response when the preceding user request is image/artwork-related. The panel remains hidden for unrelated requests and still requires explicit plan approval before generation.


## v1.6.176 — Generated Image Studio output registration

### Previous delivery close-out
PR #13 (v1.6.175) merged to main as `56ce31312282b3ebb5a3c368c2cde1b09e796a23`. PR-head run `50222635900` passed Ubuntu and Windows TypeScript, configured regression suites and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/creative-asset-services.ts` (bounded generated PNG buffer registration)
- `tests/creative-asset-buffer.test.ts` (created)
- `server/services/jinky-image-studio-task-adapter.ts` (register generated result)
- `tests/jinky-image-studio-task-adapter.test.ts` (verify registration handoff)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (show exact shared asset reference/hash)
- `package.json` and `.github/workflows/panelforge-validation.yml` (test script and Ubuntu/Windows step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.176 source and documentation archives (created)

### Scope and safety
Generated PNGs are stored as immutable versioned shared assets after explicit task approval. PNG signature and size are checked, filenames are unique/create-only, realpath containment is enforced, and SHA-256 is recorded. Licence status remains unverified. The asset is not automatically attached to a project; the existing explicit project-link action remains the path. No dependencies, models, downloads, external transfers, Git writes or CUA.

### Validation
Focused registration tests are wired into Ubuntu/Windows CI. CI pending; no live ComfyUI generation or downstream studio consumption claimed.


## v1.6.177 — Explicit project pinning of generated shared assets

### Previous delivery close-out
PR #14 (v1.6.176) merged to main as `bd467382edf364e60eac846a51acc313eaaa52c2`. PR-head run `50223350717` passed Ubuntu and Windows TypeScript, configured regression suites and production builds. Post-merge main CI pending.

### Files in this batch
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (explicit exact-version project-link action)
- `src/components/jinky/JinkyServiceWorkspace.tsx` (pass active project ID)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.177 source and documentation archives (created)

### Scope and safety
Project linking is a separate user action after generation. It uses the existing local project asset-reference API and exact asset ID/version. No automatic project metadata mutation is bundled into generation approval. No new service route or dependency.

### Validation
Existing project-service tests cover exact-version asset linking and preservation. Hosted Ubuntu/Windows CI pending; no local Windows UI runtime acceptance claimed.


## v1.6.178 — Measured Jinky task resource preflight

### Intent
Ensure approved task plans are checked against fresh host capacity immediately before dispatch, without inventing GPU/VRAM telemetry or allowing concurrent heavy tasks.

### Files in this batch
- `server/services/jinky-resource-scheduler.ts` (created)
- `server/services/jinky-task-execution.ts` (resource preflight, warning/result propagation and block-before-dispatch)
- `server/services/jinky-task-services.ts` (HTTP 503 mapping for resource blocks)
- `tests/jinky-resource-scheduler.test.ts` (created)
- `package.json` and `.github/workflows/panelforge-validation.yml` (focused test command on both platforms)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
RAM demand is compared with fresh measured free RAM after a conservative reserve. VRAM is checked only when fresh authoritative free-VRAM data is available; otherwise it stays unknown and emits a warning. Non-sequential plans are rejected. This does not reserve memory or implement concurrent scheduling.

### Validation
Await hosted Ubuntu/Windows CI. No local hardware, GPU/VRAM, ComfyUI generation or Windows desktop acceptance claimed.


## v1.6.179 — Live Jinky task progress and Agent Flow foundation

### Intent
Make the approved task's real execution stages visible while work is running, and allow the user to interrupt the task without bypassing the existing Image Studio cancellation path.

### Files in this batch
- `server/services/jinky-task-services.ts` (local SSE approval stream; retain JSON route)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (live progress timeline, Stop task control)
- `tests/jinky-task-services.test.ts` (streaming HTTP integration test)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
Only actual executor progress events are displayed. The one-use approval ticket is consumed before dispatch; client disconnect propagates cancellation. No simulated agent nodes, automatic approvals, or extra model invocations are introduced. The first UI covers the existing single Image Studio node, not the complete Agent Flow graph.

### Validation
Await hosted Ubuntu/Windows CI. No live ComfyUI generation or Windows desktop UI acceptance claimed.


## v1.6.180 — Live ComfyUI VRAM telemetry for task scheduling

### Intent
Use the existing read-only ComfyUI system-statistics response as authoritative live VRAM evidence during approved Image Studio task preflight.

### Files in this batch
- `server/services/jinky-capability-registry.ts` (optional resource-probe contract)
- `server/services/jinky-hardware-profile.ts` (ComfyUI telemetry source identity)
- `server/services/jinky-creative-capabilities.ts` (Image Studio GPU/VRAM probe)
- `server/services/jinky-task-execution.ts` (merge engine telemetry before scheduler assessment)
- `tests/jinky-resource-scheduler.test.ts`, `tests/jinky-task-execution.test.ts`, `tests/jinky-creative-capabilities.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
The probe reuses read-only `/system_stats`; it does not submit work or change ComfyUI state. Missing device/free-VRAM values remain unknown. Current provider reports the first device only; other engines and multi-GPU routing remain open.

### Validation
Await hosted Ubuntu/Windows CI. No live ComfyUI or local GPU hardware acceptance claimed.


## v1.6.181 — Persistent local task history

### Intent
Retain an auditable record of approved Jinky task execution beyond the lifetime of the SSE connection, while avoiding storage of user prompt payloads or large binary outputs.

### Files in this batch
- `server/services/jinky-task-job-store.ts` (created)
- `server/services/jinky-task-services.ts` (job creation, progress/status persistence, local list/detail APIs)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (recent task history panel)
- `tests/jinky-task-job-store.test.ts` (created)
- `tests/jinky-task-services.test.ts` (history retrieval integration)
- `package.json`, CI workflow and Phase 23 documentation/archives

### Safety and limits
Records contain generic summary, node/capability IDs, lifecycle metadata and bounded progress events. Prompts, node inputs, base64 previews and generated bytes are not stored. Retention is capped at 100 records and 300 events/job; active jobs are not pruned. No task resumption after process restart is implemented.

### Validation
Await hosted Ubuntu/Windows CI. No live engine restart/recovery acceptance claimed.


## v1.6.182 — Interrupted task reconciliation after server restart

### Intent
Stop stale persisted jobs from appearing to run forever after PanelForge restarts, without falsely claiming the external engine was cancelled or completed.

### Files in this batch
- `server/services/jinky-task-job-store.ts` (origin process ID and reconciliation on local read)
- `tests/jinky-task-job-store.test.ts` (previous-process fixture)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and exact archives

### Safety and limits
Previous-process records still marked running become failed with `server-restarted`; the event states final engine status is unknown and instructs the user to inspect the studio before retrying. No task retry, process kill or output deletion occurs. No restart-safe continuation is implemented.

### Validation
Await hosted Ubuntu/Windows CI. No live engine restart/cancellation acceptance claimed.


## v1.6.183 — Pannable Agent Flow graph canvas

### Intent
Make the approved task plan's dependency structure and live node status visible, rather than relying only on a textual timeline.

### Files in this batch
- `src/components/jinky/JinkyAgentFlowCanvas.tsx` (created)
- `src/components/jinky/jinkyAgentFlowLayout.ts` (created)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (graph integration)
- `tests/jinky-agent-flow-layout.test.ts` (created)
- `package.json`, CI workflow and Phase 23 documentation/archives

### Safety and limits
The graph is read-only; it visualizes only validated plan nodes and server-provided dependencies. Pan/zoom does not modify execution. Node states derive from actual progress events. Current planner remains a one-node Image Studio flow; no graph editor or agent role planner is claimed.

### Validation
Await hosted Ubuntu/Windows CI. No browser/desktop visual acceptance claimed.


## v1.6.184 — Exclusive GPU task leases

### Previous delivery close-out
Mainline through v1.6.183 includes live ComfyUI resource probes, task history/restart reconciliation and the pannable Agent Flow graph canvas. Main commit at branch creation: `e39169fec655af823c842e69b2202a68fb4f5dad`.

### Files in this batch
- `server/services/jinky-resource-scheduler.ts` (FIFO exclusive-GPU lease)
- `server/services/jinky-task-execution.ts` (acquire/release around node handler)
- `tests/jinky-resource-scheduler.test.ts` (lease unit coverage)
- `tests/jinky-task-execution.test.ts` (executor-level concurrency coverage)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.184 source and documentation archives (created)

### Scope and safety
Only capabilities explicitly declaring exclusive GPU use acquire the lease. The lease is released in all handler outcomes; cancellation is propagated from the existing request abort signal. Queue wait is bounded to ten minutes. This is a process-local lock only; it does not claim cross-process coordination or reserve resources in the engine.

### Validation
Hosted Ubuntu/Windows CI pending. No GPU task was started during this change.


## v1.6.185 — User-authored multi-step Agent Flow plans

### Previous delivery close-out
PR #23 (v1.6.184) merged to main as `0fc64631f002f39be3c22dbb137ccf0faa774007`. PR-head run `50229989558` passed Ubuntu and Windows TypeScript validation, all configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-image-studio-task-plan.ts` (new bounded sequential plan builder)
- `tests/jinky-image-studio-task-plan.test.ts` (new)
- `src/components/jinky/JinkyCreativeRoutePlanner.tsx` (multi-step prompt editor, graph preview, output aggregation)
- `server/services/jinky-task-services.ts` (persist plan summary in job metadata)
- `package.json` and `.github/workflows/panelforge-validation.yml` (new test script and Ubuntu/Windows step)
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.185 source and documentation archives (created)

### Scope and safety
One-to-four user-authored Image Studio generation nodes only. Each node depends on the previous one; the existing task-plan validator and one-use approval ticket cover the whole graph. Execution reuses the existing Image Studio route and adapter sequentially. Every PNG is registered in the shared asset registry. No new engine route, no parallel execution, no model-generated prompts or automatic approval.

### Validation
Hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop acceptance claimed.


## v1.6.186 — Approved, version-backed workspace editing

### Previous delivery close-out
PR #24 (v1.6.185) merged to main as `4116101b8ef6dda14853d4fef861c62ac11adc5a`. PR-head run `50230933617` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (SHA-checked versioned replacement and sensitive path filtering)
- `server/services/jinky-tool-runner.ts` (workspace.update allowlist/dispatch)
- `server/services/jinky-project-tool-services.ts` (one-use update approval)
- `server/services/jinky-project-archive-services.ts` (version history archive/restore validation)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (edit preview/confirmation UI)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.186 source and documentation archives (created)

### Scope and safety
Existing bounded text files only. A separate one-use approval is required. Expected SHA-256 is rechecked under a per-file lock. Prior contents are persisted before staged atomic replacement. Sensitive credential/key paths are excluded from workspace list/read/create/update. No delete/move/copy, arbitrary path, shell, executable-code or external transfer capability is added.

### Validation
Focused tests wired into existing Ubuntu/Windows suites. Hosted CI pending.


## v1.6.187 — Approved no-overwrite workspace copy

### Previous delivery close-out
PR #25 (v1.6.186) merged to main as `decfe5abfa719dc6f17b5d8f5d4aa5d33f541a1c`. PR-head run `50232648688` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (bounded create-only copy)
- `server/services/jinky-tool-runner.ts` (copy allowlist/dispatch)
- `server/services/jinky-project-tool-services.ts` (one-use copy approval)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (copy destination/confirmation UI)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`
- Phase 23 specification, roadmap, changelog, issue register, handover, feature catalogue and archive index (modified)
- Exact v1.6.187 source and documentation archives (created)

### Scope and safety
Copy is limited to managed text files under 128 KB. Source SHA-256 is verified at preparation and execution. Destination parent must exist and destination creation is exclusive/no-overwrite. The source remains unchanged. Every copy needs its own explicit one-use approval. No move/delete/rename or external transfer.

### Validation
Hosted Ubuntu/Windows CI pending.


## v1.6.188 — Approved managed workspace move and rename

### Previous delivery close-out
PR #26 (v1.6.187 approved no-overwrite workspace copy) merged to main as \`cd3bb7b9eba913f1670b80fbb6706dfb21ec8f8b\`. Draft PR #27 was closed without merge because it duplicated copy work already merged by #26; its move/rename idea is being reimplemented on the updated main baseline.

### Files in this batch
- \`server/services/jinky-workspace-tools.ts\` (source-hash-checked move/rename)
- \`server/services/jinky-tool-runner.ts\` (explicit move/rename allowlist and dispatch)
- \`server/services/jinky-project-tool-services.ts\` (one-use approval and reviewed source summary)
- \`src/components/jinky/JinkyWorkspaceBrowser.tsx\` (move/rename confirmation UI)
- \`tests/jinky-workspace-tools.test.ts\`, \`tests/jinky-tool-runner.test.ts\`, \`tests/jinky-project-tool-services.test.ts\`

### Scope and safety
Same managed project workspace only; allowlisted regular text files under 128 KB; exact preview SHA-256; one-use approval; exclusive destination creation; rename stays in current folder; move requires existing destination parent. No overwrite, delete, directory operations, folder grants, external transfers, shell or arbitrary paths.

### Validation
Existing Ubuntu/Windows CI steps run the affected suites, TypeScript and production build. Hosted PR CI pending; no local Windows runtime acceptance claimed.


## v1.6.189 — Approved reversible workspace quarantine and restore

### Previous delivery close-out
v1.6.188 / PR #28 merged to main as `fa05b7e9dace1e9381196ff7d5df44a106337781` after both Ubuntu and Windows CI passed. This quarantine increment is rebased onto that merged mainline.

### Files in this batch
- \`server/services/jinky-workspace-tools.ts\` (durable quarantine, metadata listing and no-overwrite restore)
- \`server/services/jinky-tool-runner.ts\` (strict read/write tool allowlist and dispatch)
- \`server/services/jinky-project-tool-services.ts\` (one-use project approval for quarantine and restore)
- \`server/services/jinky-project-archive-services.ts\` (portable backup validation and project-ID remapping)
- \`src/components/jinky/JinkyWorkspaceBrowser.tsx\` (quarantine list and explicit restore confirmation)
- \`tests/jinky-workspace-tools.test.ts\`, \`tests/jinky-tool-runner.test.ts\`, \`tests/jinky-project-tool-services.test.ts\`, \`tests/jinky-project-services.test.ts\`

### Scope and safety
Quarantine is reversible deletion. Only allowlisted regular UTF-8 text files under 128 KB; max 500 records per project. Durable metadata and contents are stored under managed project history before source unlink. Restore is exclusive, hash-verified and approval-gated. Existing paths are never overwritten. Quarantine records are portable and rebound to the restored project ID. No permanent/recursive/directory deletion.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, configured regression suites and production build: [run 50235806858](https://github.com/Whippet-UK/PanelForge/actions/runs/50235806858).
- PR #30 merged to main as `fb28ae94794155bf0661b05504ab8500285cc4d2`.

 
## v1.6.190 — Approved managed workspace folder creation

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (one-folder create primitive, path validation and bounded folder listing)
- `server/services/jinky-tool-runner.ts` (strict `workspace.mkdir` tool schema and dispatch)
- `server/services/jinky-project-tool-services.ts` (local one-use approval ticket for folder creation)
- `server/services/jinky-project-archive-services.ts` (validated empty-folder metadata in portable backups)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (folder creation confirmation and folder listing)
- `tests/jinky-workspace-tools.test.ts`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `tests/jinky-project-services.test.ts`

### Scope and safety
Creates exactly one folder at a validated relative path. Parent must already exist; no recursive parent creation. Existing paths are never reused. Hidden, parent, absolute, sensitive, reserved, Windows device-name and trailing-dot/space segments are rejected. Direct tool execution is denied; creation requires a separate project-bound one-use approval. Folder listing is bounded to 500 combined entries and five levels. Portable backups preserve empty workspace folders using optional validated manifest metadata, with backward compatibility for earlier schema-version-1 archives. No folder delete/move/rename, arbitrary path access, upload/download or external transfer.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979).
- PR #31 merged to main as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`.

 
## v1.6.191 — Approved bounded workspace text import and export

### Files in this batch
- `server/services/jinky-workspace-tools.ts` (strict UTF-8 export and exact-byte SHA-256)
- `server/services/jinky-tool-runner.ts` (strict import/export schemas, allowlist and dispatch)
- `server/services/jinky-project-tool-services.ts` (approval-gated import; local-only export read)
- `src/components/jinky/JinkyWorkspaceBrowser.tsx` (browser file selection, explicit import approval and verified download)
- `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`

### Scope and safety
Local browser file selection and download only. Import accepts allowlisted UTF-8 text files up to 128 KB, validates relative destination paths and requires one-use project approval. It creates a new file only; no overwrite; parent folder must exist. Export is a local-only read action limited to regular allowlisted UTF-8 text files under 128 KB. The server requires the current bytes to match the preview SHA-256, hashes exact stored bytes and the browser independently verifies the digest before download. No binary/image/audio import, arbitrary local paths, external transfer, shell or executable code.

### Validation and merge
- Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875).
- PR #32 merged to main as `0482e417dcb49af5019469f6d6cc85765cc842b9`.


## v1.6.192 — Jinky local Git repository binding and read-only preflight

### Files in this batch
- `.env.example` (optional allowed-root and Git executable settings)
- `.gitignore` (local Jinky Git binding storage)
- `.github/workflows/panelforge-validation.yml` (Ubuntu/Windows G1 test step)
- `package.json` (dedicated G1 test script)
- `server.ts` (register local Git repository service)
- `server/services/jinky-git-repository-services.ts` (new binding registry, path validation, fixed-argument Git runner and read-only preflight API)
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` (new local Git panel and Live Action Feed)
- `src/components/jinky/JinkyProjectManager.tsx` (mount panel and record project events)
- `src/data/featureCatalog.ts` (in-app capability and boundary description)
- `tests/jinky-git-repository-services.test.ts` (new local API, Git status and redaction tests)
- `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/WORK_SESSION_HANDOVER.md`, exact-source archives and archive index.

### Scope and safety
G1 is read-only. It binds only the exact explicitly selected repository-root folder (not a subfolder) to a Jinky project and inspects local Git state only. A disconnected client cancels the active Git child process; command time, output and concurrency are bounded. No fetch, stage, commit, push, pull request, merge, checkout, stash, reset, clean, hook execution, shell or arbitrary command execution. Remote URLs are redacted; protection and remote permission are Unknown. Binding removal leaves repository files unchanged.

### Validation and delivery
Dedicated test suite and Ubuntu/Windows CI step added. PR-head CI pending. No local lint/build or Windows desktop runtime acceptance claimed. Feature branch: `phase-23/jinky-git-readonly-preflight`; merge status pending.


## v1.6.193 — G1 Git activity feed and remote-redaction hardening

### Files in this batch
- server/services/jinky-git-repository-services.ts (fail-closed sanitisation for unsupported remote URL formats)
- src/components/jinky/JinkyGitRepositoryPanel.tsx (chronological action feed, live elapsed timer, stage, severity and expandable details)
- tests/jinky-git-repository-services.test.ts (unsupported custom remote redaction regression)
- docs/project/BUILD_ROADMAP.md, docs/project/PROJECT_CHANGELOG.md, docs/project/PROJECT_ISSUES_AND_FIXES.md, docs/WORK_SESSION_HANDOVER.md, this delivery log, and exact-source archives/index

### Scope and safety
G1 remains local-only and read-only. The feed records real user-triggered operations and measures their elapsed duration; it does not fabricate activity. Unknown remote transport strings are not displayed. No fetch, stage, commit, push, PR, merge, reset, clean, shell or arbitrary command execution was added. No dependencies/models/downloads/transfers.

### Validation and delivery
The earlier PR-head Ubuntu/Windows CI run 50254367595 passed before these follow-up commits. Updated PR-head CI must be rerun. Actual Windows desktop runtime acceptance remains pending. Branch: phase-23/jinky-git-readonly-preflight; PR #35 remains the intended G1 delivery.

### Duplicate PR housekeeping
- Closed PR #34 as superseded because its 357-commit/46-file diff includes unrelated CUA and expanded Git mutation work outside approved G1.
- PR #35 remains the sole open G1 delivery. Its updated CI must pass before merge; actual Windows runtime acceptance remains outstanding.

### Privacy follow-up
- The link event no longer persists the absolute local repository path in portable project history. It stores repository name, opaque repository identity, selected remote name and read-only status only; the canonical path remains in the local binding registry/UI.
- This is part of v1.6.193 and does not change the G1 read-only boundary.

## v1.6.194 — G1 hosted validation and merge checkpoint

### Files in this batch
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md`

### Validation and merge
- PR #35 merged to main as `453e86671df922c56601b46ffd930e1a35abaad9`; merged head `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650) passed on both Ubuntu and Windows for the exact PR head: TypeScript, dedicated G1 tests, configured regression suites and production build.
- No source/test files changed in this documentation checkpoint. No local application runtime test was performed.

### Remaining gate
Actual Windows desktop acceptance remains outstanding. G2 diff review and approval-controlled staging remain deferred until the user verifies G1 in the running Windows application.

## v1.6.195 — roadmap-wide desktop acceptance deferral

### Files in this batch
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md`

### User sequencing decision
All hands-on desktop/runtime acceptance is deferred until the complete PanelForge roadmap build is complete. Interim desktop testing is not a blocker to proceeding with approved implementation phases.

### G1 evidence and next phase
- PR #35 merged as `453e86671df922c56601b46ffd930e1a35abaad9`.
- Exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu and Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650).
- G1 interactive Windows acceptance is deferred, not marked passed.
- Proceed to G2 bounded diff review and explicit approval-controlled staging. Continue mandatory automated tests and Ubuntu/Windows CI; keep G3 remote delivery and G4 recovery separately scoped.
- No application source/tests/dependencies/models/runtime assets changed in this documentation batch.

## v1.6.196 — Jinky G2A bounded diff preview

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-diff-preview.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md`

### Implemented
- Read-only discovery of eligible tracked text changes and eligible untracked UTF-8 text files.
- Bounded diff generation (20 files, 64 KB per file, 256 KB total); untracked file source capped at 128 KB.
- Explicit selection required for untracked text files; secret/hidden paths and likely secret-bearing content, binary/symlink/unsupported/non-portable paths excluded.
- Two-minute preview identity bound to repository/binding, HEAD, index/worktree fingerprints and selected untracked content hashes; state rechecked after generation. Configured external filters are detected and cause fail-closed rejection before inspection.
- Jinky UI to discover, select and review diffs. No stage, commit, remote request or other repository write.

### Not implemented
G2B staging approval/commit preparation, G3 remote delivery and G4 recovery remain separate next increments.

### Validation
Dedicated tests and Ubuntu/Windows workflow step added. Two successive TypeScript CI failures were diagnosed and corrected (request validation syntax, then an apostrophe in a single-quoted error string); current-head Ubuntu/Windows CI is required to confirm the fixes. No local test/build or desktop runtime test performed.

## v1.6.196 — Jinky G2A bounded diff preview

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-diff-preview.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- `docs/project/PROJECT_CHANGELOG.md`
- `docs/project/PHASE_DELIVERY_LOG.md`
- `docs/project/PROJECT_ISSUES_AND_FIXES.md`
- `docs/project/BUILD_ROADMAP.md`
- `docs/WORK_SESSION_HANDOVER.md`
- `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`
- `docs/project/PROJECT_FEATURE_CATALOG.md`
- `docs/retrospective/code-archives/README.md`
- `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md`
- `docs/retrospective/code-archives/PROJECT_DOCUMENTATION_ARCHIVE_v1.6.196.md`

### Implemented
Read-only discovery of eligible tracked text changes and eligible untracked UTF-8 text files; explicit selection of tracked and untracked paths; bounded diff generation (20 files, 64 KB per file, 256 KB total); two-minute repository/HEAD/index/worktree-bound preview; Jinky UI for candidate discovery and expandable per-file diff review. No stage, commit, remote request or other repository write.

### Not implemented
G2B staging approval/commit preparation, G3 remote delivery and G4 recovery remain separate next increments.

### Validation
Dedicated tests and Ubuntu/Windows workflow step added; hosted CI pending. No local test/build or desktop runtime test performed.
- **CI failure/correction history:** Two earlier TypeScript validation errors were fixed (request-validation syntax and an unescaped apostrophe). Windows run [50262896921](https://github.com/Whippet-UK/PanelForge/actions/runs/50262896921) then found an API_TOKEN assignment was not excluded by the secret-content scanner; the detector was extended. A later Windows run confirmed the API_TOKEN filter and exposed a test assertion mismatch with Git's compact untracked-directory status (`?? docs/`); corrected to assert the directory prefix. The exact current head requires a fresh Ubuntu/Windows run.

## v1.6.197 — G2A merge and G2B staging approval

### G2A merge evidence
- PR #37 merged to main as `35094c22b143062a813ce614ffff28160d5b765c`.
- Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, full configured tests and production build.

### G2B implementation on `phase-23/jinky-git-stage-approval`
- One-use project/repository-bound staging approval, expiry bounded by the two-minute preview, selected path and snapshot binding, stale-state revalidation, and explicit approve/decline.
- Stages only selected literal paths with `git add --`; no stage-all and no commit.
- Commit subject reviewed before approval; a 10-minute in-memory commit-preparation record is created with `commitCreated: false`.
- Added dedicated G2B tests and Ubuntu/Windows workflow step.
- The first G2B run passed TypeScript but the staging tests failed because an assertion helper consumed response bodies twice; replaced it with a conditional status helper. Latest-head Ubuntu/Windows CI pending. No local tests/build or desktop runtime test performed.

### Scope boundary
G3 remote delivery and G4 recovery remain unimplemented and separately scoped. All desktop acceptance remains deferred until the complete roadmap build.


## v1.6.198 — G2B merge and hosted validation

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-stage-approval.test.ts`
- `package.json`
- `.github/workflows/panelforge-validation.yml`
- Phase 23 plan, roadmap, changelog, issue register, feature catalogue, handover and exact-source/documentation archives.

### Delivery
- PR #38 merged to main as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- Exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu/Windows run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556), including TypeScript, configured test suites and production build.

### Safety and scope
- Only explicit one-use-approved literal paths are staged. No stage-all and no commit execution.
- A reviewed one-line subject is retained in a short-lived in-memory commit-preparation draft; `commitCreated: false`.
- G3 remote delivery and G4 recovery remain separate.
- All hands-on desktop/runtime acceptance remains deferred until the complete roadmap build.

### Test correction
Initial G2B CI found test assertions consuming the same response body twice. The two assertions were corrected and the final exact head passed on Ubuntu and Windows. No local test/build or desktop runtime acceptance was performed.


## JINKY-GIT-005 — remote write authentication and policy gate (2026-12-18)

- **Risk:** G3 push/PR/merge requires authenticated remote access and authoritative branch protection/permission state. Reusing arbitrary local credential helpers, embedded URL credentials, local HTTP extraheaders or unreviewed proxy/config could expose secrets or execute untrusted configuration.
- **G3A mitigation:** Implemented anonymous public GitHub remote identity/HEAD inspection only. Credential helpers are explicitly disabled; embedded credentials and unsafe local HTTP/rewrite/include config are rejected. TLS verification is forced, redirects and non-HTTPS protocols are disabled.
- **Current status:** Remote branch protection and write permission remain Unknown. No push, PR, merge or branch deletion is enabled. Private remotes are not supported by this read-only preflight.
- **Required before G3B writes:** Define an explicit, short-lived, non-logged credential flow and an authenticated method to verify repository permissions and branch/ruleset protection. Fail closed until all three are confirmed. Never store token values in project history, logs, registry, remote URLs or activity feed.


## v1.6.200 — G3A merge and hosted validation

- PR #40 merged as `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- Exact tested head `0d3dfd8a5a809499953d2d20e8963a42cf7222a8` passed Ubuntu/Windows run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324), including TypeScript, complete configured tests and production build.
- G3A verifies public GitHub remote identity/default branch/HEAD anonymously; no credential helper, fetch, or write is used. Branch protection and write permission remain Unknown.
- G3B authenticated push/PR/merge remains gated on secure credentials and authoritative permission/protection checks. G4 remains separate.

## v1.6.201 — G3B-1 authenticated GitHub policy preflight

### Files in this batch
- `server/services/jinky-git-repository-services.ts`
- `src/components/jinky/JinkyGitRepositoryPanel.tsx`
- `tests/jinky-git-repository-services.test.ts`
- Phase 23 implementation plan, roadmap, changelog, issue register, feature catalogue, handover, and exact source/documentation archives.

### Implemented
- Local-only fine-grained PAT input and authentication endpoint; server-memory-only, project/repository-bound 10-minute session with auto-expiry, explicit revoke and unlink cleanup.
- Authenticated GitHub repository identity/default-branch/branch-SHA/push-permission checks; branch protection and active ruleset reads. The authenticated branches API supports private repositories without anonymous `git ls-remote`.
- Fail-closed treatment for 404/denied/unavailable branch-policy data; no-store response headers and no token echo or persistence.
- UI token input clears on submit, shows token permission requirements and authenticated policy state, and exposes explicit session clearing.

### Not implemented
- No local commit, delivery branch creation, push, PR creation, merge or branch deletion. All write capabilities remain false.
- Pull Requests write permission is documented as required but cannot be verified by a non-mutating API request.

### Validation
- Source and tests committed to `phase-23/jinky-git-authenticated-preflight`; hosted Ubuntu/Windows CI pending. No local tests/build or desktop runtime test performed.
- No dependencies, models, downloads or transfers.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

- **Final hosted validation (v1.6.201):** Exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu and Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256), including TypeScript, all configured test suites and production build. No local tests/build or desktop runtime acceptance performed.

## v1.6.202 — G3B-1 merge and hosted validation

### Delivery
- PR #42 merged to `main` as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- Exact tested head `bdf533c302a8d6c0bc40a4d1c205c3387275bc67` passed Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019), including TypeScript, all configured test suites and production build.

### Scope
- G3B-1 credential and policy preflight is merged. Token is memory-only, expires after 10 minutes, and is bound to project/repository identity.
- Private GitHub remotes are supported through authenticated REST reads. Unknown or 404 branch policy remains fail-closed.
- No remote commit, push, PR, merge or branch deletion is enabled. Contents write and Pull requests write token scopes remain unverified.
- Next increment: G3B-2 separate one-use approval for safe delivery branch push and PR creation.

## v1.6.203 — Phase 23 G3B-2 delivery implementation (validation pending)

### Source files
- `server/services/jinky-git-repository-services.ts` — one-use delivery approval, exact staged-index extraction, GitHub Git Data commit/ref creation, PR creation and partial-outcome handling.
- `src/components/jinky/JinkyGitRepositoryPanel.tsx` — explicit delivery preview/approval UI and branch/PR/partial-result reporting.
- `tests/jinky-git-repository-services.test.ts` — success, stale-state, Contents permission denial, PR permission denial, replay and local-only tests.

### Safety boundary
- Delivery requires local named default branch HEAD equal to authenticated remote default-branch SHA; only approved staged paths are included.
- Creates a dedicated delivery branch and PR; no default-branch update, local commit, merge, force-push or branch deletion.
- Two-minute one-use approval; 10-minute in-memory auth session; exact binding/session/fingerprint checks; per-repository mutation lock.
- Contents write and Pull requests write remain unverified until the respective API calls. No blind retry; branch retained if PR creation is not confirmed.
- Active rules matching the delivery branch fail closed. G4 recovery remains separate.

### Validation state
- Automated tests added; hosted Ubuntu/Windows CI pending. No local test/build or desktop runtime acceptance claimed.
- No dependency/model/download/transfer changes.

## v1.6.203 — G3B-2 merged and hosted validated

- PR #44 merged to `main` as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- Exact tested PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394), including TypeScript, configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- G3B-2 remote branch/PR creation is complete. Exact staged content hashes are revalidated; branch and PR writes are one-use-approved and never blindly retried. Local HEAD/default branch remain unchanged.
- Remaining G3: policy-checked fast-forward default-branch delivery; required-check/review-aware PR merge with resulting SHA verification; separate branch cleanup approval. G4 recovery remains separate.

````


## docs/project/PROJECT_FEATURE_CATALOG.md

````text
# Jinkymark Studio Master Feature & Command Catalog

Updated: 2026-12-17

Complete offline reference of every workspace, widget, bezel/frame element, hardware sensor category, Jinky task intent & specialist role, GIF Story Maker pipeline, slash command, backend API route, launcher script, and common troubleshooting playbook in **Jinkymark Studio** and **Jinkymark Render Studio**.  
*(Synced with `src/data/featureCatalog.ts` powering the in-app `? Help` drawer.)*

---

## 1. Workspaces & Core Views

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Music Studio** | Local-first music generation, sound effects, stem separation, source-audio transformation and track library | Connects read-only for ACE-Step health/inventory and uses local release_task/query_result tasks for singing (`text2music`), cover (`cover`), continuation (`complete`) and region replacement (`repaint`). Cover and repaint use an imported source via `src_audio_path`; continuation uses `reference_audio_path`. Cover strength and repaint start/end controls are exposed. Text to Song includes Basic and Expert workspaces, 24 genre, 16 mood, 12 vocal-style and 8 BPM presets, plus an Instrumental-only toggle that routes to MusicGen. Basic keeps common controls compact; Expert exposes engine/model, vocal, negative-style, guidance and temperature controls. Discovers local MusicGen/AudioGen weights, routes 1.5B Medium models to CPU on the RTX 3070 Ti 8 GB profile, reuses Gina Python/model paths read-only when present, and runs one heavy local job at a time. Imported audio, generated WAVs and stems are rediscovered from local project storage when Music Studio reopens and can be selected again as source tracks. Offline mode prevents model downloads. | Import audio in Track Library. For Song Cover, Extend or Edit, select the imported source, set the relevant controls, describe the musical direction and start the ACE-Step task. Use Text to Song's genre/mood/vocal/tempo presets or enable Instrumental only to bypass singing; Sound Effects and Stem Separator remain available for the other workflows. Monitor the current job and Live Action Feed. | Create a cover from an imported WAV, continue a track using ACE-Step `complete`, or regenerate only a 30–45 second section with `repaint`. MusicGen Small instrumentals and cached Demucs separation remain available. |
| **Sensor Panel -> Designer** | Interactive drag-and-drop canvas editor (inside **Sensor Panel**) | Sizes dashboards for desktop monitors or USB/HDMI case LCDs, binds live hardware sensors, converts units/thresholds, layers frames/decals/Telemetry Pods, persists custom templates to IndexedDB, and exports/restores full `.panelforge-workspace.json` backups | Pick a template or theme/resolution preset, drop elements, Quick Adds, or 1-click **Telemetry Pods**, move/resize on canvas, and use **Backup Workspace** / **Restore Workspace** in **Templates** | Choose `1920x480` case bar, toggle `Snap 8px`, drop a `CPU Core Pod`, and back up the full workspace |
| **Display Window** | Dedicated popup telemetry monitor window | Renders the active Designer template cleanly without chrome using independent polling loops, hover-revealed **Page Cycler HUD** (`Prev`/`Next`/auto-cycle `10s–60s` + `ArrowLeft`/`ArrowRight`), and Windows `SetWindowPos` stay-on-top pinning | Click **Open Display Window** in the top bar, drag the popup onto a secondary monitor, hover top-left to switch or auto-cycle pages, and toggle Always on Top | Cycle between `CPU/GPU Monitor` and `Storage & Network` every `20s` on a `1280x400` chassis LCD |
| **Sensor Panel -> Sensors** | Live hardware sensor table, threshold alert editor & CSV exporter | Shows real-time Current, Min, Max, Average, unit, status, source provenance, and update timestamp for all built-in and dynamically discovered LHM/RTSS sensors, plus custom **Live Threshold Alert Rules** | Search or filter by category tab, expand **Live Threshold Alert Rules** to add warn/crit bounds (lighting crisp widget alert rims without opaque fills), switch network units (`KB/s`/`Mbps`/`MB/s`), or **Export CSV** | Add a `cpu.package_temp` rule with `Warn >= 80°C`, `Crit >= 90°C` |
| **Sensor Panel -> Gauge Studio** | 100-State Gauge Browser, Matrix Builder & Slicer | Generates 100 native SVG gauge packs (5 geometries × 5 indicators × 2 scales × 2 themes, transparent by default) or slices 101-frame image sequences & sprite sheets | Select any pack to scrub states `0–100`, configure the Matrix Builder, or drop ordered PNG frames / sprite sheets and click **Add to Active Panel** | Build a `270° Arc + Gradient + Traffic-Light + Transparent` pack |
| **Sensor Panel -> Vector & Textures** | Three-tab panel asset studio | Combines Parametric Vector Bezels (SVG/CSS/React/Vue/Python/DXF + 101-state export), **Jinkymark Render Studio** (SD WebUI Forge), and Procedural Raster Textures | Design notched/ticked bezels in **Vector Bezel**, render local SDXL backdrops or transparent PNG decals (**Cutout & Add Layer**) in **Jinkymark Render Studio**, or paint brushed metal/carbon plates | Bake a custom notched dial bezel into a 101-state gauge pack |
| **Jinkymark Render Studio** | Local SDXL / SD 1.5 Diffusion UI backed by **SD WebUI Forge** | Runs txt2img, interactive canvas Inpainting & Outpainting, multi-prompt `BREAK` blending, A1111 `(term:weight)` reweighting, 4-slot ControlNet/IP-Adapter Image Prompts, LoRA stacks, InsightFace ReActor swap, live measured `it/s` + ETA polling, and **Cutout & Add Layer** transparent background removal | Launch Forge with `--api`, click **Connect** (`http://127.0.0.1:7860`), select a profile (`RTX 3070 Ti 8GB · SDXL Lightning`), click **Generate**, then **Cutout & Add Layer** (`Tol`) or **Set Panel Background** | Render a `1024x1024` emblem and drop it transparently with `Cutout & Add Layer` |
| **Image Studio** | Top-level ComfyUI + Local Vision generation workspace | Combines 4-Tab Settings (`Setting`/`Style`/`Model`/`Advanced`), 5 Performance Presets, 14 Aspect Ratios, 109 curated visual styles across 11 categories, Checkpoint/UNET/GGUF lanes tuned for RTX 3070 Ti (8 GB), Multi-LoRA stack, 4-Slot References (`ImagePrompt`/`FaceSwap`/`PyraCanny`/`CPDS`), Vary & Upscale, Interactive Inpaint Canvas, Qwen/Gemma Vision **Describe Image**, Flat Background Remover, Clickable History Strip, Live VRAM History Graph, and Docked Live Action Feed | Open **Image Studio**, start ComfyUI, compose a prompt, adjust presets/styles/model lane, optionally paint an Inpaint mask or stage Reference slots, and click **Generate Image** | Describe an uploaded photo via local Vision GGUF, pick `Transparent Cutout` + `BG Remover`, and insert as a Designer layer |
| **GIF Story Maker** | ComfyUI + FFmpeg AI Storyboard & Animation Studio | Generates keyframe stills, animates shots with Wan 2.1 I2V + RIFE optical flow, measures real `it/s` + step ETA in the Monitor & Live Action Feed, and exports multi-panel GIF / MP4 / APNG timelines | Open **GIF Story**, start ComfyUI, compose prompts or **Script-to-Storyboard**, monitor live `it/s`, and click **Queue Render** | Animate a beat with **Final Frame I2V**, inspect live `s/it` + ETA, and export a target-MB GIF |
| **Sensor Panel -> Font Studio** | Curated Google Fonts & local font manager | Activates typography fonts across both Designer and Display Window, and stores uploaded `.ttf`/`.otf`/`.woff2` files in IndexedDB | Toggle **Active in Designer** on any catalog font or upload local font files | Enable `Chakra Petch` or `Orbitron` for digital sensor readouts |
| **Sensor Panel -> PC Bridge** | Hardware telemetry & FPS capture bridge settings | Configures LibreHardwareMonitor HTTP relay / WebSocket polling, tests JSON payloads safely, edits LHM label mappings (`gpu.vram_used`/`gpu.vram_free`), and switches live FPS capture between RTSS Shared Memory and PresentMon | Run LHM Remote Web Server on port `8085` and RTSS in the tray; check live mapped readings or switch to PresentMon + target PID | Keep `/api/telemetry/librehardwaremonitor` at `1000 ms` poll and RTSS auto-follow |
| **Jinky Local AI** | On-device `llama.cpp` (GGUF) assistant with General Assistant and isolated Project Workspace modes | Launches/monitors `llama-server.exe` with configurable **Launch Profile** (`n_ctx`, GPU layers `-ngl`, CPU threads, `--flash-attn`, and multimodal `--mmproj`), switches GGUF models, tracks `/slots` context occupancy, runs unified diff previews & SHA-256 verified patches, renders interactive HTML/SVG previews, and runs Tavily/slash tools. Project Workspace adds New/Load/Save, per-project workspace roots, independent history sessions, exact prompt/response records, save checkpoints and Continue Project recovery with a bounded current-file inventory. Its Project Assets tray imports local images, animation, audio, video, fonts, text and PDF files (50 MB per file), registers exact versions in the shared Creative Asset Registry, and links outputs from other PanelForge studios without copying their source files. Asset licence status remains visible and user imports default to Unverified. Export Backup packages workspace, assets, history and checkpoints; Restore Backup creates a separate project, remaps exact asset references and verifies ZIP/ SHA-256 integrity. Common secret files and build/cache folders are excluded. General Assistant remains separate when no project is active. Project Workspace also has a separate local Git repository preflight: link the exact repository root folder (not a subfolder) under the user home or configured allowed roots and inspect branch/HEAD, credential-redacted remote, upstream, local ahead/behind and change counts, shallow state and merge/rebase/cherry-pick state. G1 is read-only; it never fetches, stages, commits, pushes, opens a PR or merges. Branch protection and remote permission remain Unknown. Removing the link does not alter repository files. The project workspace exposes bounded list/read and explicit create-only text-file operations through a server-side allowlist; it does not expose shell commands or arbitrary code execution. Model-driven tool selection/orchestration, Blender operation plans, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspection and automated asset routing from every studio remain planned Phase 23 work. | Use General Assistant for ordinary questions/research. For sustained work, choose **New Project**, then use **Load Project**, **Save Project**, **Continue**, **Export Backup** and **Restore Backup**. Switch history sessions or delete a selected session (project files/assets are preserved). Start Jinky, choose Intent & Role, optionally attach project files or enable Web Search, link a local repository in the Local Git repository panel for read-only preflight, and review diffs before Apply. | Create a Website Redesign project, save a checkpoint, switch to General Assistant, then Load Project and Continue to restore its history and selected source files. |
| **Unified Debug Log Bar** | Pinned bottom diagnostics bar & drawer | Streams redacted backend ring-buffer logs (500 entries + `logs/panelforge-debug.log`) and browser errors for `LHM`, `RTSS/PresentMon FPS`, `SD WebUI Forge`, `Jinky / llama-server`, `GIF Story / ComfyUI`, `FFmpeg Export`, `Slash Scraper`, and `Workspace Patch` | Click **Expand** in the footer, filter by subsystem/severity or search, copy errors cleanly with **Copy Errors Only**, or download a redacted **Support Bundle** | Filter `GIF Story / ComfyUI` or `Error` after a render timeout and click **Copy Errors Only** |
| **Offline Help Drawer (`? Help`)** | Top-bar searchable offline reference drawer | Searches this entire catalog locally using 0 AI tokens and zero permanent canvas space | Click **? Help** in the top navigation bar or press `Esc` to close | Search `"RTSS"`, `"/deals"`, or `"Transparent"` |

---

## 2. Designer Widgets, Bezels, Frames & Trim

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **100-State Gauge (`custom_gauge`)** | Discrete 101-frame SVG/PNG/WebP gauge | Maps sensor range `[minVal, maxVal]` smoothly to frames `0..100` with optional numeric value overlay | Add **100-State Gauge**, pick a pack in Inspector, bind sensor, and toggle **Show Numeric Overlay** | Traffic-light 270° arc bound to `cpu.package_temp` |
| **Radial Gauge (`radial_gauge`)** | Dynamic SVG arc/needle gauge | Renders `180°`, `270°`, or `360°` arcs with Solid, Gradient, Tapered Needle, Floating Dot, or Segmented (`10/20/100` ticks) plus Traffic-Light zones and Target Pin | Add **Radial Gauge**, set Arc Sweep & Indicator, and optionally bind a secondary comparison sensor | `270°` Segmented GPU Temp gauge with `75%` target pin |
| **Multi-Ring HUD (`multi_ring`)** | Triple concentric SVG progress dial | Tracks up to 3 independent live sensors simultaneously (Outer, Middle, Inner rings) | Bind Primary, Middle Ring, and Inner Ring sensors in Inspector | Outer: GPU Load, Middle: VRAM %, Inner: GPU Core Temp |
| **Sensor Value (`sensor_value`)** | Numeric readout widget | Displays live sensor values with selectable decimal precision, Seven-Segment glow mode, and unit conversions (`°C/°F`, `MHz/GHz`, `KB/s/Mbps/MB/s`, `GB/MB`) | Place widget, bind sensor, and toggle **Seven-Segment Glow Style** or conversion units | `gpu.fps` rendered in bright 48px red Chakra Petch |
| **Date & Time (`datetime`)** | Local system clock & calendar block | Displays Windows host date, time, or both in `12h` or `24h` and `DMY/MDY/YMD/Local` formats | Place **Date & Time**, choose Display & formats | Top-bar `24h` time + short date stamp |
| **Progress Bar (`sensor_bar`)** | Linear fill bar meter | Fills horizontally proportionally to sensor min/max range using warn/critical threshold colors | Bind `ram.usage_pct` or `cpu.total_load` and configure min/max bounds | Memory load bar under CPU diagnostics |
| **History Graph (`sensor_graph`)** | Live timestamped Line/Area/Bar chart | Plots `15s`–`300s` windows horizontally or vertically with smoothing, grid divisions, threshold bands, and up to 2 normalized comparison traces | Select Chart Style, Orientation, History Window, and optional Second/Third comparison sensors | `60s` GPU FPS Area chart + GPU Power trace |
| **Bar Histogram (`sensor_histogram`)** | Column histogram spectrum widget | Renders vertical/column telemetry bars across sensor history | Bind CPU Load or Frame Time and size to fit sub-panels | Narrow CPU load histogram column |
| **Fan / Pump RPM (`fan_rotor`)** | Animated impeller & tachometer widget | Rotates smoothly in proportion to real live RPM readings; stops/marks unavailable when RPM is absent | Bind `fan.pump_rpm` or `fan.radiator_rpm` | AIO Pump tachometer inside cooling section |
| **Dot-Matrix Grid (`dot_matrix`)** | Segmented LED dot readout block | Displays live metric percentage as a crisp LED matrix array | Bind `cpu.total_load` or `gpu.load` | Retro amber/red LED matrix bar |
| **Drive SMART (`drive_block`)** | Storage capacity & temperature summary | Displays NVMe/SATA temperature and used capacity | Bind `drive.nvme1_temp` / `drive.nvme1_used` | Dual NVMe stack at bottom right |
| **Structural Frames (`panel_box`)** | Native procedural bezels, plates & trim | Draws transparent-center or textured frames (`chamfer`, `dial_bezel`, `chassis_plate`, `carbon_strip`, `neon_rail`, `divider_line`, `bezel`, `glass`, `rect`, plus Phase 14 brackets/hex/rivets/headers/LED double-rim) | Add from **Bezels, Frames & Trim**, lower `zIndex` behind gauges, and customize fasteners, chamfer, and rim thickness | Brushed chassis frame enclosing GPU + VRAM widgets |
| **Static Text, Label Plate, Icon & Image** | Annotations, section headers, SVG icons & decals | Renders custom text, chamfered header tags (`label_plate`), crisp vector PC icons (`hardware_icon`), and PNG/SVG decals/backgrounds with alpha background removal | Add from Designer sidebar; use **Replace / Swap Image** on any existing image/plate without moving coordinates | Swap a preset background plate while preserving widget alignment |

---

## 3. Sensor Categories & Built-in Normalization

| Category | Built-in Sensor IDs | Notes & Live Source |
| --- | --- | --- |
| **CPU** | `cpu.package_temp`, `cpu.ccd1_temp`, `cpu.total_load`, `cpu.package_power`, `cpu.core_clock`, `cpu.voltage` | Fed via LibreHardwareMonitor (`/api/telemetry/librehardwaremonitor`) + host OS CPU load delta |
| **GPU** | `gpu.core_temp`, `gpu.hotspot_temp`, `gpu.memory_temp`, `gpu.load`, `gpu.vram_used`, `gpu.vram_free`, `gpu.vram_pct`, `gpu.power`, `gpu.core_clock`, `gpu.mem_clock`, `gpu.voltage`, `gpu.fan_rpm`, `gpu.fps`, `gpu.frametime` | GPU sensors from LHM; `gpu.fps` and `gpu.frametime` exclusively from real RTSS Shared Memory or PresentMon ETW |
| **Motherboard** | `mobo.temp`, `mobo.vrm_temp`, `mobo.chipset_temp` | Fed via LHM SuperIO / Nuvoton / ITE motherboard sensor nodes |
| **System Memory** | `ram.usage_pct`, `ram.used_gb`, `ram.available_gb`, `ram.clock_mhz` | Fed via LHM Memory + Generic Host Memory |
| **DIMM** | `dimm.a2_temp`, `dimm.b2_temp` | Individual SPD DDR4/DDR5 DIMM temperature sensors when exposed by motherboard/LHM |
| **Cooling & Fans** | `coolant.temp`, `fan.pump_rpm`, `fan.radiator_rpm`, `fan.intake_rpm`, `fan.exhaust_rpm` | Maps LHM fan/pump tachometers; unsupported sensors remain explicitly `Unavailable` |
| **Power & Rails** | `psu.total_power`, `psu.rail_12v`, `psu.rail_5v`, `psu.rail_3v3` | Derived or motherboard-exposed voltage rails & power sensors |
| **Storage & SMART** | `drive.nvme1_temp`, `drive.nvme1_used`, `drive.nvme2_temp`, `drive.nvme2_used` | Reads NVMe/SATA temperatures and derives Used % from Available Space when reported by LHM |
| **Network** | `net.down_mbps`, `net.up_mbps` | Normalized from LHM stable raw `B/s` fields; convertible per-widget between `Mbps`, `MB/s`, and `KB/s` |
| **Dynamic (`lhm.*`)** | Auto-discovered hardware sensors | Every extra numerical LHM sensor node appears under its hardware category without guessing |

---

## 4. Jinky Task Modes & Specialist Role Profiles

| Feature / Control | What it is | What it does | How to use it | Examples |
| --- | --- | --- | --- | --- |
| **Auto Route** | Deterministic heuristic router | Inspects prompt keywords, `/` commands, and attached files to choose the leanest Task Mode automatically | Leave on **Auto route** for everyday prompts; override manually when forcing Research or Plan | `"Why did FPS drop?"` -> `Explanation` |
| **Question** | Lightweight Q&A intent | Answers direct coding or general questions with compact prompt framing and zero repository edit overhead | Select **Question** for fast explanations or snippets | `"What does RTSS 0x0000DEAD mean?"` |
| **Explanation** | Architectural & trace breakdown | Explains file behavior, bugs, or flows grounded strictly in visible files or conversation | Attach a file or line slice and choose **Explanation** | `"Trace lines 200-320 of server.ts"` |
| **Research** | Tavily web-grounded mode | Runs server-side Tavily search (when `TAVILY_API_KEY` is configured in `.env`), appends untrusted citations, and shows verified source links | Toggle **Web search (Tavily)** or pick **Research** for up-to-date facts | `"Latest Llama.cpp Gemma 4 release notes"` |
| **Plan Only** | Design & diff planning mode | Outputs a step-by-step technical plan without proposing or applying file edits | Pick **Plan** before requesting multi-file code changes | `"Plan how to add a new sensor category"` |
| **Build / Edit Plan** | Controlled patch & code mode | Clarifies ambiguity or proposes a plan first, then unlocks **Prepare patch for selected files**, git preflight, and user-confirmed patch apply | Select complete (non-sliced) workspace files, review Plan, click **Prepare patch**, inspect unified diff, then **Apply reviewed patch** | Modify `src/App.tsx` safely with SHA-256 lock verification |
| **Role Profiles (7)** | `Analyst`, `Planner`, `Explorer`, `Frontend`, `Backend/Sensor`, `Implementer`, `Verifier/Reviewer` | Focuses single-GGUF system rules—e.g. `Verifier/Reviewer` enforces `PF-007` exact execution traces and zero false-positive verdicts | Keep **Automatic role** or force **Verifier / reviewer** to audit a patch/snippet | Audit `fetchWithRetry` with **Verifier / reviewer** |

---

## 5. Jinky Slash Commands (`scraper.ts`)

| Command | Syntax | What it does | Output & Cost | Example |
| --- | --- | --- | --- | --- |
| **`/deals`** | `/deals <query> [--max GBP] [--min GBP] [--pages N] [--auction]` | Searches `ebay.co.uk` ending-soonest GBP listings (price + P&P) using isolated headless Edge/Chrome Playwright | Markdown table + top listing links; Jinky summarizes concisely | `/deals rtx 3070 ti --max 350` |
| **`/sold`** | `/sold <query> [--pages N]` | Scrapes eBay UK completed/sold listings and computes real average, median, min, and max GBP prices | Summary stats + sample sold Markdown table | `/sold ryzen 5 5600x` |
| **`/compare`** | `/compare <url1> <url2> [url3]` | Fetches 2–3 product URLs (SSRF-guarded) and compares title, brand, currency/price, and availability via JSON-LD | Side-by-side Markdown comparison table | `/compare https://... https://...` |
| **`/scrape`** | `/scrape <url>` | Extracts schema.org metadata, headings, and clean body text from any public `http(s)` webpage | Clean structured snippet (max ~5,500 chars) | `/scrape https://nodejs.org/en/about` |
| **`/table`** | `/table <url>` | Extracts structured HTML `<table>` elements into clean Markdown tables | Markdown tables (up to 4 tables, 30 rows each) | `/table https://en.wikipedia.org/...` |
| **`/docs`** | `/docs <url>` | Strips navbars/sidebars/footers to extract main `<article>` / `<main>` technical documentation & code blocks | Clean docs excerpt ready for Jinky | `/docs https://react.dev/reference/react/useMemo` |
| **`/releases`** | `/releases <owner/repo> [--limit N]` | Fetches real GitHub Releases Atom XML feed (`github.com/<owner>/<repo>/releases.atom`) | Latest tags, release dates, and summaries | `/releases ggml-org/llama.cpp --limit 5` |
| **`/github`** | `/github <owner/repo, repository URL or pull-request URL>` | Inspects bounded repository metadata, tree, selected source/config files, recent commits, open pull requests/issues; a PR URL adds bounded commit summaries, changed-file stats/patch excerpts and linked issue references through the read-only GitHub API | Evidence-linked architecture/activity or PR-impact summary; no clone, code execution, review/comment submission or repository mutation | `/github https://github.com/Whippet-UK/PanelForge/pull/5` |
| **`/lhm`** | `/lhm [filter] [--ask <question>]` | Queries live LibreHardwareMonitor (`:8085`) directly; `--ask` sends live sensor readings to Jinky | **0 LLM tokens** offline standalone; optional AI diagnostics with `--ask` | `/lhm gpu --ask why is hotspot high?` |
| **`/fps`** | `/fps [--ask <question>]` | Reads live RTSS Shared Memory / PresentMon FPS & frametime status directly without starting Jinky | **0 LLM tokens** offline standalone; optional AI commentary with `--ask` | `/fps` |
| **`/forge`** | `/forge [--ask <question>]` | Probes SD WebUI Forge (`:7860`) active checkpoint, sampler, VAE & live progress directly | **0 LLM tokens** offline standalone; optional AI help with `--ask` | `/forge` |
| **`/help-scrape` (`/?`)** | `/help-scrape` or `/?` | Prints the built-in Slash Command cheat sheet directly in Jinky Chat | **0 LLM tokens** — works even if `llama-server.exe` is stopped | `/?` |

---

## 6. Local Backend API Routes (`server.ts`)

| Route | Method | Protection | Purpose |
| --- | --- | --- | --- |
| `/api/health` | `GET` | Public | Returns server status, Gemini key status (boolean only), and port health |
| `/api/telemetry/librehardwaremonitor` | `GET` | Local | Relays `http://127.0.0.1:8085/data.json` + host CPU delta load |
| `/api/telemetry/fps/status` | `GET` | Localhost | Returns current FPS provider (`rtss` / `presentmon`), live FPS, frame time, and hooked apps |
| `/api/telemetry/fps/provider` | `POST` | Localhost | Switches between `rtss` and `presentmon` or locks an RTSS target PID |
| `/api/telemetry/presentmon/*` | `GET`/`POST` | Localhost | Lists Windows processes and starts/stops `PresentMon-2.6.1-x64.exe` |
| `/api/display/topmost` | `POST` | Localhost | Pins/unpins the Jinkymark Studio Display popup window above fullscreen apps via Win32 API |
| `/api/local-sd/ping` · `set-model` · `generate` · `progress` | `POST` | Local | Connects to local SD WebUI Forge (`:7860`), switches checkpoints, proxies generation, and polls live step/ETA/`it/s` progress |
| `/api/image-studio/*` | `GET`/`POST` | Local / Localhost | Catalogs ComfyUI checkpoints/UNETs/GGUFs/CLIPs/VAEs/LoRAs, streams live SSE WS previews & `it/s`, executes workflows, purges VRAM, and runs local Vision `--mmproj` `/describe` |
| `/api/gif-story/*` | `GET`/`POST` | Local / Localhost | Orchestrates ComfyUI lifecycle, VRAM purge, FFmpeg scene split/mux/render queue, live SSE progress & measured `it/s`, and `Force Reset` recovery |
| `/api/gemini/bezel` | `POST` | Public | Calls server-side `@google/genai` (`GEMINI_API_KEY`) to propose parametric bezel specs |
| `/api/jinky/status` · `start` · `stop` · `select-model` · `chat` | `GET`/`POST` | Localhost | Manages `llama-server.exe`, discovers GGUFs, polls `/slots`, streams completions, runs Tavily/slash tools |
| `/api/jinky/workspace/*` · `patch/*` · `validate` | `POST` | Localhost | Browses workspace (secrets/binaries excluded), reads line slices, checks diffs (`git apply --check`), applies SHA-256 locked patches, and runs `npm run lint`/`build` |
| `/api/scrape-commands` · `/api/scrape` | `GET`/`POST` | Localhost | Lists registered slash commands and executes standalone `scraper.ts` lookups |
| `/api/debug/logs` · `client-error` · `clear` · `support-bundle` | `GET`/`POST` | Localhost | Manages the redacted 500-entry ring buffer, disk log (`logs/panelforge-debug.log`), and JSON bundle download |

---

## 7. Scripts & Companion Tools

| File | Purpose | Notes |
| --- | --- | --- |
| **`Install-PanelForge.bat`** | First-time Windows installer (`C:\PanelForge`) | Installs/verifies Node, Git, Python, `npm install`, SD WebUI Forge + pinned venv constraints (`numpy==1.26.4`, `protobuf==4.25.3`, `scikit-image==0.22.0`), and `RealVisXL_V4.0_Lightning.safetensors` |
| **`Start-PanelForge.bat`** | Daily Windows launcher | Verifies all `package.json` dependencies in `node_modules`, optionally starts SD WebUI Forge (`--api --medvram-sdxl --xformers`), launches Jinkymark Studio (`tsx server.ts`), and opens `http://127.0.0.1:3000` once HTTP 200 responds |
| **`tools/jinky_voice_chat.py`** | Optional offline CPU voice interface for Jinky | Connects `faster-whisper` (CPU `int8`) + `kokoro-onnx` (CPU) to Jinky's `llama-server.exe` with `USE_MIC` text/voice toggle so 100% of RTX 3070 Ti VRAM remains dedicated to the GGUF |
| **`tools/PresentMon/PresentMon-2.6.1-x64.exe`** | Portable ETW FPS fallback | Used only when `PresentMon (ETW)` is selected in PC Bridge |

---

## 8. Troubleshooting Playbook

| Symptom | Cause | Fix |
| --- | --- | --- |
| Sensors show `Unavailable` | LHM Remote Web Server is off or stopped | Open LibreHardwareMonitor -> **Options -> Remote Web Server -> Run** on port `8085`, then verify PC Bridge is connected |
| RTSS shows `Inactive (0x0000DEAD)` | RTSS isn't running or another tool locks the dead map | Launch **RivaTuner Statistics Server** or **MSI Afterburner**, set **Application detection level** to `Low` or `Medium`, and click **Refresh RTSS** |
| PresentMon reports ETW access denied | Windows user lacks Performance Log Users permissions | Add your user via `lusrmgr.msc -> Performance Log Users`, re-login, or run `Start-PanelForge.bat` as Administrator |
| Tavily Web Search shows `HTTP 401` | `.env` missing or key quoted/malformed | Copy `.env.example` to `.env`, set `TAVILY_API_KEY=tvly-...` without quotes/spaces, and restart Jinkymark Studio |
| Jinky context hits `>92% High pressure` | Large attached files + long multi-turn history exceed `n_ctx` (`4096`) | Switch history cap to **Last 4** or uncheck history, or use **Optional line range slice** when reading huge files |
| Unified diff `git apply --check` fails | Line numbers or whitespace shifted in model diff | Click **Ask Jinky to fix diff formatting** and ensure complete (non-sliced) files are attached |


---

## Licensing & usage rights (project-wide Help reference)

| Feature area | What licence information applies | Where to check |
|---|---|---|
| Image Studio / Jinkymark Render Studio | Check each checkpoint, VAE, LoRA, ControlNet, extension and reference asset. Engine and model licences are separate. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| GIF Story Maker / future Video Studio | Check each image/video model, adapter, interpolation model, font, soundtrack and source clip. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) and [Output and Content Rights](../reference/OUTPUT_AND_CONTENT_RIGHTS.md) |
| Music Studio | Check ACE-Step, MusicGen/AudioGen, Demucs weights, source audio, lyrics and samples separately. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Jinky voice / future UnifiedAudioDeck | Check TTS/STT software, model weights and voice packs independently. XTTS v2 is non-commercial only under CPML. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Jinky local LLM | Check the exact model card, revision, quantisation source and redistribution terms. | [Model and Engine Licence Register](../reference/MODEL_AND_ENGINE_LICENSES.md) |
| Sensor Panel / Font Studio | Check third-party telemetry tools, fonts and imported graphics. | [Third-party Notices](../reference/THIRD_PARTY_NOTICES.md) |
| All features | Generated output and imported media can have independent rights; local processing does not automatically grant commercial rights. | [Output and Content Rights](../reference/OUTPUT_AND_CONTENT_RIGHTS.md) |

**Warning rule:** Commercial status must be visible before a model is downloaded or activated. `Unverified` is not the same as commercially permitted. A user's acknowledgement cannot override the model's licence.


## Runtime model licence status (v1.6.116)

Image Studio's Model tab, GIF Story's ComfyUI model settings modal, and Music Studio show a shared licence warning for the active model artefacts. The lookup is exact-identifier-only and defaults all unknown model filenames to **Unverified — do not assume permission**. This is not an exact file-hash/revision audit, and it does not yet intercept downloads/imports or require a generation acknowledgement. See `MODEL_AND_ENGINE_LICENSES.md` for the remaining work.

## Extended runtime model and asset licence status (v1.6.117)

Jinkymark Render Studio, Jinky GGUF/vision, Jinky Voice Sidecar and Font Studio now reuse the shared conservative licence warning component. Unknown model files, fonts, voice packs and projectors remain **Unverified — do not assume permission**. Exact source/revision/hash audits, download/import interception and generation acknowledgement are still outstanding.

## Connected Creative Ecosystem (architecture baseline v1.6.118)

**Status:** Planned platform capability; architecture documented, runtime implementation not started.

PanelForge is planned to connect compatible creative outputs across its studios. A shared asset registry will let users reuse text/scripts, images, vector artwork, GIFs/animations, music, narration, audio, sound effects and other supported media in compatible workspaces. Assets will retain stable identities, exact versions, source provenance and technical metadata. Original files and native studio projects remain intact; imports, copies, conversions and replacements are explicit and traceable.

The full design, implementation work packages, phase dependencies and acceptance criteria are in [CONNECTED_CREATIVE_ECOSYSTEM.md](../CONNECTED_CREATIVE_ECOSYSTEM.md).

**Phase relationship:** The shared asset contract is a design prerequisite for Phase 21 UnifiedAudioDeck. The full Asset Library/Creative Project experience remains associated with proposed Phase 24, which is still undecided. Phase 19 Video Studio remains the final implementation stage on standby. **Implementation checkpoint (2026-12-17):** Phase 21 is approved and Stage 21.1 backend foundations are committed: local asset registry APIs, exact asset-version metadata and hash verification, Music Studio publishing for generated/imported audio, and initial AudioDeck project CRUD/storage APIs. There is not yet a user-facing AudioDeck workspace, timeline, voice generation, or general asset browser; do not describe those as available until later stages are implemented and validated.


## UI explanations and discoverability standard
PanelForge uses context-appropriate explanations throughout its interface: short workspace/tab and section descriptions, inline setting guidance, mouseover/focus tooltips for unfamiliar controls, and contextual Help or fuller guides for complex workflows. This applies to existing and future features. The standard and audit checklist are maintained in [docs/UI_EXPLANATION_STANDARDS.md](../UI_EXPLANATION_STANDARDS.md). Existing UI coverage is not yet fully audited; omissions are to be addressed incrementally and tracked rather than assumed complete.


## Unified AudioDeck — Script and Speaker Management (v1.6.124)
**Status:** Superseded historical checkpoint. The full source implementation now includes local Kokoro CPU generation, take/checkpoint recovery, a non-destructive multitrack timeline, import and Music Studio handoff, master/track/clip export, portable bundles and backup restore. Hosted Linux/Windows CI passes; actual local Windows/model/FFmpeg/hardware acceptance remains pending. See [docs/PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md](../PHASE_21_UNIFIED_AUDIO_DECK_IMPLEMENTATION_PLAN.md) and the Windows acceptance checklist.


### Unified AudioDeck — Script Studio and Speaker Library (v1.6.125)
The AudioDeck editor supports local projects, ordered scenes/chapters and script rows, speaker assignment, language, pause timing, pronunciation overrides, delivery metadata and Draft/Ready review state. Server-side validation checks IDs, references, field bounds and ordering. The current Phase 21 implementation also includes local Kokoro generation, separate takes, timeline editing, shared-asset import/handoff, export, portable bundles and backup recovery. Voice cloning is not implemented. Contextual UI explanations are provided in the workspace.


### Unified AudioDeck — Engine Inventory and Resource Preflight (v1.6.126)
AudioDeck includes a read-only local engine inventory. It checks the existing Kokoro ONNX sidecar without starting, stopping or changing Jinky, and reports actual readiness, detected voices and language information. Exact model and voice-pack rights remain Unverified; do not assume commercial-use or redistribution permission. Resource preflight reports host RAM from the operating system and leaves GPU readings unavailable until a real GPU probe is connected.

## Unified AudioDeck — full source implementation (v1.6.127)
AudioDeck now supports local narration, audiobook, multi-character dialogue, voiceover and hybrid projects; ordered scenes and script rows; pronunciation mappings; reusable speaker profiles; consent-confirmed local reference samples; local Kokoro CPU speech generation with unique takes and chunk recovery; a shared serial resource scheduler; non-destructive multitrack audio timeline editing; waveform/seek and synchronized mix preview; direct local audio import; shared registry and Music Studio handoff; master/track/clip exports; portable ZIP bundle export/import; and validated project backup restore.

Important boundaries: Kokoro CPU is the only implemented synthesis adapter. Voice cloning is not implemented; speaker reference attachments are stored locally only. MP3/FLAC are offered only when FFmpeg reports the encoders. Exact model/voice rights are Unverified unless asset metadata explicitly records otherwise. No model downloads or new dependencies were added. Final build/API/Windows/FFmpeg/ZIP/model validation remains pending.


### Unified AudioDeck — voice-direction support boundary (v1.6.129)
Speaker accent/voice notes and per-row delivery notes are retained as editable production metadata. The current Kokoro CPU adapter does not apply free-text accent, emotion or acting-direction conditioning. Actual synthesis controls are the installed voice ID, supported language, speech speed and pre-synthesis pronunciation substitutions. The workspace and feature catalogue explain this limitation.

## Jinky — automatic website design reference inspection (initial implementation)
Jinky recognises build/create/recreate/copy/use requests that mention a website or landing/web page and include an HTTP(S) URL. It automatically runs the bounded `/site` inspector using the existing local Playwright browser, then supplies observed page structure, computed layout/style values, typography, palette, navigation and image summaries to the existing local model as untrusted reference context. Users can also invoke `/site <url>` directly.

The inspector is research only: it does not copy source code, text, images, logos or distinctive branding, bypass access controls, or confer reuse permission. The project asset tray supports importing supported image, animation, audio, video and font files from an explicitly selected local folder; unsupported files are skipped and no other folders are scanned. Model-driven website generation, media resolution and broader automatic tool orchestration remain outstanding.

### Jinky website asset planning

Assign compatible linked project assets to hero, supporting image, animation, background video and audio roles. Save explicitly to the active history session. This does not yet generate a site or change asset rights.


### Website draft preview

The project workspace now includes Website draft and responsive preview. Edit a title, introduction and sections, choose a preview width, and save the draft to session history. The isolated preview currently shows text and layout only: linked media and local-model generation are not yet connected.

### Jinky website proposals and export

Request structured copy from local Jinky, review before applying, save drafts to session history, preview pinned media and export a static website ZIP. Export requires linked exact-version assets. Licensing remains the user's responsibility.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.

### v1.6.157 — Register and complete the project tool API

Connected the workspace browser to a registered local-only project tool endpoint. The allowlist now exposes bounded list/read operations and a create-only text-file operation; existing files cannot be overwritten, paths remain project-contained, and no shell or arbitrary code execution is available. Added runner and HTTP integration tests to the cross-platform CI workflow. Model-driven tool selection, cancellation and live progress remain separate outstanding work.


### v1.6.157 — Project workspace tool integration

The project workspace browser now uses a registered local-only API for bounded list/read and create-only text-file operations. The server validates each tool against an explicit allowlist; create never overwrites an existing file and remains confined to the active project's managed workspace. Tool results and elapsed times are recorded in project history. Model-driven orchestration, cancellation and live progress remain future Phase 23 work.


## Jinky — automatic project guidance and read planning

For project-scoped coding, build and planning turns, Jinky now performs bounded, read-only workspace discovery before its answer. It prioritises the project's AI_START_HERE.md and AGENTS.md rules, current handover, roadmap, changelog, issue register and feature catalogue when present, then adds relevant dependency, transfer, phase, shared-asset or UI guidance. A strict JSON fallback planner may select up to three additional files from the actual workspace listing. Reads are bounded and recorded as real project activity; no model-directed write, shell or arbitrary code execution is available.


## v1.6.165 — Jinky GitHub repository activity research

The existing read-only `/github` research capability now includes a bounded activity snapshot alongside repository metadata, structure and selected source files: up to five recent commits, five open pull requests and five open issues (pull requests are excluded from the issue list). Commit subjects, authors, dates, draft state, issue labels and trusted GitHub links are included where supplied by the API. Results remain read-only, are cached with the existing short TTL, and respect request cancellation. This does not clone repositories, execute code, install dependencies or mutate GitHub.


## Jinky project-wide capability operator — staged implementation

Jinky is being extended to understand a natural-language outcome, discover the relevant registered PanelForge capabilities, plan a multi-step task, select existing studio services, schedule work against measured hardware capacity, validate outputs and deliver the result. Feature modules can register their operations, inputs/outputs, dependencies, resource demand, permission and health metadata. The initial registry describes existing workspaces; automatic model-driven execution and live health checks are still in progress.

The operator scope includes authorised managed-file operations, explicitly approved local/external transfers, and a separate Git delivery capability. These are not part of the read-only /github research tool. Git writes require repository preflight and safe recovery; protected main branches use the existing branch/PR/CI/merge workflow.

The initial hardware profile reports measured host CPU, RAM and validated browser display dimensions. GPU/VRAM remains unavailable until a live authoritative source is connected; no GPU values are inferred. Computer Use Agent (CUA) is deferred to the final stage of this extension and is not the normal way to invoke PanelForge features. The internal task-plan validator now checks bounded schema-v1 graphs against registered capabilities, preserves exact-version asset references, derives dependency order and surfaces approval/resource warnings; it remains a preview only and does not execute studios.


The task-plan execution contract now revalidates plans at dispatch, requires exact approvals for non-read nodes, checks registered direct executors and live capability health before dispatch, and runs sequentially with dependency outputs, progress and cancellation. It currently provides the guarded framework only: no Image Studio generation executor or user-facing execution trigger is registered. The existing Image Studio generation route remains authoritative.


### Jinky task approval gateway

Jinky's local task API now supports preparing a validated plan into a short-lived, one-use approval ticket and submitting an explicit approve/decline decision. The server retains the sanitized preview and derives approved node IDs itself; client-supplied approval lists are not trusted. Disconnect cancellation and real execution activity logging are wired to the sequential executor. No direct studio executor or user-facing task approval panel is registered yet, so this API foundation does not itself execute Image Studio generation or any other studio operation.


### Approval-gated Image Studio generation

Jinky can now prepare a single-image Image Studio task from a creative brief, show the exact prompt and fixed generation settings, and require an explicit approval before dispatch. The adapter reuses the existing local Image Studio generation/cancel routes, limits the first operation to one PNG, disables automatic VRAM purge and returns a preview with a save link. The generated output is not yet automatically registered in the shared Creative Asset Registry. Other planned studio operations remain unavailable until their direct adapters are implemented.


### Generated Creative Asset registration

Approval-gated Image Studio tasks now register their PNG output as an immutable versioned asset in the shared Creative Asset Registry. The result exposes its exact asset ID/version, provenance, dimensions, SHA-256 and unverified licence status; Jinky displays these details beside the preview. The asset can be listed/resolved by downstream studios through the registry APIs. It is not automatically pinned to a project—project linking remains explicit.


### Explicit project pinning for generated assets

After Jinky generates and registers a PNG as a shared asset, the result panel offers a separate action to link that exact asset version to the active project. Generation approval does not automatically modify project metadata. Without an active project, the asset remains available in the shared registry until the user explicitly links it.


### Jinky task resource preflight

Approved task plans are checked against a fresh host hardware profile before any executor starts. Declared RAM demand is compared with measured free RAM after a safety reserve; known free VRAM is checked only when an authoritative provider supplies it. Unknown/stale GPU and VRAM are shown as unknown, not guessed. Plans requiring parallel execution are rejected. This is a sequential preflight guard, not a resource reservation or concurrency scheduler.


### Live Jinky Agent Flow (initial task timeline)

During an explicitly approved creative task, Jinky now streams actual server execution events into a live timeline: preflight, node start/progress, completion, failure and cancellation. The panel shows the real node/capability identity and completed-node count, and the user can stop the task; disconnect cancellation propagates to the active studio adapter. This is an initial one-node Image Studio surface, not yet the complete multi-agent graph editor or durable job monitor.


### Live Image Studio GPU/VRAM preflight

Before an approved Image Studio task starts, Jinky reads the actual ComfyUI device and free-VRAM values through the existing read-only system-statistics adapter. Known insufficient free VRAM blocks dispatch. If ComfyUI cannot report a device or free-memory value, GPU capacity remains unknown and is surfaced as a warning; no target-PC assumption is substituted. The current probe reports the first ComfyUI device only and is not yet shared by the other GPU studios.


### Persistent Jinky task history

Every approved task is assigned a UUID job record before dispatch. Local list/detail APIs and the Jinky workspace show recent status, timestamps, completed-node counts and bounded progress events. Records are capped at 100 jobs and 300 events/job, with active jobs protected from pruning. Task input prompts, base64 previews and generated bytes are not persisted; assets remain in the Creative Asset Registry. Process-restart resumption is not yet implemented.


### Interrupted task recovery marker

Persistent jobs carry their originating server process ID. If PanelForge restarts while a job remains marked running, the next local history read changes it to failed with a `server-restarted` event that explicitly says the engine's final state is unknown. The UI does not claim cancellation or success and advises inspecting the studio before retrying. No automatic restart/resume is performed.


### Jinky Agent Flow dependency graph (initial canvas)

The approved task preview renders a read-only DAG with nodes, dependency edges and deterministic execution layers. Users can pan the background and zoom/reset. During execution, node states update from actual server progress events. The layout supports multi-node fan-in/fan-out graphs, but the current planner UI still creates a single Image Studio node; editing/reconnecting nodes and multi-agent role planning remain future work.


### Exclusive GPU task coordination

Task nodes belonging to capabilities that declare exclusive GPU use acquire a process-wide FIFO lease before dispatch. Concurrent approved task plans wait in order, can cancel while waiting, and time out after ten minutes. Non-GPU tasks remain independent. This coordinates tasks within one PanelForge server process only; it does not lock external GPU applications or multiple server processes.


### User-authored multi-step Agent Flow

Jinky supports up to four separately authored Image Studio generation steps in one sequential dependency graph. Users can add/remove prompt steps and review the complete graph before a single explicit approval. The existing task executor runs each node sequentially and registers each PNG as a versioned shared asset. Result previews and asset references are aggregated; job history stores the plan summary. This is not yet an arbitrary graph editor or multi-studio planner.


### Approved version-backed workspace editing

The Jinky Workspace Browser can edit an existing managed text file through a separate one-use approval. The request carries the SHA-256 from the current preview; if the file changes before execution, the update is rejected. Before an atomic replacement, the previous contents and verified hash are saved as a project history version. Project backup/restore preserves these versions. Sensitive credential/key files are excluded. This does not provide delete, move, rename, shell or arbitrary path access.


### Approved workspace copy

The Workspace Browser can copy a managed text file to a new path within the same project after a separate one-use approval. The source SHA-256 is checked at preparation and execution; the source remains unchanged. Destination folders must already exist and destination creation never overwrites an existing file. Copies are bounded to allowlisted text files under 128 KB.


### Approved managed workspace move and rename

The Workspace Browser can move a selected regular allowlisted text file to another existing folder or rename it within its current folder. Both operations require explicit one-use approval and the SHA-256 from the selected source preview. Destination creation is exclusive and never overwrites. Source identity and content are rechecked before removing the original. Files are limited to 128 KB and remain inside the same managed project workspace. No delete or directory operations are included.


### Approved reversible workspace quarantine and restore

The Workspace Browser can move a selected regular allowlisted UTF-8 text file under 128 KB into recoverable quarantine after explicit one-use approval. The retained record contains the original path, project identity, timestamp, mode, size, contents and SHA-256. Users can list records and separately approve restoring one to its original path. Restore never overwrites and removes the record only after integrity verification. Quarantine records are included in portable project backups and rebound to the restored project's new ID. There is no permanent or recursive delete capability.

 
### Approved managed workspace folder creation

The Workspace Browser can create one new folder within the active project's managed workspace after a separate local, project-bound approval. The parent must already exist; nested parent creation is not recursive and an existing destination is never reused. Hidden, sensitive, reserved and Windows device-name paths are rejected. The workspace listing shows folders, including empty ones, within the existing 500-entry/five-level bound. Portable project backups preserve empty workspace folders and restore them after validating the folder manifest. Folder deletion, folder moves/renames, file upload/download and external transfer are not included.

 
### Approved bounded workspace text import and export

The Workspace Browser can import a user-selected UTF-8 text file up to 128 KB to a validated relative project path after a separate local, project-bound, one-use approval. Import is create-only, never overwrites and requires an existing parent folder. Export is a user-initiated local read of one regular allowlisted UTF-8 text file under 128 KB. The server requires the preview SHA-256 to still match, computes SHA-256 from the exact stored bytes and the browser verifies it before downloading. Windows-reserved device names and non-portable trailing-dot/space paths are rejected. Binary/media files, arbitrary local paths and external transfer are not supported.

### Jinky local Git repository preflight (G1)

Jinky can link an explicitly selected local Git repository within configured allowed roots and inspect it without modifying the repository. The panel reports branch/HEAD, credential-redacted remote/upstream, local ahead/behind counts, staged/unstaged/untracked/conflict summaries, shallow state and merge/rebase/cherry-pick state. Repository paths remain local and are not copied into portable project history. Git execution uses a fixed executable and argument arrays without a shell. G1 is hosted-CI validated on Ubuntu and Windows; interactive desktop acceptance is deferred until the complete PanelForge roadmap build. G1 does not fetch, stage, commit, push, create PRs, merge, reset or clean.

### Jinky local Git diff preview (G2A)

The Local Git Repository panel can discover and preview bounded local changes without writing to the repository. Eligible tracked and untracked UTF-8 text files must be explicitly selected. Hidden/secret/credential files and likely secret-bearing content, binary files, symlinks, unsupported extensions, non-portable paths and oversized content are excluded. Preview limits are 20 files, 64 KB per diff, 256 KB total and 128 KB per untracked source. A two-minute preview is bound to repository identity, HEAD, index/worktree fingerprints and selected untracked content hashes. Repositories with configured external content filters are rejected before inspection. G2A does not stage or commit files and makes no remote request. Staging approval and commit preparation are a separate G2B increment.

### Jinky local Git diff preview (G2A)

The Local Git Repository panel can discover and preview bounded local changes without writing to the repository. Eligible tracked text changes are shown; untracked UTF-8 text files must be explicitly selected. Hidden/secret/credential files, binary files, symlinks, unsupported extensions, non-portable paths and oversized content are excluded. Preview limits are 20 files, 64 KB per diff, 256 KB total and 128 KB per untracked source. A two-minute preview is bound to repository identity, HEAD, index/worktree fingerprints and selected untracked content hashes. G2A does not stage or commit files and makes no remote request. Staging approval and commit preparation are a separate G2B increment.

### Jinky Git staging approval and commit preparation (G2B)

Jinky supports a two-step one-use approval for staging only the exact paths included in a valid diff preview. The ticket is bound to project, repository and local binding identity, HEAD, index/worktree fingerprints, selected path snapshots and the reviewed one-line commit subject; it expires no later than the preview. The UI presents a separate Approve and stage confirmation. Only literal selected pathspecs are passed to `git add --`. The resulting 10-minute commit-preparation draft lists the staged paths and message, but no commit is created. No remote operation is performed.


### Jinky Git staging approval and commit preparation (G2B) — validation status

G2B is merged to main in PR #38 and hosted-CI validated on Ubuntu and Windows (run 50266531556). The user explicitly approves each staging ticket; only the exact selected literal paths are staged. The reviewed commit subject is retained in a short-lived preparation draft, and no commit is created. Desktop/runtime acceptance remains deferred until the full roadmap build. G3 remote delivery and G4 recovery are separate capabilities and are not included in G2B.

## v1.6.200 — G3A merge and hosted validation

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.200.md) — G3A anonymous public GitHub remote inspection, hardened transport, UI, tests and CI.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.200.md) — G3A merge evidence, validation, G3B credential gate and roadmap/handover status.

### Jinky authenticated GitHub policy preflight (G3B-1)

Jinky can authenticate the explicitly linked GitHub repository using a fine-grained personal access token entered in the local-only Local Git Repository panel. Only a `github_pat_` token is accepted. PanelForge holds it in server memory for up to 10 minutes, binds it to the selected project/repository, automatically expires it, supports explicit revocation and clears it when the repository is unlinked. It is never written to project history, settings, logs, Git config or the remote URL and is never returned to the UI.

The authenticated check verifies the exact repository identity, default branch and account push permission, then reads the branch SHA, branch protection and active rulesets. It uses authenticated GitHub API reads rather than anonymous `git ls-remote`, so it supports both public and private GitHub repositories. Unknown, denied or 404 policy responses fail closed. The token setup guidance lists Metadata read, Contents read/write, Pull requests read/write and Administration read. The non-mutating preflight cannot prove Pull requests write permission; later PR creation must handle denial safely. G3B-1 does not create commits/branches, push, open PRs, merge or delete branches; all remote write capabilities remain disabled.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

### Jinky authenticated GitHub policy preflight (G3B-1) — merged and validated

G3B-1 is merged to main in PR #42 as `c5ea42a9b34202394237fb953a3b7445ecb8a022`. Exact tested head `bdf533c302a8d6c0bc40a4d1c205c3387275bc67` passed Ubuntu/Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019), including TypeScript, configured tests and production build. The authenticated credential/policy preflight is complete; no remote write capability was enabled. G3B-2 is the next separate increment.

### Jinky approval-gated GitHub delivery branch and PR (G3B-2) — implementation in progress

Source and UI changes are being prepared on `phase-23/jinky-git-delivery-branch-pr`. The feature adds a two-minute one-use delivery approval tied to the authenticated session and exact staged index. It requires local default-branch HEAD to match the authenticated remote SHA, creates a dedicated delivery branch from the exact approved staged blobs and opens a PR. It does not update the default branch or local HEAD. Contents/PR write permissions remain unverified until the approved API operations; denied PR creation leaves the branch for inspection, with no blind retry or cleanup. Hosted Ubuntu/Windows CI and PR review are pending, so this is not yet a merged/available capability.

### Jinky approval-gated GitHub delivery branch and PR (G3B-2) — merged and CI validated

G3B-2 merged in PR #44 as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`. Exact tested PR head `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e` passed Ubuntu/Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394). The feature requires local default-branch HEAD to match the authenticated remote SHA, verifies the exact staged content hashes captured during the original staging approval, creates a dedicated delivery branch and opens a PR under one-use approval. It does not create a local commit, update the default branch, merge a PR or delete a branch. Post-merge main CI [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build. Remaining G3 work is safe fast-forward delivery, check/review-aware merge and separate branch cleanup; G4 recovery remains separate.

````


## docs/WORK_SESSION_HANDOVER.md

````text
# PanelForge Work Session Handover & Decision Continuity

**Record:** v1.6.122  
**Date:** 2026-12-17 UTC  
**Status:** Mandatory workflow rule; effective immediately.

## Purpose
Ensure every material suggestion, decision and action is preserved in the repository so work can resume exactly after a new conversation, interruption or context loss. Project-critical knowledge must never exist only in chat.

## 1. What must be recorded
Record recommendations, proposed features, architecture, scope, phase order, implementation plans, approvals, rejections, modifications, deferrals, constraints, blockers, validation outcomes and next actions. Casual conversation and minor wording choices do not need entries; if forgetting an item could change what is built, why, when, how it is tested or what happens next, record it.

## 1A. Applies to every AI the user chooses
This continuity requirement is tool- and vendor-independent. It applies to ChatGPT, Codex, any other coding agent, local or cloud AI models, IDE agents, and AI services used for research, architecture, design, coding, documentation, testing or review.

Every participating AI must:
- Read `AGENTS.md`, this handover, the current roadmap and relevant feature specifications before project work.
- Treat the repository as the shared source of truth and verify the current branch/head and recent history before writing.
- Record material recommendations, decisions, approvals, rejections, deferrals, actions, outcomes and next steps in the repository during the same work session.
- Preserve exact status distinctions (proposed/recommended/approved/deferred/rejected/implemented/validated) and never infer approval from a suggestion.
- Coordinate with other agents through Git history and this handover; check for concurrent work and never overwrite another agent's changes silently.
- State capability/access limitations and provide the exact documentation handoff if unable to update the repository. No agent may claim compliance, edits, tests or commits without evidence.
- Update the handover before stopping, even when the work was only analysis or a recommendation that materially changes the next action.

The user's choice of AI tool does not waive or weaken these rules.

## 2. Required lifecycle
1. Inspect the current rules, roadmap, relevant specification, changelog and issue history before proposing repository changes.
2. Recommend a direction and rationale; label it recommended/proposed until approved where approval is required.
3. Record the suggestion in the appropriate specification, roadmap or decision record.
4. Record the user's approval, rejection, modification or deferral without changing its meaning.
5. Plan work packages, dependencies, affected features/files, acceptance criteria, risks and constraints.
6. Update relevant records in the same work batch as implementation/documentation changes and preserve exact snapshots under existing archive rules.
7. Record precisely what was verified. Distinguish source inspection, successful GitHub writes, static checks, builds, automated tests and user-confirmed Windows runtime behaviour.
8. Before stopping, update the handover with current status, last completed action, open work, blockers and one recommended next action.

## 3. Minimum handover fields
- Repository: Whippet-UK/PanelForge; target branch main unless an approved branch says otherwise.
- Last verified branch head/commit and any commit created by the session.
- Current project/phase and exact status.
- Decisions and their status: proposed, recommended, approved, deferred, rejected, implemented or validated.
- Exact paths inspected, created, modified and committed.
- Completed work and deliberately unstarted/deferred work.
- Dependencies, models, downloads, transfers and hardware impact; explicitly state none when none.
- Validation performed, results and outstanding checks.
- Known issues, blockers, unresolved questions and risks.
- Exact next action, including the first document/code area to inspect or change.

## 4. Source-of-truth hierarchy
1. Current repository contents and verified Git history establish what is actually present/committed.
2. AGENTS.md establishes mandatory working rules.
3. BUILD_ROADMAP.md establishes phase sequencing and status.
4. Feature/architecture specifications establish requirements and acceptance criteria.
5. PROJECT_CHANGELOG.md, PHASE_DELIVERY_LOG.md, issue history and versioned archives establish what changed and what was verified.
6. Chat is supporting context, not authority over a contradictory repository record.

If records conflict, reconcile them before implementation. Never silently rewrite historical outcomes.

## 5. Documentation update matrix
| Event | Required records |
|---|---|
| Material suggestion/architecture decision | Relevant specification/decision record; roadmap if phase, scope or order changes; handover |
| User approval/rejection/deferral | Decision record and roadmap/status where applicable |
| Feature implementation/fix | Feature docs, Help/descriptions/catalogue, changelog, phase log, issue history where applicable, exact-snapshot archive |
| Dependency/model/download change | DEPENDENCIES_AND_DOWNLOADS.md plus changelog and delivery records |
| Cross-project transfer | CROSS_PROJECT_TRANSFER_LEDGER.md plus relevant change records |
| Validation/failed attempt | Issue/phase record and handover with evidence and remaining checks |
| Session stop/context handoff | Handover updated with last completed action and exact next action |

This supplements all more specific rules in AGENTS.md.

## 6. Current handover — 2026-12-17
### Constraints
- Target repository is Whippet-UK/PanelForge on main. Gina-AI-Assistant is read-only reference material and must not be edited.
- User prefers direct repository work and should not be asked to run PowerShell except to fix errors.
- Hardware baseline: RTX 3070 Ti 8 GB and Ryzen 5 5600X. Do not assume extra capacity or run concurrent heavy GPU engines without measured resource planning.

### Architecture and phase status
- Connected Creative Ecosystem architecture baseline is in docs/CONNECTED_CREATIVE_ECOSYSTEM.md (v1.6.118).
- Cross-studio reuse is a platform-wide requirement: versioned shared asset references, preserved originals, provenance, explicit conversion, studio capability contracts, dependency warnings and Creative Project orchestration.
- Phase 21 UnifiedAudioDeck remains design/review; implementation approval is still required before code, dependency or model work.
- Phase 24 full Asset Library/global shell remains undecided. The shared asset contract is a design dependency for Phase 21; do not silently implement all of Phase 24 early.
- Phase 19 Video Studio remains the final implementation stage and on standby pending all other work and a dedicated hardware discussion.
- Licensing work is deferred to its dedicated later stage.
- Preserve the existing Jinky conversational voice path; AudioDeck is a separate production workspace.

### Last completed action
- v1.6.118 documented the Connected Creative Ecosystem architecture; it did not implement the shared asset system or AudioDeck.
- v1.6.119 adds this mandatory suggestion-to-handover continuity rule and recovery document.

### Current action status — v1.6.122
- **User decision:** The user explicitly approved the Phase 21 implementation plan on 2026-12-17. Stage 21.1 only is authorised at this checkpoint.
- **Implemented in source:** Shared asset and AudioDeck project/job/take/resource-gate TypeScript contracts; local-only shared asset registry with safe managed-root registration, metadata/content endpoints and SHA-256 verification; Music Studio publishing for generated/imported outputs; local AudioDeck project create/list/read/update APIs with schema-v1 project documents, persisted generation-job collection and backup-on-update; server registration; ignored storage roots and documented environment overrides.
- **Repository paths:** `src/types/creativeAssets.ts`, `src/types/unifiedAudioDeck.ts`, `creative-asset-services.ts`, `unified-audio-deck-services.ts`, `server.ts`, `music-studio-services.ts`, `.env.example`, `.gitignore` plus roadmap/specification/catalogue/README/issue/delivery/changelog/archive records.
- **Storage:** Default registry `storage/creative-assets/registry.v1.json`; default projects `storage/unified-audio-deck/projects/`. Optional environment overrides: `PANELFORGE_CREATIVE_ASSETS_DIR`, `UNIFIED_AUDIO_DECK_PROJECTS_DIR`. Local data folders are Git-ignored.
- **Integrity/compatibility:** Registry stores exact file hashes, metadata, provenance and a private storage path; public records omit the path. Registration checks real paths against the owning studio root. Existing bytes are not moved/rewritten. Changed bytes at a registered path are rejected. Music Studio registration errors are logged as warnings and do not falsify generation success. AudioDeck project updates keep backups and reject unsupported schema versions without saving.
- **Not implemented:** AudioDeck UI, script/speaker editors, engine adapters, voice generation, timeline, conversion/export, full Asset Library UI. No dependencies, models, binaries, downloads or cross-project transfers. Jinky voice chat and Gina_AI remain untouched.
- **Validation:** GitHub file writes/read-back verified. Build, lint, automated API tests and Windows runtime/integration validation have not been run. Stage 21.1 remains in progress, not validated or complete.

### Next recommended action
1. Continue source-level review and correct any issues found as implementation proceeds.
2. **Testing preference:** The user has asked to run tests once implementation is complete. Defer the comprehensive lint/build/API/Windows validation pass until the planned feature implementation is finished; do not ask the user to run PowerShell unless a command is needed to fix an error.
3. Keep the acceptance-test checklist for registry path/symlink rejection, idempotent registration, hash mismatch, project CRUD, backup/recovery, unsupported schemas, Music Studio publishing and Jinky/Music Studio regression.
4. Complete the remaining Stage 21.1 implementation requirements before moving into later stages; no engine/model acquisition is part of this stage.
5. At the agreed final test window, run lint/build, automated API tests and Windows host integration checks using the user's preferred workflow.
6. Keep Phase 24 full Asset Library undecided, Phase 19 Video Studio on final-stage standby, and licensing work deferred.

## 7. Resume checklist
- [ ] Read AGENTS.md and this document.
- [ ] Verify current main head and compare it with the last recorded commit.
- [ ] Read the latest changelog and phase delivery entry.
- [ ] Read the active phase specification and roadmap status.
- [ ] Check issue history and dependency/transfer ledgers for blockers.
- [ ] Do not assume undocumented local/runtime work has happened.
- [ ] Continue from the exact next action above and update the handover as work proceeds.


## 8. Project-wide UI explanation requirement — approved 2026-12-17
- **User decision:** Approved adding clear explanations across PanelForge because many existing tabs and controls do not explain what they do.
- **Canonical standard:** `docs/UI_EXPLANATION_STANDARDS.md`.
- Use concise tab/section descriptions, inline helper text, mouseover/focus hints, contextual Help or fuller guides according to complexity; do not force everything into the Help drawer.
- The supplied Local GGUF Model Selector tooltip is the reference example: explain its discovery behaviour and why Jinky is stopped before a model switch.
- This applies to existing and future UI. Audit and improve incrementally; no claim is made that the current UI has already been fully audited or fixed.
- Essential warnings/instructions must not exist only on hover. Keep descriptions accurate, plain-language, keyboard-accessible where supported, and aligned with Help/catalogue/docs.
- **Next action:** Continue Phase 21 implementation as already approved, applying this standard to every new AudioDeck UI element and to existing UI touched during work. Schedule a systematic review of the remaining existing tabs/workspaces as a tracked UI discoverability work package. Do not start a broad UI rewrite or change unrelated feature behaviour as part of this documentation-only checkpoint.


## 9. Phase 21.2 checkpoint — v1.6.124
- **Latest verified main head before documentation closeout:** `ddca81944aba2eaf0636195b2fbe3ff867346589`; confirm again after the final documentation/archive commit.
- **Delivered source:** AudioDeck navigation/workspace; project create/open; scene/chapter creation; script-row create/edit/remove with speaker, language, pause and delivery-note fields; speaker profile create/edit/remove; assignment cleanup confirmation; manual project save using existing atomic backup API.
- **New component:** `src/components/unifiedAudioDeck/UnifiedAudioDeckWorkspace.tsx`.
- **Modified source:** `src/types/unifiedAudioDeck.ts`, `unified-audio-deck-services.ts`, `src/App.tsx`, `src/data/featureCatalog.ts`.
- **Compatibility:** Schema-v1 project reads default missing scriptRows to an empty array. Existing documents are not rewritten on read. Save persists scriptRows.
- **UI explanation requirement:** Workspace purpose, production type, project selector, scenes/chapters, script rows and speaker library include contextual explanations. UI states clearly that generation/cloning/timeline/export are not available yet.
- **Not included:** No voice engines/models/dependencies/downloads, no generation, no timeline, no export, no licence work, no Video Studio, no Gina_AI changes.
- **Validation:** GitHub write/read-back only. Build/lint/API/Windows runtime tests remain deferred to final test window per user preference. Do not claim the workspace is runtime-validated.
- **Next action:** Continue Stage 21.2 with script-row reorder and scene/speaker integrity safeguards plus fuller Help descriptions; then proceed to Stage 21.3 engine adapter/resource design only after Stage 21.2 source completion. Do not acquire engines/models until their later explicit selection/licence gate.


## 10. Phase 21.2 script/speaker integrity checkpoint — v1.6.125
- **Verified starting main head:** `22e63bfed0273d7af01e1a1e43df90b4b6889b9e`. Inspected `AGENTS.md`, `docs/project/PROJECT_CHANGELOG.md`, this handover, `docs/project/BUILD_ROADMAP.md`, Phase 21 plan, UI explanation standards, AudioDeck UI/types/API and feature catalogue before changes.
- **User instruction:** Finish the remaining Stage 21.2 Script and Speaker Management work.
- **Source changes:** Script-row reorder; pronunciation override editing (`word = spoken form`); Draft/Ready review state; scene rename/reorder/delete with confirmation for associated row removal; speaker assignment count and confirmed removal; backend validation of unique IDs, scene/speaker references, bounded fields, pause/status/override shape and continuous ordering.
- **UI explanation coverage:** Expanded descriptions for save behaviour, scene/chapter ordering, pronunciation overrides, draft/ready meaning and speaker assignments. Feature catalogue, README and Phase 21 docs updated.
- **Safety:** Deletions modify the current editor state and are persisted only on explicit Save. Server rejects malformed references and invalid ordering before writing.
- **Validation:** GitHub source writes/read-back only. No build, lint, automated API tests or Windows runtime checks; remain deferred until implementation is complete per user preference.
- **Dependencies/models/downloads/transfers:** None added. Jinky and Music Studio remain separate. Video Studio, licensing and Phase 24 full Asset Library remain deferred/undecided.
- **Next:** Verify final commit and exact source archive snapshots. Stage 21.2 source scope can then be marked implemented but not runtime-validated. Proceed to Stage 21.3 engine adapter/resource-management design only after confirming Phase 21 plan sequencing; do not download/install engines or models before the later engine/licensing gate.


### v1.6.125 final close-out details
- **Verified main head after source, documentation and first archive writes:** `55bfb77327955be0a1a5ea1630b76fd24bc9d5aa` (archive commit); branch was `main`.
- **Source commits:** AudioDeck workspace `b56702dd7916f008b1ebe97d91271e92b0bb9c2a`; backend validation and feature/docs batch began at `0a022f08e0a696b7480f8219a58095d3b4d6c1fa`.
- **Archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.125.md` was created and read back. It contains the full snapshots of the workspace, service, catalogue, plan, roadmap, README, issue/delivery records, handover and changelog as they stood at archive creation.
- **Source read-back:** Workspace includes scene and row reordering, pronunciation overrides and scene deletion; service includes `validateScriptStructure` and calls it before asset-reference validation and persistence.
- **Stage 21.2 status:** Current planned Script and Speaker Management source scope is implemented. It is not runtime-validated. Final lint/build/API/Windows test pass remains deferred until all planned implementation is complete, as requested.
- **Next recommended action:** Begin Stage 21.3 design work: define voice-engine adapter interface, engine capability/consent/licence metadata hooks, resource arbitration and truthful live action events. Do not download/install models or engines in this design step. Keep licensing implementation deferred, Video Studio on standby and Phase 24 full Asset Library undecided.


## 11. Autonomous Phase 21 continuation — v1.6.126
- **User instruction (2026-12-17):** Continue without stopping until Unified AudioDeck is fully implemented and ready to proceed to Phase 22; add sensible recommendations/implementation details without requesting per-item confirmation.
- **Interpretation:** This authorises autonomous decisions within the already-approved Phase 21 scope. Preserve mandatory boundaries: no Video Studio implementation, no Phase 24 full Asset Library, licensing implementation remains deferred, Jinky conversational voice path must remain unaffected, and no unsupported commercial-use claims.
- **Verified starting main head:** `12a26085b16042ca6d7dc7dacd236b58a89a74ca`.
- **Inspected:** `AGENTS.md`, changelog, this handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standards, AudioDeck types/services/workspace, asset types/services, server registration, Jinky sidecar source/client, package manifest and dependency/licence inventory.
- **Important finding:** Existing Kokoro model/voice files are recorded as user-provided on the Windows host, but exact artefact rights remain Unverified. Existing Jinky sidecar offers loopback `/health` and `/tts` routes; it is CPU-pinned. Adapter discovery is read-only and does not start/stop or modify Jinky.
- **v1.6.126 source:** Added `VoiceEngineDescriptor` and licence-status types; added `audiodeck-engine-services.ts` for loopback-only Kokoro inventory and resource preflight; registered it in `server.ts`. The inventory reports actual sidecar readiness, voice IDs and inferred languages, with Unverified licence warning. Resource endpoint reports actual host RAM and leaves GPU metrics null. Added Engines & Resources UI tab and fixed the feature-catalogue quoting defect.
- **Files also documented:** Phase 21 plan, roadmap, README, feature catalogue and in-app catalogue, issue history, delivery log, changelog, handover and exact snapshot archive.
- **Dependencies/models/downloads/transfers:** None. No modifications to Jinky sidecar source, Music Studio, Gina_AI or local model files.
- **Validation:** GitHub source writes/read-back only; no build, lint, API or Windows runtime tests. Continue deferring comprehensive tests until all AudioDeck stages are implemented.
- **Next:** Continue Stage 21.3 with safe serialized CPU generation through the existing sidecar contract, persistent queue/take lifecycle, chunk recovery and output registration. Then Stage 21.5 timeline, Stage 21.6 export/recovery and Stage 21.7 cross-studio workflows. Revisit the full acceptance matrix before Phase 22 readiness.

## 12. AudioDeck autonomous implementation — v1.6.127
- User instruction: Continue without stopping until Unified AudioDeck is fully implemented and ready for Phase 22; make and document sensible decisions without asking for per-feature confirmation.
- Verified starting main head: 12a26085b16042ca6d7dc7dacd236b58a89a74ca. Read AGENTS.md, changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, dependency inventory and relevant source before this work.
- Implemented source stages: 21.3 typed local Kokoro CPU adapter and persistent resource modes; shared serial scheduler for generation/export; 21.4 unique take jobs with input snapshots, chunk checkpoints, restart recovery, retry and shared asset publishing; 21.5 non-destructive multitrack timeline, direct audio import, waveform/seek, synchronized mix preview and editing controls; 21.6 master/track/clip exports, detected encoder gating, portable ZIP export/import and validated backup restore; 21.7 Music Studio to AudioDeck handoff and documentation/help.
- Safety/rights: Existing Jinky Kokoro sidecar is used read-only through loopback HTTP. No Jinky source or lifecycle management changed. Model/voice rights remain Unverified. Takes and derived exports carry licensing status; non-commercial-only source restrictions propagate. Speaker reference attachments require a local rights/consent confirmation and do not clone or upload audio.
- Resource handling: AudioDeck generation and FFmpeg export share one serial CPU task queue. Host RAM and scheduler status are actual; GPU metrics remain null. Conservative is default; modes persist locally, but current CPU engine remains serial in all modes.
- Known limits: Only Kokoro CPU adapter; no Bark/XTTS, voice cloning, automatic sidecar start/stop, subtitle/caption production, Video Studio or Phase 24 full Asset Library. Portable bundles are uncompressed and limited to 512 MB; browser timeline preview is limited to 40 MB of unique source audio.
- Dependencies/models/downloads/transfers: None. No changes to Gina_AI or model files.
- Validation: GitHub source write/read-back and static review only. No build, lint, automated API tests, FFmpeg execution, ZIP round-trip, Windows runtime, model synthesis or hardware stress tests. Comprehensive validation remains deferred until implementation is complete.
- Exact source archive: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.127.md.
- Next: Finish source audit for type/route/ZIP/export integration, update exact snapshots and verify latest main head. Then run the agreed final build/lint/API/FFmpeg/ZIP/Windows/model test matrix when implementation is complete. Phase 22 remains not started until the final AudioDeck validation gate passes.


## 13. AudioDeck final source audit — v1.6.128
- **Verified starting main head:** `0d466b2f7f00d66738438759b917dd03902ebb1d`. Re-read `AGENTS.md`, latest changelog, handover, roadmap, Phase 21 plan, Connected Creative Ecosystem, UI explanation standard, AudioDeck types, engine adapter/resource manager/export service/project service, server registrations, workspace, timeline transport/waveform, Music Studio handoff and dependency inventory.
- **User instruction:** Continue autonomously until AudioDeck is fully implemented and ready for Phase 22; make sensible implementation decisions without per-feature confirmation.
- **Source finding/fix:** The Generate take UI previously queued against the persisted server project without first saving the editor state. This could synthesize stale text/settings or reject a row that appeared Ready only in the editor. Generation now saves the current project first and queues only after successful save. Pronunciation tooltip now accurately describes the whole-word, case-insensitive replacements performed before synthesis.
- **Other reviewed contracts:** Kokoro sidecar returns `audio/wav`; generation validates PCM WAV; engine remains loopback-only and CPU-only; task scheduler is serial; export is FFmpeg-gated; portable bundles are AudioDeck's own uncompressed stored-ZIP format; exact model/voice rights remain Unverified.
- **Validation limitation:** A local checkout could not be obtained in this execution environment (network DNS unavailable); no npm install, TypeScript lint, Vite build, API integration, FFmpeg, ZIP round-trip, Windows runtime, actual synthesis or hardware stress test has been run. GitHub source read-back/static review only. Do not claim runtime validation.
- **Next:** Continue source audit and close any remaining source-level defects; then arrange the final test window on the user's Windows machine. Do not proceed to Phase 22 until the required validation and acceptance checklist is passed. No dependency/model/download or Gina_AI/Jinky changes.


## 14. AudioDeck engine capability honesty follow-up — v1.6.129
- **Starting head:** `34dae98284ffc963b3c50dcb381c7ee624311dde`.
- **Finding:** The current Kokoro adapter consumes text, voice ID, language and speed. Speaker accent/voice notes and per-row delivery notes are retained in the project but are not passed to synthesis; the previous UI did not make that limitation explicit enough.
- **Change:** Added focused InfoTooltip explanations beside Accent / voice notes and Delivery notes. Clarified that they are production metadata for editors/future compatible engines, not current Kokoro performance controls. Updated README, feature catalogue and Phase 21 plan.
- **Validation:** GitHub read-back/static review only. No build/lint/runtime tests. Do not claim UI behavior validated.
- **Next:** Continue final source audit for project asset lineage, output rights propagation, export correctness and restart recovery. Then perform the full validation matrix; Phase 22 remains gated on successful final acceptance.

- Follow-up documentation alignment: `src/data/featureCatalog.ts` now states the actual synthesis controls; `docs/project/PROJECT_FEATURE_CATALOG.md` records the same boundary. Exact source archive and final head are recorded in the v1.6.129 archive/checkpoint.


## 15. AudioDeck voice inventory guard — v1.6.130
- **Starting head:** `db7d148e5e6d729964ccd96680b4934c2652b499`.
- **Finding:** Speaker profiles permit manual Kokoro voice IDs. An unavailable ID previously entered the generation queue and failed later during sidecar synthesis.
- **Change:** Generation now checks the selected/default voice ID against the live engine inventory when available and rejects unknown IDs before creating a take. User receives a prompt to refresh the inventory and choose an installed voice.
- **Validation:** GitHub source write/read-back only. No build/lint/API/Windows runtime/model tests.
- **Next:** Finish final source audit and record acceptance blockers. Phase 22 remains gated on the full final validation matrix.


## 16. Automated validation workflow — v1.6.131
- Added `.github/workflows/panelforge-validation.yml` with Node 22, `npm ci`, `npm run lint` and `npm run build`; triggers on main push/PR and supports manual dispatch. Permissions are read-only.
- GitHub reports workflow state `active`, but the repository currently reports zero workflow runs/check-runs for the relevant commit. No CI pass is claimed. The available GitHub connector can inspect runs but does not expose a workflow-dispatch action.
- Full acceptance still requires actual Windows runtime, Kokoro, FFmpeg, ZIP round-trip, resource/hardware and regression tests.


## 17. AudioDeck automated integration tests and first passing CI — v1.6.132
- **Starting head:** `60da20bddd0e1bb332d208eb5911a4ec166f09c1`.
- **CI-discovered issues and fixes:** First run exposed missing `playwright-core@1.66.0` lock metadata; corrected root dependency and exact registry integrity entry without adding/upgrading a dependency. Next TypeScript run exposed widened `engineLicenseStatus`; corrected with `as const`. Added API integration tests; initial test failures were test-harness issues (missing Creative Asset route registration and incomplete test response type), both corrected.
- **New tests:** Project create/save/reopen; invalid scene reference rejection; unavailable voice ID rejection before queueing; local adapter synthesis through a mock loopback Kokoro endpoint; WAV output registration and content resolution; portable bundle export/import and generated-asset remapping.
- **Verified CI:** Run `50006448839` passed. `npm ci` succeeded; `npm run lint` passed; `npm run test:audiodeck` passed 5 tests / 0 failures; `npm run build` passed; npm audit found 0 vulnerabilities.
- **Files:** `tests/unified-audio-deck-api.test.ts` created; `package.json`, `package-lock.json`, `.github/workflows/panelforge-validation.yml`, `unified-audio-deck-services.ts`, README and phase records updated.
- **Still not validated:** Windows runtime/startup, actual Kokoro model/voice files, real synthesis quality, FFmpeg export/encoder inventory, ZIP transfer with non-empty real media, backup restore/restart, long-job recovery, actual GPU/RAM telemetry and Jinky/Music Studio regression. No Phase 22 start until these pass.


## 18. Expanded AudioDeck API validation — v1.6.133
- Added assertions for invalid negative timeline positions and missing exact-version Creative Asset references.
- **Verified CI:** Run `50006735059` completed successfully. `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build` passed; npm audit reported 0 vulnerabilities.
- This is automated Linux coverage using a mock local Kokoro sidecar. It does not verify the user's actual Kokoro model/voice files, Windows paths, FFmpeg, physical GPU/RAM telemetry, long real synthesis, restart recovery under interruption or regressions in Jinky/Music Studio.
- **Next:** Final source and docs archive verification, then Windows acceptance checklist. Do not mark Phase 21 complete or start Phase 22 until the local integration gates are passed.


## 19. Windows path compatibility fix and dual-platform pass — v1.6.134
- **Finding:** Initial Windows CI failed project-bundle export with `Project file resolved outside its managed directory.` Linux CI passed. Cause: export service compared `fs.realpath` output with a non-canonical `path.resolve` string; download path validation also used a string prefix check.
- **Fix:** `audiodeck-export-services.ts` now resolves project/export roots with `realpath`, verifies the project file is the expected direct child via `path.relative` (case-aware on Windows), and validates download paths with relative containment rather than `startsWith`.
- **Verified CI:** Run `50007494174` passed on `ubuntu-latest` and `windows-latest`. Both jobs passed `npm ci`, `npm run lint`, 6/6 AudioDeck API tests, and `npm run build`; npm audit reported 0 vulnerabilities on both.
- **Scope of proof:** Windows hosted runner + temporary directories + mock loopback speech sidecar. This is not the user's own hardware or actual Kokoro/FFmpeg runtime.
- **Next:** Complete final source/docs archive and prepare the user's no-PowerShell Windows acceptance steps. Do not start Phase 22 until actual local runtime, FFmpeg, hardware and regression gates are passed.


## 20. Windows acceptance checklist and platform-scoped CI — v1.6.135
- Added `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, a complete actual-PC acceptance guide requiring no PowerShell. It covers engine/rights readiness, scripts/speakers, real Kokoro generation, timeline, Music Studio handoff, exports, bundle import, backup/restart, Jinky regression and hardware monitoring.
- Corrected workflow concurrency: matrix OS is only available at job scope, so the per-platform concurrency group is configured under `jobs.validate`. This prevents Linux and Windows from cancelling each other while superseding stale same-platform runs.
- **Latest verified dual-platform CI:** `50007868789` passed both Ubuntu and Windows jobs, including npm ci, TypeScript, 6/6 API tests and production build; npm audit 0 vulnerabilities on both.
- **Current phase status:** All seven AudioDeck implementation stages are source-implemented; Linux and Windows hosted CI pass. Actual local model/voice, FFmpeg, GPU/RAM, restart/recovery and Music Studio/Jinky regression acceptance is not yet done. Do not claim fully validated or begin Phase 22 until the checklist is completed on the user's PC.


## 21. Latest dual-platform CI confirmation — v1.6.136
- **Verified latest head at this checkpoint:** `439081648e14cccb776068e5425c269d0bb97e0a` (checklist/archive commit; final workflow run checked this commit).
- **Final workflow run:** `50008231138`, overall `success`. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed) and `npm run build`; npm audit reported 0 vulnerabilities on both.
- Workflow concurrency is correctly scoped under the matrix job by ref + OS. Both platforms run independently; stale same-platform runs are superseded.
- **Remaining gate:** actual local Windows acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`, including the user's real Kokoro installation/voice pack, FFmpeg encoders, project storage, backup/restart, resource behaviour and Jinky/Music Studio regression. No PowerShell required; use Start-PanelForge.bat and the UI.
- Phase 21 is source-complete and hosted-CI validated, but not yet fully accepted on the user's PC. Phase 22 remains gated until the checklist passes.


## 22. FFmpeg export integration coverage — v1.6.137
- Updated `.github/workflows/panelforge-validation.yml` to install FFmpeg on ephemeral GitHub runners only (Ubuntu apt, Windows Chocolatey) before validation. This does not add FFmpeg to PanelForge dependencies or the user's PC.
- Extended `tests/unified-audio-deck-api.test.ts`: after mock-sidecar WAV generation, add the exact asset to a timeline, query encoder availability, export/download master WAV, and conditionally export MP3/FLAC when encoders are reported.
- **Latest run:** `50008687699` Ubuntu job passed npm ci, TypeScript, 6/6 API tests including FFmpeg master WAV export, and production build. Windows job is still pending/queued; do not claim FFmpeg Windows export passed yet. Prior Windows run `50008231138` passed the six-test suite and build before FFmpeg was added.
- **Latest verified main head:** `ea5500369181d1cb339a02170f705b8b133f3777`.
- **Remaining:** Windows FFmpeg CI completion, then actual user-PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`. No PowerShell required. Phase 22 remains gated.


## 23. FFmpeg export test passed on Ubuntu and Windows — v1.6.138
- **Verified run:** `50009256331`, overall success. Ubuntu and Windows jobs each passed `npm ci`, `npm run lint`, `npm run test:audiodeck` (6 tests, 6 passed, 0 failed), and `npm run build`; npm audit 0 vulnerabilities on both.
- Test coverage includes project CRUD/validation, invalid timeline and missing asset references, installed voice ID preflight, mock loopback Kokoro WAV generation, generated asset registry/content resolution, FFmpeg master WAV export/download, and portable project bundle export/import including generated asset remapping.
- FFmpeg was installed only on ephemeral GitHub runners (apt on Ubuntu, Chocolatey on Windows); no project dependency or user-PC install.
- MP3/FLAC exports are tested conditionally if the runner's encoder inventory reports them.
- **Latest source head at this checkpoint:** `59749be195f21ef0989ccdf58e024a32c887f28f`.
- **Remaining final gate:** actual PC acceptance using `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`: real Kokoro models/voice files and audio quality, user's FFmpeg encoders and playback, RTX/RAM/resource behaviour, backup/restart recovery, real shared asset handoff and Jinky/Music Studio regression. Use Start-PanelForge.bat and UI; no PowerShell required. Do not mark Phase 21 fully accepted or begin Phase 22 until this is complete.


## 24. Reconcile stale AudioDeck guide text — v1.6.139
- Updated README, PROJECT_FEATURE_CATALOG and CONNECTED_CREATIVE_ECOSYSTEM to remove contradictory current-status claims that AudioDeck had no UI, generation, timeline or export. Historical early checkpoints remain in place but are explicitly labelled historical/superseded.
- Current guides now describe script/speaker management, Kokoro CPU generation, takes/checkpoints, multitrack timeline, audio import, Music Studio handoff, export, portable bundles and recovery.
- Phase 24's general Asset Library remains proposed/undecided; it is not conflated with the implemented Creative Asset Registry.
- Hosted Linux/Windows CI including FFmpeg master WAV and bundle round-trip passed on run `50009256331`; actual local PC acceptance still required via `docs/PHASE_21_WINDOWS_ACCEPTANCE_CHECKLIST.md`.


## 25. Phase 23 Jinky Creative Studio architecture approved — 2026-12-17

- **User approval:** The user approved the proposed Jinky modular 2D web studio/API bridge architecture and added a mandatory automatic-intent requirement: when asked to build a game, app, website, create a Blender asset/effect/render/model, or produce mixed media, Jinky should infer the task and select the suitable tools/agents without requiring manual tool selection.
- **Additional requirement:** Jinky must remain context/token efficient. Do not load every tool schema, agent prompt, project file or history record into every inference. Use a compact orchestrator prompt, lazy capability/tool discovery, project-scoped summaries, retrieval on demand, measured context budgets and persisted detailed logs.
- **Architecture:** Full specification is `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`. The existing llama.cpp inference and streaming logic is protected. Extend the current Node/Express bridge first; specialist agents initially run as roles on the existing model rather than extra loaded models.
- **Studio scope:** 2D shell with Chat, Live Preview, Agent Flow and Image/Mask Studio; sandboxed app/game preview; lazy Three.js only for active 3D inspection; WebGL disposal on close; Blender operation-aware tool family; safe project builder/list/read tools; shared versioned asset handoffs.
- **Project continuity:** Every project has its own persistent history containing exact prompts, decisions, tool calls/results, file/asset changes, errors, validation, checkpoints and next actions. Continue Project retrieves the compact checkpoint, fetches relevant original records only as needed, verifies actual files/assets and resumes after chat clearing. Session deletion is separate from project files/assets and warns before removing unique project instructions/decisions.
- **Safety/resource rules:** managed project roots and path containment; no unrestricted shell tool; Blender execution treated as code execution with explicit isolation limitations; local-first data; CPU render fallback; no unnecessary model loads or GPU/WebGL contexts; truthful measured telemetry.
- **Repository state:** Documentation/specification only so far. New file `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` created. No existing inference code, runtime dependencies, models or downloads changed.
- **Sequencing:** This extends existing Phase 23; it does not waive Phase 21 local acceptance or change the existing Phase 22-before-23 roadmap sequence. Phase 19 Video Studio remains last/on standby; Phase 24 remains undecided.
- **Next action:** Verify the latest main head and existing source integration points, then prepare a file-level implementation plan and dependency/environment audit before changing runtime code.


## 26. Phase 23 multi-project workspace, website reference builder and repository research approved — 2026-12-17

- **User requirements:** Add New Project, Load Project and Save Project so multiple projects can be created, saved and switched between. Loading/saving must work with the Project History Agent and Continue Project. When no project is active, Jinky should operate as a general assistant for questions and research.
- **Website recreation:** User wants to provide a website URL and instructions describing what aspects to reference, what not to copy, local folders/files/images to use and other design requirements. Add a Website Reference & Builder that inspects permitted public pages, creates a design brief, selects only authorised local assets and builds an original responsive implementation. Public visibility does not confer rights to reuse code, copy, images, logos, fonts or distinctive branding; record licences/provenance and use original alternatives where rights are unknown.
- **Repository research:** Jinky should inspect GitHub repositories and other technical resources, including metadata, tree, manifests, scripts, targeted source, commits, diffs, issues and PRs where access allows. Read-only by default; no executing repository code, installing dependencies or making repository changes without explicit authorisation. Use connected GitHub permissions for private repos and targeted retrieval to limit context.
- **Operating modes:** General Assistant is separate from Project Workspace. A general chat may be explicitly promoted to a project with selected context; never silently mix general chat with project history.
- **Project lifecycle:** New/Load/Save, recent projects, dirty/saved state, checkpoint on switch, recovery after interruption, independent project IDs/files/assets/history and explicit separation between archive/delete/history-session deletion.
- **Full requirements and acceptance gates:** `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md` sections 14–17.
- **Current state:** Requirements/documentation extension only. No runtime code, dependencies, model logic or installations changed. Next: continue the Phase 23 file-level implementation/dependency audit after preserving Phase 21/22 sequencing gates.


## 27. Phase 23 Stage 1 implementation — project workspace and history foundation — 2026-12-17

- **User approval:** The user approved the audit recommendation and explicitly authorised beginning staged Jinky implementation in PanelForge. The existing llama.cpp inference/model/streaming pipeline must remain intact.
- **Repository:** Whippet-UK/PanelForge, main. Implementation changes are pushed directly to main. The source audit established that Jinky is already inside PanelForge; Gina-AI-Assistant is a reference repository only and was not edited.
- **Implemented backend:** new jinky-project-services.ts provides local-only project create/list/open/save, session create/list, exact history events, checkpoint create/latest retrieval, session deletion and validated project workspace-root resolution. Each project owns workspace/ and assets/ folders plus metadata/history/checkpoints. Atomic metadata/checkpoint writes, bounded payloads, UUID validation and project/subdirectory containment checks are in place.
- **Existing workspace integration:** server.ts routes for browse/read/attached context/patch preview/approved patch apply accept projectId and resolve into that project's workspace. General Assistant without a project retains the existing configured workspace. Compact project brief/summary/next action are supplied as user-context alongside the preserved system prompt; user-authored project text is not elevated into system instructions.
- **Implemented UI:** new src/components/jinky/JinkyProjectManager.tsx; JinkyServiceWorkspace now shows General Assistant vs Project Workspace, New Project, Load, Save, Continue, session selection/new session/deletion and dirty/saved status. Project chat records exact prompts, completed assistant responses and turn/patch events. General chat stays separate in browser storage. Save creates a checkpoint. Continue loads the checkpoint's source session where available, checks the current root and src/ file inventory, and attaches up to five standard entry files within a bounded context budget.
- **History safety:** deleting a session never deletes project files/assets. UI warns if the session is the source session for the latest checkpoint; the compact checkpoint survives, but exact prompt/decision records in that session will be lost.
- **Tests/CI:** tests/jinky-project-services.test.ts; npm run test:jinky-projects; workflow now runs it on Ubuntu and Windows. Run 50026827373 passed both platforms' TypeScript validation, AudioDeck API tests, Jinky project/history/checkpoint tests and production builds. No local Windows runtime/model/hardware test has been performed.
- **Dependencies/models:** no new runtime packages, models, downloads, FastAPI process, WebSocket service or extra inference model. package.json adds only a test script. Existing llama.cpp, voice sidecar and model lifecycle are preserved.
- **Documentation updated:** README.md, PROJECT_FEATURE_CATALOG.md, src/data/featureCatalog.ts, BUILD_ROADMAP.md and the Phase 23 specification. Full versioned changelog/delivery/archive registration follows in v1.6.142.
- **Not implemented yet:** project export/backup/restore, authorised local asset import, full asset registry and cross-studio hand-offs, automatic tool orchestration/tool execution loop, Blender, Agent Flow, dedicated Image/Mask Studio, complete Live Preview/3D inspector, website reference builder, GitHub research and resource scheduler.
- **Phase sequencing:** Phase 21 local acceptance and Phase 22 remain outstanding; this user-authorised Jinky work does not mark them complete. Phase 19 Video Studio remains last/on standby; Phase 24 remains separately undecided.
- **Exact next action:** implement safe project export/backup/restore and authorised local asset import/asset registry foundations, then implement the automatic intent/tool orchestration contract. Keep context/tool discovery lazy and preserve the existing inference engine.


## 28. Jinky project storage privacy hardening — 2026-12-17

- Follow-up review identified that the default local project directory was not yet excluded by the repository's `.gitignore`.
- Added `storage/jinky-projects/` to `.gitignore` so project workspace files, assets, history and checkpoints cannot be accidentally included in ordinary Git commits.
- Added optional `JINKY_PROJECTS_DIR=` to `.env.example` for users who want the persistent project root outside the default location. The default remains local `storage/jinky-projects/`.
- No runtime source, dependency, model or inference logic changed. This is recorded separately as v1.6.143; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.143.md`.
- Next work remains project export/backup/restore and integration with the existing global Creative Asset Registry.


## 29. Phase 23 Stage 2 — shared project asset registry integration — 2026-12-17

- Reused the existing creative-asset-services.ts global Creative Asset Registry; no duplicate registry. Project metadata now stores exact assetId/version references.
- Added getJinkyProjectAssetsRoot/importJinkyProjectAsset and local-only POST /api/jinky/projects/:projectId/assets/import. Individual selected files up to 50 MB are signature checked, copied to the project's assets/ folder, SHA-256 registered, and default to Unverified rights. Supported types: PNG/JPEG/WebP/AVIF/BMP/GIF, common audio/video, WOFF/WOFF2/TTF/OTF, TXT/MD and PDF. Active content formats such as HTML/JS/SVG are intentionally not accepted by this import endpoint.
- Added GET project assets, POST exact-version shared asset reference and DELETE project reference endpoints. Link/unlink never copy or delete the global source asset. Registry GET can filter by projectId. Projects have a 500-reference cap.
- JinkyProjectManager now shows a project asset tray, imports local files, lists rights/source/version/size, and links assets from the shared library. Asset import/link/unlink events are written to the active project history.
- Added/extended tests for local file import, signature/extension mismatch rejection, project metadata references, shared-registry filtering, linking an asset produced by Music Studio and unlinking while preserving the source file.
- Validation: GitHub Actions run 50030283208 passed Ubuntu and Windows TypeScript, AudioDeck, Jinky project/history/asset tests and production builds. No local runtime/hardware test has been performed.
- No new dependencies, models, downloads or inference services. Existing llama.cpp and voice stack unchanged.
- Next action: implement safe project export/backup/restore; then automatic intent/tool orchestration and studio-to-studio asset routing. Remaining Phase 23 panels/workflows and Phase21/22 acceptance statuses are still outstanding.


## 30. Phase 23 Stage 3 — portable project backup and restore — 2026-12-17

- Created jinky-project-archive-services.ts and registered it from server.ts. JinkyProjectManager adds Export Backup and Restore Backup; export saves the active project/checkpoint before download.
- Export writes a portable PanelForge ZIP containing project.json, workspace files, assets, linked shared asset bytes, history/sessions metadata and event logs, and checkpoints. Common secret files (.env, credential/key files), symlinks, node_modules and build/cache/venv directories are excluded and listed in the manifest where applicable.
- Restore accepts only the PanelForge stored-ZIP format (no compression/encryption/ZIP64), verifies CRC and SHA-256 manifests, validates archive paths and Windows-invalid names, rejects unexpected paths and creates a new project rather than overwriting the original.
- Restore remaps project ID, history session project ownership, checkpoint project IDs and exact asset IDs/versions; restored assets are registered again in the shared Creative Asset Registry with source studio and rights metadata preserved. User prompts/assistant responses remain in their original event records; asset references in event/checkpoint data are remapped.
- Limits: 500 MB uncompressed data, 5,000 ZIP entries and 500 asset refs. Common credentials/secrets and build caches are deliberately excluded; this is a PanelForge project backup, not a general ZIP extractor.
- Tests cover export/restore round-trip, original project preservation, restored workspace file, history prompt, checkpoint, remapped local and Music Studio assets, source asset preservation after unlink, .env exclusion and invalid ZIP rejection.
- Validation: GitHub Actions run 50033419405 passed Ubuntu and Windows TypeScript validation, AudioDeck tests, Jinky project/history/asset/backup-restore tests and production builds. Local Windows/model/hardware testing remains outstanding.
- No new dependencies, models, downloads or inference services. Existing llama.cpp, voice and model lifecycle remain intact.
- Next action: implement authorised local folder import and bounded website-reference/GitHub research workflows, then automatic intent/tool orchestration. Blender and the remaining studio panels remain outstanding.

## 31. Phase 23 — initial automatic website reference inspection (2026-12-17)

- **User approval carried forward:** staged Jinky implementation in PanelForge is authorised; preserve the existing llama.cpp inference/model/streaming pipeline and existing voice behaviour.
- **Repository:** Whippet-UK/PanelForge, main. Work was committed directly to main. Gina-AI-Assistant remains reference-only and was not edited.
- **Pre-change head:** `54b5adac82eb0ec1d65d3156e31bc484ef8a134c` after the initial website-reference test addition. Verify current main before any further writes.
- **Implemented:** `scraper.ts` now provides `/site <url>` and an exported intent matcher. The inspector uses the existing safe URL/Playwright path to collect bounded page structure, computed layout/style values, palette, typography, CSS variables, headings, controls, same-origin navigation and image metadata. No source HTML/CSS or image/font bytes are copied.
- **Automatic routing:** `server.ts` detects website build/recreation requests with a public HTTP(S) URL and routes them through the existing scrape-context path. The user does not need to type a slash command. Explicit `/site` remains available. Ordinary website questions and general research are excluded by the intent matcher.
- **Safety:** page observation is wrapped as untrusted context; Jinky is instructed to create an original implementation and not copy protected code, text, images, logos or distinctive branding without confirmed rights. Existing scraper public-DNS/redirect/anti-bot checks are reused. No access controls are bypassed.
- **Tests/CI:** created `tests/jinky-website-reference.test.ts` for positive routing, punctuation trimming, false-positive exclusions and invalid/missing URL handling; added `test:jinky-website-reference` and a GitHub Actions step. CI result for the current final documentation commit must be checked before claiming validation.
- **Dependencies/models:** no new dependency, model, download, FastAPI server, WebSocket, inference process or GPU workload. Existing Playwright Core and local browser are reused. No local Windows/browser/model runtime test has been performed.
- **Exact changed runtime paths:** `scraper.ts`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-website-reference.test.ts`.
- **Documentation updated in this increment:** README, feature catalogue, in-app feature catalogue, BUILD_ROADMAP, Phase 23 specification, changelog, phase delivery log and this handover; exact snapshots are in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.146.md`.
- **Still outstanding:** authorised local folder import/discovery; original website generation workflow with user instruction/local asset mapping, preview and responsive review; GitHub repository research; broader automatic intent/tool orchestration; Blender; Agent Flow; Image/Mask Studio; Live Preview/3D inspector; automatic cross-studio output routing; resource scheduling and full Phase 23 acceptance.
- **Next action:** verify the current main head and hosted CI, then implement authorised local folder discovery and explicit asset candidate selection before completing the website builder. Continue to keep user-selected folders tightly scoped and do not scan the drive.

## 32. Phase 23 — explicitly selected local folder asset import (2026-12-17)

- **Implemented:** `src/components/jinky/JinkyProjectManager.tsx` now offers Import folder beside Import local assets. The browser's `webkitdirectory` picker requires the user to select the folder; there is no drive-wide scan or background filesystem discovery.
- **Import behaviour:** supported image/animation/audio/video/font files are filtered and uploaded sequentially through the existing local-only import endpoint. Unsupported files are skipped. The UI prechecks 50 MB per file and the 500-reference project cap. The server continues to enforce signature checks, managed-root containment, SHA-256 registration and Unverified rights.
- **Traceability:** the selected relative path is written to the project asset history event; the absolute local folder path is not recorded or sent to Jinky. Imported bytes remain managed project assets and use the existing shared registry.
- **Validation:** TypeScript and hosted Windows/Linux CI for this increment are pending. No actual local Windows browser folder-picker test has been performed.
- **Dependencies/models:** none added or downloaded; existing inference and voice paths unchanged.
- **Next action:** complete website builder asset candidate review/selection, let Jinky map chosen project assets into an original site implementation, and add contained responsive preview/review. Continue with GitHub research and the approved automatic tool-orchestration plan afterward.

### v1.6.147 final repository checkpoint
- Last verified `main` head before this handover/archive refresh: `aa261c05e99792f041f5a145bb56a58a8a8179b9`.
- Code changes in this increment are limited to `src/components/jinky/JinkyProjectManager.tsx`; docs and exact snapshots are recorded in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.147.md`.
- GitHub Actions runs triggered by rapid sequential documentation commits were cancelled by the workflow concurrency policy. The run for the asset-import code commit (`50034612918`) remained pending at last inspection; the latest archive-commit run (`50034794872`) was cancelled. **No passing CI result is claimed for v1.6.146 or v1.6.147.** Re-run/verify TypeScript, Jinky project tests, website-reference matcher tests and production build before marking these increments validated.
- No local Windows folder-picker/browser test was performed. User-facing behaviour remains implemented but unconfirmed until runtime acceptance.

## 33. Website asset planning — v1.6.148

- Added a project asset role planner for hero/supporting images, animation, background video and audio. Choices pin exact asset versions; compatible media only are offered.
- Plans are explicitly saved as website.assets.planned events in the active history session. Restoration uses the last 500 events returned by the existing history API; older plans may require selecting the original session or re-saving before they fall outside that window. Missing references are shown, not silently substituted.
- This is planning only: no generated site, preview or automatic model consumption of the plan yet. Next implement a contained original site generation and preview workflow consuming the plan, with explicit review and project history.
- Added focused role/restore tests and CI step. Validation pending; no local Windows runtime acceptance claimed. No dependencies or model changes.

### v1.6.148 checkpoint
- Versioned archive PROJECT_CODE_CHANGE_ARCHIVE_v1.6.148.md was created. Updating the legacy PROJECT_CODE_CHANGE_ARCHIVE.md index failed twice with a connector transport error; its pointer remains pending. Do not assume the index was updated.
- Latest observed validation run 50191734154 was queued; earlier runs were cancelled by concurrent commits. No passing result confirmed. Check the latest run before further documentation commits to avoid cancelling it.
- Next: implement original website generation consuming the saved role plan, then contained responsive preview and review. Verify runtime and history restoration, including the existing 500-event window.

## v1.6.149 — Website builder foundation

- Inspected AGENTS.md, changelog, connected ecosystem and UI standards, planner and asset types. Added jinky-website-builder.ts and tests/jinky-website-builder.test.ts on main. Builder accepts structured copy and pinned role references and produces static HTML/CSS plus required media filenames; it does not copy media or invoke a model.
- No tests executed in this environment; no runtime acceptance claimed. No dependencies, downloads or model changes. Exact source snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.149.md.
- Next: validate builder and add CI test, connect structured generation to existing Jinky inference and saved asset plan, resolve actual pinned assets, provide responsive preview and explicit review/history persistence. Update UI help and catalogue when exposed. Check CI before claiming success. Video Studio remains deferred.

## v1.6.150 — Website draft preview

- Added JinkyWebsitePreview and connected it through the asset planner and project manager. Structured copy generates sandboxed HTML/CSS preview; width selector and explicit save are available. History stores draft and plan; planner restores latest plan event. Media is not loaded in preview. Updated help, catalogue and CI test command.
- No local tests or runtime acceptance performed. No dependencies, models, downloads or transfers changed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.150.md.
- Next: verify CI, implement actual pinned media resolution and export through managed project storage, then connect local Jinky structured generation and explicit review. Preview uses max-width 100%, so desktop/tablet viewport can be constrained by the panel; improve fixed-width scrolling. Video Studio remains deferred.

## v1.6.151 — Website proposal, media and export

Implemented local model proposal with explicit review/apply, pinned media preview, fixed-width viewport scrolling and ZIP export using managed project assets. Corrected regex escaping in proposal cleanup and media MIME matching. No runtime tests were executed here. No models or dependencies installed. Next: inspect hosted CI, fix failures, then continue Phase 23 remaining orchestration and acceptance work. Video Studio remains deferred. Exact code snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.151.md.

### v1.6.152 — Creative capability routing foundation

Added a queryable capability catalogue and a project route-planner UI for mixed-media briefs. It suggests implemented or deferred capabilities without executing tools. Matching is currently keyword-based; live health, automatic orchestration and full acceptance remain pending. Added routing tests to hosted CI. No model or dependency installation. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.152.md.

### v1.6.153 — Project workspace file tools

Added a bounded project workspace browser, text inspection and explicit create-only text files. Paths are relative, links are rejected, and existing files are not overwritten. UI records creation in project history. Added path tests to CI. No runtime acceptance performed; automatic tool execution and remaining Phase 23 gates are still open. No dependencies or models installed. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.153.md.

### v1.6.154 — Offline 2D platformer starter

Added a fixed Canvas platformer template with keyboard/touch controls, isolated preview and project-validated ZIP export. This is a starter, not arbitrary model-generated game logic. Added template tests to CI; runtime acceptance remains pending. No new dependencies or models. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.154.md.

### v1.6.155 — Fixed Blender asset preset

Added an opt-in local Blender sphere preset for transparent PNG, GLB or both. Requires an explicitly configured absolute BLENDER_PATH. Uses a fixed script, CPU rendering, a single-job gate and a three-minute timeout. Outputs register as project assets with unverified rights. Executable presence is not proof of compatibility. No Blender installation or runtime render was performed. Cancellation, richer operation plans, live job progress and 3D inspection remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.155.md.

### v1.6.156 — Project tool allowlist and action feed

Added a typed, read-only project tool runner for workspace listing and text inspection. The workspace browser uses it and records tool summaries. The action feed displays persisted project events on refresh, not live process telemetry. Added allowlist tests to CI. No arbitrary shell execution. Model-driven execution, cancellation and live progress remain pending. Exact snapshots: PROJECT_CODE_CHANGE_ARCHIVE_v1.6.156.md.


## 34. v1.6.157 — Project tool API integration checkpoint (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`, branch `main`. Pre-change head: `e786e910e4212cf7b15bf14f898a68fdcf9ca993`. This source audit verified the branch head and the preceding GitHub Actions run `50195773029` passed Ubuntu and Windows.
- **Read/inspected:** AGENTS.md; current README, changelog, roadmap, delivery log, issue register, feature catalogue, dependency/download inventory, privacy/security/licence/third-party records; Phase 21/23 specifications, connected ecosystem, UI standards, Windows acceptance checklist; latest project handover; project tool runner, workspace tools/browser, project manager/action feed, server routes and CI workflow. The legacy 8 MB code archive remains on the existing per-version archive workaround; exact v1.6.157 snapshots are in the versioned archive.
- **Finding:** v1.6.156 UI called `/api/jinky/projects/:projectId/tools/run`, but no such route was registered. Create used a second unregistered workspace route. Existing isolated runner tests did not catch the missing HTTP integration.
- **Implemented:** added `jinky-project-tool-services.ts` and registered the local-only endpoint. Expanded the allowlist with create-only text-file creation; the existing workspace path/extension/size/containment rules and exclusive-create/no-overwrite behaviour are reused. The workspace browser now sends list/read/create to the same endpoint and persists actual tool summaries. Added filesystem and HTTP integration tests and CI steps.
- **Safety boundary:** no shell, arbitrary code execution, arbitrary overwrite, external network tool, dependency/model/download, GPU work, Gina_AI transfer or inference/voice change.
- **Files changed:** `jinky-project-tool-services.ts`, `jinky-tool-runner.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `server.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`, `README.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `src/data/featureCatalog.ts`, `docs/project/BUILD_ROADMAP.md`, `docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md`, `docs/project/PROJECT_ISSUES_AND_FIXES.md`, `docs/project/PHASE_DELIVERY_LOG.md`, `docs/project/PROJECT_CHANGELOG.md`, plus exact snapshots in `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.157.md`.
- **Dependencies/models/transfers:** none changed. `docs/project/DEPENDENCIES_AND_DOWNLOADS.md` and `docs/project/CROSS_PROJECT_TRANSFER_LEDGER.md` unchanged.
- **Validation:** GitHub Actions run `50197672890` completed successfully on Ubuntu and Windows. Both jobs passed TypeScript validation, the existing regression suite, the new filesystem runner and HTTP/local-request-denial integration tests, and production builds. No local Windows UI/runtime test performed; no user-visible behaviour marked runtime-confirmed.
- **Next exact action:** implement structured JSON-fallback tool planning/dispatch for the safe allowlist while preserving the existing llama.cpp streaming pipeline. Keep schemas lazy, bound calls/timeouts/retries, require explicit approval for writes/destructive/external actions, support cancellation, persist actual tool events and expose truthful activity. Native tool calling remains conditional on verified model/template support.


## 35. Documentation structure and mandatory AI entry point — v1.6.158 (2026-12-18)

- **User instruction:** Continue implementation and reorganise the root so AI agents have a small authoritative entry point while historical records remain available in retrospective folders.
- **Structure:** Root keeps `AGENTS.md`, `README.md` and `AI_START_HERE.md`. Current records move to `docs/project/`; compliance references to `docs/reference/`; installation guidance to `docs/user-guides/`; all exact-source version archives to `docs/retrospective/code-archives/`.
- **Mandatory AI behaviour:** Every agent reads AI_START_HERE, AGENTS, this handover, current roadmap, latest changelog and relevant specifications before editing. It follows all rules, verifies branch/head and recent history, preserves approval boundaries, records changes and updates this handover before stopping. Historical archives are consulted for specific investigations, not loaded wholesale each session.
- **Next implementation:** Structured JSON-fallback Jinky tool planning/dispatch. Existing v1.6.157 allowlist/API is present; model-driven dispatch is not yet implemented. Keep reads bounded, use explicit allowlists and no shell/arbitrary code/model-directed writes.
- **Validation:** Documentation-only tree reorganisation; verify paths and indexes after commit. No runtime code or dependency/model changes.
- **Next exact action:** Finish and validate the Jinky planner/dispatcher while preserving the current llama.cpp streaming path.


## 36. Structured Jinky project context reads — v1.6.159 (2026-12-18)

- **Implemented in source:** Added strict JSON-fallback read planner/parser and automatic read-only project context loading for project-scoped coding/build/plan turns. Mandatory project governance files are read when present; relevant dependency/transfer/phase/shared-asset/UI documents are added conditionally. Up to three additional listed files can be selected by the model.
- **Safety and bounds:** Only `workspace.list` and `workspace.read` are automatically dispatched. Every planned path must be in the real workspace listing; parser rejects malformed JSON, extra keys, duplicates, unknown paths and more than three model-selected reads. Total reads are capped at 12, context at 24,000 characters, planner request at 7 seconds. Failures skip automatic context and continue the normal answer. No model-directed writes, shell, arbitrary code or external actions.
- **Telemetry:** Server emits actual file paths, elapsed milliseconds and character counts through SSE. Frontend displays the reads in the Live Action Feed and persists the same metadata to project history; file contents are not logged.
- **Files:** `jinky-tool-planner.ts`, `tests/jinky-tool-planner.test.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `package.json`, `.github/workflows/panelforge-validation.yml`, this handover, roadmap, Phase 23 specification, feature catalogue, changelog and phase delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.159.md`.
- **Dependencies/models/transfers:** none. Existing llama.cpp streaming and voice paths remain unchanged. No Gina_AI files were touched.
- **Validation:** CI run `50199841309` was triggered by push and was in progress at handover update. Do not claim tests/build passed until both Ubuntu and Windows jobs complete. No local Windows UI/runtime test has been performed.
- **Remaining:** verify CI, then review tool cancellation and approval gates for any future write/destructive/external operations. Do not expand automatic dispatch beyond read-only tools without the explicit approval design.
- **Next exact action:** verify run `50199841309`, fix any test/type/build failures, then archive exact v1.6.159 source/document snapshots and update the final handover.

### Documentation path note
The current living records are in `docs/project/`; reference/compliance records are in `docs/reference/`; versioned archives are in `docs/retrospective/code-archives/`. Older checkpoint entries retain historical path names as they were recorded at the time. Use `AI_START_HERE.md` and `docs/README.md` for current navigation.


## 37. Validation fixes, large-document guidance reads and final root index — v1.6.160 (2026-12-18)

- **CI corrections:** Run `50199841309` first caught the unescaped apostrophe in the project policy prompt; run `50200273048` then caught the early `latestQuery` reference and missing debug subsystem registration. Fixed in `263af7578d5fab664e57c7ff07928e3399a981ba` and `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` respectively. Both failures are recorded in the issue register.
- **Large-document support:** `readWorkspaceText` now reads only the latest bounded 128 KB tail of Markdown/text files up to 2 MB; large non-Markdown/text files remain rejected. This allows the latest portion of the changelog to be read without unbounded context. Added regression coverage.
- **Always-on project guidance:** Automatic reads now also run when voice mode or web search is enabled. The server logs through the registered `Jinky / Project tools` category.
- **Root cleanup complete:** Root contains only `AGENTS.md`, `AI_START_HERE.md` and a short `README.md` navigation pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; indexes are `docs/README.md` and `AI_START_HERE.md`. All 51 historical code archives (main archive plus v1.6.108–v1.6.159) remain in `docs/retrospective/code-archives/`; no documents were deleted.
- **Validation:** CI run `50200498392` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression test (including the new JSON planner and large Markdown read tests), and production builds. No local Windows desktop/UI runtime test was performed.
- **Files:** `server.ts`, `jinky-workspace-tools.ts`, `tests/jinky-tool-runner.test.ts`, `README.md`, `docs/PROJECT_OVERVIEW.md`, `AI_START_HERE.md`, `docs/README.md`, this handover, issue register, changelog and delivery log. Exact snapshots: `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming and voice paths preserved.
- **Next exact action:** design explicit approval gates for any future write/destructive/external tool actions, plus bounded cancellation/retry behaviour. Do not broaden automatic dispatch beyond read-only operations until those gates are implemented and tested.


## 38. v1.6.160 final close-out — 2026-12-18

- **Current root documents:** exactly three — `AGENTS.md`, `AI_START_HERE.md` and the short root `README.md` pointer. The full product overview is `docs/PROJECT_OVERVIEW.md`; documentation index is `docs/README.md`.
- **Archive retention:** 54 code archive documents are present under `docs/retrospective/code-archives/`: the main archive plus every numbered snapshot from v1.6.108 through v1.6.160. No archive or historical document was deleted.
- **Link audit:** relative links checked across root indexes, AI guide, project/reference/retrospective indexes, product overview, project roadmap/feature catalogue, phase specifications, handover and third-party notices. All checked links resolve.
- **Code commit:** `0f03fd7007b6e8b3219ca78f7265ed6ad530f7e9` contains the final Jinky runtime implementation. Later commits are documentation, indexes and exact-source archive updates only.
- **Validation:** GitHub Actions run `50200498392` passed on Ubuntu and Windows. Both passed TypeScript validation, all configured regression suites including the new structured planner and large-Markdown-read tests, and production builds. No local Windows desktop/UI runtime acceptance was performed.
- **Exact archive:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.160.md` contains exact snapshots of all modified source and documentation files, excluding the self-referential changelog and archive itself. Archive includes the final handover and delivery-log snapshots.
- **Current safety boundary:** automatic model-directed execution is read-only (`workspace.list`, `workspace.read`). No model-directed file writes, shell, arbitrary code, destructive operations or external actions. The existing llama.cpp streaming path is preserved.
- **Next exact action:** design and implement explicit user-approval gates for write/destructive/external tools, plus bounded cancellation and retry semantics. Keep automatic dispatch read-only until that approval design and tests are complete.


## 39. v1.6.161–v1.6.162 — Server source layout and approved project writes (2026-12-18)

- **User request:** Reorganise the root TypeScript files as the documents were reorganised, update dependencies/import addresses and continue the build.
- **Root source layout:** 22 server-only modules moved to `server/services/`. Root TypeScript now contains only `server.ts` and `vite.config.ts`, retained as runtime/build entry points. The 22 modules are enumerated in `docs/reference/SOURCE_CODE_LAYOUT.md` and the phase delivery log.
- **Updated references:** Root server imports, sibling service imports to shared `src/types`, four React component imports and all 12 tests. Package scripts still target `server.ts` and existing test paths. `tsconfig.json` aliases remain root-relative and need no change.
- **CI finding:** Run `50201569520` failed TypeScript validation because `jinky-project-archive-services.ts` retained a stale type path and four React components still imported root service paths. Corrected in commit `6e0e9dc4a3a04ac17293dcf9772c49a430d93cf4`. Do not claim source reorganisation passed until corrected run `50201831086` finishes.
- **Approval gate:** Added local-only `tools/prepare` and `tools/approve` routes for `workspace.create`. Generic `tools/run` is now read-only. Prepare validates and stores exact inputs without writing; a short-lived, project-bound, one-use ticket must be explicitly approved after a browser confirmation showing path and byte count. Rejected, expired, replayed and cross-project tickets do not execute. Ticket map is capped at 100 and TTL is two minutes.
- **Tests added/updated:** API test covers write blocked on run route, no file created during prepare, cancellation, one-use replay rejection, successful approval and non-local request denial. Existing runner tests continue to cover workspace containment and no-overwrite semantics.
- **Not enabled:** no model-directed write, destructive operation, shell, arbitrary code, external action, or general patch tool. Automatic planner remains list/read only. Cancellation/retry for future long-running jobs remains the next build step.
- **Dependencies and protected systems:** `package.json`, lockfile and `tsconfig.json` unchanged; no npm packages, models or downloads changed. No external transfers and no Gina_AI files touched. Existing llama.cpp streaming/voice path preserved.
- **Validation:** CI run `50201831086` is running/pending after the import corrections and approval-gate changes. First run `50201569520` failed as documented. No local Windows UI/runtime acceptance performed.
- **Exact source archive:** v1.6.161 archive must contain exact moved module snapshots, server entry and updated imports; v1.6.162 archive must contain the approval-gate service, runner, browser and API test snapshots.
- **Next exact action:** completed by v1.6.163; see sections 40–41 for cancellation/retry implementation and final validation.


## 40. v1.6.163 — Project read cancellation and retry boundaries (2026-12-18)

- **Implemented:** Workspace list/read functions accept AbortSignal and check it between path traversal and file I/O stages. The local API route aborts read work when the response connection closes before completion.
- **Retry policy:** One bounded retry (100 ms) is permitted only for read-only list/read operations and only for transient I/O contention codes `EBUSY`, `EAGAIN`, `EMFILE`, `ENFILE`, `ETIMEDOUT`. No write operation is retried. Retry delay is abortable.
- **Tests:** Pre-cancelled operation, transient classification, single retry cap and write exclusion. The workspace browser also records explicit user-declined file-creation approvals in history.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Existing llama.cpp streaming/voice paths unchanged.
- **Validation:** Run `50202237968` was cancelled by a subsequent documentation push. The replacement run `50202323542` completed successfully on Ubuntu and Windows with all configured tests and production builds. No local desktop/UI acceptance performed.
- **Next exact action:** superseded by section 41. Review the existing patch preview/apply route for one-use server approval tickets before expanding patch automation.


## 41. Final validation and archive close-out — v1.6.161–v1.6.163 (2026-12-18)

- **Current main head:** `ed29393f601d66cb61bd2a1aab84bfa215d56cd3` (documentation/archive close-out after the archive branch fast-forward).
- **Root TypeScript cleanup:** root has exactly two TypeScript files: `server.ts` (Express runtime entry) and `vite.config.ts` (Vite config). All 22 server service modules are in `server/services/`. React components remain under `src/components/`; tests remain under `tests/`.
- **Import/configuration updates:** root server imports, service sibling imports, shared type paths, four Jinky React component imports and 12 test imports were updated. `package.json`, `package-lock.json`, `tsconfig.json`, npm scripts and CI workflow did not need path changes. No dependency was added/removed/upgraded/downloaded.
- **Approval gate:** automatic model-directed tools remain list/read only. Generic `/tools/run` rejects write tools. Workspace creation requires prepare + exact-path/byte-count confirmation + a project-bound one-use approval ticket, expiring after two minutes. Cancellation, expiry, replay and cross-project use do not execute the write. UI records rejected approvals.
- **Cancellation/retry:** workspace list/read accept AbortSignal and check cancellation during traversal and I/O; local API aborts on client disconnect. Read-only list/read may retry once after a 100 ms cancellable delay for transient I/O contention. Writes are never retried.
- **Archive:** completed and indexed exact snapshots: v1.6.161, v1.6.162 and v1.6.163 under `docs/retrospective/code-archives/`. The archive README links all three.
- **Validation:** GitHub Actions run `50202323542` completed successfully on Ubuntu and Windows. Both passed TypeScript validation, every configured regression suite (including project tool API, approval flow, planner and cancellation/retry tests), and production builds. Earlier run `50202237968` was cancelled by the subsequent documentation push; it is not counted. Run `50202323542` is the final completed validation evidence. No local Windows desktop/UI runtime acceptance was performed.
- **Protected boundaries:** no new npm dependencies; no models, downloads, runtime folders or transfers changed; no Gina_AI files touched. Existing llama.cpp streaming and voice paths unchanged.
- **Remaining safety boundary:** no model-directed write, shell, arbitrary code, destructive action or external action. The existing reviewed patch UI still requires explicit confirmation and the server's `approved: true` check; adding a one-use server ticket to that separate patch route remains a possible hardening task before expanding patch automation.
- **Next exact action:** review the existing patch preview/apply route and add a project-bound, one-use approval ticket bound to the exact patch and source hashes, with tests for stale hashes, cancellation, replay and non-local requests. Keep automatic tool dispatch read-only. Do not add destructive or external tool families without a separate explicit design and user approval.


## 42. v1.6.164 — Reviewed patch approval tickets (2026-12-18)

- **Risk addressed:** The reviewed patch UI already required a confirmation dialog and the apply endpoint required `approved: true`, but that boolean did not prove the server was applying the exact diff the user reviewed.
- **Prepare:** Added local-only `/api/jinky/workspace/prepare-patch`. Server verifies current file hashes, validates the unified diff against the selected paths, performs `git apply --check` and stores the exact patch and base hashes without writing.
- **Approval:** UI shows exact changed paths and patch SHA-256, then asks the user. Apply endpoint accepts only an approval ID, decision and project ID. Server consumes a two-minute project-bound one-use ticket, rechecks the source hashes and revalidates the stored patch before applying.
- **Cancel/replay/expiry:** Decline consumes the ticket without writing. Expired, replayed, unknown and cross-project tickets are rejected. Stale source hashes abort before applying.
- **Files:** `server/services/jinky-patch-approval-services.ts`, `server.ts`, `src/components/jinky/JinkyServiceWorkspace.tsx`, `tests/jinky-patch-approval.test.ts`, `package.json`, CI workflow, this handover, Phase 23 spec, roadmap, issue/delivery records and exact archive.
- **Dependencies/models/transfers:** none. No Gina_AI files touched. Automatic model tools remain read-only; no shell, arbitrary code, destructive or external tools.
- **Validation:** GitHub Actions run `50203122840` is pending at the time of this checkpoint. No local Windows UI/runtime acceptance performed.
- **Next exact action:** verify CI; if green, continue Phase 23 with typed, capability-specific tools only after reviewing their permission and recovery contracts. Do not add new tool families or external actions without explicit user approval.


## 43. v1.6.164 validation correction

- **CI finding:** Run `50203122840` failed TypeScript validation on both platforms at `JinkyServiceWorkspace.tsx`: activity severity `warning` was not in the component's accepted union.
- **Fix:** Changed the declined-patch activity severity to `normal` in commit `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`. The corrected complete component snapshot is appended to the v1.6.164 archive.
- **Scope:** no approval route, ticket, source-hash, package dependency or test logic changed.
- **Validation:** corrected run pending; no tests beyond TypeScript ran in failed run `50203122840`.
- **Next exact action:** merge the completed archive/docs branch and verify the replacement Ubuntu/Windows run. Fix any further test/build issues before claiming v1.6.164 validated.


## 44. v1.6.164 patch approval validation close-out (2026-12-18)

- **Code commit:** `fcc872f17aa037d4b8885e5f1b3c5deaaa9e2f0a`; activity severity type correction: `2f6cc5107b9d0c29540ac46282341f5fa5c025d3`.
- **Implementation:** Reviewed patches now use a two-minute, project-bound, one-use approval ticket. Prepare verifies selected file hashes, validates the diff and runs `git apply --check` without writing. The UI displays exact target paths and patch SHA-256. Apply consumes the ticket, rechecks base hashes and validates again before applying. Declined, expired, replayed, cross-project and stale-source tickets do not write.
- **Tests:** Added `tests/jinky-patch-approval.test.ts` for exact payload, one-use consumption, project binding, rejection and expiry; added the package script and CI step.
- **Validation:** GitHub Actions run `50203454695` completed successfully on Ubuntu and Windows. Both passed TypeScript, every configured regression suite including the new patch-approval tests, and production builds. Initial run `50203122840` failed only on unsupported activity severity; fixed in `2f6cc5107b9d0c29540ac46282341f5fa5c025d3` and fully revalidated.
- **Dependencies/protected systems:** no package dependency changes, models, downloads, transfers or Gina_AI edits. Existing llama.cpp streaming/voice paths preserved.
- **Archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md` includes complete code snapshots and the corrected UI snapshot; `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md` includes exact active project-record snapshots.
- **Next exact action:** continue Phase 23 by selecting the next narrow typed project capability and documenting its permission, cancellation, resource and recovery contracts before implementation. Automatic model-directed tools remain list/read only; no shell, arbitrary code, destructive or external action.


## 45. v1.6.165 — Bounded GitHub repository activity research (2026-12-18)

- **Starting point:** verified `main` at `056b857e51f886fc1f88213ff92411fd0fa1b405`; branch `phase-23/github-research-activity` created from that head.
- **Scope:** continued the already-approved Phase 23 read-only GitHub repository research. Added activity summaries for up to five recent commits, five open pull requests and five open issues (PR-shaped items excluded from issue results). Included bounded subjects, authors/dates, draft status, labels and GitHub links.
- **Code paths:** `server/services/github-research-services.ts`, `server/services/scraper.ts`, `tests/jinky-github-research.test.ts`. The existing `/github` flow now tells Jinky to explain the activity evidence as well as repository structure and selected files.
- **Safety/limits:** existing HTTPS API client, AbortSignal cancellation, 12-second per-request timeout, 8 MiB response cap, eight selected files/32 KiB each/12,000 source characters, short-lived cache and sensitive-path exclusions remain. Activity lists are capped at five each; issue endpoint items representing PRs are excluded. No clone, code execution, dependency installation, branch mutation, commit, push or repository settings action.
- **Tests:** added pure summary tests for caps, malformed entries, PR exclusion and GitHub link validation. Test suite is already wired into Ubuntu/Windows CI.
- **Dependencies/models/transfers:** none. No Gina_AI files touched; llama.cpp/voice paths untouched.
- **Validation:** not run locally; PR CI pending. No Windows desktop/runtime acceptance claimed.
- **Exact snapshots:** source archive `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md`; documentation archive `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md`.
- **Next exact action:** create the PR, inspect both CI matrix jobs and fix any failures. If green, report the complete file list and ask before merging; keep repository research read-only.


### Handover correction — PR #4 merged during the session

The source/test batch was merged as PR [#4](https://github.com/Whippet-UK/PanelForge/pull/4) at merge commit `36d7b3504472f2ec0335e340b8f3b533940f0c07`. The merge occurred while the documentation/archive follow-up was being prepared on `phase-23/github-research-activity`; the branch is therefore one merge commit behind `main` and contains only the documentation/archive follow-up as its outstanding delta. GitHub Actions run `50204778957` is validating the merged source on Ubuntu and Windows. Do not report it green until the run completes.


## 46. v1.6.165 — PR and CI close-out checkpoint (2026-12-18)

- **Implementation PR:** [#4](https://github.com/Whippet-UK/PanelForge/pull/4) merged at `36d7b3504472f2ec0335e340b8f3b533940f0c07`.
- **Code validation:** PR run `50204726306` passed Ubuntu and Windows. Merge-commit run `50204778957` also passed Ubuntu and Windows, including TypeScript validation, the full configured regression suite (including GitHub research tests) and production builds.
- **Documentation/archive PR:** [#5](https://github.com/Whippet-UK/PanelForge/pull/5) is open and contains only project records, feature catalogue/help, exact source/documentation archives and archive indexing. Latest head: `e338c6db7fe99066da295ae9d8ae863f4c5e7c72`; latest workflow run `50205115878` is pending at this checkpoint.
- **No local validation:** no local test/build or Windows desktop runtime acceptance was performed. CI is the only validation evidence.
- **Next exact action:** check PR #5 workflow run `50205115878` on both platforms, fix any documentation/build checks if needed, then report its status and ask before merging PR #5.


## 47. AI-managed Git delivery rule and PR #5 continuation — 2026-12-18

- **User direction:** The user explicitly instructed that routine Git delivery belongs to the AI agent; they do not want to personally commit, push, open PRs or merge branches. The user said “carry on” after confirming this rule and authorising the outstanding PR #5 merge once checks pass.
- **Rule added:** `AGENTS.md` now requires every AI contributor to own branch/commit/push/PR/check/merge lifecycle, merge passing work to `main`, verify the resulting `main` SHA, and ask only for genuine product/scope/risk decisions or report hard blockers. Routine PR merges are not to be delegated to the user.
- **Branch:** `phase-23/github-research-activity`. New rule commit: `8128ba57b759ccd44d1099a56bd3897592621430`. Follow-up project-record commits were pushed to the same branch: changelog `e61dce974a4e409eb3411aa326e685d1ec88d48a`, issue register `355594a2a093fd6c385f71ab48851cabdf364a0f`, phase delivery log `5cdad843085b3f17707d6656828814d16dba67a2`.
- **PR:** #5, `v1.6.165 project records and exact archives`, remains the documentation/archive delivery PR. The current branch head has moved with these record updates; inspect the latest head and its Actions run before merging.
- **Validation observed:** For commit `8128ba57b759ccd44d1099a56bd3897592621430`, Ubuntu job passed (TypeScript, all configured tests including Jinky GitHub repository research, and production build). Windows job was still in progress at the last check. The prior PR head run `50205205277` was pending and is superseded. Do not treat the updated head as fully green until its Windows job completes.
- **Next action:** Finish the exact-source archive and this handover update, inspect the latest PR #5 head and workflow jobs, resolve any failures, then merge PR #5 once all required checks pass. Verify PR merged and `main` head SHA. Do not ask the user to perform the merge.
- **Scope:** No application code or dependencies/models/downloads changed in this rule update. The existing v1.6.165 implementation in PR #4 remains the already-merged code increment.


## 48. PR #5 merged and main verified — 2026-12-18

- **User instruction:** Routine Git operations are the AI agent's responsibility; the user should not be asked to personally commit, push, create or merge branches/PRs. This is now a mandatory rule in `AGENTS.md` for every AI contributor.
- **Delivery completed:** PR #5 (https://github.com/Whippet-UK/PanelForge/pull/5) was merged by the AI agent. Merge commit: `7a5ebbeb76ac0c77824c60440e72247e2bd4acad`.
- **Validation:** GitHub Actions run `50205923339` completed successfully on both Ubuntu and Windows. TypeScript validation, configured regression tests (including Jinky GitHub repository research), and production builds passed on both platforms.
- **Main verification:** Fetched `AGENTS.md` and `docs/WORK_SESSION_HANDOVER.md` from `main`; both contain the expected v1.6.166 rule and checkpoint. PR #5 is confirmed closed/merged.
- **No runtime claims:** No local Windows desktop runtime acceptance was performed. CI build/test success is not a substitute for user-visible runtime confirmation.
- **Dependencies/assets:** No dependency, model, download, binary or cross-project transfer changes.
- **Next action:** Continue Phase 23 within its approved read-only research scope. The next recommended increment is bounded PR/commit diff inspection and evidence-linked architecture-impact summaries; no repository mutation, code execution or dependency installation is implied.


## 49. Read-only GitHub pull request diff intelligence — v1.6.168

- **Prior delivery closeout:** PR #5 was merged by the agent into main as 7a5ebbeb76ac0c77824c60440e72247e2bd4acad. GitHub Actions run 50205923339 passed on Ubuntu and Windows; both platform TypeScript/test/production-build jobs succeeded. The AI-managed Git delivery rule is present in AGENTS.md on main.
- **User-approved continuation:** Continue Phase 23 advanced repository intelligence within the existing read-only boundary. This increment adds pull-request diff/commit/issue evidence; it does not enable repository mutation or code execution.
- **Working branch:** phase-23/github-pr-review. Current work adds a PR URL parser/inspector, bounded metadata/commit/changed-file/patch/issue summaries, sensitive-path patch withholding, /github PR routing and regression tests.
- **Files changed so far:** server/services/github-research-services.ts; server/services/scraper.ts; tests/jinky-github-research.test.ts; src/data/featureCatalog.ts; docs/project/PROJECT_FEATURE_CATALOG.md; docs/PHASE_23_JINKY_CREATIVE_STUDIO_SPECIFICATION.md; docs/project/BUILD_ROADMAP.md; docs/project/PROJECT_CHANGELOG.md; docs/project/PROJECT_ISSUES_AND_FIXES.md; docs/project/PHASE_DELIVERY_LOG.md; docs/WORK_SESSION_HANDOVER.md.
- **Safety/limits:** At most 12 commit summaries, 30 changed-file summaries, 900 patch characters per file/8,000 total, and six textual issue references. Sensitive paths do not expose patch excerpts. GitHub content is untrusted. No clone, checkout, execution, install, review/comment, commit, push or settings changes. A final prompt-boundary hardening pass escapes any repository-supplied untrusted-context closing delimiter before the text is wrapped for Jinky.
- **Validation:** Final PR-head GitHub Actions run 50207073870 passed on Ubuntu and Windows. Post-merge main run 50207297424 also passed on both. TypeScript validation, configured regression tests (including GitHub research tests) and production builds passed. No local Windows desktop runtime acceptance.
- **Dependencies/assets:** None changed; no models/downloads/transfers.
- **Next action:** Complete exact-source archives and archive index, inspect the resulting diff, then monitor hosted checks. Fix failures before merge. Merge to main once all required checks pass, then verify main head and update this handover. Do not ask the user to merge.


## 50. v1.6.168 GitHub pull request review merged and validated — 2026-12-18

- **PR:** #6 (https://github.com/Whippet-UK/PanelForge/pull/6) merged to main by the AI agent.
- **Merge commit:** 90d753176fcc24f7ec88bda1753072d0f758c01f.
- **Final PR-head validation:** GitHub Actions run 50207073870 passed on Ubuntu and Windows.
- **Post-merge validation:** GitHub Actions run 50207297424 passed on Ubuntu and Windows.
- **Checks:** TypeScript validation, configured regression suites including Jinky GitHub repository research tests, and production builds passed on both platforms.
- **Implemented:** /github accepts PR URLs and provides bounded PR metadata, up to 12 commit summaries, up to 30 changed-file summaries, up to 8,000 characters of patch excerpts, and up to six issue references. Sensitive paths do not expose patch excerpts; repository-controlled closing delimiters are escaped before untrusted-context wrapping.
- **Safety:** Read-only; no clone, checkout, execution, dependency installation, review/comment submission, commits, pushes or settings changes.
- **Runtime limitation:** No local Windows desktop runtime acceptance was performed. CI success does not prove end-user runtime behaviour.
- **Next recommended increment:** Commit-by-commit / branch comparison summaries and stronger architecture impact analysis, remaining read-only and evidence-linked. Do not add repo mutation or code execution without separate approval.


## 51. v1.6.170 — Jinky project-wide operator foundation (2026-12-18)

- **User decision:** The user approved expanding Phase 23 so Jinky can operate all supported PanelForge features from natural-language requests, manage authorised local files/transfers, diagnose and safely recover Git push/pull errors, optimise creative work for measured hardware, and use CUA only as the final implementation stage of this extension.
- **Repository baseline:** main was verified at 83953339338d6b92142bea7b6e53baa8e133a9a6. Working branch: phase-23/jinky-capability-operator.
- **Implemented in source:** Added server/services/jinky-capability-registry.ts with feature registration, metadata discovery, operation resolution and optional live health probes. Registered current PanelForge capabilities in jinky-creative-capabilities.ts, preserving the existing route-planner API. Added jinky-hardware-profile.ts reporting host OS/CPU/RAM and validated client display metrics. GPU/VRAM deliberately remains null/unavailable.
- **Tests added:** tests/jinky-capability-registry.test.ts, tests/jinky-hardware-profile.test.ts; the existing test:jinky-creative-capabilities script now runs all three suites.
- **Not implemented:** automatic model-driven task graphs/execution, live studio health adapters, hardware-aware queue/scheduler, general file edit/move/delete/transfer APIs, Git mutation/error recovery, full studio execution adapters and CUA. The registry is a foundation, not proof these capabilities work end-to-end.
- **CUA design order:** last within this Phase 23 extension; direct feature APIs remain preferred. Candidate native packages require exact version/licence/platform/security review and explicit dependency approval. None installed or downloaded.
- **Sequencing:** Phase 21 local acceptance remains open; Phase 22 remains undecided/unstarted; Phase 24 remains undecided; Video Studio remains last/on standby; licensing remains deferred. This Phase 23 extension does not waive those statuses.
- **Dependencies/transfers:** no dependency or lockfile change, model, download, binary or cross-project transfer. No Gina_AI files touched. Existing llama.cpp and voice paths unchanged.
- **Validation:** No local tests/build run. Hosted Ubuntu/Windows CI pending. No Windows desktop runtime acceptance claimed.
- **Exact next action:** finish exact source/documentation archives and archive index; inspect PR diff; run CI on Ubuntu and Windows; fix failures within scope; merge only when required checks pass and verify resulting main SHA. Then continue with typed task-plan/orchestrator contracts and direct studio service adapters, before file/Git capabilities and final CUA.


### v1.6.170 CI correction — 2026-12-18
- Initial PR run 50216219040 exposed a compatibility regression: registry alphabetical listing changed the existing mixed-deliverable route order. Ubuntu TypeScript and earlier suites passed; the creative-capability test failed.
- Corrected operation resolution to preserve registration order while keeping catalogue listing sorted. Source fix: 048d33d67bd9081071ee75fafb69b96d53e71320. Exact-source archive refreshed: e5b24412d1a67c8f415b097264915f4f70146bb1.
- Corrected-head PR workflow run 50216351173 is pending on Ubuntu and Windows. Do not merge until both jobs pass.

## 52. v1.6.170 close-out and v1.6.171 task-plan continuation — 2026-12-18

### v1.6.170 delivery verified
- PR #7, Phase 23: Jinky capability registry and hardware profile, merged to main as c47b92bb9b25c47daa932826c03344fba86d4eaf.
- Corrected PR-head run 50216470047 and post-merge main run 50216874326 passed on Ubuntu and Windows. Both ran TypeScript validation, configured regression suites and production builds.
- No local Windows desktop runtime acceptance. GPU/VRAM remains unavailable in the initial host profile; no local GPU reading is claimed.

### v1.6.171 current work
- Branch: phase-23/task-plan-contracts, created from verified main at c47b92bb9b25c47daa932826c03344fba86d4eaf.
- Implemented: server/services/jinky-task-orchestrator.ts provides bounded JSON parsing and strict schema-v1 task-plan validation. It checks capability registration/availability, operations, output formats, node IDs, exact-version asset-reference shape, dependency integrity and cycles; returns a stable topological order, approval requirements, warnings and a declared sequential resource envelope.
- Tests: tests/jinky-task-orchestrator.test.ts covers parsing, limits, valid ordering, permission review, deferred/unknown capabilities, unsupported formats, dependency failures/cycles and exact-version reference validation including null input.
- Boundary: This is a plan preview/validator only. It does not execute nodes, call engines, run health probes, reserve resources, grant permissions, resolve asset references, mutate files, transfer assets, perform Git writes or invoke CUA.
- Files changed: server/services/jinky-task-orchestrator.ts, tests/jinky-task-orchestrator.test.ts, package.json, this handover, Phase 23 specification, roadmap, changelog, issue register, phase delivery log, feature catalogue, archive index and the v1.6.171 exact-source/documentation archives.
- Dependencies/transfers: none. No models, downloads, binaries, package additions, lockfile changes, external transfers or Gina_AI edits. Existing Jinky inference/streaming and voice paths unchanged.
- Validation: No local test/build run. Hosted Ubuntu/Windows CI pending. No Windows desktop runtime acceptance.
- Next exact action: inspect the complete v1.6.171 diff and archive snapshots, verify both CI jobs, correct any failures, then merge only after both platforms pass and verify the resulting main SHA. Next implementation increment: the first direct, non-destructive studio service adapter with typed input validation, cancellation/progress and error reporting. Keep task execution approval-gated; file/Git operations follow later and CUA remains the final stage.

## 53. v1.6.172 — first direct studio adapter

- **Branch:** `phase-23/comfyui-readonly-adapter-clean`, based on verified `main` after PR #8 merge (`40d0a263fd0f3c481b627c78675b896677f08b8b`).
- **Implemented:** `server/services/jinky-studio-adapters.ts` provides read-only ComfyUI inspection of `/system_stats` and `/object_info/CheckpointLoaderSimple`; typed result/error contracts, URL validation, progress stages, caller cancellation and bounded timeout.
- **Integration:** `GET /api/image-studio/adapter/inspect` is local-only and aborts the upstream operation when its response closes. `image-studio` capability exposes the adapter as a health probe; the task-plan validator does not invoke it.
- **Tests:** `tests/jinky-studio-adapters.test.ts` covers origin validation, read-only request URLs, model sorting, GPU metadata, upstream errors, malformed model responses, timeout, pre-request cancellation and in-flight cancellation.
- **Boundary:** No generation, prompt queueing, file upload, VRAM purge, model mutation, output creation or execution scheduling. Existing Image Studio generation remains on its established route. No dependency or lockfile change.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test or Windows runtime acceptance claimed.
- **Next:** verify CI, inspect PR review and merge only after both platforms pass. Then add a separately approval-gated generation operation that reuses the existing Image Studio input validation, cancellation and output pipeline; do not let a validated plan bypass the user-facing generation controls.


## 54. v1.6.173 — approval-gated task execution contract

- **Branch:** `phase-23/approval-gated-task-execution`, based on verified main after PR #10 merge (`4b3f55b03ecf6fe9f396ea35097bd4294ef9d299`).
- **Implemented:** `server/services/jinky-task-execution.ts` revalidates task plans, enforces exact approvals for every non-read node, requires direct registered service executors, performs live capability health preflight, and executes sequentially in dependency order.
- **Safety:** Dependency outputs are passed to later nodes; progress is structured; cancellation and a failed node stop subsequent dispatch. No retries or parallel dispatch. Missing handlers fail closed.
- **Not enabled:** No image-generation executor or user-facing execution trigger is registered. Existing Image Studio generation remains on its established route and controls; the next increment must reuse that route's validation, cancellation and output handling.
- **Tests:** `tests/jinky-task-execution.test.ts` covers approval enforcement, dependency order/output passing, fail-stop behavior, health preflight, preview tampering, cancellation and missing executor handling. Added `npm run test:jinky-task-execution` to the Ubuntu/Windows workflow.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test, live ComfyUI generation or Windows runtime acceptance claimed.
- **Next:** validate the new tests on both platforms, then integrate a user-confirmed image-generation adapter into the existing Image Studio pipeline. Do not bypass the existing UI generation controls or silently start GPU work.


## 55. v1.6.174 — server-side task approval gateway

- **Branch:** `phase-23/server-task-approval-gateway`, based on verified main after PR #11 merge (`6a30e6018d17fcf2c9f857513bd67cc3707fb204`).
- **Implemented:** `server/services/jinky-task-approval-services.ts` stores sanitized validated previews in short-lived, one-use tickets. `server/services/jinky-task-services.ts` exposes local-only prepare/approve routes and delegates approved plans to the existing sequential executor.
- **Approval boundary:** The client submits a ticket ID and explicit boolean decision only. Approved node IDs are derived from server-held preview state. Expired, unknown, declined and replayed tickets cannot execute.
- **Execution boundary:** Request disconnect aborts execution; actual preflight/running/completion/failure progress is written to the existing debug activity log. No executor is registered in this increment, so unsupported operations fail closed and no studio generation starts.
- **Tests:** `tests/jinky-task-approval.test.ts` covers ticket lifecycle. Added `npm run test:jinky-task-approval` and a dedicated Ubuntu/Windows workflow step.
- **Dependencies/transfers:** No dependency or lockfile changes, no models/downloads, no external transfers and no Gina_AI changes.
- **Validation:** Hosted Ubuntu/Windows CI pending; no local build/test or Windows desktop runtime acceptance claimed.
- **Next:** operation-specific bounded task inputs; first direct Image Studio adapter reusing the existing generation route and its validation/cancellation/output handling; user-facing plan review and explicit approval; then measured resource scheduling, safe managed-file/transfer operations, Git delivery/recovery and final-stage CUA. Keep existing Phase 21/22/Video Studio/Phase 24 gates unchanged.


## 56. v1.6.175 — first approval-gated Image Studio operation

- **Branch:** `phase-23/image-studio-task-adapter`, based on verified main after PR #12 merge (`bed27d00ecd120ba8092635bc0bf31793bb41875`).
- **Previous milestone verified:** PR #12 merged as `bed27d00ecd120ba8092635bc0bf31793bb41875`. PR-head run `50221493189` and post-merge main run `50221674375` both passed Ubuntu and Windows TypeScript, configured regression suites and production builds.
- **Implemented in this branch:** Task nodes now include bounded plain-JSON operation inputs; approval tickets preserve the exact reviewed inputs. Added `image-studio:generate` as an approval-required operation and registered a direct adapter that reuses `POST /api/image-studio/generate` and `POST /api/image-studio/cancel`.
- **Safety:** One image per task; prompt and optional negative prompt bounded; dimensions 256–1536 in multiples of eight; steps 1–50; CFG 1–25; optional safe seed/sampler/scheduler; automatic VRAM purge is forced off. The adapter accepts loopback HTTP only, rejects untrusted input keys and oversized output responses, and propagates cancellation to the existing Image Studio cancel endpoint.
- **UI:** The creative route planner now offers plan preparation for Image Studio when that capability is suggested. It displays exact prompt/settings/resource metadata and requires an explicit Approve and generate action. It previews the returned PNG and provides a save link. Suggestion/preparation alone never starts GPU work.
- **Tests:** Added `tests/jinky-image-studio-task-adapter.test.ts`; extended task-plan, ticket and adapter tests. Dedicated test script/CI step added.
- **Not yet implemented:** Publish returned images into the shared Creative Asset Registry; stream detailed Image Studio per-step telemetry into Jinky Agent Flow; actual hardware-aware resource scheduling; other studio executors; general file/transfer APIs; Git mutation/recovery; final-stage CUA.
- **Dependencies/transfers:** No dependency/lockfile changes, models/downloads, external transfers or Gina_AI changes.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live ComfyUI generation or local Windows UI runtime acceptance claimed.
- **Next:** validate this increment, then publish generated outputs as exact-version shared assets with provenance and hash verification. Add resource preflight/scheduling and real per-step progress before enabling additional heavy creative executors.


### v1.6.175 API test extension
- Added `tests/jinky-task-services.test.ts` to exercise the actual local HTTP prepare/approve endpoints, including one-use replay rejection and missing-executor fail-closed behaviour. Added `npm run test:jinky-task-services` and its Ubuntu/Windows CI step. This test does not start ComfyUI or perform image generation.


### UI reachability correction
- Mounted `JinkyCreativeRoutePlanner` from the Jinky chat message renderer for completed image/artwork-related turns. The panel is now reachable in the actual workspace rather than only existing as an unreferenced component. `src/components/jinky/JinkyServiceWorkspace.tsx` is included in the v1.6.175 exact source archive.


## 57. v1.6.176 — shared asset registration for generated PNGs

- **Branch:** `phase-23/creative-asset-output-registration`, based on verified main after PR #13 merge (`56ce31312282b3ebb5a3c368c2cde1b09e796a23`).
- **Previous milestone:** PR #13 merged to main. PR-head run `50222635900` passed Ubuntu/Windows TypeScript, all configured tests and production builds. Post-merge main CI pending.
- **Implemented:** `registerCreativeAssetBuffer` writes a generated PNG into unique registry-managed storage, validates signature and 18 MB limit, enforces realpath containment, registers SHA-256 and returns a public exact-version record. The Image Studio task adapter validates/decode its PNG data URL and includes the shared asset record/reference in the task result.
- **UI:** Jinky displays the exact asset ID/version and SHA-256 alongside the generated preview/save link.
- **Safety:** No overwrite, no arbitrary path, no project auto-link, no licence assertion. Asset licence status is explicitly unverified. Existing project-link API remains an explicit separate action.
- **Tests:** Added `tests/creative-asset-buffer.test.ts`; extended adapter tests; added `npm run test:creative-asset-buffer` and Ubuntu/Windows workflow step.
- **Next:** Add explicit project pinning from the result panel, then detailed Image Studio progress telemetry and measured hardware-aware scheduling. Continue managed file/transfer, Git delivery/recovery, remaining studio adapters and final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live engine generation or downstream studio consumption claimed.


## 58. v1.6.177 — explicit project pinning of generated assets

- **Branch:** `phase-23/project-asset-linking-ui`, based on verified main after PR #14 merge (`bd467382edf364e60eac846a51acc313eaaa52c2`).
- **Previous milestone:** PR #14 merged. PR-head run `50223350717` passed Ubuntu and Windows TypeScript, configured tests and production builds. Post-merge main CI pending.
- **Implemented:** The Jinky result panel receives `activeProject.id`. After generated output is registered in the shared asset registry, the user can separately click "Link this exact version to active project". The API call uses the exact asset ID/version.
- **Consent boundary:** Asset generation/registration does not silently alter project metadata. Project linking is independent and explicit. If no project is active, the UI states that the asset remains global.
- **Tests:** Existing `tests/jinky-project-services.test.ts` covers exact-version linking, listing and preservation of shared asset/source bytes when unlinking. No new server test needed for this UI-only integration.
- **Next:** detailed Image Studio progress in Agent Flow; authoritative GPU/VRAM telemetry and resource scheduling; managed file/transfer operations; Git delivery/recovery; remaining studio adapters; final-stage CUA.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live ComfyUI or Windows desktop UI runtime acceptance claimed.


## 59. v1.6.178 — measured task resource preflight (2026-12-18)

- **Branch:** `phase-23/measured-resource-preflight`, based on verified main `b974f802643e459ee74b05ff90ff5612c9b33a90` (after PR #15).
- **Implemented:** Added fresh measured RAM preflight and conditional authoritative VRAM checks before task dispatch. RAM headroom uses the greater of 1.5 GB or 12% total-memory reserve. Resource insufficiency blocks before executor invocation; unknown/stale GPU/VRAM remains unknown with warnings. Non-sequential plans fail closed. Execution results include the resource assessment.
- **Tests:** Added deterministic scheduler tests for adequate RAM/unknown VRAM, RAM shortage, known VRAM shortage, stale measurements and non-sequential plans; wired into Ubuntu/Windows CI.
- **Not claimed:** No memory reservation, concurrent queue, live GPU/VRAM provider, live ComfyUI generation or Windows desktop runtime acceptance.
- **Next:** Build an observable Agent Flow event stream for real task stages and Image Studio generation progress. Then connect authoritative GPU/VRAM measurements and implement managed file/transfer safety, Git delivery/recovery and additional studio adapters before the final CUA stage.
- **Validation:** PR-head CI pending. Do not merge until both Ubuntu and Windows checks pass; verify post-merge main CI.


## 60. v1.6.179 — live task progress and Agent Flow foundation (2026-12-18)

- **Branch:** `phase-23/live-task-progress-agent-flow`, based on verified main after PR #16 merge (`a1b901035d6a62258ba7d25597ea6afdf59779b7`).
- **Implemented:** Local `POST /api/jinky/tasks/approve/stream` emits actual task preflight/progress/completion/failure events as SSE. Existing JSON approval route remains. Client disconnect aborts task execution and the active adapter. Jinky creative panel renders a real event timeline and Stop task control.
- **Tests:** Extended task-services HTTP integration coverage with a registered test capability/executor; verifies streamed preflight, executor progress and final output.
- **Not claimed:** No full multi-agent canvas, persistent job queue/recovery, live ComfyUI generation or local Windows UI acceptance.
- **Next:** Complete the multi-node Agent Flow view and durable job lifecycle; then continue remaining direct studio adapters, managed file/transfer operations and Git delivery/recovery before final-stage CUA.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 61. v1.6.180 — live ComfyUI VRAM resource probe (2026-12-18)

- **Branch:** `phase-23/comfyui-vram-resource-probe`, based on verified main after PR #17 merge (`1baecf914b85c28eb822bf692ff7199ebd3ff885`).
- **Implemented:** Added optional capability-specific resource probes. Image Studio reads actual GPU name/total/free VRAM from the existing read-only ComfyUI `/system_stats` adapter during execution preflight. Known insufficient free VRAM blocks dispatch; absent data stays unknown. Host RAM preflight remains in place.
- **Tests:** Verify Image Studio exposes the resource probe and an injected low-VRAM reading blocks before the executor runs. Existing scheduler tests cover unknown/stale and capacity conditions.
- **Not claimed:** No live local ComfyUI/GPU reading, multi-GPU selection, SD WebUI/ACE-Step/Blender probes or concurrent job reservation.
- **Next:** Add engine-specific resource probes for the remaining GPU studios, then persistent resource-aware job lifecycle/queue and further direct adapters.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 62. v1.6.181 — persistent task history (2026-12-18)

- **Branch:** `phase-23/persistent-task-history`, based on verified main after PR #18 merge (`e85182b5da8b93ad919942b601708072bc4644ec`).
- **Implemented:** Approved task execution now creates a UUID record before dispatch; progress and terminal state are persisted. Local list/detail endpoints expose recent job history. Jinky creative panel displays the recent list and refreshes after completion/failure.
- **Storage/data minimisation:** Default `server/storage/jinky-task-jobs` (configurable via `JINKY_TASK_HISTORY_DIR`); max 100 records, 300 events/job; running jobs are not pruned. Stores generic task/capability/node metadata and stage events, not prompt/input payloads, base64 previews or generated bytes.
- **Tests:** Added store tests for concurrent ordered events, completion, local listing and data minimisation; extended HTTP test for SSE completion/history retrieval. CI command added for both platforms.
- **Not claimed:** No background queue, process-restart resumption, stale-running reconciliation or cross-process locking.
- **Next:** Implement stale-job recovery/cancellation reconciliation and multi-node Agent Flow graph presentation; then continue remaining studios and file/Git operations.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 63. v1.6.182 — interrupted task reconciliation (2026-12-18)

- **Branch:** `phase-23/task-history-reconciliation`, based on verified main after PR #19 merge (`eb184adc111bf47f66fd379be1918d2c9c694415`).
- **Implemented:** Persistent task records now include the originating server PID. A record still marked running from a different process is marked failed with `server-restarted` when read; the terminal event says final engine state could not be confirmed and tells the user to inspect the studio before retrying.
- **Safety:** No automatic retry, no process kill, no output deletion and no claim that the external engine was cancelled. Current-process running jobs remain running.
- **Tests:** Added a persisted previous-process fixture and assertions for failed status, error code and recovery event.
- **Not claimed:** No background task continuation, engine restart recovery, multi-process queue lock or resource reservation.
- **Next:** Add engine-specific recovery status where supported; continue the multi-node Agent Flow canvas, remaining studio adapters and managed file/Git workflows.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 64. v1.6.183 — Agent Flow dependency graph canvas (2026-12-18)

- **Branch:** `phase-23/agent-flow-graph-canvas`, based on verified main after PR #20 merge (`76a567888c22055546eedb851428f5ef7685d34e`).
- **Implemented:** Read-only SVG DAG canvas with deterministic left-to-right dependency layers, explicit edges, background pan, zoom/reset and node statuses driven by real SSE events. Integrated into the Image Studio approval preview.
- **Tests:** New pure layout tests cover dependency layers, sibling rows, fan-in edges, empty plans and unknown dependencies; test script added to both-platform CI.
- **Not claimed:** No graph editing/reconnection, multi-node natural-language planner UI, specialist role planner, resource lanes, replay or visual browser/desktop acceptance. Current planner still constructs a single Image Studio node.
- **Next:** Add multi-node plan authoring/approval and specialist role planning; then broaden studio adapters and file/Git workflows.
- **Validation:** PR-head Ubuntu/Windows CI pending. Merge only after both platforms pass and verify post-merge main CI.


## 65. v1.6.184 — exclusive GPU task leases

- **Branch:** `phase-23/exclusive-gpu-lease`, based on verified main after PR #21 / v1.6.183 mainline (`e39169fec655af823c842e69b2202a68fb4f5dad`).
- **Implemented:** Added `acquireJinkyExclusiveGpuLease` in the existing resource scheduler. Exclusive-GPU task nodes acquire a process-wide FIFO lease before their executor is invoked and release it in `finally`.
- **Cancellation/timeout:** Waiting nodes emit progress, use the existing abort signal to leave the queue, and time out after ten minutes with `resource-unavailable`. CPU/non-exclusive tasks bypass the queue.
- **Tests:** Scheduler FIFO ordering, cancelled waiters, non-GPU independence and task-executor integration.
- **Safety limit:** Process-local coordination only. Multiple PanelForge processes and external GPU consumers are not locked. Existing ComfyUI resource probe and measured host RAM preflight are unchanged.
- **Next:** provider-level GPU reservation/queue status if the engine exposes it; multi-node Agent Flow authoring/specialist roles; remaining studio adapters and managed file/Git workflows.
- **Validation:** Hosted Ubuntu/Windows CI pending; no live GPU generation claimed.


## 66. v1.6.185 — user-authored multi-step Agent Flow

- **Branch:** `phase-23/multi-node-agent-flow-planning`, based on main after PR #23 merge (`0fc64631f002f39be3c22dbb137ccf0faa774007`).
- **Implemented:** Added `createJinkyImageStudioTaskPlan`, a pure bounded builder for one-to-four sequential Image Studio nodes. Every step receives a stable ID and explicit dependency on the preceding node.
- **UI:** Jinky now provides an editable list of individual image prompts, add/remove controls, and a full graph/prompt review before plan-level approval. The Agent Flow canvas displays the real dependency chain and progress.
- **Execution:** Reuses the existing server validation, one-use approval ticket, Image Studio executor, resource/health preflight, cancellation and asset registration. Node results are aggregated in the UI. Job history uses the reviewed plan summary.
- **Tests:** New pure plan-builder tests cover default values, dependency order, prompt trimming and one-to-four/6000-character bounds. Added dedicated Ubuntu/Windows CI step.
- **Limit:** Specialist role proposals, arbitrary graph editing/reconnection and multi-studio task execution are not included. Only registered direct executors can run; unsupported nodes fail closed.
- **Next:** specialist-role proposals as inert validated graph data, then more direct studio executors with independent approvals/tests; graph editing; managed file/Git workflows.
- **Validation:** hosted Ubuntu/Windows CI pending. No live ComfyUI generation or visual desktop runtime acceptance claimed.


## 67. v1.6.186 — approved, version-backed workspace editing

- **Branch:** `phase-23/approved-workspace-editing`, based on main after PR #24 merge (`4116101b8ef6dda14853d4fef861c62ac11adc5a`).
- **Implemented:** Added `workspace.update` to the explicit project-tool allowlist. It requires a relative managed text path, replacement text under 128 KB and the SHA-256 returned by the current file preview.
- **Approval:** Update preparation stores a one-use project-bound ticket. Direct `tools/run` writes remain forbidden. User approval is required before execution.
- **Versioning:** Existing text is copied into `history/workspace-versions/<uuid>.json` with the prior SHA-256 before a staged file is atomically renamed into place. Stale hashes reject without overwriting. Same-file writes are serialized within the server process.
- **UI:** Workspace Browser now offers an Edit with backup action and a confirmation showing the path, size and current hash. Truncated large-file previews are not editable.
- **Archive:** Project backup/restore validates version-record identity/content/hash and remaps the project ID on restore.
- **Safety:** Sensitive credential/key names are hidden from listing and blocked for read/create/update. No deletion, move, rename, shell or transfer was introduced.
- **Tests:** Workspace version backup, stale-hash, cancellation, tool-runner dispatch, explicit approval API, sensitive path exclusion and backup/restore.
- **Next:** approved copy/move/rename and quarantine delete, then folder grants and upload/download; Git delivery/recovery; final CUA stage.
- **Validation:** hosted Ubuntu/Windows CI pending; no Windows UI runtime acceptance claimed.


## 68. v1.6.187 — approved no-overwrite workspace copy

- **Branch:** `phase-23/approved-workspace-copy`, based on main after PR #25 merge (`decfe5abfa719dc6f17b5d8f5d4aa5d33f541a1c`).
- **Implemented:** Added `workspace.copy` to the explicit project-tool allowlist. It accepts source path, destination path and the source preview SHA-256. The server verifies the hash during preparation and again when executing the one-use approval.
- **Semantics:** Source remains unchanged. Destination parent must exist. Destination is opened with exclusive create-only semantics; existing content is never overwritten or removed. Partial cleanup only applies after this operation created the file.
- **UI:** Workspace Browser offers a copy destination field and explicit confirmation with source/destination/size/hash.
- **Safety:** Text files only, allowlisted extensions, 128 KB, sensitive credential/key exclusions, realpath/symlink containment, no automatic retries.
- **Tests:** Copy function, stale source, same path, existing destination, tool runner and API approval.
- **Next:** move/rename with recoverable source version, quarantine delete/restore, folder grants and transfer capabilities.
- **Validation:** hosted Ubuntu/Windows CI pending; no Windows desktop runtime acceptance claimed.


## 69. v1.6.188 — approved managed workspace move and rename

- **Branch:** \`phase-23/approved-workspace-move-rename\`, based on main after PR #26 merge (\`cd3bb7b9eba913f1670b80fbb6706dfb21ec8f8b\`).
- **Implemented:** Added \`workspace.move\` and \`workspace.rename\` to the project-tool allowlist and the Workspace Browser.
- **Approval:** Both actions require a local-only, project-bound, one-use ticket. The request includes source path, destination path and the current preview SHA-256. Preparation checks the source preview; execution checks again.
- **Semantics:** Move may target another existing folder. Rename must remain in the current folder. Destination creation is exclusive and never overwrites. Source inode/content are rechecked before unlink; if verification fails, original source is retained.
- **Limits:** Allowlisted regular text files under 128 KB, same managed project workspace, existing destination parent, no symlinks/directories/sensitive paths/hidden/parent/absolute paths.
- **PR history:** PR #9 was superseded by merged #10; #22 was intentionally superseded by later resource scheduler work; #26 merged approved copy; duplicate draft #27 was closed before merge and replaced by this branch.
- **Next:** quarantine delete/restore with explicit approval, retention and durable recovery. No permanent or recursive delete.
- **Validation:** Hosted Ubuntu/Windows PR CI pending.


## 70. v1.6.189 — approved reversible workspace quarantine and restore

- **Delivery:** Merged to main via PR #30 as `fb28ae94794155bf0661b05504ab8500285cc4d2`; branch `phase-23/workspace-quarantine-restore-mainline` was based on main after PR #28 merged as `fa05b7e9dace1e938c18bfa7728cb9f14ccf8762`.
- **Implemented:** Added \`workspace.quarantine.list\`, \`workspace.quarantine\` and \`workspace.restore\`; Workspace Browser now lists recoverable records and exposes explicit quarantine/restore confirmations.
- **Approval:** Quarantine and restore require separate local-only, project-bound, one-use approval tickets. Direct run remains read-only except for listing quarantine metadata.
- **Durable record:** UTF-8 contents plus record UUID, project UUID, original relative path, timestamp, mode, size and SHA-256 are stored in \`history/workspace-quarantine\` before the source is unlinked.
- **Restore:** Revalidates project/schema/hash; requires the original parent folder to exist; creates the original file exclusively; never overwrites; removes metadata only after content verification.
- **Bounds:** Regular allowlisted UTF-8 text files under 128 KB; max 500 records per project. No permanent/recursive/directory deletion.
- **Portable backup:** Archive validation includes quarantine record path, project identity, mode, size and SHA-256. Import remaps the project ID before persisting records.
- **PR history:** PR #26 delivered workspace copy; #27 was a duplicate draft closed before merge; PR #28 delivered move/rename; PR #29 was a stacked duplicate closed after #28 merged; PR #30 delivered quarantine/restore and is merged to main.
- **Next:** Explicitly granted folder creation, then bounded import/export; keep external transfer and shell access excluded until separately designed and approved.
- **Validation:** Hosted Ubuntu and Windows CI passed on run 50235806858; no separate interactive Windows desktop runtime acceptance is claimed.

 
## 71. v1.6.190 — approved managed workspace folder creation

- **Delivery:** Merged to main via PR #31 as `fd924ce3c3fdc8d1a61a51d6800728469f3a1223`; feature branch `phase-23/approved-workspace-folder-creation` was created from main at `59d6044406376397f57d8c2e9ad38c8848c9819e` (PR head `4b960dfdc7e8652e16a0f42462dee40b33cdc417`).
- **Implemented:** Added `workspace.mkdir` to create exactly one new managed workspace folder. The parent must already exist; no recursive creation; existing folders are not reused.
- **Approval:** Folder creation is local-only, project-bound and one-use approval-gated. Direct `tools/run` execution remains denied for writes.
- **Path safety:** Relative paths only; hidden, parent, absolute, sensitive, reserved build/cache, Windows device names and trailing-dot/space segments are rejected. Parent containment rejects symlinks and escape from the managed workspace.
- **Discovery:** `workspace.list` returns folders plus files with a combined 500-entry/five-level bound; Workspace Browser displays empty folders and exposes a clear create-folder explanation and confirmation.
- **Portable backups:** Added optional validated `folders` metadata to the project ZIP manifest. Empty workspace folders survive backup/restore; earlier schema-version-1 archives without this field remain compatible. Import validates folder paths, collisions and bounds.
- **Tests added:** Folder primitive/listing, reserved-path validation, runner dispatch, direct-write denial, local one-use API approval and replay rejection, plus empty-folder archive round trip.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `server/services/jinky-project-archive-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, and the four relevant Jinky workspace/project test files.
- **Exact archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.190.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.190.md`; indexed in the archive README.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace/approval and project archive regression suites, configured API tests and production build: [run 50237681979](https://github.com/Whippet-UK/PanelForge/actions/runs/50237681979). No separate interactive Windows desktop runtime acceptance is claimed.
- **Next:** Bounded workspace file import/export with strict formats, size limits, checksums and explicit approval. External network transfer and shell access remain excluded pending separate design.

 
## 72. v1.6.191 — approved bounded workspace text import and export

- **Delivery:** Merged to main via PR #32 as `0482e417dcb49af5019469f6d6cc85765cc842b9`; feature branch `phase-23/approved-workspace-text-import-export` was created from main at `38ea5e82c5bd936841f267b74c88dbacd3d6f55d` (PR head `3747083eed8cc690f65ed8510ba4ab9cbea7bef9`).
- **Implemented:** Added `workspace.import` for user-selected local UTF-8 text files up to 128 KB and `workspace.export` for user-initiated local downloads of bounded text files.
- **Import approval:** Import requires a local-only, project-bound, one-use approval. The summary contains destination path, exact byte size and SHA-256. Destination must be a validated relative workspace path with an existing parent; creation is exclusive and never overwrites.
- **Export integrity:** Export is read-only and local-only. Server requires the preview SHA-256 to match the current bytes; browser independently verifies the digest before downloading.
- **Boundaries:** Allowlisted text extensions only; reject invalid UTF-8, oversized files, hidden/sensitive/parent/absolute paths, Windows device names, trailing-dot/space segments and symlinks. Browser file picker/download only; no external transfer service, arbitrary local path access, binary/media import, shell or executable code.
- **Tests added:** Runner schema/size/UTF-8 checks, create-only import, exact export content/hash, direct import denial, local export route and one-use approval/replay rejection.
- **Files:** `server/services/jinky-workspace-tools.ts`, `server/services/jinky-tool-runner.ts`, `server/services/jinky-project-tool-services.ts`, `src/components/jinky/JinkyWorkspaceBrowser.tsx`, `tests/jinky-tool-runner.test.ts`, `tests/jinky-project-tool-services.test.ts`.
- **Exact archives:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.191.md` and `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.191.md`; index update pending in the archive README.
- **Validation:** Hosted PanelForge validation passed on Ubuntu and Windows, including TypeScript, workspace path/runner/API tests, configured Jinky API suites and production build: [run 50239843875](https://github.com/Whippet-UK/PanelForge/actions/runs/50239843875). No separate interactive Windows desktop runtime acceptance is claimed.
- **Next:** Design bounded Git delivery/recovery around reviewable diffs and explicit per-operation approval. Keep push, merge, branch deletion and remote mutation gated; no model-generated shell or arbitrary command execution.


## 73. v1.6.192 — Jinky local Git repository binding and read-only preflight

- **User instruction:** The user asked to continue building PanelForge. The repository's latest approved next action was Phase 23 Git delivery G1; this increment implements only G1.
- **Verified baseline:** `main` was `bf6c3b5e897595034075fc9d9be8e132900b8965` (2026-12-18, Phase 23 Git delivery/recovery plan). Working branch: `phase-23/jinky-git-readonly-preflight`. Source hardening and documentation head before archive refresh: `c111ac60fbcea2c848a8a5516a839dd881be8f5c`.
- **Implemented in source:** Separate project-bound local Git binding registry; local-only bind/read/preflight/unlink endpoints; fixed-executable, fixed-argument `execFile` Git inspection; bounded command time/output/concurrency and client-disconnect cancellation; disabled terminal prompts and global/system Git config; redacted remote URLs; path allowlist and sensitive/application-folder exclusions; no-overwrite repository file semantics because G1 does not write to the repository.
- **UI:** Added Local Git repository panel to Project Workspace. It reports branch/HEAD, remote/upstream, local change counts, ahead/behind when locally available, shallow state and merge/rebase/cherry-pick state. Protection/remote permission are explicitly Unknown. Actions are recorded in project history and the panel Live Action Feed supports Clear and Collapse/Expand.
- **Exact paths:** `.env.example`, `.gitignore`, `.github/workflows/panelforge-validation.yml`, `package.json`, `server.ts`, `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `src/components/jinky/JinkyProjectManager.tsx`, `src/data/featureCatalog.ts`, `tests/jinky-git-repository-services.test.ts`, `docs/PROJECT_OVERVIEW.md`, `docs/project/PROJECT_FEATURE_CATALOG.md`, `docs/PHASE_23_GIT_DELIVERY_IMPLEMENTATION_PLAN.md`, `docs/project/BUILD_ROADMAP.md`, `docs/project/PROJECT_CHANGELOG.md`, `docs/project/PHASE_DELIVERY_LOG.md`, this handover and v1.6.192 archives/index.
- **Safety boundary:** No fetch, checkout, stash, stage, commit, push, PR, merge, reset, clean, branch deletion, hooks, shell or model-generated commands. GitHub research remains separate and read-only. G2–G4 remain unimplemented.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** Ubuntu TypeScript, full test suite (including G1) and production build passed. Windows TypeScript passed; the G1 bind test initially returned HTTP 400 on Windows because the global Git config null-device path differed; the runner now uses the Windows `NUL` device, and a test diagnostic now runs the same Git environment from the canonical repository path to isolate any remaining Windows-specific failure. No local lint/build or Git service test was run in this workspace. Actual Windows desktop runtime acceptance remains outstanding.
- **Next action:** Finish exact-source archives/index, open a PR against `main`, monitor both Ubuntu and Windows CI, fix any failures within G1 scope, and merge only after required checks pass. Then request/perform the documented actual-Windows acceptance of Git executable discovery, user-selected folder binding and redaction before treating G1 as fully accepted. Only after G1 acceptance should G2 diff review/staging be considered.


## v1.6.193 — G1 follow-up checkpoint (2026-12-18)

- **Repository/branch:** Whippet-UK/PanelForge, feature branch phase-23/jinky-git-readonly-preflight, PR #35. Base main at the approved G1 checkpoint bf6c3b5e897595034075fc9d9be8e132900b8965.
- **Starting evidence:** PR #35 implemented G1 repository binding and read-only preflight. Its hosted Ubuntu and Windows CI run 50254367595 passed TypeScript, the dedicated Git preflight test, configured regression suites and production build before this follow-up.
- **Review finding 1:** The first Git panel feed did not fully meet AGENTS.md's project-wide Live Action Feed contract. Updated JinkyGitRepositoryPanel.tsx to append chronological entries and show real active stage, elapsed time measured from request start, severity, expandable details, Clear and Collapse/Expand.
- **Review finding 2:** An unrecognised Git remote transport could fall through to raw-string display. Updated redactRemote to allowlist HTTP(S), SSH and Git schemes and use a generic redacted label for unsupported/malformed values. Added a custom-transport token-query regression test.
- **Files changed in this follow-up:** server/services/jinky-git-repository-services.ts, src/components/jinky/JinkyGitRepositoryPanel.tsx, tests/jinky-git-repository-services.test.ts, roadmap, changelog, issue register, delivery log, this handover, and exact-source archives/index.
- **Scope:** G1 only; local-only and read-only. G2 diff preparation, G3 remote delivery and G4 recovery remain unimplemented. No new dependencies, models, downloads, binaries or cross-project transfers. Gina_AI and local model files untouched.
- **Validation:** Follow-up PR CI is pending; prior passing run does not validate these later commits. No local lint/build or actual Windows desktop runtime acceptance performed. Actual Windows acceptance remains required before G1 is treated as fully accepted.
- **Concurrent PR:** PR #34 is a competing G1 implementation with a much broader 357-commit/46-file diff containing unrelated CUA and expanded Git delivery code beyond the approved G1 boundary. PR #35 is the intended narrow G1 delivery. Do not merge PR #34; close it as superseded after verifying PR #35 remains intact.
- **Next action:** Check PR #35's latest Ubuntu/Windows CI, review the updated source and test, close PR #34 as superseded, then merge PR #35 only when required checks and project delivery gates are satisfied. Keep actual Windows runtime acceptance visible as outstanding. Begin G2 only after G1 acceptance.

### v1.6.193 delivery housekeeping
- Closed PR #34 as superseded after confirming its 357-commit/46-file diff included unrelated CUA and Git mutation features beyond the approved G1 boundary.
- PR #35 is now the sole open G1 delivery. The previous follow-up CI run 50255784882 was cancelled when the branch was updated; no passing CI claim is made for the latest head `1f41644eb40b6ab54c356560f3bc82bcec6162d8`.
- **Next:** Obtain a fresh passing Ubuntu/Windows CI run for the latest PR head, then continue through the documented actual-Windows acceptance gate.

- **Privacy hardening:** Removed the absolute repository path from the persisted git.repository.linked project-history event. Portable project backups now retain only repository name, opaque identity, selected remote name and read-only status; the actual path remains in the local-only binding registry/UI.


## Current G1 delivery state — 2026-12-18

- PR #34 is closed as superseded; PR #35 is the sole open G1 pull request.
- Latest PR #35 head: 28c40fbe31c23d5f87b0f1c3d9803896b4983b90. The earlier run 50255784882 was cancelled after subsequent branch updates; no CI run is associated with the latest head, so do not merge or claim validation yet.
- G1 follow-up now includes chronological timed activity feed, fail-closed remote URL redaction (including scp-style hostnames) and removal of absolute local paths from portable project-history events.
- The exact v1.6.193 code and documentation archives include the latest source/docs. Fresh Ubuntu/Windows CI and actual Windows desktop acceptance remain outstanding.

## Current verified delivery state — v1.6.194 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`, branch `main`, G1 merge commit `453e86671df922c56601b46ffd930e1a35abaad9`.
- **Merged work:** PR #35 (`Phase 23 G1: safe local Git repository preflight`) is merged. PR head tested: `526fd09b201897cb314bd3e5ea69257aad5353d5`.
- **CI:** GitHub Actions run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), run #903, was triggered for PR #35's exact head and completed successfully. Both Ubuntu and Windows jobs passed TypeScript validation, dedicated Jinky local Git preflight tests, configured regression suites and production build.
- **Superseded historical notes:** Earlier v1.6.193 entries above correctly describe the state at that time; their references to pending PR CI/open PR #35 are historical and are superseded by this v1.6.194 checkpoint.
- **Current G1 boundary:** Local repository binding and read-only preflight only. No fetch, checkout, stash, stage, commit, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution.
- **Outstanding:** Actual interactive Windows desktop runtime acceptance has not been performed. Verify the configured/installed Git executable, user-selected allowed repository folder binding, safe read-only preflight, remote credential redaction, path privacy and Live Action Feed in the running Windows desktop app. Record actual observed results; do not infer them from CI.
- **Next action:** Complete and record Windows desktop G1 acceptance. Only then begin G2 bounded reviewable diff preparation and explicit approval-controlled staging. G3 remote delivery and G4 recovery remain deferred.
- **Dependencies/models/downloads/transfers:** None added; Gina_AI and local model files untouched.
- **Documentation checkpoint branch:** `docs/phase23-g1-merge-handover` (documentation-only). Exact documentation snapshots are indexed in `docs/retrospective/code-archives/README.md` and stored in `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md`.

## Current verified delivery state — v1.6.195 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; G1 merge commit on `main`: `453e86671df922c56601b46ffd930e1a35abaad9`.
- **G1 merged work:** PR #35 is merged. Exact tested PR head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed hosted Ubuntu and Windows CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650), including TypeScript, dedicated G1 preflight tests, configured regression suites and production build.
- **User sequencing decision:** All hands-on desktop/runtime testing, including G1's Windows acceptance, is deferred until the entire PanelForge roadmap build is complete. Do not ask the user to test interim increments; do not treat the missing desktop test as a blocker to approved development. Do not mark runtime acceptance as passed.
- **Documentation correction PR:** PR #36 updates the G1 merge evidence and this sequencing decision. Its original head `2fc93f78c4df270ffd760f439be659fdd7572506` passed Ubuntu/Windows CI run [50258148144](https://github.com/Whippet-UK/PanelForge/actions/runs/50258148144); this v1.6.195 amendment needs fresh CI.
- **Current G1 boundary:** Local repository binding and read-only preflight only. No fetch, checkout, stash, stage, commit, push, PR creation, merge, reset, clean, branch deletion, hooks, shell or arbitrary command execution.
- **Next implementation:** Begin G2 bounded diff preview/review and explicit one-use approval-controlled staging/commit preparation. Keep G3 remote delivery and G4 recovery separate; never smuggle remote writes or destructive operations into G2.
- **Final acceptance:** After the complete roadmap build, run the consolidated desktop acceptance against the completed workflows, including G1 Windows Git executable discovery, allowed-root repository binding, read-only preflight, credential/path redaction and Live Action Feed.
- **Automated quality gates remain active:** TypeScript, relevant tests, production build and Ubuntu/Windows hosted CI for each relevant change. Desktop deferral does not waive them.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.
- **Exact documentation snapshots:** `docs/retrospective/code-archives/PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md`.

## Current implementation checkpoint — v1.6.196 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; base main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9` and documentation sequencing decision merge `f02255845904e61a0bbe728b2fd4416937e378e3`.
- **Current branch:** `phase-23/jinky-git-diff-preview`.
- **G1:** PR #35 merged and exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu/Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650). Desktop acceptance is deferred by user until the complete roadmap build.
- **User sequencing decision:** No interim desktop/runtime testing. Complete the roadmap first, then run consolidated acceptance. This does not waive automated tests or Ubuntu/Windows hosted CI.
- **G2A implementation:** Added local-only changed-file candidates and bounded read-only diff preview. Users explicitly select both tracked and untracked text changes for preview. Hidden/secret/credential paths and likely secret-bearing content, binary, symlink, unsupported/non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB/file, 256 KB total, 128 KB per untracked source. Two-minute preview record binds repository/binding identity, HEAD, index/worktree fingerprints and selected untracked content hashes; state is rechecked after generation. Repositories with configured clean/smudge/process filters are rejected before status/diff inspection.
- **Files changed in G2A:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-diff-preview.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, plus versioned project records and exact archive.
- **Safety:** G2A is read-only. No `git add`, commit, fetch, push, PR, merge, reset, clean, branch deletion, shell or arbitrary command was added.
- **Validation:** Dedicated tests and workflow step added. Two successive CI TypeScript failures were diagnosed and fixed (request-validation syntax and an apostrophe in an error string); current-head Ubuntu/Windows CI must still pass. No local tests/build performed.
- **Next action:** Review G2A CI; fix any failures within scope. After passing, merge the G2A increment. Then implement G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. Keep G3 remote delivery and G4 recovery separately scoped.
- **Final acceptance:** Consolidated desktop/runtime checks for all roadmap workflows after complete roadmap build.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.

## Current implementation checkpoint — v1.6.196 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; base main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9` and documentation sequencing decision merge `f02255845904e61a0bbe728b2fd4416937e378e3`.
- **Current branch:** `phase-23/jinky-git-diff-preview`.
- **G1:** PR #35 merged and exact G1 head `526fd09b201897cb314bd3e5ea69257aad5353d5` passed Ubuntu/Windows hosted CI run [50256398650](https://github.com/Whippet-UK/PanelForge/actions/runs/50256398650). Desktop acceptance is deferred by user until the complete roadmap build.
- **User sequencing decision:** No interim desktop/runtime testing. Complete the roadmap first, then run consolidated acceptance. This does not waive automated tests or Ubuntu/Windows hosted CI.
- **G2A implementation:** Added local-only changed-file candidates and bounded read-only diff preview. Tracked text changes are previewed; untracked text requires explicit selection. Hidden/secret/credential, binary, symlink, unsupported/non-portable and oversized paths are excluded. Bounds: 20 files, 64 KB/file, 256 KB total, 128 KB per untracked source. Two-minute preview record binds repository/binding identity, HEAD, index/worktree fingerprints and selected untracked content hashes; state is rechecked after generation.
- **Files changed in G2A:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-diff-preview.test.ts`, `package.json`, `.github/workflows/panelforge-validation.yml`, plus v1.6.196 project records and exact archives.
- **Safety:** G2A is read-only. No `git add`, commit, fetch, push, PR, merge, reset, clean, branch deletion, shell or arbitrary command was added.
- **Validation:** Dedicated tests and workflow step added. Two TypeScript CI syntax failures and an API_TOKEN detection gap were corrected. A Windows test then exposed an assertion mismatch with Git's compact untracked-directory status (`?? docs/`); the assertion is corrected. The exact current head must pass both Ubuntu and Windows CI. No local tests/build performed.
- **Next action:** Review G2A CI; fix any failures within scope. After passing, merge the G2A increment. Then implement G2B explicit one-use approval for staging selected paths only and reviewed commit preparation. Keep G3 remote delivery and G4 recovery separately scoped.
- **Final acceptance:** Consolidated desktop/runtime checks for all roadmap workflows after complete roadmap build.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.

## Current implementation checkpoint — v1.6.197 (2026-12-18)

- **Repository:** `Whippet-UK/PanelForge`; main includes G1 merge `453e86671df922c56601b46ffd930e1a35abaad9`, desktop-testing deferral `f02255845904e61a0bbe728b2fd4416937e378e3`, and G2A merge `35094c22b143062a813ce614ffff28160d5b765c`.
- **Current branch:** `phase-23/jinky-git-stage-approval`.
- **G2A merged and validated:** PR #37 merged as `35094c22b143062a813ce614ffff28160d5b765c`. Exact tested head `dde20bfee7a57d802ef995a72c00de89956d5fe3` passed Ubuntu and Windows hosted CI run [50263842649](https://github.com/Whippet-UK/PanelForge/actions/runs/50263842649), including TypeScript, all configured tests and production build.
- **G2B implementation:** One-use, project/repository/binding-bound staging approval. User explicitly selects the previewed paths, reviews a one-line commit subject, receives a pending approval ticket, then separately approves or declines. Ticket expires no later than the two-minute diff preview and binds HEAD, index/worktree fingerprints, exact selected paths and file snapshots.
- **Mutation boundary:** Only approved literal pathspecs are passed to `git add --`. No stage-all, commit, amend, fetch, push, PR, merge, reset, clean, branch deletion, hooks, shell or arbitrary command. A 10-minute in-memory commit-preparation draft is returned with `commitCreated: false`.
- **Staging bounds:** Selected tracked files max 5 MB each; total selected staging payload max 20 MB; selected untracked text retains 128 KB cap. External clean/smudge/process filters are rejected.
- **Validation:** Dedicated G2B test suite and Ubuntu/Windows workflow step added. The first CI run passed TypeScript but exposed a test-helper response-body double-read; corrected with a conditional status helper. The exact latest head requires fresh Ubuntu/Windows CI. No local tests/build or desktop runtime test performed.
- **Next action:** Complete CI validation, fix findings, merge G2B. Then implement G3 remote delivery separately, followed by G4 recovery.
- **User sequencing decision:** No interim desktop/runtime tests. Run consolidated desktop acceptance after the complete roadmap build; continue mandatory automated tests and Ubuntu/Windows CI throughout.
- **Dependencies/models/downloads/transfers:** None changed; Gina_AI and local model files untouched.



## Current implementation checkpoint — v1.6.198 (2026-12-18)

- **Verified main head:** `13f353820c0a6f8824e9e2548cd50292ad9c1d3e` — PR #38 G2B squash merge.
- **G2B merged:** PR #38, [Phase 23 G2B: one-use Git staging approval](https://github.com/Whippet-UK/PanelForge/pull/38), merged to `main` as `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`.
- **Exact tested head:** `a6253398f8399e7818f9f16d0bc85620120e434f`; Ubuntu and Windows hosted CI run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556) passed TypeScript validation, all configured tests (including G2B staging approval) and production build.
- **Test correction:** Initial CI exposed two test assertions that consumed an HTTP response body as an assertion message and then parsed it again. Both assertions now check status without consuming the body before JSON parsing. The corrected exact head passed both platforms.
- **G2B capability:** Explicit two-step one-use approval stages only the selected literal paths from a current bounded preview. Approval binds project/repository/binding, preview, HEAD, index/worktree fingerprints, selected file snapshots and reviewed one-line commit subject. Ticket expiry is bounded by the two-minute preview. Staging is limited to 5 MB per tracked file and 20 MB total; selected untracked files retain the 128 KB cap.
- **Commit boundary:** A 10-minute in-memory commit-preparation draft records the reviewed message and staged paths. `commitCreated: false`; no commit, amend or remote action is performed.
- **Current next phase:** Begin G3 remote delivery design/implementation from the approved Phase 23 plan. Keep safe-fast-forward/default-branch rules, delivery-branch/PR fallback, remote identity and policy checks, bounded retry, required-check monitoring and merge verification separate and explicit. G4 recovery remains a later distinct stage.
- **Desktop acceptance:** Per user decision, all hands-on desktop/runtime testing remains deferred until the complete PanelForge roadmap build. It is not an interim blocker and has not been marked passed.
- **Dependencies/models/downloads/transfers:** None added; Gina_AI and local model files untouched.


## Current implementation checkpoint — v1.6.199 (2026-12-18)

- **G1/G2 complete:** G1, G2A and G2B are merged to main and hosted-CI validated. G2B merge is PR #38 commit `13f353820c0a6f8824e9e2548cd50292ad9c1d3e`; exact tested head `a6253398f8399e7818f9f16d0bc85620120e434f` passed Ubuntu/Windows run [50266531556](https://github.com/Whippet-UK/PanelForge/actions/runs/50266531556).
- **Current branch:** `phase-23/jinky-git-remote-preflight`.
- **G3A implementation:** Adds a separate read-only remote preflight for public GitHub repositories. Supports standard GitHub HTTPS, SSH and SCP-style remote identities; normalizes them to canonical HTTPS and rejects embedded credentials, query/hash, unsupported hosts/transports and non-standard repository paths.
- **Transport safeguards:** Anonymous HTTPS only; explicitly disables Git credential helpers, disallows non-HTTPS protocols, enforces TLS verification, disables redirects, and rejects local URL rewrite, HTTP extraheader/proxy/cookie/client-certificate and included-config settings before remote inspection. Uses bounded `git ls-remote --symref --exit-code` only; no fetch or local/remote write.
- **Result:** Reports canonical owner/repository, remote symbolic default branch and HEAD SHA, local HEAD match and local cleanliness. Branch protection and write permission remain Unknown; every write capability remains false.
- **Not implemented:** Private remote authentication, push, delivery branch creation, PR creation, required-check monitoring, merge or branch cleanup. G3B must first establish an explicit secure credential model and authenticated permission/protection inspection. No embedded token or existing credential-helper path is used.
- **Next:** Validate G3A on Ubuntu and Windows, then proceed to the G3B credential/permission design without enabling writes until policy and approval gates are demonstrably enforceable.
- **Desktop acceptance:** Still deferred until complete roadmap build. No desktop runtime test has been performed.


## Current implementation checkpoint — v1.6.200 (2026-12-18)

- **Main:** G3A merged as PR #40, commit `848bb210ec4390a6e64d03201b3228280a71b0fc`.
- **Exact tested head:** `0d3dfd8a5a809499953d2d20e8963a42cf7222a8`; Ubuntu and Windows hosted CI run [50268871324](https://github.com/Whippet-UK/PanelForge/actions/runs/50268871324) passed TypeScript, all configured tests including the G3A remote-preflight cases, and production build.
- **G3A capability:** Read-only anonymous public GitHub remote verification. Standard GitHub HTTPS/SSH/SCP identities normalize to canonical HTTPS. Reports owner/repository, symbolic default branch, remote HEAD SHA and local HEAD match.
- **Transport safety:** Credential helpers disabled; only HTTPS allowed; TLS verification forced; redirects disabled. Reject embedded credentials, query/hash, unsupported hosts, unsafe local URL rewrite/HTTP auth/proxy/cookie/certificate/include configuration.
- **No write capability:** Branch protection and remote write permission remain Unknown. No fetch, push, delivery branch, PR, merge or branch deletion. Private remotes are not authenticated.
- **Next:** G3B must establish a short-lived, non-logged credential flow and authenticated permission/protection inspection before any remote write. Do not enable writes while either state is Unknown.
- **Desktop acceptance:** Remains deferred until the complete roadmap build.

## Current implementation checkpoint — v1.6.201 (2026-12-18)

- **Repository:** Whippet-UK/PanelForge; working branch `phase-23/jinky-git-authenticated-preflight`.
- **Verified base:** `main` at `1f2d89cbf2495e0c3a6e8a79ef1a12d5cb6491a7`, after G3A PR #40 merge and documentation closeout.
- **Current branch commits:** Initial G3B-1 source/test implementation `0fbab6d2062ac11c352ebeb610c7e5c7980c2ff8`; fail-closed policy correction `a711c88cac9b268449460f8b1c9968d33788a25e`; authenticated private-repository API support `59335925ac77beb98bcb04568e3aaebf18386e3b`; token-scope precision `ed783f65694cf3bc48c504997e316a41ea322c47`; final test-fixture correction `69fdb833a4a6362e4acb22a22f419bce2745e667`.
- **Inspected:** AI_START_HERE.md, AGENTS.md, work-session handover, roadmap, changelog, issue register, Phase 23 plan, feature catalogue, phase delivery log, source layout, current Git service/panel/tests/workflow, repository metadata and recent commits.
- **Implemented in source:** Local-only fine-grained PAT authentication; token held only in server memory for 10 minutes, auto-deleted, explicitly revocable and cleared on unlink. Authenticated repository identity/default branch/branch SHA/account push permission checks; branch protection and active ruleset reads. Unknown/denied/404 policy fails closed. No-store response headers; no token echo or persistence.
- **Private repository support:** G3B-1 reads the default-branch SHA through authenticated GitHub REST and does not require anonymous G3A `git ls-remote`; public and private GitHub remotes are supported.
- **UI:** Password token input, minimum permission guidance, token input cleared immediately on submit, authenticated policy result and explicit clear-session control.
- **Tests added:** Mock GitHub API tests for authenticated headers, no token echo, repo identity, push permission, policy fail-closed, session revoke, local-only boundary and unchanged local worktree.
- **Not implemented:** No commit, delivery branch, push, PR, merge or branch deletion. All write capability flags remain false. Pull Requests write permission cannot be proven without a mutation and remains a prerequisite for later PR creation.
- **Files changed:** `server/services/jinky-git-repository-services.ts`, `src/components/jinky/JinkyGitRepositoryPanel.tsx`, `tests/jinky-git-repository-services.test.ts`, the Phase 23 plan, roadmap, changelog, issue register, phase delivery log, feature catalogue, this handover, archive index and v1.6.201 exact source/documentation archives.
- **Dependencies/models/downloads/transfers:** None.
- **Validation:** Hosted Ubuntu/Windows CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256) passed TypeScript, all configured test suites (including G3B-1 authenticated preflight) and production build on the exact current head. No local lint/test/build or desktop runtime acceptance performed. Desktop testing remains deferred until the complete roadmap build.
- **Pull request:** [PR #42](https://github.com/Whippet-UK/PanelForge/pull/42) is open against `main`; exact head `69fdb833a4a6362e4acb22a22f419bce2745e667` passed Ubuntu/Windows hosted CI run [50320540256](https://github.com/Whippet-UK/PanelForge/actions/runs/50320540256).
- **Next action:** Complete review and merge PR #42 after required checks remain green. Then continue G3B-2 with separate one-use delivery approval for safe branch push and PR creation; do not merge feature PRs remotely as part of G3B-2.

- **Permission nuance (v1.6.201):** GitHub's `permissions.push` confirms the account's repository role, not the fine-grained token's `Contents: write` grant. Successful preflight reads verify Metadata, Contents read and Administration read. The token's Contents write and Pull requests write grants cannot be proven through non-mutating requests; both remain explicitly unverified and later one-use-approved operations must handle permission denial safely without blind retries.

## Current implementation checkpoint — v1.6.202 (2026-12-18)

- **Main:** G3B-1 merged in PR #42 as `c5ea42a9b34202394237fb953a3b7445ecb8a022`.
- **Exact tested head:** `bdf533c302a8d6c0bc40a4d1c205c3387275bc67`; Ubuntu and Windows hosted CI run [50321188019](https://github.com/Whippet-UK/PanelForge/actions/runs/50321188019) passed TypeScript, all configured test suites and production build.
- **G3B-1 delivered:** Local-only fine-grained PAT input; server-memory-only, project/repository-bound session with 10-minute TTL, automatic expiry, explicit revoke and unlink cleanup; authenticated repository identity/default-branch/branch SHA/account push role checks; branch protection and active ruleset reads; public/private GitHub remote support; fail-closed unknown/404 policy; UI and tests.
- **Credential limits:** Token is not persisted or returned. Metadata, Contents read and Administration read paths are verified. Account push permission is a repository role, not proof of token Contents write; token Contents write and Pull requests write remain unverified.
- **No remote writes:** Commit, delivery branch, push, PR, merge and branch deletion remain disabled.
- **Next:** G3B-2 safe delivery branch push and PR creation under separate one-use approval. Merge and branch cleanup remain separate later gates. Desktop acceptance remains deferred until complete roadmap build.

## Current implementation checkpoint — v1.6.203 (2026-12-18; G3B-2 implementation pending validation)

- **Verified main base:** `main` at `316bd16b0af937378909c0f5b45156e177f82dce` (G3B-1 and documentation closeout merged).
- **Working branch:** `phase-23/jinky-git-delivery-branch-pr`.
- **Scope:** G3B-2 one-use approved delivery branch and PR creation only. Source/UI/tests are being prepared; no PR has been opened or merged yet.
- **Design:** Require local named default branch HEAD to equal authenticated remote default-branch SHA. Bind a two-minute one-use approval to project, repository binding, auth session, commit preparation, HEAD, index/worktree fingerprints, exact staged paths, commit subject, generated branch and base. Revalidate immediately before writes.
- **Remote operation:** Create GitHub Git Data blobs/tree/commit from exact staged index content, create `panelforge/delivery/...` ref and open PR against default branch. Local HEAD is not changed; default branch is never updated.
- **Safety:** Exact staged paths only; no extra staged content; UTF-8 text only; 5 MB/file, 20 MB total; symlinks/submodules/special modes/binaries/secrets excluded. Active rules matching the delivery branch fail closed. Contents write and Pull requests write are tested only by the approved API operations. No blind retry; if branch is created but PR is not confirmed, retain branch and show compare URL. No merge or branch deletion.
- **Concurrency/lifecycle:** Per-repository mutation lock; rebind, unlink and token revocation invalidate pending delivery approvals. Token remains server-memory-only and is never returned.
- **Tests added:** Successful remote branch/PR creation, exact staged index, approval replay rejection, stale worktree rejection, Contents write denial, PR write denial/partial delivery and non-local route rejection.
- **Validation:** Hosted Ubuntu/Windows CI and PR review pending. No local tests/build or desktop runtime acceptance performed. Desktop acceptance remains deferred until the complete roadmap build.
- **No dependencies/models/downloads/transfers:** None added or changed.
- **Exact next action:** Commit source/UI/tests and these records on this branch, open a PR, run/monitor Ubuntu and Windows CI, fix failures within G3B-2 scope, then merge only after checks pass. G4 remains later and separate.

## Current implementation checkpoint — v1.6.203 (2026-12-18; G3B-2 merged)

- **Main:** PR #44 merged as `05e125e1f89ac9f6420369ba4404cfcc28a450b7`.
- **Exact tested PR head:** `2982c4f34b3c92d7f3919a88ac86eef2a0ab0f6e`; Ubuntu and Windows hosted CI run [50327811394](https://github.com/Whippet-UK/PanelForge/actions/runs/50327811394) passed TypeScript, all configured tests and production build. Post-merge main run [50328464522](https://github.com/Whippet-UK/PanelForge/actions/runs/50328464522) passed on Ubuntu and Windows, including TypeScript, all configured tests and production build.
- **G3B-2 delivered:** Local-only one-use two-minute approval, session/project/repository/preparation binding, exact local HEAD/index/worktree checks, staged content hash verification, GitHub Git Data commit creation, dedicated delivery branch, PR creation and partial outcome reporting.
- **Important precondition:** Local named default branch HEAD must equal authenticated remote default-branch SHA. Diverged/local-only commits are rejected. The app does not create a local commit or update the default branch.
- **Safety:** Exact approved staged paths/content only; extra staged paths, stale hashes, unsupported modes, binaries/secrets and active delivery-branch rules fail closed. No blind ref/PR retry; retain branch if PR creation is unconfirmed. No in-product default-branch push, merge or branch deletion.
- **Next G3 work:** Safe policy-checked fast-forward delivery; required-check/review-aware PR merge with resulting SHA verification; branch cleanup only under separate approval. G4 recovery remains unimplemented.
- **Desktop acceptance:** Still deferred until complete roadmap build. No local test/build or desktop runtime acceptance performed in this session.

````


## docs/retrospective/code-archives/README.md

````text
# Versioned exact-source archives

Exact historical snapshots previously stored in the repository root are retained here. Treat them as immutable evidence, not current source. Use the changelog to identify a relevant version.


## Recent source layout and Jinky tool safety increments

- [v1.6.161 — Server TypeScript source relocation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.161.md)
- [v1.6.162 — Corrected service imports and explicit project-write approval](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.162.md)
- [v1.6.163 — Cancellable project reads and bounded transient retries](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.163.md)

- [v1.6.164 — One-use approval for reviewed patches](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.164.md)

- [v1.6.164 — Documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.164.md)


- [v1.6.165 — Bounded GitHub repository activity research](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.165.md)
- [v1.6.165 — Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md)

- [v1.6.166 — AI-managed Git delivery rule and project records](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.165.md)

- [v1.6.167 — PR #5 merge and main delivery closeout](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.167.md)

- [v1.6.168 — Bounded GitHub pull request diff intelligence](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.168.md)
- [v1.6.168 — GitHub pull request review documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.168.md)
- [v1.6.169 — GitHub PR review merge and main verification](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.169.md)

- [v1.6.170 — Jinky capability registry and measured hardware profile](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.170.md)
- [v1.6.170 — Jinky operator specification and project record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.170.md)

- [v1.6.171 — Typed Jinky task-plan validation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.171.md)
- [v1.6.171 — Project specification and delivery record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.171.md)

- [v1.6.172 — Read-only ComfyUI studio adapter](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.172.md)
- [v1.6.172 — Project specification and delivery record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.172.md)

- [v1.6.173 — Approval-gated sequential task execution](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.173.md)
- [v1.6.173 — Phase 23 execution contract and project record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.173.md)


- [v1.6.174 — Server-side one-use Jinky task approval gateway](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.174.md)
- [v1.6.174 — Task approval API and Phase 23 project record snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.174.md)


- [v1.6.175 — Approval-gated Image Studio generation adapter](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.175.md)
- [v1.6.175 — Phase 23 Image Studio adapter and UI documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.175.md)


- [v1.6.176 — Generated Image Studio output registration](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.176.md)
- [v1.6.176 — Phase 23 shared-asset registration documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.176.md)


- [v1.6.177 — Explicit project pinning UI for generated assets](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.177.md)
- [v1.6.177 — Phase 23 project asset-linking documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.177.md)

- [v1.6.178 — Measured Jinky task resource preflight](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.178.md)
- [v1.6.178 — Phase 23 resource preflight documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.178.md)

- [v1.6.179 — Live Jinky task progress and Agent Flow foundation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.179.md)
- [v1.6.179 — Phase 23 Agent Flow progress documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.179.md)

- [v1.6.180 — Live ComfyUI VRAM resource probe](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.180.md)
- [v1.6.180 — Phase 23 live GPU resource documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.180.md)

- [v1.6.181 — Persistent Jinky task history](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.181.md)
- [v1.6.181 — Phase 23 persistent task history documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.181.md)

- [v1.6.182 — Interrupted Jinky task reconciliation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.182.md)
- [v1.6.182 — Phase 23 task recovery documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.182.md)

- [v1.6.183 — Pannable Jinky Agent Flow graph canvas](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.183.md)
- [v1.6.183 — Phase 23 Agent Flow graph documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.183.md)


- [v1.6.184 — Exclusive GPU task leases](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.184.md)
- [v1.6.184 — Phase 23 exclusive GPU coordination documentation](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.184.md)


- [v1.6.185 — User-authored multi-step Agent Flow planning](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.185.md)
- [v1.6.185 — Phase 23 multi-step Agent Flow documentation](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.185.md)


- [v1.6.186 — Approved, version-backed workspace editing](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.186.md)
- [v1.6.186 — Phase 23 workspace editing documentation](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.186.md)


- [v1.6.187 — Approved no-overwrite workspace copy](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.187.md)
- [v1.6.187 — Phase 23 workspace copy documentation](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.187.md)


## v1.6.188 — approved workspace move and rename

- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.188.md` — exact move/rename service, runner, approval gateway, Workspace Browser UI and regression tests.
- `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.188.md` — exact Phase 23 specification, roadmap, delivery log, changelog, issue register, feature catalogue and handover snapshots.


## v1.6.189 — approved reversible workspace quarantine and restore

- `PROJECT_CODE_CHANGE_ARCHIVE_v1.6.189.md` — exact quarantine/restore services, runner, approval gateway, portable archive handling, Workspace Browser UI and regression tests.
- `PROJECT_DOCUMENTATION_ARCHIVE_v1.6.189.md` — exact Phase 23 specification, roadmap, delivery log, changelog, issue register, feature catalogue and handover snapshots.

- [v1.6.190 — Approved managed workspace folder creation](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.190.md)
- [v1.6.190 — Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.190.md)

- [v1.6.191 — Approved bounded workspace text import and export](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.191.md)
- [v1.6.191 — Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.191.md)


## v1.6.192 — Jinky local Git repository binding and read-only preflight

- [Exact source snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.192.md) — complete Git binding/preflight service, Jinky UI, server integration, test suite and configuration snapshots.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.192.md) — exact Phase 23 plan, roadmap, project overview/catalogue, delivery log and handover at this increment.


## v1.6.193 — G1 activity feed and remote-redaction hardening

- [Exact source snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.193.md) — Git repository service, Jinky Git panel and G1 regression tests.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.193.md) — roadmap, changelog, issue register, phase delivery log and handover.

## v1.6.194 — G1 hosted validation and merge checkpoint

- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.194.md) — exact documentation state for the G1 hosted Ubuntu/Windows CI pass, PR #35 merge and remaining Windows desktop runtime acceptance gate.

## v1.6.195 — Roadmap-wide desktop acceptance deferral

- [Exact documentation snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.195.md) — records the user's decision to defer all desktop/runtime testing until the complete PanelForge roadmap is built, and authorises progression to G2 while preserving automated CI and operation-specific approval gates.

## v1.6.196 — Jinky G2A bounded diff preview

- [Exact source, test and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.196.md) — G2A local-only candidate discovery, bounded read-only diff preview, tests, UI and workflow.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.196.md) — exact G2A roadmap, plan, issue, feature catalogue, delivery log and handover records.

## v1.6.197 — G2A merge and G2B staging approval

- [Exact source and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.197.md) — G2B one-use staging approval, literal path staging, UI, tests and CI workflow.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.197.md) — G2A merge evidence, G2B status, safety boundaries, roadmap and handover.


## v1.6.198 — G2B merge and hosted validation

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.198.md) — G2B one-use approval, literal-path staging, UI, corrected test assertions and workflow configuration.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.198.md) — exact G2B merge evidence, validation, safety boundary, roadmap, issue and handover records.undefined

## v1.6.201 — G3B-1 authenticated GitHub policy preflight

- [Exact source, tests and configuration snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.201.md) — memory-only fine-grained PAT session, authenticated repository/policy preflight, Local Git panel UI and mock API tests.
- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.201.md) — Phase 23 plan, roadmap, issue/delivery records, feature catalogue and handover state.

## v1.6.202 — G3B-1 merge and hosted validation

- [Project documentation snapshots](PROJECT_DOCUMENTATION_ARCHIVE_v1.6.202.md) — G3B-1 PR #42 merge evidence, CI validation, updated roadmap/plan, issue register and handover.

## v1.6.203 — G3B-2 implementation in progress

- [Exact source and record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.203.md) — one-use delivery approval, exact staged-index GitHub branch/PR operation, UI, tests and updated project records. Hosted CI and PR review pending.

## v1.6.203 — G3B-2 merge closeout

- [Exact source and record snapshots](PROJECT_CODE_CHANGE_ARCHIVE_v1.6.203.md) — G3B-2 implementation, tests, PR #44 merge and CI evidence, Phase 23 plan/roadmap, issue and handover updates.

````

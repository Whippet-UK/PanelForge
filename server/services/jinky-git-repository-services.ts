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
const MAX_RECOVERY_SNAPSHOTS = 20;
const MAX_RECOVERY_INDEX_BYTES = 16 * 1024 * 1024;
const MAX_RECOVERY_TOTAL_BYTES = 64 * 1024 * 1024;
const RECOVERY_SNAPSHOT_TTL_MS = 30 * 60 * 1000;
const RECOVERY_APPROVAL_TTL_MS = 2 * 60 * 1000;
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
  remoteBranchDeleter?: (repositoryRoot: string, canonicalRemoteUrl: string, branchName: string, expectedHeadSha: string, signal?: AbortSignal) => Promise<void>;
  remoteBranchUpdater?: (repositoryRoot: string, canonicalRemoteUrl: string, branchName: string, commitSha: string, signal?: AbortSignal) => Promise<void>;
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
function runGitWithEnvironment(cwd: string, args: string[], deps: JinkyGitRepositoryServicesDeps, extraEnvironment: NodeJS.ProcessEnv, signal?: AbortSignal, maxBuffer = MAX_OUTPUT_BYTES): Promise<string> {
  const executable = deps.gitExecutable || process.env.PANELFORGE_GIT_EXECUTABLE || 'git';
  if (activeGitProcesses >= MAX_ACTIVE_GIT_PROCESSES) return Promise.reject(new Error('Too many Git operations are already running. Try again shortly.'));
  activeGitProcesses += 1;
  return new Promise((resolve, reject) => {
    execFile(executable, ['-c', 'core.fsmonitor=false', '-c', 'core.pager=cat', ...args], {
      cwd, env: { ...gitEnvironment(), ...extraEnvironment }, windowsHide: true, timeout: COMMAND_TIMEOUT_MS,
      maxBuffer, encoding: 'utf8', signal,
    }, (error, stdout) => {
      activeGitProcesses = Math.max(0, activeGitProcesses - 1);
      if (error) {
        if (signal?.aborted || (error as Error).name === 'AbortError') { reject(Object.assign(new Error('Git operation was cancelled.'), { name: 'AbortError' })); return; }
        const code = (error as NodeJS.ErrnoException).code;
        reject(new Error(code === 'ENOENT' ? 'Git was not found. Install Git for Windows or configure PANELFORGE_GIT_EXECUTABLE.' : 'The bounded Git operation failed or exceeded its safety limit.'));
        return;
      }
      if (Buffer.byteLength(stdout, 'utf8') > MAX_OUTPUT_BYTES) { reject(new Error('Git returned more data than the operation output limit.')); return; }
      resolve(stdout);
    });
  });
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
type VerifiedDeliveryPullRequest = {
  projectId: string; sessionId: string; repositoryId: string; owner: string; repository: string;
  number: number; branchName: string; defaultBranch: string; headSha: string; expiresAt: number;
};
type PendingPullRequestMergeApproval = {
  id: string; projectId: string; sessionId: string; repositoryId: string; pullRequestNumber: number;
  headSha: string; baseSha: string; mergeMethod: 'merge' | 'squash' | 'rebase'; assessmentFingerprint: string; expiresAt: number;
};
type BranchCleanupAssessment = {
  eligible: boolean; blockers: string[]; branchName: string; headSha: string; mergeSha: string | null;
  defaultBranch: string; defaultBranchSha: string; commitCount: number | null; openPullRequestCount: number | null;
  protected: boolean | null; fingerprint: string;
};
type PendingBranchCleanupApproval = {
  id: string; projectId: string; sessionId: string; repositoryId: string; pullRequestNumber: number;
  branchName: string; headSha: string; mergeSha: string; defaultBranchSha: string; assessmentFingerprint: string; expiresAt: number;
};
type FastForwardAssessment = {
  eligible: boolean; blockers: string[]; defaultBranch: string; defaultBranchSha: string;
  protected: boolean | null; activeRuleCount: number | null; fingerprint: string;
};
type PendingFastForwardApproval = {
  id: string; projectId: string; bindingId: string; repositoryId: string; sessionId: string;
  preparationId: string; head: string; indexFingerprint: string; worktreeFingerprint: string;
  selectedPaths: string[]; selectedHashes: Record<string, string>; commitMessage: string;
  owner: string; repository: string; defaultBranch: string; assessmentFingerprint: string; expiresAt: number;
};
const pendingDeliveryApprovals = new Map<string, PendingDeliveryApproval>();
const verifiedDeliveryPullRequests = new Map<string, VerifiedDeliveryPullRequest>();
const pendingPullRequestMergeApprovals = new Map<string, PendingPullRequestMergeApproval>();
const pendingBranchCleanupApprovals = new Map<string, PendingBranchCleanupApproval>();
const pendingFastForwardApprovals = new Map<string, PendingFastForwardApproval>();
type RecoveryState = { head: string; branch: string; indexFingerprint: string; worktreeFingerprint: string; indexBytesSha256: string };
type RecoverySnapshot = { id: string; projectId: string; bindingId: string; repositoryId: string; indexPath: string; beforeIndexBytes: Buffer; beforeIndexSha256: string; beforeState: RecoveryState; afterState: RecoveryState; paths: string[]; createdAt: string; expiresAt: number };
type PendingRecoveryApproval = { id: string; snapshotId: string; projectId: string; bindingId: string; repositoryId: string; expectedState: RecoveryState; expiresAt: number };
const pendingRecoverySnapshots = new Map<string, RecoverySnapshot>();
const pendingRecoveryApprovals = new Map<string, PendingRecoveryApproval>();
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
function expirePullRequestMergeApprovals(now = Date.now()): void {
  for (const [id, item] of pendingPullRequestMergeApprovals) if (item.expiresAt <= now) pendingPullRequestMergeApprovals.delete(id);
}
function expireBranchCleanupApprovals(now = Date.now()): void {
  for (const [id, item] of pendingBranchCleanupApprovals) if (item.expiresAt <= now) pendingBranchCleanupApprovals.delete(id);
}
function expireFastForwardApprovals(now = Date.now()): void {
  for (const [id, item] of pendingFastForwardApprovals) if (item.expiresAt <= now) pendingFastForwardApprovals.delete(id);
}
function expireRecoverySnapshots(now = Date.now()): void {
  for (const [id, item] of pendingRecoverySnapshots) if (item.expiresAt <= now) pendingRecoverySnapshots.delete(id);
}
function expireRecoveryApprovals(now = Date.now()): void {
  for (const [id, item] of pendingRecoveryApprovals) if (item.expiresAt <= now) pendingRecoveryApprovals.delete(id);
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

async function captureGitIndex(root: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<{ indexPath: string; bytes: Buffer; bytesSha256: string }> {
  const [indexPathRaw, commonRaw] = await Promise.all([
    runGit(root, ['rev-parse', '--git-path', 'index'], deps, signal),
    runGit(root, ['rev-parse', '--git-common-dir'], deps, signal),
  ]);
  const indexPath = path.resolve(root, indexPathRaw.trim());
  const commonDirectory = await fs.realpath(path.resolve(root, commonRaw.trim()));
  const stat = await fs.lstat(indexPath);
  if (stat.isSymbolicLink() || !stat.isFile() || stat.size > MAX_RECOVERY_INDEX_BYTES) throw new Error('Recovery is unavailable because the Git index is a link, special file or exceeds the 16 MB snapshot limit.');
  const realIndexPath = await fs.realpath(indexPath);
  if (!isWithin(commonDirectory, realIndexPath)) throw new Error('Recovery is unavailable because the Git index resolves outside the repository metadata directory.');
  const bytes = await fs.readFile(realIndexPath);
  if (bytes.length > MAX_RECOVERY_INDEX_BYTES) throw new Error('Recovery is unavailable because the Git index exceeds the 16 MB snapshot limit.');
  return { indexPath: realIndexPath, bytes, bytesSha256: sha256(bytes) };
}
async function readRecoveryState(root: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<{ state: RecoveryState; indexPath: string; indexBytes: Buffer }> {
  const [diff, branchRaw, index] = await Promise.all([
    getDiffState(root, deps, signal),
    optionalGit(root, ['symbolic-ref', '--quiet', '--short', 'HEAD'], deps, signal),
    captureGitIndex(root, deps, signal),
  ]);
  if (!diff.head || !branchRaw) throw new Error('Recovery is limited to an existing commit on a named branch; detached or unborn HEAD is not supported.');
  return {
    state: { head: diff.head, branch: safeText(branchRaw, 200), indexFingerprint: diff.indexFingerprint, worktreeFingerprint: diff.worktreeFingerprint, indexBytesSha256: index.bytesSha256 },
    indexPath: index.indexPath, indexBytes: index.bytes,
  };
}
function recoveryStateMatches(expected: RecoveryState, actual: RecoveryState): boolean {
  return expected.head === actual.head && expected.branch === actual.branch &&
    expected.indexFingerprint === actual.indexFingerprint && expected.worktreeFingerprint === actual.worktreeFingerprint &&
    expected.indexBytesSha256 === actual.indexBytesSha256;
}
function recoverySnapshotSummary(item: RecoverySnapshot, current?: RecoveryState) {
  return {
    snapshotId: item.id, createdAt: item.createdAt, expiresInMs: Math.max(0, item.expiresAt - Date.now()),
    branch: item.beforeState.branch, head: item.beforeState.head, paths: item.paths, pathCount: item.paths.length,
    beforeIndexFingerprint: item.beforeState.indexFingerprint, afterIndexFingerprint: item.afterState.indexFingerprint,
    currentStateMatches: current ? recoveryStateMatches(item.afterState, current) : null,
    recoveryScope: 'git-index-only', worktreeRestoreAvailable: false, snapshotStorage: 'server-memory-only',
  };
}
async function restoreGitIndexSnapshot(snapshot: RecoverySnapshot): Promise<void> {
  const currentIndex = await fs.lstat(snapshot.indexPath);
  if (currentIndex.isSymbolicLink() || !currentIndex.isFile()) throw new Error('The Git index is no longer a regular file. No recovery write was performed.');
  const lockPath = snapshot.indexPath + '.lock';
  await fs.writeFile(lockPath, snapshot.beforeIndexBytes, { flag: 'wx', mode: 0o600 });
  try { await fs.rename(lockPath, snapshot.indexPath); }
  catch {
    await fs.unlink(lockPath).catch(() => undefined);
    throw new Error('Git could not atomically restore the saved index. No further recovery attempt was made.');
  }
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

async function githubApiRequest(url: string, token: string, deps: JinkyGitRepositoryServicesDeps, method: 'GET' | 'POST' | 'PUT', bodyValue?: unknown, signal?: AbortSignal): Promise<{ status: number; data: any }> {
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

async function inspectMergedDeliveryBranchCleanup(
  session: RemoteAuthSession,
  delivery: VerifiedDeliveryPullRequest,
  deps: JinkyGitRepositoryServicesDeps,
  signal?: AbortSignal,
): Promise<BranchCleanupAssessment> {
  const blockers: string[] = [];
  const branchName = delivery.branchName;
  const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository);
  if (!/^panelforge\/delivery\/[0-9]{8}-[a-f0-9]{8}$/i.test(branchName)) blockers.push('Only a generated PanelForge delivery branch can be cleaned up.');
  if (!branchName || branchName === delivery.defaultBranch) blockers.push('The target is not a separate delivery branch.');
  const [pull, branch, defaultBranch, commits, openPulls] = await Promise.all([
    githubApiGet(apiBase + '/pulls/' + delivery.number, session.token, deps, signal),
    githubApiGet(apiBase + '/branches/' + encodeURIComponent(branchName), session.token, deps, signal),
    githubApiGet(apiBase + '/branches/' + encodeURIComponent(delivery.defaultBranch), session.token, deps, signal),
    githubApiGet(apiBase + '/pulls/' + delivery.number + '/commits?per_page=100', session.token, deps, signal),
    githubApiGet(apiBase + '/pulls?state=open&head=' + encodeURIComponent(session.owner + ':' + branchName) + '&per_page=100', session.token, deps, signal),
  ]);
  const pr = pull.data;
  const branchSha = branch.data?.commit?.sha;
  const defaultBranchSha = defaultBranch.data?.commit?.sha;
  const mergeSha = typeof pr?.merge_commit_sha === 'string' && /^[a-f0-9]{40,64}$/i.test(pr.merge_commit_sha) ? pr.merge_commit_sha : null;
  const branchProtected = typeof branch.data?.protected === 'boolean' ? branch.data.protected : null;
  const commitList = Array.isArray(commits.data) ? commits.data : null;
  const openList = Array.isArray(openPulls.data) ? openPulls.data : null;
  if (pull.status !== 200 || !pr) blockers.push('GitHub could not re-read the exact pull request.');
  if (pr?.state !== 'closed' || pr?.merged !== true) blockers.push('The delivery pull request is not confirmed merged and closed.');
  if (pr?.head?.ref !== branchName || pr?.head?.sha !== delivery.headSha ||
      pr?.head?.repo?.full_name?.toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase()) {
    blockers.push('The pull-request head no longer matches the exact generated delivery branch and SHA.');
  }
  if (pr?.base?.ref !== delivery.defaultBranch ||
      pr?.base?.repo?.full_name?.toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase()) {
    blockers.push('The pull request does not target the bound repository default branch.');
  }
  if (branch.status !== 200 || branch.data?.name !== branchName ||
      typeof branchSha !== 'string' || branchSha !== delivery.headSha) {
    blockers.push('The remote delivery branch is missing or its head has changed since delivery.');
  }
  if (branchProtected !== false) blockers.push('GitHub does not confirm that the delivery branch is unprotected.');
  if (defaultBranch.status !== 200 || defaultBranch.data?.name !== delivery.defaultBranch ||
      typeof defaultBranchSha !== 'string' || !/^[a-f0-9]{40,64}$/i.test(defaultBranchSha)) {
    blockers.push('The current default-branch head could not be verified.');
  }
  if (!mergeSha) blockers.push('GitHub did not provide a verified merge commit SHA.');
  if (!commitList || commitList.length !== 1 || commitList[0]?.sha !== delivery.headSha) {
    blockers.push('The pull request must contain exactly the one generated delivery commit; additional or unreadable commits block cleanup.');
  }
  if (!openList || openList.length >= 100) blockers.push('Open pull requests using this branch are unreadable or truncated.');
  else if (openList.length !== 0) blockers.push('Another open pull request still uses this delivery branch.');
  if (mergeSha && defaultBranch.status === 200 && typeof defaultBranchSha === 'string') {
    const compare = await githubApiGet(apiBase + '/compare/' + encodeURIComponent(mergeSha) + '...' + encodeURIComponent(defaultBranchSha), session.token, deps, signal);
    if (compare.status !== 200 || !['ahead', 'identical'].includes(String(compare.data?.status)) ||
        compare.data?.merge_base_commit?.sha !== mergeSha) {
      blockers.push('The PR merge commit is not verified as an ancestor of the current default-branch head.');
    }
  } else blockers.push('Default-branch ancestry cannot be assessed without a confirmed merge commit and branch head.');
  const fingerprint = createHash('sha256').update(JSON.stringify({
    number: delivery.number, branchName, deliveryHeadSha: delivery.headSha, branchSha,
    defaultBranch: delivery.defaultBranch, defaultBranchSha, mergeSha,
    merged: pr?.merged === true, state: pr?.state, base: pr?.base?.ref, head: pr?.head?.ref,
    commits: commitList?.map((item: any) => item?.sha) ?? null,
    openPullRequestNumbers: openList?.map((item: any) => item?.number) ?? null,
    protected: branchProtected,
  })).digest('hex');
  return {
    eligible: blockers.length === 0, blockers, branchName, headSha: delivery.headSha,
    mergeSha, defaultBranch: delivery.defaultBranch,
    defaultBranchSha: typeof defaultBranchSha === 'string' ? defaultBranchSha : '',
    commitCount: commitList?.length ?? null, openPullRequestCount: openList?.length ?? null,
    protected: branchProtected, fingerprint,
  };
}
async function deleteGitHubBranchWithLease(
  root: string,
  canonicalRemoteUrl: string,
  branchName: string,
  expectedHeadSha: string,
  token: string,
  deps: JinkyGitRepositoryServicesDeps,
  signal?: AbortSignal,
): Promise<void> {
  if (deps.remoteBranchDeleter) return deps.remoteBranchDeleter(root, canonicalRemoteUrl, branchName, expectedHeadSha, signal);
  await assertSafeGitHubRemoteConfig(root, deps, signal);
  const authorization = Buffer.from('x-access-token:' + token, 'utf8').toString('base64');
  const environment = gitEnvironment();
  environment.GIT_CONFIG_COUNT = '1';
  environment.GIT_CONFIG_KEY_0 = 'http.extraheader';
  environment.GIT_CONFIG_VALUE_0 = 'AUTHORIZATION: basic ' + authorization;
  const ref = 'refs/heads/' + branchName;
  await runGitWithEnvironment(root, [
    '-c', 'credential.helper=',
    '-c', 'credential.interactive=false',
    '-c', 'protocol.allow=never',
    '-c', 'protocol.https.allow=always',
    '-c', 'http.sslVerify=true',
    '-c', 'http.followRedirects=false',
    'push', '--porcelain', '--no-verify',
    '--force-with-lease=' + ref + ':' + expectedHeadSha,
    canonicalRemoteUrl, ':' + ref,
  ], deps, environment, signal);
}

async function pushGitHubBranchFastForward(root: string, canonicalRemoteUrl: string, branchName: string, commitSha: string, token: string, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<void> {
  if (deps.remoteBranchUpdater) return deps.remoteBranchUpdater(root, canonicalRemoteUrl, branchName, commitSha, signal);
  await assertSafeGitHubRemoteConfig(root, deps, signal);
  const authorization = Buffer.from('x-access-token:' + token, 'utf8').toString('base64');
  const environment = gitEnvironment();
  environment.GIT_CONFIG_COUNT = '1';
  environment.GIT_CONFIG_KEY_0 = 'http.extraheader';
  environment.GIT_CONFIG_VALUE_0 = 'AUTHORIZATION: basic ' + authorization;
  // No force option is used. Git's receive-pack accepts this ref update only as a fast-forward.
  await runGitWithEnvironment(root, [
    '-c', 'credential.helper=', '-c', 'credential.interactive=false',
    '-c', 'protocol.allow=never', '-c', 'protocol.https.allow=always',
    '-c', 'http.sslVerify=true', '-c', 'http.followRedirects=false',
    '-c', 'push.pushOption=', '-c', 'push.followTags=false',
    'push', '--porcelain', '--no-verify', '--no-follow-tags', '--no-recurse-submodules', canonicalRemoteUrl,
    commitSha + ':refs/heads/' + branchName,
  ], deps, environment, signal);
}

async function inspectFastForwardEligibility(session: RemoteAuthSession, preparation: PendingCommitPreparation, deps: JinkyGitRepositoryServicesDeps, signal?: AbortSignal): Promise<FastForwardAssessment> {
  const blockers: string[] = [];
  const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository);
  const [repository, branch, protection, rules, parent] = await Promise.all([
    githubApiGet(apiBase, session.token, deps, signal),
    githubApiGet(apiBase + '/branches/' + encodeURIComponent(session.defaultBranch), session.token, deps, signal),
    githubApiGet(apiBase + '/branches/' + encodeURIComponent(session.defaultBranch) + '/protection', session.token, deps, signal),
    githubApiGet(apiBase + '/rules/branches/' + encodeURIComponent(session.defaultBranch), session.token, deps, signal),
    githubApiGet(apiBase + '/git/commits/' + preparation.head, session.token, deps, signal),
  ]);
  const remoteHead = branch.data?.commit?.sha;
  const protectedBranch = typeof branch.data?.protected === 'boolean' ? branch.data.protected : null;
  if (repository.status !== 200 || String(repository.data?.full_name || '').toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase() ||
      repository.data?.default_branch !== session.defaultBranch || repository.data?.archived === true ||
      repository.data?.disabled === true || repository.data?.permissions?.push !== true) blockers.push('The authenticated repository identity, availability, default branch or push role could not be verified.');
  if (branch.status !== 200 || branch.data?.name !== session.defaultBranch ||
      typeof remoteHead !== 'string' || !/^[a-f0-9]{40,64}$/i.test(remoteHead) ||
      remoteHead !== session.remoteHeadSha || remoteHead !== preparation.head) blockers.push('The local HEAD and authenticated remote default-branch HEAD must be the same exact commit.');
  if (protectedBranch !== false) blockers.push('The default branch is protected or its protection state is unknown; use the pull-request delivery route instead.');
  if (protection.status !== 404) blockers.push('GitHub does not confirm an unprotected default branch. Protected or ambiguous policy blocks direct delivery.');
  if (rules.status !== 200 || !Array.isArray(rules.data)) blockers.push('Active default-branch rulesets could not be read completely.');
  else if (rules.data.length !== 0) blockers.push('The default branch has active rulesets; direct delivery is disabled and a pull request is required.');
  const treeSha = parent.data?.tree?.sha;
  if (parent.status !== 200 || typeof treeSha !== 'string' || !/^[a-f0-9]{40,64}$/i.test(treeSha)) blockers.push('The exact remote parent commit and tree could not be verified.');
  const fingerprint = createHash('sha256').update(JSON.stringify({
    repository: repository.data?.full_name, defaultBranch: repository.data?.default_branch,
    remoteHead, protectedBranch, protectionStatus: protection.status,
    rules: Array.isArray(rules.data) ? rules.data : null, parentTree: treeSha,
  })).digest('hex');
  return { eligible: blockers.length === 0, blockers, defaultBranch: session.defaultBranch,
    defaultBranchSha: typeof remoteHead === 'string' ? remoteHead : '', protected: protectedBranch,
    activeRuleCount: Array.isArray(rules.data) ? rules.data.length : null, fingerprint };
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
  for (const [id, session] of remoteAuthSessions) {
    if (session.expiresAt <= now) {
      remoteAuthSessions.delete(id);
      for (const [key, pullRequest] of verifiedDeliveryPullRequests) if (pullRequest.sessionId === id) verifiedDeliveryPullRequests.delete(key);
      for (const [key, approval] of pendingPullRequestMergeApprovals) if (approval.sessionId === id) pendingPullRequestMergeApprovals.delete(key);
      for (const [key, approval] of pendingBranchCleanupApprovals) if (approval.sessionId === id) pendingBranchCleanupApprovals.delete(key);
    }
  }
  for (const [key, pullRequest] of verifiedDeliveryPullRequests) if (pullRequest.expiresAt <= now) verifiedDeliveryPullRequests.delete(key);
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) { const error = new Error('Git diff preview was cancelled.'); error.name = 'AbortError'; throw error; }
}


type PullRequestMergeAssessment = {
  eligible: boolean;
  blockers: string[];
  pullRequest: { number: number; title: string; headSha: string; baseBranch: string; baseSha: string; mergeableState: string };
  mergeMethod: 'merge' | 'squash' | 'rebase';
  allowedMergeMethods: Array<'merge' | 'squash' | 'rebase'>;
  requiredChecks: Array<{ context: string; appId: number | null; result: 'success' | 'pending' | 'failure' | 'missing' }>;
  requiredApprovals: number;
  approvedCount: number;
  changesRequestedCount: number;
  unresolvedReviewThreads: number | null;
  requiredConversationResolution: boolean;
  rulesetTypes: string[];
  inspectedAt: string;
  fingerprint: string;
};

async function inspectPullRequestMergeEligibility(
  session: RemoteAuthSession,
  delivery: VerifiedDeliveryPullRequest,
  mergeMethod: 'merge' | 'squash' | 'rebase',
  deps: JinkyGitRepositoryServicesDeps,
  signal?: AbortSignal,
): Promise<PullRequestMergeAssessment> {
  const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository);
  const number = delivery.number;
  const [repository, pull, baseBranch, protection, rules, checks, statuses, reviews] = await Promise.all([
    githubApiGet(apiBase, session.token, deps, signal),
    githubApiGet(apiBase + '/pulls/' + number, session.token, deps, signal),
    githubApiGet(apiBase + '/branches/' + encodeURIComponent(delivery.defaultBranch), session.token, deps, signal),
    githubApiGet(apiBase + '/branches/' + encodeURIComponent(delivery.defaultBranch) + '/protection', session.token, deps, signal),
    githubApiGet(apiBase + '/rules/branches/' + encodeURIComponent(delivery.defaultBranch) + '?per_page=100', session.token, deps, signal),
    githubApiGet(apiBase + '/commits/' + delivery.headSha + '/check-runs?per_page=100', session.token, deps, signal),
    githubApiGet(apiBase + '/commits/' + delivery.headSha + '/statuses?per_page=100', session.token, deps, signal),
    githubApiGet(apiBase + '/pulls/' + number + '/reviews?per_page=100', session.token, deps, signal),
  ]);
  if (repository.status !== 200 || String(repository.data?.full_name || '').toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase() ||
      repository.data?.default_branch !== delivery.defaultBranch || repository.data?.archived === true ||
      repository.data?.disabled === true || repository.data?.permissions?.push !== true) {
    throw new Error('The authenticated repository identity, availability, default branch or push permission could not be revalidated. Merge is blocked.');
  }
  if (pull.status !== 200 || baseBranch.status !== 200 || protection.status !== 200 || rules.status !== 200 ||
      !Array.isArray(rules.data) || checks.status !== 200 || !Array.isArray(checks.data?.check_runs) ||
      statuses.status !== 200 || !Array.isArray(statuses.data) || reviews.status !== 200 || !Array.isArray(reviews.data)) {
    throw new Error('GitHub did not provide complete pull-request, branch, check, review and policy data. Merge is blocked.');
  }
  const pr = pull.data;
  const headSha = typeof pr?.head?.sha === 'string' ? pr.head.sha : '';
  const baseSha = typeof baseBranch.data?.commit?.sha === 'string' ? baseBranch.data.commit.sha : '';
  if (pr?.base?.repo?.full_name?.toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase() ||
      pr?.head?.repo?.full_name?.toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase() ||
      pr?.head?.ref !== delivery.branchName || headSha !== delivery.headSha ||
      pr?.base?.ref !== delivery.defaultBranch || baseBranch.data?.name !== delivery.defaultBranch ||
      !/^[a-f0-9]{40,64}$/i.test(baseSha)) {
    throw new Error('The pull request, delivery branch, head commit or target branch no longer matches the verified delivery. Merge is blocked.');
  }
  const blockers: string[] = [];
  if (pr.state !== 'open' || pr.merged === true) blockers.push('The pull request is not open and unmerged.');
  if (pr.draft === true) blockers.push('Draft pull requests cannot be merged.');
  if (pr.mergeable !== true || pr.mergeable_state !== 'clean') blockers.push('GitHub does not report a clean, mergeable pull request.');
  const allowedMergeMethods: Array<'merge' | 'squash' | 'rebase'> = [];
  if (repository.data.allow_merge_commit === true) allowedMergeMethods.push('merge');
  if (repository.data.allow_squash_merge === true) allowedMergeMethods.push('squash');
  if (repository.data.allow_rebase_merge === true) allowedMergeMethods.push('rebase');
  if (!allowedMergeMethods.includes(mergeMethod)) blockers.push('The selected merge method is disabled by repository settings.');

  const protectionData = protection.data || {};
  const requiredContexts = new Set<string>();
  const requiredContextAppIds = new Map<string, number>();
  const requiredStatusPolicy = protectionData.required_status_checks;
  if (requiredStatusPolicy && (!Array.isArray(requiredStatusPolicy.contexts) || !Array.isArray(requiredStatusPolicy.checks))) {
    blockers.push('The branch-protection required-status-check policy is incomplete.');
  }
  for (const context of requiredStatusPolicy?.contexts || []) if (typeof context === 'string' && context.trim()) requiredContexts.add(context.trim());
  for (const item of requiredStatusPolicy?.checks || []) {
    if (typeof item?.context === 'string' && item.context.trim()) {
      requiredContexts.add(item.context.trim());
      if (Number.isSafeInteger(item.app_id) && item.app_id >= 0) {
        const previousAppId = requiredContextAppIds.get(item.context.trim());
        if (previousAppId !== undefined && previousAppId !== item.app_id) blockers.push('A required status context has conflicting GitHub app identities.');
        requiredContextAppIds.set(item.context.trim(), item.app_id);
      }
    }
  }
  let requiredApprovals = 0;
  const branchReviewPolicy = protectionData.required_pull_request_reviews;
  if (branchReviewPolicy !== null && branchReviewPolicy !== undefined) {
    const branchApprovalCount = branchReviewPolicy.required_approving_review_count;
    if (!Number.isSafeInteger(branchApprovalCount) || branchApprovalCount < 0) blockers.push('The branch-protection required-review policy is incomplete.');
    else requiredApprovals = branchApprovalCount;
  }
  const rulesetTypes: string[] = [];
  const supportedRuleTypes = new Set(['required_status_checks', 'pull_request', 'required_linear_history']);
  if (rules.data.length >= 100) blockers.push('The repository ruleset list reached the inspection limit.');
  for (const ruleset of rules.data) {
    if (!ruleset || typeof ruleset !== 'object') blockers.push('The repository returned an unreadable ruleset.');
    else if (ruleset?.enforcement && !['active', 'evaluate', 'disabled'].includes(String(ruleset.enforcement))) blockers.push('A ruleset has an unknown enforcement mode.');
    else if (!['disabled', 'evaluate'].includes(String(ruleset?.enforcement || 'active')) && !Array.isArray(ruleset?.rules)) blockers.push('An active ruleset has an unreadable rule collection.');
  }
  const activeRulesets = rules.data.filter((ruleset: any) => ruleset && typeof ruleset === 'object' &&
    !['disabled', 'evaluate'].includes(String(ruleset?.enforcement || 'active')));
  for (const ruleset of activeRulesets) {
    for (const rule of ruleset.rules) {
      if (typeof rule?.type !== 'string') { blockers.push('A repository ruleset contains an unrecognised rule.'); continue; }
      rulesetTypes.push(rule.type);
      if (!supportedRuleTypes.has(rule.type)) {
        blockers.push('The active repository ruleset contains a rule this merge gate does not independently evaluate: ' + safeText(rule.type, 80) + '.');
        continue;
      }
      if (rule.type === 'required_status_checks') {
        if (!Array.isArray(rule.parameters?.required_status_checks)) blockers.push('An active required-status-check rule has incomplete parameters.');
        for (const item of rule.parameters?.required_status_checks || []) {
          if (typeof item?.context === 'string' && item.context.trim()) {
            requiredContexts.add(item.context.trim());
            if (Number.isSafeInteger(item.integration_id) && item.integration_id >= 0) {
              const previousAppId = requiredContextAppIds.get(item.context.trim());
              if (previousAppId !== undefined && previousAppId !== item.integration_id) blockers.push('A required status context has conflicting GitHub app identities.');
              requiredContextAppIds.set(item.context.trim(), item.integration_id);
            }
          }
        }
      }
      if (rule.type === 'pull_request') {
        if (!rule.parameters || typeof rule.parameters !== 'object') blockers.push('An active pull-request rule has incomplete parameters.');
        const count = rule.parameters?.required_approving_review_count;
        if (!Number.isSafeInteger(count) || count < 0) blockers.push('An active pull-request rule has an incomplete approval requirement.');
        else requiredApprovals = Math.max(requiredApprovals, count);
      }
      if (rule.type === 'required_linear_history' && mergeMethod === 'merge') blockers.push('The repository requires linear history; choose squash or rebase.');
    }
  }

  const checkRuns = checks.data.check_runs.slice(0, 100);
  const statusContexts = statuses.data.slice(0, 100);
  const requiredChecks = [...requiredContexts].sort().map(context => {
    const requiredAppId = requiredContextAppIds.get(context);
    const run = [...checkRuns].filter((item: any) => item?.name === context &&
      (requiredAppId === undefined || item?.app?.id === requiredAppId))
      .sort((a: any, b: any) => String(b.completed_at || b.started_at || '').localeCompare(String(a.completed_at || a.started_at || '')))[0];
    const status = requiredAppId === undefined ? [...statusContexts].filter((item: any) => item?.context === context)
      .sort((a: any, b: any) => String(b.updated_at || '').localeCompare(String(a.updated_at || '')))[0] : null;
    const result: 'success' | 'pending' | 'failure' | 'missing' = run
      ? run.status === 'completed' && run.conclusion === 'success' ? 'success' :
        run.status === 'in_progress' || run.status === 'queued' ? 'pending' : 'failure'
      : status ? status.state === 'success' ? 'success' : status.state === 'pending' ? 'pending' : 'failure'
      : 'missing';
    return { context, appId: requiredAppId ?? null, result };
  });
  if (checkRuns.length >= 100 || Number(checks.data.total_count || checkRuns.length) > checkRuns.length || statuses.data.length >= 100) blockers.push('The required status/check collection is truncated.');
  if (requiredChecks.some(item => item.result !== 'success')) blockers.push('One or more required status checks are pending, failing or missing.');

  const latestByReviewer = new Map<string, any>();
  let dismissStale = protectionData.required_pull_request_reviews?.dismiss_stale_reviews === true;
  for (const ruleset of activeRulesets) for (const rule of Array.isArray(ruleset?.rules) ? ruleset.rules : []) {
    if (rule?.type === 'pull_request' && rule.parameters?.dismiss_stale_reviews_on_push === true) dismissStale = true;
  }
  for (const review of reviews.data) {
    const login = typeof review?.user?.login === 'string' ? review.user.login : '';
    const submittedAt = typeof review?.submitted_at === 'string' ? review.submitted_at : '';
    const state = typeof review?.state === 'string' ? review.state : '';
    if (state === 'PENDING') continue;
    if (!['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED'].includes(state)) {
      blockers.push('The pull-request review collection contains an unknown review state.');
      continue;
    }
    if (!login || !submittedAt || !Number.isFinite(Date.parse(submittedAt))) {
      blockers.push('The pull-request review collection contains incomplete submitted-review metadata.');
      continue;
    }
    const reviewerKey = login.toLowerCase();
    const previous = latestByReviewer.get(reviewerKey);
    if (!previous || submittedAt > previous.submittedAt) latestByReviewer.set(reviewerKey, {
      login, state: review.state, submittedAt,
      commitId: typeof review?.commit_id === 'string' ? review.commit_id : '',
    });
    else if (submittedAt === previous.submittedAt && review.state !== previous.state) {
      latestByReviewer.set(reviewerKey, { ...previous, state: 'CHANGES_REQUESTED', commitId: '' });
    }
  }
  if (reviews.data.length >= 100) blockers.push('The pull-request review collection reached the inspection limit.');
  const latestReviews = [...latestByReviewer.values()];
  const authorLogin = typeof pr?.user?.login === 'string' ? pr.user.login.toLowerCase() : '';
  const approvedCount = latestReviews.filter(item => item.state === 'APPROVED' &&
    item.login.toLowerCase() !== authorLogin && (!dismissStale || item.commitId === headSha)).length;
  const changesRequestedCount = latestReviews.filter(item => item.state === 'CHANGES_REQUESTED' &&
    item.login.toLowerCase() !== authorLogin).length;
  if (changesRequestedCount > 0) blockers.push('At least one reviewer has an active changes-requested review.');
  if (approvedCount < requiredApprovals) blockers.push('The pull request does not have enough current approvals.');
  const conversationPolicy = protectionData.required_conversation_resolution;
  if (conversationPolicy !== null && conversationPolicy !== undefined && typeof conversationPolicy.enabled !== 'boolean') blockers.push('The branch-protection conversation-resolution policy is incomplete.');
  let requiredConversationResolution = conversationPolicy?.enabled === true;
  for (const ruleset of activeRulesets) for (const rule of Array.isArray(ruleset?.rules) ? ruleset.rules : []) {
    if (rule?.type === 'pull_request' && rule.parameters?.required_review_thread_resolution === true) requiredConversationResolution = true;
  }
  let unresolvedReviewThreads: number | null = null;
  if (requiredConversationResolution) {
    const query = 'query PanelForgeMergeThreads($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){reviewThreads(first:100){nodes{isResolved}pageInfo{hasNextPage}}}}}';
    const graph = await githubApiRequest('https://api.github.com/graphql', session.token, deps, 'POST',
      { query, variables: { owner: session.owner, name: session.repository, number } }, signal);
    const threads = graph.data?.data?.repository?.pullRequest?.reviewThreads;
    if (graph.status !== 200 || !Array.isArray(threads?.nodes) || threads?.pageInfo?.hasNextPage !== false || graph.data?.errors?.length) {
      throw new Error('GitHub could not confirm that every required review conversation is resolved. Merge is blocked.');
    }
    unresolvedReviewThreads = threads.nodes.filter((item: any) => item?.isResolved !== true).length;
    if (typeof unresolvedReviewThreads === 'number' && unresolvedReviewThreads > 0) blockers.push('There are unresolved review conversations.');
  }
  const inspectedAt = new Date().toISOString();
  const policyFingerprint = sha256(JSON.stringify({
    branchProtection: protectionData, rulesets: rules.data,
    mergeSettings: {
      allowMergeCommit: repository.data.allow_merge_commit === true,
      allowSquashMerge: repository.data.allow_squash_merge === true,
      allowRebaseMerge: repository.data.allow_rebase_merge === true,
    },
  }));
  const latestReviewState = latestReviews.map(item => ({
    login: item.login, state: item.state, submittedAt: item.submittedAt, commitId: item.commitId,
  })).sort((a, b) => a.login.localeCompare(b.login));
  const fingerprintValue = {
    number, headSha, baseSha, mergeable: pr.mergeable, mergeableState: pr.mergeable_state,
    state: pr.state, draft: pr.draft === true, mergeMethod, allowedMergeMethods,
    requiredChecks, requiredApprovals, approvedCount, changesRequestedCount,
    latestReviewState, unresolvedReviewThreads, requiredConversationResolution,
    rulesetTypes: [...new Set(rulesetTypes)].sort(), policyFingerprint,
  };
  const fingerprint = sha256(JSON.stringify(fingerprintValue));
  return {
    eligible: blockers.length === 0, blockers, pullRequest: {
      number, title: safeText(String(pr.title || ''), 240), headSha, baseBranch: delivery.defaultBranch,
      baseSha, mergeableState: safeText(String(pr.mergeable_state || 'unknown'), 40),
    },
    mergeMethod, allowedMergeMethods, requiredChecks, requiredApprovals, approvedCount,
    changesRequestedCount, unresolvedReviewThreads, requiredConversationResolution,
    rulesetTypes: [...new Set(rulesetTypes)].sort(), inspectedAt, fingerprint,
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
      if (existing && activeRepositoryMutations.has(existing.repositoryId)) return res.status(409).json({ error: 'A Git delivery or staging operation is in progress. Change the repository binding after it finishes.' });
      if (existing && (existing.repositoryId !== checked.repositoryId || existing.remoteName !== remoteName)) {
        for (const [id, session] of remoteAuthSessions) if (session.projectId === projectId) remoteAuthSessions.delete(id);
        for (const [id, approval] of pendingDeliveryApprovals) if (approval.projectId === projectId) pendingDeliveryApprovals.delete(id);
        for (const [id, pullRequest] of verifiedDeliveryPullRequests) if (pullRequest.projectId === projectId) verifiedDeliveryPullRequests.delete(id);
        for (const [id, approval] of pendingPullRequestMergeApprovals) if (approval.projectId === projectId) pendingPullRequestMergeApprovals.delete(id);
        for (const [id, approval] of pendingBranchCleanupApprovals) if (approval.projectId === projectId) pendingBranchCleanupApprovals.delete(id);
        for (const [id, approval] of pendingFastForwardApprovals) if (approval.projectId === projectId) pendingFastForwardApprovals.delete(id);
        for (const [id, snapshot] of pendingRecoverySnapshots) if (snapshot.projectId === projectId) pendingRecoverySnapshots.delete(id);
        for (const [id, approval] of pendingRecoveryApprovals) if (approval.projectId === projectId) pendingRecoveryApprovals.delete(id);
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
      expireRecoverySnapshots(); expireRecoveryApprovals();
      if (pendingRecoverySnapshots.size >= MAX_RECOVERY_SNAPSHOTS) return res.status(429).json({ error: 'The recovery snapshot limit is full. Review or allow existing recovery snapshots to expire before staging.' });
      const recoveryBefore = await readRecoveryState(root, deps, controller.signal);
      const retainedRecoveryBytes = [...pendingRecoverySnapshots.values()].reduce((total, item) => total + item.beforeIndexBytes.length, 0);
      if (retainedRecoveryBytes + recoveryBefore.indexBytes.length > MAX_RECOVERY_TOTAL_BYTES) return res.status(429).json({ error: 'The 64 MB total recovery snapshot memory limit would be exceeded. Allow older snapshots to expire before staging.' });
      if (recoveryBefore.state.head !== approval.head || recoveryBefore.state.indexFingerprint !== approval.indexFingerprint || recoveryBefore.state.worktreeFingerprint !== approval.worktreeFingerprint) {
        return res.status(409).json({ error: 'Repository state changed while capturing the recovery snapshot. Nothing was staged.' });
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
      const recoveryAfter = await readRecoveryState(root, deps, controller.signal);
      let recoverySnapshot: ReturnType<typeof recoverySnapshotSummary> | null = null;
      if (recoveryAfter.state.indexFingerprint !== recoveryBefore.state.indexFingerprint || recoveryAfter.state.indexBytesSha256 !== recoveryBefore.state.indexBytesSha256) {
        const snapshot: RecoverySnapshot = {
          id: randomUUID(), projectId: req.params.projectId, bindingId: binding.id, repositoryId: binding.repositoryId,
          indexPath: recoveryBefore.indexPath, beforeIndexBytes: recoveryBefore.indexBytes, beforeIndexSha256: recoveryBefore.state.indexBytesSha256,
          beforeState: recoveryBefore.state, afterState: recoveryAfter.state, paths: [...approval.selectedPaths],
          createdAt: new Date().toISOString(), expiresAt: Date.now() + RECOVERY_SNAPSHOT_TTL_MS,
        };
        pendingRecoverySnapshots.set(snapshot.id, snapshot);
        recoverySnapshot = recoverySnapshotSummary(snapshot, recoveryAfter.state);
      }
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
        recoverySnapshot,
        repository: { repositoryId: binding.repositoryId, branch: preflight.branch, head: after.head },
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to stage the approved Git paths.' });
    } finally { if (lockedRepositoryId) activeRepositoryMutations.delete(lockedRepositoryId); res.off('close', abortIfClosed); }
  });


  app.get('/api/jinky/projects/:projectId/git/recovery', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git recovery is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    expireRecoverySnapshots(); expireRecoveryApprovals();
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps);
      const snapshot = [...pendingRecoverySnapshots.values()].filter(item => item.projectId === req.params.projectId && item.bindingId === binding.id && item.repositoryId === binding.repositoryId).sort((a, b) => b.expiresAt - a.expiresAt)[0];
      if (!snapshot) return res.json({ snapshot: null, message: 'No recent in-memory recovery snapshot is available.' });
      let current: RecoveryState | null = null; let eligible = false;
      let message = 'Repository state must be rechecked before recovery.';
      try {
        const state = await readRecoveryState(root, deps); current = state.state;
        eligible = samePath(state.indexPath, snapshot.indexPath) && recoveryStateMatches(snapshot.afterState, state.state);
        message = eligible ? 'The exact post-staging state is present. You can preview and approve restoring the saved Git index.' : 'Repository HEAD, branch, index or worktree changed after the snapshot. Recovery is blocked to protect newer work.';
      } catch (error) { message = error instanceof Error ? error.message : message; }
      return res.json({ snapshot: recoverySnapshotSummary(snapshot, current || undefined), eligible, message });
    } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Unable to inspect Git recovery state.' }); }
  });

  app.post('/api/jinky/projects/:projectId/git/recovery/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git recovery approval is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId) || typeof req.body?.snapshotId !== 'string') return res.status(400).json({ error: 'A valid project and recovery snapshot are required.' });
    expireRecoverySnapshots(); expireRecoveryApprovals();
    const snapshot = pendingRecoverySnapshots.get(req.body.snapshotId);
    if (!snapshot || snapshot.projectId !== req.params.projectId) return res.status(404).json({ error: 'Recovery snapshot is missing, expired or belongs to another project.' });
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps);
      if (binding.id !== snapshot.bindingId || binding.repositoryId !== snapshot.repositoryId) return res.status(409).json({ error: 'The linked repository changed. Recovery is blocked.' });
      const current = await readRecoveryState(root, deps);
      if (!samePath(current.indexPath, snapshot.indexPath) || !recoveryStateMatches(snapshot.afterState, current.state)) return res.status(409).json({ error: 'Repository state changed after the snapshot. No recovery write was performed; inspect current Git state manually.' });
      if (pendingRecoveryApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending recovery approvals. Try again after existing approvals expire.' });
      const approvalId = randomUUID(); const expiresAt = Date.now() + RECOVERY_APPROVAL_TTL_MS;
      pendingRecoveryApprovals.set(approvalId, { id: approvalId, snapshotId: snapshot.id, projectId: snapshot.projectId, bindingId: snapshot.bindingId, repositoryId: snapshot.repositoryId, expectedState: current.state, expiresAt });
      return res.status(201).json({
        approvalId, snapshot: recoverySnapshotSummary(snapshot, current.state), expiresInMs: RECOVERY_APPROVAL_TTL_MS, writePerformed: false,
        action: 'restore-exact-pre-staging-git-index-only',
        warning: 'Approval replaces only the Git index with its exact pre-staging snapshot. The working tree is not changed. Any newer index or worktree state blocks this operation.',
      });
    } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Unable to prepare Git recovery approval.' }); }
  });

  app.post('/api/jinky/projects/:projectId/git/recovery/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git recovery approval is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId) || typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'A valid recovery approval and explicit decision are required.' });
    expireRecoverySnapshots(); expireRecoveryApprovals();
    const approval = pendingRecoveryApprovals.get(req.body.approvalId);
    if (!approval || approval.projectId !== req.params.projectId) return res.status(404).json({ error: 'Recovery approval is missing, expired, already used or belongs to another project.' });
    pendingRecoveryApprovals.delete(approval.id);
    if (!req.body.approved) return res.json({ approved: false, restorePerformed: false, message: 'Recovery was declined. The repository was not changed.' });
    const snapshot = pendingRecoverySnapshots.get(approval.snapshotId);
    if (!snapshot || snapshot.expiresAt <= Date.now()) return res.status(409).json({ error: 'The recovery snapshot expired. No recovery write was performed.' });
    let lockedRepositoryId: string | null = null;
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps);
      if (activeRepositoryMutations.has(binding.repositoryId)) return res.status(409).json({ error: 'Another approved Git operation is in progress. No recovery write was performed.' });
      activeRepositoryMutations.add(binding.repositoryId); lockedRepositoryId = binding.repositoryId;
      if (binding.id !== approval.bindingId || binding.repositoryId !== approval.repositoryId || snapshot.bindingId !== binding.id || snapshot.repositoryId !== binding.repositoryId) return res.status(409).json({ error: 'The repository binding changed. No recovery write was performed.' });
      const current = await readRecoveryState(root, deps);
      if (!samePath(current.indexPath, snapshot.indexPath) || !recoveryStateMatches(approval.expectedState, current.state) || !recoveryStateMatches(snapshot.afterState, current.state)) return res.status(409).json({ error: 'Repository HEAD, branch, index or worktree changed after recovery approval. No recovery write was performed.' });
      await restoreGitIndexSnapshot(snapshot);
      pendingRecoverySnapshots.delete(snapshot.id);
      let verified = false;
      let verificationMessage = 'The index restore was attempted, but read-back verification could not be completed. Inspect Git status manually; do not retry automatically.';
      try {
        const after = await readRecoveryState(root, deps);
        verified = after.state.head === snapshot.beforeState.head && after.state.branch === snapshot.beforeState.branch && after.state.indexFingerprint === snapshot.beforeState.indexFingerprint && after.state.indexBytesSha256 === snapshot.beforeIndexSha256;
        verificationMessage = verified ? 'The Git index exactly matches the saved pre-staging snapshot. The working tree was not changed.' : 'The index restore occurred, but the resulting state did not match the saved snapshot. Inspect Git status manually; no retry was attempted.';
      } catch (error) { verificationMessage = error instanceof Error ? error.message : verificationMessage; }
      return res.json({ approved: true, restorePerformed: true, restoreVerified: verified, worktreeChanged: false, commitCreated: false, message: verificationMessage, snapshotId: snapshot.id, beforeIndexFingerprint: snapshot.beforeState.indexFingerprint });
    } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Git recovery failed. Inspect the repository before taking another action.' }); }
    finally { if (lockedRepositoryId) activeRepositoryMutations.delete(lockedRepositoryId); }
  });

  app.post('/api/jinky/projects/:projectId/git/delivery/fast-forward/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Default-branch delivery is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Pragma', 'no-cache');
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const preparationId = typeof req.body?.commitPreparationId === 'string' ? req.body.commitPreparationId : '';
    if (!sessionId || !preparationId) return res.status(400).json({ error: 'An active GitHub session and commit-preparation identifier are required.' });
    expireRemoteAuthSessions(); expireCommitPreparations(); expireFastForwardApprovals();
    const session = remoteAuthSessions.get(sessionId);
    const preparation = pendingCommitPreparations.get(preparationId);
    if (!session || session.projectId !== req.params.projectId || session.expiresAt <= Date.now()) return res.status(401).json({ error: 'The GitHub authentication session is missing or expired.' });
    if (!preparation || preparation.projectId !== req.params.projectId || preparation.expiresAt <= Date.now()) return res.status(404).json({ error: 'The commit preparation is missing, expired or belongs to another project.' });
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (activeRepositoryMutations.has(binding.repositoryId)) return res.status(409).json({ error: 'Another approved Git operation is in progress.' });
      if (binding.id !== session.bindingId || binding.repositoryId !== session.repositoryId || binding.remoteName !== session.remoteName ||
          preparation.bindingId !== binding.id || preparation.repositoryId !== binding.repositoryId ||
          preparation.head !== session.remoteHeadSha || session.branchProtection !== 'unprotected' || session.activeRuleCount !== 0) {
        return res.status(409).json({ error: 'The repository, authenticated session or branch policy is not eligible for direct default-branch delivery. Use the pull-request route.' });
      }
      const local = await buildPreflight(binding, deps, controller.signal);
      const state = await getDiffState(root, deps, controller.signal);
      if (local.branch !== session.defaultBranch || local.detachedHead || local.head !== preparation.head ||
          local.changes.conflicted > 0 || local.operationState.merge || local.operationState.rebase || local.operationState.cherryPick ||
          state.head !== preparation.head || state.indexFingerprint !== preparation.indexFingerprint ||
          state.worktreeFingerprint !== preparation.worktreeFingerprint) {
        return res.status(409).json({ error: 'The local branch, HEAD, index or worktree changed after commit preparation. Review and prepare again.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== session.owner.toLowerCase() || identity.repository.toLowerCase() !== session.repository.toLowerCase()) return res.status(409).json({ error: 'The selected remote no longer matches the authenticated repository.' });
      await assertSafeGitHubRemoteConfig(root, deps, controller.signal);
      const staged = await readStagedDeliveryFiles(root, deps, preparation.selectedPaths, preparation.selectedHashes, controller.signal);
      const assessment = await inspectFastForwardEligibility(session, preparation, deps, controller.signal);
      if (!assessment.eligible) return res.status(409).json({ error: 'Direct default-branch delivery is not eligible. Use the pull-request delivery route.', assessment });
      const approvalId = randomUUID();
      const expiresAt = Math.min(Date.now() + DELIVERY_APPROVAL_TTL_MS, preparation.expiresAt, session.expiresAt);
      pendingFastForwardApprovals.set(approvalId, {
        id: approvalId, projectId: req.params.projectId, bindingId: binding.id, repositoryId: binding.repositoryId,
        sessionId, preparationId, head: preparation.head, indexFingerprint: preparation.indexFingerprint,
        worktreeFingerprint: preparation.worktreeFingerprint, selectedPaths: [...preparation.selectedPaths],
        selectedHashes: { ...preparation.selectedHashes }, commitMessage: preparation.commitMessage,
        owner: session.owner, repository: session.repository, defaultBranch: session.defaultBranch,
        assessmentFingerprint: assessment.fingerprint, expiresAt,
      });
      return res.status(201).json({
        approvalId, defaultBranch: session.defaultBranch, parentSha: preparation.head,
        commitMessage: preparation.commitMessage, selectedPaths: [...preparation.selectedPaths],
        stagedFileCount: staged.length, stagedBytes: staged.reduce((sum, file) => sum + file.bytes, 0),
        expiresInMs: Math.max(0, expiresAt - Date.now()), writePerformed: false, assessment,
        warning: 'Approval creates one commit whose parent is the exact current default-branch HEAD and attempts one normal non-force push. Any branch protection, active ruleset or concurrent update blocks the update. No PR is created.',
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Unable to prepare default-branch delivery.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.post('/api/jinky/projects/:projectId/git/delivery/fast-forward/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Default-branch delivery is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Pragma', 'no-cache');
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'A fast-forward approval identifier and explicit decision are required.' });
    expireRemoteAuthSessions(); expireFastForwardApprovals();
    const approval = pendingFastForwardApprovals.get(req.body.approvalId);
    if (!approval || approval.projectId !== req.params.projectId) return res.status(404).json({ error: 'The fast-forward approval is missing, expired, already used or belongs to another project.' });
    pendingFastForwardApprovals.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, defaultBranchUpdated: false, writePerformed: false, message: 'Default-branch delivery was declined. No remote write was performed.' });
    for (const [id, pending] of pendingDeliveryApprovals) if (pending.preparationId === approval.preparationId) pendingDeliveryApprovals.delete(id);
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    let lockedRepositoryId: string | null = null;
    let remoteObjectCreated = false;
    let pushAttempted = false;
    try {
      const session = remoteAuthSessions.get(approval.sessionId);
      const preparation = pendingCommitPreparations.get(approval.preparationId);
      if (!session || session.projectId !== req.params.projectId || session.expiresAt <= Date.now()) return res.status(401).json({ error: 'The GitHub session expired before default-branch delivery. No ref update was attempted.' });
      if (!preparation || preparation.projectId !== req.params.projectId || preparation.expiresAt <= Date.now()) return res.status(409).json({ error: 'The approved commit preparation expired. No ref update was attempted.' });
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (activeRepositoryMutations.has(binding.repositoryId)) return res.status(409).json({ error: 'Another approved Git operation is in progress. No ref update was attempted.' });
      activeRepositoryMutations.add(binding.repositoryId); lockedRepositoryId = binding.repositoryId;
      if (binding.id !== approval.bindingId || binding.repositoryId !== approval.repositoryId ||
          session.bindingId !== binding.id || session.repositoryId !== binding.repositoryId || session.remoteName !== binding.remoteName ||
          preparation.bindingId !== binding.id || preparation.repositoryId !== binding.repositoryId ||
          preparation.head !== approval.head || preparation.indexFingerprint !== approval.indexFingerprint ||
          preparation.worktreeFingerprint !== approval.worktreeFingerprint || preparation.commitMessage !== approval.commitMessage ||
          JSON.stringify(preparation.selectedPaths) !== JSON.stringify(approval.selectedPaths) ||
          JSON.stringify(preparation.selectedHashes) !== JSON.stringify(approval.selectedHashes) ||
          session.defaultBranch !== approval.defaultBranch || session.branchProtection !== 'unprotected' || session.activeRuleCount !== 0) {
        return res.status(409).json({ error: 'The repository binding, session, staged preparation or branch policy changed. No default-branch write was attempted.' });
      }
      const local = await buildPreflight(binding, deps, controller.signal);
      const state = await getDiffState(root, deps, controller.signal);
      if (local.branch !== approval.defaultBranch || local.detachedHead || local.head !== approval.head ||
          local.changes.conflicted > 0 || local.operationState.merge || local.operationState.rebase || local.operationState.cherryPick ||
          state.head !== approval.head || state.indexFingerprint !== approval.indexFingerprint ||
          state.worktreeFingerprint !== approval.worktreeFingerprint) {
        pendingCommitPreparations.delete(approval.preparationId);
        return res.status(409).json({ error: 'The local branch, HEAD, index or worktree changed after fast-forward approval. No remote ref update was attempted.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== session.owner.toLowerCase() || identity.repository.toLowerCase() !== session.repository.toLowerCase()) return res.status(409).json({ error: 'The selected remote identity changed. No ref update was attempted.' });
      await assertSafeGitHubRemoteConfig(root, deps, controller.signal);
      const staged = await readStagedDeliveryFiles(root, deps, approval.selectedPaths, approval.selectedHashes, controller.signal);
      const assessment = await inspectFastForwardEligibility(session, preparation, deps, controller.signal);
      if (!assessment.eligible || assessment.fingerprint !== approval.assessmentFingerprint || assessment.defaultBranchSha !== approval.head) return res.status(409).json({ error: 'The default-branch head or policy changed after approval. No remote ref update was attempted; prepare a new assessment.', assessment });
      const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository);
      // Build the exact staged tree and commit in the local object database so Git can
      // actually transmit those objects during the subsequent normal fast-forward push.
      // This creates no local branch/ref and does not move HEAD or alter the index.
      const treeSha = (await runGit(root, ['write-tree'], deps, controller.signal)).trim();
      if (!/^[a-f0-9]{40,64}$/i.test(treeSha)) return res.status(409).json({ error: 'The exact approved staged index could not be written as a Git tree. No remote ref update was attempted.' });
      const user = await githubApiGet('https://api.github.com/user', session.token, deps, controller.signal);
      const userId = Number(user.data?.id);
      const userLogin = safeText(String(user.data?.login || ''), 39);
      if (user.status !== 200 || !Number.isSafeInteger(userId) || userId <= 0 || !/^[A-Za-z0-9-]{1,39}$/.test(userLogin)) {
        return res.status(409).json({ error: 'GitHub did not provide a verified commit author identity. No remote ref update was attempted.' });
      }
      const authorEmail = userId + '+' + userLogin + '@users.noreply.github.com';
      const commitDate = new Date().toISOString();
      const commitEnvironment: NodeJS.ProcessEnv = {
        GIT_AUTHOR_NAME: userLogin, GIT_AUTHOR_EMAIL: authorEmail, GIT_AUTHOR_DATE: commitDate,
        GIT_COMMITTER_NAME: userLogin, GIT_COMMITTER_EMAIL: authorEmail, GIT_COMMITTER_DATE: commitDate,
      };
      const commitSha = (await runGitWithEnvironment(root, [
        'commit-tree', treeSha, '-p', approval.head, '-m', approval.commitMessage,
      ], deps, commitEnvironment, controller.signal)).trim();
      if (!/^[a-f0-9]{40,64}$/i.test(commitSha)) return res.status(409).json({ error: 'Git did not create a verifiable commit object. No remote ref update was attempted.' });
      const [verifiedTree, verifiedParents] = await Promise.all([
        runGit(root, ['rev-parse', commitSha + '^{tree}'], deps, controller.signal),
        runGit(root, ['rev-list', '--parents', '-n', '1', commitSha], deps, controller.signal),
      ]);
      const parentFields = verifiedParents.trim().split(' ').filter(Boolean);
      if (verifiedTree.trim() !== treeSha || parentFields.length !== 2 || parentFields[0] !== commitSha || parentFields[1] !== approval.head) {
        return res.status(409).json({ error: 'The local commit object did not verify against the exact staged tree and approved parent. No remote ref update was attempted.' });
      }
      const finalAssessment = await inspectFastForwardEligibility(session, preparation, deps, controller.signal);
      const finalBinding = await getBoundRepository(req.params.projectId, deps, controller.signal);
      const finalStaged = await readStagedDeliveryFiles(root, deps, approval.selectedPaths, approval.selectedHashes, controller.signal);
      const finalLocal = await buildPreflight(binding, deps, controller.signal);
      const finalState = await getDiffState(root, deps, controller.signal);
      if (!finalAssessment.eligible || finalAssessment.fingerprint !== approval.assessmentFingerprint ||
          finalBinding.binding.id !== binding.id || finalBinding.binding.repositoryId !== binding.repositoryId ||
          finalBinding.binding.remoteName !== binding.remoteName || finalBinding.root !== root ||
          finalLocal.branch !== approval.defaultBranch || finalLocal.detachedHead || finalLocal.head !== approval.head ||
          finalLocal.changes.conflicted > 0 || finalLocal.operationState.merge || finalLocal.operationState.rebase || finalLocal.operationState.cherryPick ||
          finalState.head !== approval.head || finalState.indexFingerprint !== approval.indexFingerprint ||
          finalState.worktreeFingerprint !== approval.worktreeFingerprint || finalStaged.length !== staged.length ||
          controller.signal.aborted || session.expiresAt <= Date.now() || approval.expiresAt <= Date.now() ||
          remoteAuthSessions.get(approval.sessionId) !== session) {
        return res.status(409).json({ error: 'The policy, remote head, staged content, local state, session or repository binding changed immediately before the push. No ref update was attempted.', writePerformed: remoteObjectCreated });
      }
      let pushSucceeded = false;
      let pushError = false;
      try {
        pushAttempted = true;
        await pushGitHubBranchFastForward(root, identity.canonicalUrl, approval.defaultBranch, commitSha, session.token, deps, controller.signal);
        pushSucceeded = true;
      } catch { pushError = true; }
      try {
        const branch = await githubApiGet(apiBase + '/branches/' + encodeURIComponent(approval.defaultBranch), session.token, deps, controller.signal);
        const remoteHead = branch.data?.commit?.sha;
        if (branch.status !== 200 || branch.data?.name !== approval.defaultBranch ||
            typeof remoteHead !== 'string' || !/^[a-f0-9]{40,64}$/i.test(remoteHead)) {
          return res.status(409).json({ approved: true, defaultBranchUpdated: null, commitReachable: false, writePerformed: true, commitSha, message: 'The push was attempted, but the default-branch ref could not be read back. The outcome is unknown; inspect GitHub before taking further action. No retry was attempted.' });
        }
        let reachable = remoteHead === commitSha;
        if (!reachable) {
          const compare = await githubApiGet(apiBase + '/compare/' + encodeURIComponent(commitSha) + '...' + encodeURIComponent(remoteHead), session.token, deps, controller.signal);
          reachable = compare.status === 200 && ['ahead', 'identical'].includes(String(compare.data?.status)) && compare.data?.merge_base_commit?.sha === commitSha;
        }
        if (reachable) {
          session.remoteHeadSha = remoteHead;
          pendingCommitPreparations.delete(approval.preparationId);
          return res.json({ approved: true, defaultBranchUpdated: pushSucceeded, commitReachable: true, writePerformed: true,
            commitSha, defaultBranch: approval.defaultBranch, defaultBranchHeadSha: remoteHead,
            message: pushSucceeded
              ? 'The reviewed commit was pushed as a normal fast-forward and is verified on the default branch. No force-push or pull request was used. The local HEAD and index were not changed; fetch and fast-forward the local branch before the next delivery.'
              : 'The exact commit is verified in the default-branch history, but the push command did not confirm success. Delivery attribution is unknown; do not retry.' });
        }
        return res.status(409).json({ approved: true, defaultBranchUpdated: false, commitReachable: false, writePerformed: true,
          commitSha, defaultBranch: approval.defaultBranch, defaultBranchHeadSha: remoteHead,
          message: pushError ? 'The normal fast-forward push failed and the default branch does not contain the reviewed commit. No retry was attempted; use the pull-request route.'
            : 'The push command returned success, but the default branch does not contain the reviewed commit. Inspect GitHub before further action; no retry was attempted.' });
      } catch {
        return res.status(409).json({ approved: true, defaultBranchUpdated: null, commitReachable: false, writePerformed: true, commitSha,
          message: 'The push was attempted, but read-only reconciliation failed. Outcome unknown; inspect GitHub and do not retry.' });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (pushAttempted) return res.status(409).json({ approved: true, defaultBranchUpdated: null, commitReachable: false, writePerformed: true, message: 'The default-branch push was attempted, but the outcome could not be confirmed. Inspect GitHub before taking further action. No retry was attempted.' });
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Default-branch delivery failed before a ref update.', writePerformed: remoteObjectCreated, defaultBranchUpdated: false });
    } finally {
      if (lockedRepositoryId) activeRepositoryMutations.delete(lockedRepositoryId);
      res.off('close', abortIfClosed);
    }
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
    for (const [id, pending] of pendingFastForwardApprovals) if (pending.preparationId === approval.preparationId) pendingFastForwardApprovals.delete(id);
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
      if (!Number.isSafeInteger(pullRequest.number) || pullRequest.number <= 0) {
        return res.json({
          approved: true, branchCreated: true, pullRequestCreated: false, writePerformed: true,
          commitSha, branchName: approval.branchName, branchUrl, compareUrl,
          message: 'The delivery branch was created, but GitHub did not return a valid pull-request number. The branch was retained; inspect it manually before any further action.',
        });
      }
      const verifiedPullRequest: VerifiedDeliveryPullRequest = {
        projectId: req.params.projectId, sessionId: approval.sessionId, repositoryId: approval.repositoryId,
        owner: approval.owner, repository: approval.repository, number: pullRequest.number,
        branchName: approval.branchName, defaultBranch: approval.defaultBranch, headSha: commitSha,
        expiresAt: session.expiresAt,
      };
      verifiedDeliveryPullRequests.set(approval.sessionId + ':' + pullRequest.number, verifiedPullRequest);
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

  app.get('/api/jinky/projects/:projectId/git/delivery/pull-request/:pullRequestNumber/preflight', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Pull-request inspection is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    const number = Number(req.params.pullRequestNumber);
    const sessionId = typeof req.query.sessionId === 'string' ? req.query.sessionId : '';
    if (!Number.isSafeInteger(number) || number <= 0 || !sessionId) return res.status(400).json({ error: 'A valid pull-request number and active authentication session are required.' });
    expireRemoteAuthSessions();
    const session = remoteAuthSessions.get(sessionId);
    const delivery = verifiedDeliveryPullRequests.get(sessionId + ':' + number);
    if (!session || session.projectId !== req.params.projectId || !delivery ||
        delivery.projectId !== req.params.projectId || delivery.sessionId !== sessionId ||
        delivery.expiresAt <= Date.now()) {
      return res.status(404).json({ error: 'This pull request is not linked to a verified delivery in the active project session. Create or authenticate the delivery again.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (binding.id !== session.bindingId || binding.repositoryId !== session.repositoryId ||
          delivery.repositoryId !== binding.repositoryId || binding.remoteName !== session.remoteName) {
        return res.status(409).json({ error: 'The linked repository or authenticated remote changed. Re-authenticate before inspecting this pull request.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== session.owner.toLowerCase() ||
          identity.repository.toLowerCase() !== session.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The selected Git remote no longer matches the authenticated GitHub repository.' });
      }
      const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository);
      const [pull, checks, statuses, reviews, protection, rules] = await Promise.all([
        githubApiGet(apiBase + '/pulls/' + number, session.token, deps, controller.signal),
        githubApiGet(apiBase + '/commits/' + delivery.headSha + '/check-runs?per_page=100', session.token, deps, controller.signal),
        githubApiGet(apiBase + '/commits/' + delivery.headSha + '/statuses?per_page=100', session.token, deps, controller.signal),
        githubApiGet(apiBase + '/pulls/' + number + '/reviews?per_page=100', session.token, deps, controller.signal),
        githubApiGet(apiBase + '/branches/' + encodeURIComponent(delivery.defaultBranch) + '/protection', session.token, deps, controller.signal),
        githubApiGet(apiBase + '/rules/branches/' + encodeURIComponent(delivery.defaultBranch), session.token, deps, controller.signal),
      ]);
      if (pull.status !== 200 || checks.status !== 200 || statuses.status !== 200 ||
          reviews.status !== 200 || protection.status !== 200 || rules.status !== 200 ||
          !Array.isArray(checks.data?.check_runs) || !Array.isArray(statuses.data) ||
          !Array.isArray(reviews.data) || !Array.isArray(rules.data)) {
        return res.status(409).json({ error: 'GitHub did not provide complete pull-request, check, review and branch-policy data. Inspection is incomplete; no merge capability is enabled.' });
      }
      const pr = pull.data;
      if (pr?.base?.repo?.full_name?.toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase() ||
          pr?.head?.repo?.full_name?.toLowerCase() !== (session.owner + '/' + session.repository).toLowerCase() ||
          pr?.head?.ref !== delivery.branchName || pr?.head?.sha !== delivery.headSha ||
          pr?.base?.ref !== delivery.defaultBranch) {
        return res.status(409).json({ error: 'The pull request no longer matches the exact delivered branch, commit and default-branch target. No further Git action is available.' });
      }
      const protectionData = protection.data || {};
      const requiredContexts = new Set<string>();
      for (const context of protectionData.required_status_checks?.contexts || []) if (typeof context === 'string' && context.trim()) requiredContexts.add(context.trim());
      for (const item of protectionData.required_status_checks?.checks || []) if (typeof item?.context === 'string' && item.context.trim()) requiredContexts.add(item.context.trim());
      let requiredApprovals = Number(protectionData.required_pull_request_reviews?.required_approving_review_count || 0);
      if (!Number.isFinite(requiredApprovals) || requiredApprovals < 0) {
        return res.status(409).json({ error: 'GitHub returned an invalid required-review policy value. Inspection is incomplete and no merge capability is enabled.' });
      }
      const rulesetTypes: string[] = [];
      for (const ruleset of rules.data) {
        for (const rule of Array.isArray(ruleset?.rules) ? ruleset.rules : []) {
          if (typeof rule?.type === 'string') rulesetTypes.push(rule.type);
          if (rule?.type === 'required_status_checks') {
            for (const item of rule.parameters?.required_status_checks || []) {
              if (typeof item?.context === 'string' && item.context.trim()) requiredContexts.add(item.context.trim());
            }
          }
          if (rule?.type === 'pull_request') {
            const count = Number(rule.parameters?.required_approving_review_count || 0);
            if (!Number.isFinite(count) || count < 0) {
              return res.status(409).json({ error: 'GitHub returned an invalid ruleset review requirement. Inspection is incomplete and no merge capability is enabled.' });
            }
            requiredApprovals = Math.max(requiredApprovals, count);
          }
        }
      }
      const checkRuns = checks.data.check_runs.slice(0, 100).map((item: any) => ({
        name: safeText(String(item?.name || 'Unnamed check'), 160),
        status: safeText(String(item?.status || 'unknown'), 40),
        conclusion: item?.conclusion == null ? null : safeText(String(item.conclusion), 40),
        app: safeText(String(item?.app?.slug || item?.app?.name || ''), 100),
        startedAt: typeof item?.started_at === 'string' ? item.started_at : null,
        completedAt: typeof item?.completed_at === 'string' ? item.completed_at : null,
      }));
      const statusContexts = statuses.data.slice(0, 100).map((item: any) => ({
        context: safeText(String(item?.context || 'Unnamed status'), 160),
        state: safeText(String(item?.state || 'unknown'), 40),
        description: safeText(String(item?.description || ''), 200),
        updatedAt: typeof item?.updated_at === 'string' ? item.updated_at : null,
      }));
      const requiredCheckResults = [...requiredContexts].sort().map(context => {
        const run = [...checkRuns].filter((item: any) => item.name === context)
          .sort((a: any, b: any) => String(b.completedAt || b.startedAt || '').localeCompare(String(a.completedAt || a.startedAt || '')))[0];
        const status = [...statusContexts].filter((item: any) => item.context === context)
          .sort((a: any, b: any) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))[0];
        const result = run
          ? run.status === 'completed' && run.conclusion === 'success' ? 'success' :
            run.status === 'in_progress' || run.status === 'queued' ? 'pending' : 'failure'
          : status ? status.state === 'success' ? 'success' : status.state === 'pending' ? 'pending' : 'failure'
          : 'missing';
        return { context, result };
      });
      const latestByReviewer = new Map<string, any>();
      for (const review of reviews.data) {
        const login = typeof review?.user?.login === 'string' ? review.user.login : '';
        const submittedAt = typeof review?.submitted_at === 'string' ? review.submitted_at : '';
        if (!login || !submittedAt || !['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED', 'DISMISSED'].includes(review?.state)) continue;
        const previous = latestByReviewer.get(login);
        if (!previous || submittedAt > previous.submittedAt) latestByReviewer.set(login, { login: safeText(login, 100), state: review.state, submittedAt });
      }
      const latestReviews = [...latestByReviewer.values()].sort((a, b) => a.login.localeCompare(b.login));
      const approvedCount = latestReviews.filter(item => item.state === 'APPROVED').length;
      const changesRequestedCount = latestReviews.filter(item => item.state === 'CHANGES_REQUESTED').length;
      const checkRunsTruncated = Number(checks.data.total_count || checkRuns.length) > checkRuns.length;
      const statusContextsTruncated = statuses.data.length >= 100;
      const reviewsTruncated = reviews.data.length >= 100;
      return res.json({
        pullRequest: {
          number, title: safeText(String(pr.title || ''), 240), state: safeText(String(pr.state || 'unknown'), 40),
          draft: pr.draft === true, merged: pr.merged === true,
          mergeable: typeof pr.mergeable === 'boolean' ? pr.mergeable : null,
          mergeableState: safeText(String(pr.mergeable_state || 'unknown'), 40),
          url: typeof pr.html_url === 'string' ? pr.html_url : null,
          baseBranch: delivery.defaultBranch, headBranch: delivery.branchName, headSha: delivery.headSha,
        },
        checks: {
          required: requiredCheckResults, requiredCount: requiredCheckResults.length,
          allRequiredSuccessful: !checkRunsTruncated && !statusContextsTruncated && requiredCheckResults.every(item => item.result === 'success'),
          checkRuns, statusContexts, truncated: checkRunsTruncated || statusContextsTruncated,
        },
        reviews: {
          requiredApprovals, approvedCount, changesRequestedCount, latest: latestReviews,
          truncated: reviewsTruncated,
        },
        branchPolicy: {
          branchProtection: true, rulesetCount: rules.data.length,
          rulesetTypes: [...new Set(rulesetTypes)].sort(),
          requiredConversationResolution: protectionData.required_conversation_resolution?.enabled === true,
        },
        inspectedAt: new Date().toISOString(), writePerformed: false,
        capabilities: { merge: false, branchCleanup: false },
        note: 'Read-only inspection only. This report does not authorise or perform a merge; review-thread resolution and all repository merge rules are not evaluated here.',
      });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Pull-request inspection failed. No remote write was performed.' });
    } finally { res.off('close', abortIfClosed); }
  });


  app.post('/api/jinky/projects/:projectId/git/delivery/pull-request/:pullRequestNumber/merge/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Pull-request merge preparation is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Pragma', 'no-cache');
    const number = Number(req.params.pullRequestNumber);
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    const mergeMethod = req.body?.mergeMethod;
    if (!Number.isSafeInteger(number) || number <= 0 || !sessionId || !['merge', 'squash', 'rebase'].includes(mergeMethod)) {
      return res.status(400).json({ error: 'A valid pull-request number, active session and supported merge method are required.' });
    }
    expireRemoteAuthSessions(); expirePullRequestMergeApprovals();
    const session = remoteAuthSessions.get(sessionId);
    const delivery = verifiedDeliveryPullRequests.get(sessionId + ':' + number);
    if (!session || session.projectId !== req.params.projectId || !delivery || delivery.projectId !== req.params.projectId ||
        delivery.sessionId !== sessionId || delivery.expiresAt <= Date.now()) {
      return res.status(404).json({ error: 'This pull request is not linked to a verified delivery in the active project session.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (binding.id !== session.bindingId || binding.repositoryId !== session.repositoryId || binding.remoteName !== session.remoteName) {
        return res.status(409).json({ error: 'The linked repository changed. Re-authenticate before preparing a merge.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== session.owner.toLowerCase() || identity.repository.toLowerCase() !== session.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The selected remote no longer matches the authenticated repository.' });
      }
      const assessment = await inspectPullRequestMergeEligibility(session, delivery, mergeMethod, deps, controller.signal);
      if (!assessment.eligible) return res.status(409).json({ error: 'The pull request is not currently eligible: ' + assessment.blockers.join(' '), assessment });
      if (pendingPullRequestMergeApprovals.size >= MAX_PENDING_DELIVERY_APPROVALS) return res.status(429).json({ error: 'Too many pending merge approvals. Wait for an existing approval to expire.' });
      const approvalId = randomUUID();
      const expiresAt = Math.min(Date.now() + DELIVERY_APPROVAL_TTL_MS, session.expiresAt, delivery.expiresAt);
      pendingPullRequestMergeApprovals.set(approvalId, {
        id: approvalId, projectId: req.params.projectId, sessionId, repositoryId: session.repositoryId,
        pullRequestNumber: number, headSha: assessment.pullRequest.headSha, baseSha: assessment.pullRequest.baseSha,
        mergeMethod, assessmentFingerprint: assessment.fingerprint, expiresAt,
      });
      return res.status(201).json({ approvalId, expiresInMs: Math.max(0, expiresAt - Date.now()), assessment, writePerformed: false });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Merge eligibility inspection failed. No merge was performed.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.post('/api/jinky/projects/:projectId/git/delivery/pull-request/:pullRequestNumber/merge/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Pull-request merge approval is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Pragma', 'no-cache');
    const number = Number(req.params.pullRequestNumber);
    const approvalId = typeof req.body?.approvalId === 'string' ? req.body.approvalId : '';
    if (!Number.isSafeInteger(number) || number <= 0 || !approvalId || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A valid pull-request number, approval identifier and explicit decision are required.' });
    }
    expireRemoteAuthSessions(); expirePullRequestMergeApprovals();
    const approval = pendingPullRequestMergeApprovals.get(approvalId);
    if (!approval || approval.projectId !== req.params.projectId || approval.pullRequestNumber !== number) {
      return res.status(404).json({ error: 'The merge approval is missing, expired, already used or belongs to another pull request.' });
    }
    pendingPullRequestMergeApprovals.delete(approvalId);
    if (!req.body.approved) return res.json({ approved: false, mergePerformed: false, mergeVerified: false, writePerformed: false, message: 'Merge declined. No remote write was performed.' });
    const session = remoteAuthSessions.get(approval.sessionId);
    const delivery = verifiedDeliveryPullRequests.get(approval.sessionId + ':' + number);
    if (!session || session.projectId !== req.params.projectId || session.expiresAt <= Date.now() ||
        !delivery || delivery.projectId !== req.params.projectId || delivery.repositoryId !== approval.repositoryId ||
        delivery.headSha !== approval.headSha || delivery.expiresAt <= Date.now()) {
      return res.status(409).json({ error: 'The authenticated session or verified delivery expired or changed. No merge was performed.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    let lockedRepositoryId: string | null = null;
    let mergeWriteAttempted = false;
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (activeRepositoryMutations.has(binding.repositoryId)) return res.status(409).json({ error: 'Another approved Git operation is active. No merge was performed.' });
      activeRepositoryMutations.add(binding.repositoryId); lockedRepositoryId = binding.repositoryId;
      if (binding.id !== session.bindingId || binding.repositoryId !== session.repositoryId || binding.remoteName !== session.remoteName) {
        return res.status(409).json({ error: 'The linked repository changed after merge approval. No merge was performed.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== session.owner.toLowerCase() || identity.repository.toLowerCase() !== session.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The selected remote identity changed after merge approval. No merge was performed.' });
      }
      const assessment = await inspectPullRequestMergeEligibility(session, delivery, approval.mergeMethod, deps, controller.signal);
      if (!assessment.eligible || assessment.fingerprint !== approval.assessmentFingerprint ||
          assessment.pullRequest.headSha !== approval.headSha || assessment.pullRequest.baseSha !== approval.baseSha) {
        return res.status(409).json({ error: 'The pull request, target branch, checks, reviews or policy changed after approval. Review a fresh merge assessment; no merge was performed.', assessment });
      }
      if (controller.signal.aborted || session.expiresAt <= Date.now() || approval.expiresAt <= Date.now() ||
          delivery.expiresAt <= Date.now() || remoteAuthSessions.get(approval.sessionId) !== session ||
          verifiedDeliveryPullRequests.get(approval.sessionId + ':' + number) !== delivery) {
        return res.status(409).json({ error: 'The approval, authenticated session or verified delivery expired or was revoked immediately before the merge. No merge was performed.' });
      }
      const currentBinding = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (currentBinding.binding.id !== binding.id || currentBinding.binding.repositoryId !== binding.repositoryId ||
          currentBinding.binding.remoteName !== binding.remoteName || currentBinding.root !== root) {
        return res.status(409).json({ error: 'The repository binding changed immediately before the merge. No merge was performed.' });
      }
      const currentRemoteUrl = await runGit(currentBinding.root, ['remote', 'get-url', currentBinding.binding.remoteName!], deps, controller.signal);
      const currentIdentity = parseGitHubRemoteIdentity(currentRemoteUrl);
      if (currentIdentity.owner.toLowerCase() !== session.owner.toLowerCase() ||
          currentIdentity.repository.toLowerCase() !== session.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The GitHub remote identity changed immediately before the merge. No merge was performed.' });
      }
      if (controller.signal.aborted || session.expiresAt <= Date.now() || approval.expiresAt <= Date.now() ||
          delivery.expiresAt <= Date.now() || remoteAuthSessions.get(approval.sessionId) !== session ||
          verifiedDeliveryPullRequests.get(approval.sessionId + ':' + number) !== delivery) {
        return res.status(409).json({ error: 'The approval or authenticated delivery session expired or was revoked before the merge request. No merge was performed.' });
      }
      let mergeResponse: { status: number; data: any } | null = null;
      let mergeRequestError = false;
      try {
        mergeWriteAttempted = true;
        mergeResponse = await githubApiRequest(
          'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository) + '/pulls/' + number + '/merge',
          session.token, deps, 'PUT', { sha: approval.headSha, merge_method: approval.mergeMethod }, controller.signal,
        );
      } catch { mergeRequestError = true; }
      // Never repeat the non-idempotent merge request. Reconcile only with GET requests.
      const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository);
      let mergePerformed: boolean | null = null;
      let mergedSha: string | null = null;
      let defaultBranchSha: string | null = null;
      try {
        const [mergedPull, branch] = await Promise.all([
          githubApiGet(apiBase + '/pulls/' + number, session.token, deps, controller.signal),
          githubApiGet(apiBase + '/branches/' + encodeURIComponent(delivery.defaultBranch), session.token, deps, controller.signal),
        ]);
        mergePerformed = mergedPull.status === 200 && typeof mergedPull.data?.merged === 'boolean' ? mergedPull.data.merged : null;
        mergedSha = typeof mergedPull.data?.merge_commit_sha === 'string' ? mergedPull.data.merge_commit_sha : null;
        let ancestryVerified = false;
        if (branch.status === 200 && typeof branch.data?.commit?.sha === 'string' &&
            /^[a-f0-9]{40,64}$/i.test(branch.data.commit.sha) && mergedSha && /^[a-f0-9]{40,64}$/i.test(mergedSha)) {
          defaultBranchSha = branch.data.commit.sha;
          const compare = await githubApiGet(apiBase + '/compare/' + encodeURIComponent(mergedSha) + '...' + encodeURIComponent(delivery.defaultBranch), session.token, deps, controller.signal);
          ancestryVerified = compare.status === 200 &&
            ['ahead', 'identical'].includes(String(compare.data?.status)) &&
            compare.data?.merge_base_commit?.sha === mergedSha;
        }
        const mergeResponseMatches = mergeResponse?.status !== 200 ||
          (mergeResponse.data?.merged === true && mergeResponse.data?.sha === mergedSha);
        const mergeVerified = mergePerformed === true && Boolean(mergedSha) &&
          mergedPull.data?.head?.sha === approval.headSha && ancestryVerified && mergeResponseMatches;
        if (!mergeVerified) {
          return res.status(409).json({
            approved: true, mergePerformed, mergeVerified: false, writePerformed: mergeWriteAttempted,
            mergeSha: mergedSha, defaultBranchSha, message: mergeRequestError
              ? 'The merge request outcome could not be confirmed. No retry was attempted; inspect the pull request and default branch before any further action.'
              : 'GitHub did not confirm a merged pull request and verified default-branch ancestry. No retry was attempted.',
          });
        }
        return res.json({
          approved: true, mergePerformed: true, mergeVerified: true, writePerformed: true,
          mergeSha: mergedSha, defaultBranchSha, pullRequestNumber: number,
          mergeMethod: approval.mergeMethod, message: 'GitHub confirms the pull request is merged and the resulting merge commit is reachable from the target default branch.',
        });
      } catch {
        return res.status(409).json({
          approved: true, mergePerformed, mergeVerified: false, writePerformed: mergeWriteAttempted,
          mergeSha: mergedSha, defaultBranchSha,
          message: 'The merge request was attempted, but GET-only outcome reconciliation failed. The outcome may be unknown; inspect GitHub before taking any further action. No retry was attempted.',
        });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (mergeWriteAttempted) return res.status(409).json({
        approved: true, mergePerformed: null, mergeVerified: false, writePerformed: true,
        message: 'The merge request was attempted, but the outcome could not be confirmed. Inspect GitHub before taking any further action. No retry was attempted.',
      });
      return res.status(409).json({ error: error instanceof Error ? error.message : 'The approved merge could not be verified. No merge write was performed.' });
    } finally {
      if (lockedRepositoryId) activeRepositoryMutations.delete(lockedRepositoryId);
      res.off('close', abortIfClosed);
    }
  });

  app.post('/api/jinky/projects/:projectId/git/delivery/pull-request/:pullRequestNumber/cleanup/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Remote branch cleanup preparation is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Pragma', 'no-cache');
    const number = Number(req.params.pullRequestNumber);
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId : '';
    if (!Number.isSafeInteger(number) || number <= 0 || !sessionId) return res.status(400).json({ error: 'A valid pull-request number and active session are required.' });
    expireRemoteAuthSessions(); expireBranchCleanupApprovals();
    const session = remoteAuthSessions.get(sessionId);
    const delivery = verifiedDeliveryPullRequests.get(sessionId + ':' + number);
    if (!session || session.projectId !== req.params.projectId || !delivery || delivery.projectId !== req.params.projectId ||
        delivery.sessionId !== sessionId || delivery.expiresAt <= Date.now()) {
      return res.status(404).json({ error: 'This pull request is not linked to a verified delivery in the active project session.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (binding.id !== session.bindingId || binding.repositoryId !== session.repositoryId || binding.remoteName !== session.remoteName) {
        return res.status(409).json({ error: 'The linked repository changed. Re-authenticate before preparing branch cleanup.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== session.owner.toLowerCase() || identity.repository.toLowerCase() !== session.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The selected remote no longer matches the authenticated repository.' });
      }
      const assessment = await inspectMergedDeliveryBranchCleanup(session, delivery, deps, controller.signal);
      if (!assessment.eligible) return res.status(409).json({ error: 'The delivery branch is not eligible for cleanup: ' + assessment.blockers.join(' '), assessment });
      if (pendingBranchCleanupApprovals.size >= MAX_PENDING_DELIVERY_APPROVALS) return res.status(429).json({ error: 'Too many pending branch-cleanup approvals. Wait for an existing approval to expire.' });
      const approvalId = randomUUID();
      const expiresAt = Math.min(Date.now() + DELIVERY_APPROVAL_TTL_MS, session.expiresAt, delivery.expiresAt);
      pendingBranchCleanupApprovals.set(approvalId, {
        id: approvalId, projectId: req.params.projectId, sessionId, repositoryId: session.repositoryId,
        pullRequestNumber: number, branchName: delivery.branchName, headSha: delivery.headSha,
        mergeSha: assessment.mergeSha!, defaultBranchSha: assessment.defaultBranchSha,
        assessmentFingerprint: assessment.fingerprint, expiresAt,
      });
      return res.status(201).json({ approvalId, expiresInMs: Math.max(0, expiresAt - Date.now()), assessment, writePerformed: false });
    } catch (error) {
      if (controller.signal.aborted) return;
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Branch-cleanup eligibility inspection failed. No remote write was performed.' });
    } finally { res.off('close', abortIfClosed); }
  });

  app.post('/api/jinky/projects/:projectId/git/delivery/pull-request/:pullRequestNumber/cleanup/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Remote branch cleanup approval is available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Pragma', 'no-cache');
    const number = Number(req.params.pullRequestNumber);
    const approvalId = typeof req.body?.approvalId === 'string' ? req.body.approvalId : '';
    if (!Number.isSafeInteger(number) || number <= 0 || !approvalId || typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ error: 'A valid pull-request number, approval identifier and explicit decision are required.' });
    }
    expireRemoteAuthSessions(); expireBranchCleanupApprovals();
    const approval = pendingBranchCleanupApprovals.get(approvalId);
    if (!approval || approval.projectId !== req.params.projectId || approval.pullRequestNumber !== number) {
      return res.status(404).json({ error: 'The branch-cleanup approval is missing, expired, already used or belongs to another pull request.' });
    }
    pendingBranchCleanupApprovals.delete(approvalId);
    if (!req.body.approved) return res.json({ approved: false, cleanupPerformed: false, cleanupVerified: false, writePerformed: false, message: 'Branch cleanup declined. No remote write was performed.' });
    const session = remoteAuthSessions.get(approval.sessionId);
    const delivery = verifiedDeliveryPullRequests.get(approval.sessionId + ':' + number);
    if (!session || session.projectId !== req.params.projectId || session.expiresAt <= Date.now() ||
        !delivery || delivery.projectId !== req.params.projectId || delivery.repositoryId !== approval.repositoryId ||
        delivery.branchName !== approval.branchName || delivery.headSha !== approval.headSha || delivery.expiresAt <= Date.now()) {
      return res.status(409).json({ error: 'The authenticated session or verified delivery expired or changed. No branch deletion was performed.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    let lockedRepositoryId: string | null = null;
    let deleteAttempted = false;
    try {
      const { binding, root } = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (activeRepositoryMutations.has(binding.repositoryId)) return res.status(409).json({ error: 'Another approved Git operation is active. No branch deletion was performed.' });
      activeRepositoryMutations.add(binding.repositoryId); lockedRepositoryId = binding.repositoryId;
      if (binding.id !== session.bindingId || binding.repositoryId !== session.repositoryId || binding.remoteName !== session.remoteName) {
        return res.status(409).json({ error: 'The linked repository changed after cleanup approval. No branch deletion was performed.' });
      }
      const remoteUrl = await runGit(root, ['remote', 'get-url', binding.remoteName!], deps, controller.signal);
      const identity = parseGitHubRemoteIdentity(remoteUrl);
      if (identity.owner.toLowerCase() !== session.owner.toLowerCase() || identity.repository.toLowerCase() !== session.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The selected remote identity changed after cleanup approval. No branch deletion was performed.' });
      }
      const assessment = await inspectMergedDeliveryBranchCleanup(session, delivery, deps, controller.signal);
      if (!assessment.eligible || assessment.fingerprint !== approval.assessmentFingerprint ||
          assessment.mergeSha !== approval.mergeSha || assessment.defaultBranchSha !== approval.defaultBranchSha ||
          assessment.headSha !== approval.headSha) {
        return res.status(409).json({ error: 'The merged PR, branch head, commit list, open PRs or default-branch ancestry changed after approval. Prepare a fresh cleanup assessment; no deletion was performed.', assessment });
      }
      const currentBinding = await getBoundRepository(req.params.projectId, deps, controller.signal);
      if (currentBinding.binding.id !== binding.id || currentBinding.binding.repositoryId !== binding.repositoryId ||
          currentBinding.binding.remoteName !== binding.remoteName || currentBinding.root !== root) {
        return res.status(409).json({ error: 'The repository binding changed immediately before branch deletion. No deletion was performed.' });
      }
      const currentRemoteUrl = await runGit(root, ['remote', 'get-url', currentBinding.binding.remoteName!], deps, controller.signal);
      const currentIdentity = parseGitHubRemoteIdentity(currentRemoteUrl);
      if (currentIdentity.owner.toLowerCase() !== session.owner.toLowerCase() || currentIdentity.repository.toLowerCase() !== session.repository.toLowerCase()) {
        return res.status(409).json({ error: 'The GitHub remote identity changed immediately before branch deletion. No deletion was performed.' });
      }
      if (controller.signal.aborted || session.expiresAt <= Date.now() || approval.expiresAt <= Date.now() ||
          delivery.expiresAt <= Date.now() || remoteAuthSessions.get(approval.sessionId) !== session ||
          verifiedDeliveryPullRequests.get(approval.sessionId + ':' + number) !== delivery) {
        return res.status(409).json({ error: 'The approval, session or verified delivery expired or was revoked before branch deletion. No deletion was performed.' });
      }
      const apiBase = 'https://api.github.com/repos/' + encodeURIComponent(session.owner) + '/' + encodeURIComponent(session.repository);
      let deleteCommandSucceeded = false;
      let deleteCommandError = false;
      try {
        deleteAttempted = true;
        await deleteGitHubBranchWithLease(root, identity.canonicalUrl, delivery.branchName, approval.headSha, session.token, deps, controller.signal);
        deleteCommandSucceeded = true;
      } catch { deleteCommandError = true; }
      // The force-with-lease refspec makes deletion conditional on the exact approved SHA at the server.
      // Never retry. Reconcile only with a read of the exact ref.
      try {
        const after = await githubApiGet(apiBase + '/git/ref/heads/' + encodeURIComponent(delivery.branchName), session.token, deps, controller.signal);
        if (after.status !== 404) return res.status(409).json({
          approved: true, cleanupPerformed: false, cleanupVerified: false, writePerformed: deleteAttempted,
          branchName: delivery.branchName, message: deleteCommandError
            ? 'The lease-protected delete did not complete or the branch changed. The ref remains; no retry was attempted.'
            : 'The lease-protected delete command completed, but GitHub still reports the branch. No retry was attempted.',
        });
        const cleanupPerformed = deleteCommandSucceeded ? true : null;
        const message = deleteCommandSucceeded
          ? 'GitHub confirms the exact approved delivery branch was deleted using an expected-SHA lease. The local repository and default branch were not changed.'
          : 'The exact delivery branch is absent on read-back, but the lease-protected delete command did not return success. Its absence is verified; whether this request performed the deletion is unknown. No retry was attempted.';
        return res.json({ approved: true, cleanupPerformed, cleanupVerified: true, writePerformed: deleteAttempted, branchName: delivery.branchName, message });
      } catch {
        return res.status(409).json({ approved: true, cleanupPerformed: null, cleanupVerified: false, writePerformed: deleteAttempted, branchName: delivery.branchName, message: 'The lease-protected delete was attempted, but read-only reconciliation failed. The outcome is unknown; inspect GitHub before any further action. No retry was attempted.' });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      if (deleteAttempted) return res.status(409).json({ approved: true, cleanupPerformed: null, cleanupVerified: false, writePerformed: true, branchName: delivery.branchName, message: 'The branch-delete request was attempted, but the outcome could not be confirmed. Inspect GitHub before any further action. No retry was attempted.' });
      return res.status(409).json({ error: error instanceof Error ? error.message : 'The approved branch cleanup could not be completed. No remote write was performed.' });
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
      for (const [id, pullRequest] of verifiedDeliveryPullRequests) if (pullRequest.projectId === req.params.projectId) verifiedDeliveryPullRequests.delete(id);
      for (const [id, approval] of pendingPullRequestMergeApprovals) if (approval.projectId === req.params.projectId) pendingPullRequestMergeApprovals.delete(id);
      for (const [id, approval] of pendingBranchCleanupApprovals) if (approval.projectId === req.params.projectId) pendingBranchCleanupApprovals.delete(id);
      for (const [id, approval] of pendingFastForwardApprovals) if (approval.projectId === req.params.projectId) pendingFastForwardApprovals.delete(id);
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
      const protectedBranch = typeof branch.data?.protected === 'boolean' ? branch.data.protected : null;
      const protectionReadable = protectedBranch === true ? protection.status === 200 : protectedBranch === false ? protection.status === 404 : false;
      if (!protectionReadable || rules.status !== 200 || !Array.isArray(rules.data)) {
        return res.status(409).json({ error: 'GitHub did not confirm branch protection through branch metadata and the matching protection endpoint, or active rulesets could not be read. Policy remains unknown and remote writes stay disabled.' });
      }
      const branchProtection = protectedBranch ? 'protected' : 'unprotected';
      const sessionId = randomUUID();
      const expiresAt = Date.now() + REMOTE_AUTH_TTL_MS;
      remoteAuthSessions.set(sessionId, {
        id: sessionId, projectId: req.params.projectId, bindingId: binding.id,
        repositoryId: binding.repositoryId, owner: identity.owner, repository: identity.repository, remoteName: binding.remoteName,
        token, defaultBranch, remoteHeadSha,
        branchProtection, activeRuleCount: rules.data.length, expiresAt,
      });
      const expiryTimer = setTimeout(() => {
        remoteAuthSessions.delete(sessionId);
        for (const [id, pullRequest] of verifiedDeliveryPullRequests) if (pullRequest.sessionId === sessionId) verifiedDeliveryPullRequests.delete(id);
        for (const [id, approval] of pendingPullRequestMergeApprovals) if (approval.sessionId === sessionId) pendingPullRequestMergeApprovals.delete(id);
        for (const [id, approval] of pendingBranchCleanupApprovals) if (approval.sessionId === sessionId) pendingBranchCleanupApprovals.delete(id);
        for (const [id, approval] of pendingFastForwardApprovals) if (approval.sessionId === sessionId) pendingFastForwardApprovals.delete(id);
      }, REMOTE_AUTH_TTL_MS);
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
    for (const [id, pullRequest] of verifiedDeliveryPullRequests) if (pullRequest.sessionId === req.body.sessionId) verifiedDeliveryPullRequests.delete(id);
    for (const [id, approval] of pendingPullRequestMergeApprovals) if (approval.sessionId === req.body.sessionId) pendingPullRequestMergeApprovals.delete(id);
    for (const [id, approval] of pendingBranchCleanupApprovals) if (approval.sessionId === req.body.sessionId) pendingBranchCleanupApprovals.delete(id);
    for (const [id, approval] of pendingFastForwardApprovals) if (approval.sessionId === req.body.sessionId) pendingFastForwardApprovals.delete(id);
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
      for (const [id, approval] of pendingFastForwardApprovals) if (approval.projectId === req.params.projectId) pendingFastForwardApprovals.delete(id);
      for (const [id, snapshot] of pendingRecoverySnapshots) if (snapshot.projectId === req.params.projectId) pendingRecoverySnapshots.delete(id);
      for (const [id, approval] of pendingRecoveryApprovals) if (approval.projectId === req.params.projectId) pendingRecoveryApprovals.delete(id);
      for (const [id, pullRequest] of verifiedDeliveryPullRequests) if (pullRequest.projectId === req.params.projectId) verifiedDeliveryPullRequests.delete(id);
      await writeRegistry(deps, registry);
      return res.json({ removed: true, filesystemChanged: false });
    } catch (error) { return res.status(500).json({ error: error instanceof Error ? error.message : 'Unable to remove Git repository binding.' }); }
  });
}

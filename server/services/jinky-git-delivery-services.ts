import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Express, Request } from 'express';
import { getJinkyProjectDirectory } from './jinky-project-services.ts';

const execFileAsync = promisify(execFile);
const PROJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_OUTPUT = 256 * 1024;
const TIMEOUT_MS = 8_000;
type Binding = { schemaVersion: 1; projectId: string; repositoryId: string; canonicalPath: string; remoteName: string | null; defaultBranch: string | null; boundAt: string };
export type GitPreflight = {
  repositoryId: string; root: string; branch: string | null; head: string; detached: boolean;
  upstream: string | null; ahead: number | null; behind: number | null;
  staged: number; unstaged: number; untracked: number; shallow: boolean;
  remotes: Array<{ name: string; url: string }>;
  operation: 'none' | 'merge' | 'rebase' | 'cherry-pick' | 'revert' | 'bisect' | 'unknown';
  conflicts: { count: number; paths: string[] };
  recoveryHints: string[];
  protection: 'unknown'; permissions: 'unknown'; inspectedAt: string;
};

function redactGitError(value: string): string {
  return value
    .replace(/(https?:\/\/)[^/@\s]+@/gi, '$1[REDACTED]@')
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{12,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{12,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]');
}

function safeRemoteUrl(value: string): string {
  try {
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
      const url = new URL(value); url.username = ''; url.password = ''; url.search = ''; url.hash = ''; return url.toString();
    }
  } catch { /* malformed URLs are redacted below */ }
  if (/^[^@\s]+@[^:\s]+:.+$/.test(value)) return value.replace(/^[^@]+@/, '***@');
  return value.length <= 300 ? value : value.slice(0, 300) + '…';
}
async function git(cwd: string, args: string[], timeoutMs = TIMEOUT_MS): Promise<string> {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0' };
  delete env.GIT_DIR; delete env.GIT_WORK_TREE; delete env.GIT_INDEX_FILE;
  const result = await execFileAsync('git', args, { cwd, env, timeout: timeoutMs, maxBuffer: MAX_OUTPUT, windowsHide: true });
  return String(result.stdout ?? '').trim();
}
async function canonicalRepository(candidate: unknown): Promise<{ root: string; id: string }> {
  if (typeof candidate !== 'string' || !path.isAbsolute(candidate) || candidate.length > 2048) throw new Error('Choose an absolute local repository folder.');
  const root = await fs.realpath(candidate);
  if (!(await fs.stat(root)).isDirectory()) throw new Error('The selected path is not a folder.');
  const marker = await fs.lstat(path.join(root, '.git')).catch(() => null);
  if (!marker || (!marker.isDirectory() && !marker.isFile())) throw new Error('The selected folder is not a Git working tree.');
  const top = await fs.realpath(await git(root, ['rev-parse', '--show-toplevel']));
  if (top !== root) throw new Error('Select the repository root, not a subfolder.');
  const common = await git(root, ['rev-parse', '--git-common-dir']);
  const commonPath = await fs.realpath(path.resolve(root, common));
  return { root, id: crypto.createHash('sha256').update(root.toLowerCase() + '\0' + commonPath.toLowerCase()).digest('hex') };
}
async function bindingPath(projectId: string): Promise<string> {
  const project = await getJinkyProjectDirectory(projectId);
  const directory = path.join(project, 'git');
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const base = await fs.realpath(project), realDirectory = await fs.realpath(directory);
  const relative = path.relative(base, realDirectory);
  if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Git binding storage escaped the managed project.');
  return path.join(realDirectory, 'repository-binding.json');
}
async function readBinding(projectId: string): Promise<Binding> {
  const parsed = JSON.parse(await fs.readFile(await bindingPath(projectId), 'utf8')) as Binding;
  if (parsed.schemaVersion !== 1 || parsed.projectId !== projectId || typeof parsed.canonicalPath !== 'string' || typeof parsed.repositoryId !== 'string') throw new Error('Repository binding is invalid. Bind the repository again.');
  return parsed;
}
async function inspect(binding: Binding): Promise<GitPreflight> {
  const current = await canonicalRepository(binding.canonicalPath);
  if (current.id !== binding.repositoryId) throw new Error('The repository identity changed. Rebind it before inspection.');
  const root = current.root;
  const [head, branchRaw, status, upstreamRaw, shallowRaw, remotesRaw, gitDir, unmergedRaw] = await Promise.all([
    git(root, ['rev-parse', 'HEAD']), git(root, ['symbolic-ref', '--quiet', '--short', 'HEAD']).catch(() => ''),
    git(root, ['status', '--porcelain=v1', '--untracked-files=normal']),
    git(root, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']).catch(() => ''),
    git(root, ['rev-parse', '--is-shallow-repository']), git(root, ['remote']), git(root, ['rev-parse', '--git-dir']),
  ]);
  let ahead: number | null = null, behind: number | null = null;
  if (upstreamRaw) {
    const counts = (await git(root, ['rev-list', '--left-right', '--count', 'HEAD...@{upstream}'])).split(/\s+/).map(Number);
    if (counts.length === 2 && counts.every(Number.isFinite)) { ahead = counts[0]; behind = counts[1]; }
  }
  const remotes: GitPreflight['remotes'] = [];
  for (const name of remotesRaw.split(/\r?\n/).filter(Boolean).slice(0, 10)) remotes.push({ name: name.slice(0, 100), url: safeRemoteUrl(await git(root, ['remote', 'get-url', name]).catch(() => '')) });
  const rows = status.split(/\r?\n/).filter(Boolean);
  const operationFiles: Array<[string, GitPreflight['operation']]> = [['MERGE_HEAD','merge'],['rebase-merge','rebase'],['rebase-apply','rebase'],['CHERRY_PICK_HEAD','cherry-pick'],['REVERT_HEAD','revert'],['BISECT_LOG','bisect']];
  let operation: GitPreflight['operation'] = 'none';
  for (const [file, kind] of operationFiles) if (await fs.access(path.resolve(root, gitDir, file)).then(() => true).catch(() => false)) { operation = kind; break; }
  const conflictPaths = [...new Set(unmergedRaw.split(/\r?\n/).filter(Boolean).map(line => line.split('\t').slice(1).join('\t')).filter(Boolean))];
  const recoveryHints: string[] = [];
  if (operation !== 'none') recoveryHints.push('An interrupted ' + operation + ' operation is present. Inspect the exact operation state and resolve it deliberately; no reset/abort was attempted.');
  if (conflictPaths.length) recoveryHints.push('Unmerged paths are present. Review each conflict and preserve both sides as appropriate before continuing.');
  if (behind !== null && behind > 0) recoveryHints.push('The local branch is behind its upstream. Fetch and review incoming commits before any merge/rebase; no pull was performed.');
  if (ahead !== null && ahead > 0) recoveryHints.push('Local commits are ahead of upstream. Review the exact commit range and branch protection before delivery.');
  if (branchRaw === '') recoveryHints.push('HEAD is detached. Select or create a branch explicitly before delivery.');
  if (rows.some(line => line.startsWith('??'))) recoveryHints.push('Untracked files are present and are not included in tracked-file diff previews.');
  return {
    repositoryId: binding.repositoryId, root, branch: branchRaw || null, head, detached: !branchRaw,
    upstream: upstreamRaw || null, ahead, behind,
    staged: rows.filter(x => x.length >= 2 && x[0] !== ' ' && x[0] !== '?').length,
    unstaged: rows.filter(x => x.length >= 2 && x[1] !== ' ' && x[1] !== '?').length,
    untracked: rows.filter(x => x.startsWith('??')).length, shallow: shallowRaw === 'true', remotes, operation,
    conflicts: { count: conflictPaths.length, paths: conflictPaths.slice(0, 100) },
    recoveryHints,
    protection: 'unknown', permissions: 'unknown', inspectedAt: new Date().toISOString(),
  };
}

type RemoteDiagnostic = {
  status: 'reachable' | 'authentication' | 'permission' | 'network' | 'timeout' | 'rate-limit' | 'unknown';
  remoteName: string;
  head: string | null;
  defaultBranch: string | null;
  checkedAt: string;
  message: string;
};

function classifyRemoteFailure(error: unknown): RemoteDiagnostic['status'] {
  const value = error as { code?: string; killed?: boolean; signal?: string; stderr?: string; message?: string };
  const detail = String(value?.stderr || value?.message || '').toLowerCase();
  if (value?.killed || value?.signal === 'SIGTERM' || ['ETIMEDOUT', 'ESOCKETTIMEDOUT'].includes(String(value?.code)) || /timed out|timeout/.test(detail)) return 'timeout';
  if (/authentication failed|could not read username|terminal prompts disabled|permission denied \(publickey\)|invalid username or password/.test(detail)) return 'authentication';
  if (/repository not found|access denied|not authorized|write access/.test(detail)) return 'permission';
  if (/rate limit|api rate/.test(detail)) return 'rate-limit';
  if (['ECONNRESET', 'ECONNREFUSED', 'EAI_AGAIN', 'ENETUNREACH'].includes(String(value?.code)) || /could not resolve host|connection refused|network is unreachable|failed to connect|connection timed out|could not read from remote/.test(detail)) return 'network';
  return 'unknown';
}

async function inspectRemote(binding: Binding): Promise<RemoteDiagnostic> {
  if (!binding.remoteName) throw new Error('No remote is bound to this project repository.');
  const current = await canonicalRepository(binding.canonicalPath);
  if (current.id !== binding.repositoryId) throw new Error('The repository identity changed. Rebind it before remote inspection.');
  try {
    const output = await git(current.root, ['ls-remote', '--symref', binding.remoteName, 'HEAD']);
    const symbolic = output.split(/\r?\n/).find(line => line.startsWith('ref: refs/heads/'));
    const hash = output.split(/\r?\n/).find(line => /^[0-9a-f]{40,64}\s+HEAD$/i.test(line));
    return {
      status: 'reachable', remoteName: binding.remoteName,
      head: hash?.split(/\s+/)[0] ?? null,
      defaultBranch: symbolic?.match(/^ref: refs\/heads\/([^\s]+)/)?.[1] ?? null,
      checkedAt: new Date().toISOString(),
      message: hash ? 'Remote HEAD is reachable. This is a read-only connectivity check, not proof that push permissions or branch protection allow delivery.' : 'Remote responded but did not advertise a HEAD reference.',
    };
  } catch (error) {
    const status = classifyRemoteFailure(error);
    const detail = error instanceof Error ? error.message : 'Remote inspection failed.';
    return {
      status, remoteName: binding.remoteName, head: null, defaultBranch: null,
      checkedAt: new Date().toISOString(),
      message: detail.replace(/https?:\/\/[^\s]+/g, '[remote URL]').slice(0, 400),
    };
  }
}



type PendingGitFetch = { projectId: string; repositoryId: string; remoteName: string; branch: string; expiresAt: number };
const pendingGitFetches = new Map<string, PendingGitFetch>();
const GIT_FETCH_APPROVAL_TTL_MS = 2 * 60 * 1000;

function expireGitFetchApprovals(now = Date.now()): void {
  for (const [id, ticket] of pendingGitFetches) if (ticket.expiresAt <= now) pendingGitFetches.delete(id);
}

async function assertNetworkRemote(root: string, remoteName: string): Promise<void> {
  const url = await git(root, ['remote', 'get-url', remoteName]);
  let permitted = false;
  try {
    const parsed = new URL(url);
    permitted = ['https:', 'ssh:'].includes(parsed.protocol) && !parsed.username && !parsed.password;
  } catch {
    permitted = /^[^@\s]+@[^:\s]+:.+$/.test(url);
  }
  if (!permitted) throw new Error('Git fetch is limited to HTTPS or SSH remotes. Local paths and custom remote helpers are not permitted.');
}

async function fetchRemoteBranch(binding: Binding, ticket: PendingGitFetch): Promise<{ fetchedHead: string; attempts: number }> {
  const current = await canonicalRepository(binding.canonicalPath);
  if (current.id !== ticket.repositoryId || current.id !== binding.repositoryId) throw new Error('Repository identity changed after approval; no fetch was performed.');
  if (binding.remoteName !== ticket.remoteName) throw new Error('The bound remote changed after approval; no fetch was performed.');
  await assertNetworkRemote(current.root, ticket.remoteName);
  await git(current.root, ['check-ref-format', '--branch', ticket.branch]);
  const ref = 'refs/heads/' + ticket.branch;
  let attempts = 0;
  while (attempts < 3) {
    attempts++;
    try {
      await git(current.root, ['fetch', '--no-tags', '--no-recurse-submodules', ticket.remoteName, ref], 60_000);
      const fetchedHead = await git(current.root, ['rev-parse', '--verify', 'FETCH_HEAD']);
      return { fetchedHead, attempts };
    } catch (error) {
      const status = classifyRemoteFailure(error);
      if (attempts >= 3 || (status !== 'network' && status !== 'timeout')) {
        const message = error instanceof Error ? error.message : 'Git fetch failed.';
        throw new Error('Git fetch failed (' + status + '): ' + redactGitError(message).slice(0, 350));
      }
      await new Promise(resolve => setTimeout(resolve, attempts * 750));
      // Repository identity and remote are rechecked before every retry.
      const latest = await canonicalRepository(binding.canonicalPath);
      if (latest.id !== ticket.repositoryId) throw new Error('Repository identity changed during fetch recovery; retry stopped.');
      await assertNetworkRemote(latest.root, ticket.remoteName);
    }
  }
  throw new Error('Git fetch exhausted its bounded retry policy.');
}


type PendingGitPush = {
  projectId: string; repositoryId: string; remoteName: string; branch: string;
  localHead: string; defaultBranch: string; expiresAt: number;
};
const pendingGitPushes = new Map<string, PendingGitPush>();
const GIT_PUSH_APPROVAL_TTL_MS = 2 * 60 * 1000;

function expireGitPushApprovals(now = Date.now()): void {
  for (const [id, ticket] of pendingGitPushes) if (ticket.expiresAt <= now) pendingGitPushes.delete(id);
}

async function remoteHead(root: string, remoteName: string): Promise<{ sha: string | null; branch: string | null }> {
  const output = await git(root, ['ls-remote', '--symref', remoteName, 'HEAD'], 30_000);
  const sha = output.split(/\r?\n/).find(line => /^[0-9a-f]{40,64}\s+HEAD$/i.test(line))?.split(/\s+/)[0] ?? null;
  const branch = output.split(/\r?\n/).find(line => line.startsWith('ref: refs/heads/'))?.match(/^ref: refs\/heads\/([^\s]+)/)?.[1] ?? null;
  return { sha, branch };
}

async function remoteBranchSha(root: string, remoteName: string, branch: string): Promise<string | null> {
  const output = await git(root, ['ls-remote', '--heads', remoteName, 'refs/heads/' + branch], 30_000);
  return output.split(/\r?\n/).find(line => /^[0-9a-f]{40,64}\s+refs\/heads\//i.test(line))?.split(/\s+/)[0] ?? null;
}

function githubCompareUrl(remoteUrl: string, base: string, head: string): string | null {
  let match = remoteUrl.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (!match) match = remoteUrl.match(/^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (!match) return null;
  return 'https://github.com/' + match[1] + '/' + match[2] + '/compare/' + encodeURIComponent(base) + '...' + encodeURIComponent(head) + '?expand=1';
}

async function assertPushPreflight(binding: Binding, branch: string, expectedHead?: string): Promise<{ root: string; head: string; defaultBranch: string; remoteUrl: string }> {
  const current = await canonicalRepository(binding.canonicalPath);
  if (current.id !== binding.repositoryId) throw new Error('Repository identity changed; rebind before delivery.');
  const state = await inspect(binding);
  if (state.detached || !state.branch) throw new Error('Push requires an attached local branch.');
  if (state.operation !== 'none' || state.conflicts.count) throw new Error('Resolve the in-progress Git operation/conflicts before delivery.');
  if (state.staged || state.unstaged || state.untracked) throw new Error('Working tree must be clean before branch delivery. No changes were staged or discarded.');
  if (expectedHead && state.head !== expectedHead) throw new Error('Local HEAD changed after the push preview. Prepare a fresh delivery review.');
  if (!binding.remoteName) throw new Error('No remote is bound to this project.');
  await assertNetworkRemote(current.root, binding.remoteName);
  await git(current.root, ['check-ref-format', '--branch', branch]);
  const [defaultRef, targetSha, remoteUrl] = await Promise.all([
    remoteHead(current.root, binding.remoteName),
    remoteBranchSha(current.root, binding.remoteName, branch),
    git(current.root, ['remote', 'get-url', binding.remoteName]),
  ]);
  if (!defaultRef.branch) throw new Error('Remote default branch could not be determined; delivery fails closed.');
  if (branch === defaultRef.branch) throw new Error('Direct push to the remote default branch is disabled. Use a feature branch and review a pull request.');
  if (targetSha) throw new Error('Remote branch already exists. Existing remote branches are not overwritten or updated by this workflow.');
  return { root: current.root, head: state.head, defaultBranch: defaultRef.branch, remoteUrl };
}


type PendingPullRequest = {
  projectId: string; repositoryId: string; remoteName: string; owner: string; repo: string;
  branch: string; base: string; headSha: string; title: string; body: string;
  existingNumber: number | null; expiresAt: number;
};
const pendingPullRequests = new Map<string, PendingPullRequest>();
const GITHUB_PR_APPROVAL_TTL_MS = 2 * 60 * 1000;
type PendingGitMerge = {
  projectId: string; repositoryId: string; owner: string; repo: string; number: number;
  headSha: string; baseSha: string; base: string; mergeMethod: 'merge' | 'squash' | 'rebase';
  policyFingerprint: string; expiresAt: number;
};
const pendingGitMerges = new Map<string, PendingGitMerge>();
const GITHUB_MERGE_APPROVAL_TTL_MS = 2 * 60 * 1000;


function githubRepositorySlug(remoteUrl: string): { owner: string; repo: string } | null {
  let match = remoteUrl.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/i);
  if (!match) match = remoteUrl.match(/^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?$/i);
  return match ? { owner: match[1], repo: match[2] } : null;
}

function githubApiToken(): string {
  const token = process.env.PANELFORGE_GITHUB_TOKEN?.trim() || '';
  if (!token) throw new Error('Set PANELFORGE_GITHUB_TOKEN with repository pull-request permissions to enable PR creation.');
  return token;
}

async function githubApi(pathname: string, token: string, init: RequestInit = {}): Promise<any> {
  const response = await fetch('https://api.github.com' + pathname, {
    ...init,
    signal: AbortSignal.timeout(15_000),
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = typeof payload?.message === 'string' ? payload.message.slice(0, 300) : 'GitHub API request failed.';
    throw new Error('GitHub PR API returned HTTP ' + response.status + ': ' + detail);
  }
  return payload;
}



async function githubApiStatus(pathname: string, token: string): Promise<{ status: number; payload: any; hasNext: boolean }> {
  const response = await fetch('https://api.github.com' + pathname, {
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token, 'X-GitHub-Api-Version': '2022-11-28' },
  });
  const payload = await response.json().catch(() => null);
  return { status: response.status, payload, hasNext: /rel="next"/i.test(response.headers.get('link') || '') };
}

type GitHubDeliveryPreflight = {
  eligible: boolean; policyKnown: boolean; protected: boolean; pullRequest: number;
  url: string | null; title: string; base: string; baseSha: string; head: string; headSha: string;
  mergeMethod: 'merge' | 'squash' | 'rebase' | null; requiredChecks: string[]; policyFingerprint: string;
  checks: { total: number; pending: number; failed: number; requiredMissing: string[] };
  approvals: { required: number; observed: number }; reasons: string[];
};

export async function inspectGitHubPullDelivery(owner: string, repo: string, number: number, token: string): Promise<GitHubDeliveryPreflight> {
  const root = '/repos/' + encodeURIComponent(owner) + '/' + encodeURIComponent(repo);
  const prResponse = await githubApiStatus(root + '/pulls/' + number, token);
  if (prResponse.status !== 200 || !prResponse.payload) throw new Error('Pull request could not be read from GitHub (HTTP ' + prResponse.status + ').');
  const pr = prResponse.payload;
  const base = String(pr.base?.ref || '');
  const head = String(pr.head?.ref || '');
  const baseSha = String(pr.base?.sha || '');
  const headSha = String(pr.head?.sha || '');
  const baseRepo = String(pr.base?.repo?.full_name || '');
  const headRepo = String(pr.head?.repo?.full_name || '');
  const [protection, rules, reviews, checkRuns, statuses, repository] = await Promise.all([
    githubApiStatus(root + '/branches/' + encodeURIComponent(base) + '/protection', token),
    githubApiStatus(root + '/rules/branches/' + encodeURIComponent(base), token),
    githubApiStatus(root + '/pulls/' + number + '/reviews?per_page=100', token),
    githubApiStatus(root + '/commits/' + encodeURIComponent(headSha) + '/check-runs?per_page=100', token),
    githubApiStatus(root + '/commits/' + encodeURIComponent(headSha) + '/statuses?per_page=100', token),
    githubApiStatus(root, token),
  ]);
  const reasons: string[] = [];
  const policyKnown = (protection.status === 200 || protection.status === 404) && rules.status === 200 && Array.isArray(rules.payload);
  const protectedBranch = protection.status === 200 || (rules.status === 200 && Array.isArray(rules.payload) && rules.payload.length > 0);
  if (!policyKnown) reasons.push('Branch protection/ruleset policy could not be read completely; merge is fail-closed.');
  else if (!protectedBranch) reasons.push('The destination branch has no visible branch protection or active ruleset; automated merge is disabled.');
  if (pr.state !== 'open' || pr.merged) reasons.push('Pull request is not open and mergeable.');
  if (pr.draft) reasons.push('Draft pull requests cannot be merged by this workflow.');
  if (baseRepo.toLowerCase() !== (owner + '/' + repo).toLowerCase() || headRepo.toLowerCase() !== (owner + '/' + repo).toLowerCase()) reasons.push('Only same-repository pull requests are eligible for automated delivery.');
  if (pr.mergeable !== true || pr.mergeable_state !== 'clean') reasons.push('GitHub does not report a clean, mergeable pull request.');
  if (prResponse.hasNext || rules.hasNext || reviews.hasNext || checkRuns.hasNext || statuses.hasNext) reasons.push('GitHub returned paginated delivery data; the bounded preflight cannot prove all requirements.');
  if (reviews.status !== 200 || !Array.isArray(reviews.payload)) reasons.push('Required review history is not readable.');
  if (checkRuns.status !== 200 || !Array.isArray(checkRuns.payload?.check_runs) || Number(checkRuns.payload?.total_count) > 100) reasons.push('Check-run results are incomplete or unavailable.');
  if (statuses.status !== 200 || !Array.isArray(statuses.payload)) reasons.push('Commit status results are incomplete or unavailable.');
  if (repository.status !== 200 || !repository.payload) reasons.push('Repository merge settings could not be read.');

  const requiredChecks = new Map<string, { context: string; appId: number | null }>();
  const addRequiredCheck = (context: unknown, appId?: unknown) => {
    if (typeof context === 'string' && context.trim()) {
      const normalizedAppId = typeof appId === 'number' ? appId : null;
      requiredChecks.set(context + '|' + (normalizedAppId === null ? '*' : normalizedAppId), { context, appId: normalizedAppId });
    }
  };
  const protectionData = protection.status === 200 ? protection.payload : null;
  const protectedChecks = protectionData?.required_status_checks;
  if (protectedChecks && !Array.isArray(protectedChecks.contexts) && !Array.isArray(protectedChecks.checks)) unsupportedRules.add('unreadable required status check policy');
  if (Array.isArray(protectedChecks?.contexts)) for (const context of protectedChecks.contexts) addRequiredCheck(context);
  if (Array.isArray(protectedChecks?.checks)) for (const check of protectedChecks.checks) addRequiredCheck(check?.context, check?.app_id);
  let requiredApprovals = Number(protectionData?.required_pull_request_reviews?.required_approving_review_count || 0);
  if (!Number.isSafeInteger(requiredApprovals) || requiredApprovals < 0 || requiredApprovals > 6) { unsupportedRules.add('invalid required approval count'); requiredApprovals = 0; }
  let dismissStaleReviews = Boolean(protectionData?.required_pull_request_reviews?.dismiss_stale_reviews);
  let requireLinearHistory = Boolean(protectionData?.required_linear_history?.enabled);
  const unsupportedRules = new Set<string>();
  if (Array.isArray(rules.payload)) for (const rule of rules.payload) {
    if (rule?.type === 'required_status_checks') {
      const checks = rule.parameters?.required_status_checks;
      if (Array.isArray(checks)) for (const check of checks) addRequiredCheck(check?.context, check?.app_id);
      else unsupportedRules.add('unreadable required status check rule');
    } else if (rule?.type === 'pull_request') {
      const ruleApprovals = Number(rule.parameters?.required_approving_review_count || 0);
      if (!Number.isSafeInteger(ruleApprovals) || ruleApprovals < 0 || ruleApprovals > 6) unsupportedRules.add('invalid ruleset approval count');
      else requiredApprovals = Math.max(requiredApprovals, ruleApprovals);
      dismissStaleReviews ||= Boolean(rule.parameters?.dismiss_stale_reviews_on_push);
      if (rule.parameters?.require_code_owner_review || rule.parameters?.require_last_push_approval) unsupportedRules.add('code-owner/last-push review requirement');
    } else if (rule?.type === 'required_linear_history') {
      requireLinearHistory = true;
    } else if (['non_fast_forward','creation','deletion','update','branch_name_pattern','commit_message_pattern','commit_author_email_pattern','file_path_restriction','max_file_size'].includes(String(rule?.type))) {
      // These rules are enforced by GitHub on write; they do not weaken the required-check/review gate.
    } else if (rule?.type) {
      unsupportedRules.add(String(rule.type));
    }
  }
  if (protectionData?.required_pull_request_reviews?.require_code_owner_reviews || protectionData?.required_pull_request_reviews?.require_last_push_approval) unsupportedRules.add('code-owner/last-push review requirement');
  if (protectionData?.required_conversation_resolution?.enabled) unsupportedRules.add('required conversation resolution');
  if (protectionData?.required_signatures?.enabled) unsupportedRules.add('required signed commits');
  if (unsupportedRules.size) reasons.push('The branch policy includes requirements this workflow cannot independently verify: ' + [...unsupportedRules].join(', ') + '.');

  const runItems = Array.isArray(checkRuns.payload?.check_runs) ? checkRuns.payload.check_runs : [];
  const statusItems = Array.isArray(statuses.payload) ? statuses.payload : [];
  const pending = runItems.filter((item: any) => item.status !== 'completed').length + statusItems.filter((item: any) => item.state === 'pending').length;
  const failed = runItems.filter((item: any) => item.status === 'completed' && !['success','neutral','skipped'].includes(item.conclusion || '')).length +
    statusItems.filter((item: any) => item.state !== 'success' && item.state !== 'pending').length;
  const requiredMissing: string[] = [];
  for (const { context, appId } of requiredChecks.values()) {
    const runMatch = runItems.some((item: any) => item.name === context && (appId === null || item.app?.id === appId) && item.status === 'completed' && ['success','neutral','skipped'].includes(item.conclusion || ''));
    const statusMatch = appId === null && statusItems.some((item: any) => item.context === context && item.state === 'success');
    if (!runMatch && !statusMatch) requiredMissing.push(context);
  }
  if (pending || failed || requiredMissing.length) reasons.push('Required or reported checks are pending, failing or missing.');

  const reviewItems = Array.isArray(reviews.payload) ? reviews.payload : [];
  const latestByUser = new Map<string, any>();
  for (const review of reviewItems) {
    const login = String(review.user?.login || '');
    if (!login || login === String(pr.user?.login || '') || !review.submitted_at) continue;
    const previous = latestByUser.get(login);
    if (!previous || String(review.submitted_at) > String(previous.submitted_at)) latestByUser.set(login, review);
  }
  const approvals = [...latestByUser.values()].filter((review: any) => review.state === 'APPROVED' && (!dismissStaleReviews || review.commit_id === headSha)).length;
  if (approvals < requiredApprovals) reasons.push('Required approving reviews are not complete.');

  let mergeMethod: GitHubDeliveryPreflight['mergeMethod'] = null;
  const settings = repository.payload;
  if (requireLinearHistory) mergeMethod = settings?.allow_squash_merge ? 'squash' : settings?.allow_rebase_merge ? 'rebase' : null;
  else mergeMethod = settings?.allow_squash_merge ? 'squash' : settings?.allow_merge_commit ? 'merge' : settings?.allow_rebase_merge ? 'rebase' : null;
  if (!mergeMethod) reasons.push('Repository settings do not allow a merge method compatible with branch policy.');
  const policyFingerprint = crypto.createHash('sha256').update(JSON.stringify({
    protection: protectionData ? {
      required_status_checks: protectionData.required_status_checks,
      required_pull_request_reviews: protectionData.required_pull_request_reviews,
      required_linear_history: protectionData.required_linear_history,
    } : null,
    rules: rules.payload,
    repository: { allow_merge_commit: settings?.allow_merge_commit, allow_squash_merge: settings?.allow_squash_merge, allow_rebase_merge: settings?.allow_rebase_merge },
    requiredChecks: [...requiredChecks.entries()], requiredApprovals, dismissStaleReviews, requireLinearHistory, unsupportedRules: [...unsupportedRules],
  })).digest('hex');
  const checks = { total: runItems.length + statusItems.length, pending, failed, requiredMissing };
  return {
    eligible: reasons.length === 0, policyKnown, protected: protectedBranch, pullRequest: number,
    url: typeof pr.html_url === 'string' ? pr.html_url : null, title: String(pr.title || ''),
    base, baseSha, head, headSha, mergeMethod, requiredChecks: [...new Set([...requiredChecks.values()].map(item => item.context))], policyFingerprint, checks,
    approvals: { required: requiredApprovals, observed: approvals }, reasons,
  };
}

type PendingGitPull = {
  projectId: string; repositoryId: string; remoteName: string; branch: string;
  localHead: string; remoteHead: string; expiresAt: number;
};
const pendingGitPulls = new Map<string, PendingGitPull>();
const GIT_PULL_APPROVAL_TTL_MS = 2 * 60 * 1000;

async function inspectPullTarget(binding: Binding): Promise<{ root: string; branch: string; localHead: string; remoteHead: string }> {
  const current = await canonicalRepository(binding.canonicalPath);
  if (current.id !== binding.repositoryId) throw new Error('Repository identity changed; rebind before pull.');
  const state = await inspect(binding);
  if (state.detached || !state.branch) throw new Error('Fast-forward pull requires an attached local branch.');
  if (state.operation !== 'none' || state.conflicts.count) throw new Error('Resolve the current Git operation/conflicts before pull.');
  if (state.staged || state.unstaged || state.untracked) throw new Error('Fast-forward pull requires a clean worktree. No local changes were modified.');
  const upstreamRef = await git(current.root, ['rev-parse', '--symbolic-full-name', '@{upstream}']);
  if (!upstreamRef.startsWith('refs/remotes/')) throw new Error('The current branch has no normal remote-tracking upstream.');
  const upstreamParts = upstreamRef.slice('refs/remotes/'.length).split('/');
  const remoteName = upstreamParts.shift() || '';
  const branch = upstreamParts.join('/');
  if (!binding.remoteName || remoteName !== binding.remoteName) throw new Error('The current branch upstream does not match the project-bound remote.');
  if (!branch) throw new Error('The upstream is not a normal remote branch.');
  await assertNetworkRemote(current.root, remoteName);
  const remoteHead = await remoteBranchSha(current.root, remoteName, branch);
  if (!remoteHead) throw new Error('The configured upstream branch is not advertised by the remote.');
  return { root: current.root, branch, localHead: state.head, remoteHead };
}

async function executeFastForwardPull(binding: Binding, ticket: PendingGitPull): Promise<{ head: string; fetchedHead: string; attempts: number; alreadyUpToDate: boolean; alreadyAhead: boolean }> {
  const target = await inspectPullTarget(binding);
  if (target.localHead !== ticket.localHead || target.remoteHead !== ticket.remoteHead || target.branch !== ticket.branch) throw new Error('Local or remote branch changed after pull approval preview.');
  const fetched = await fetchRemoteBranch(binding, {
    projectId: ticket.projectId, repositoryId: ticket.repositoryId, remoteName: ticket.remoteName,
    branch: ticket.branch, expiresAt: ticket.expiresAt,
  });
  if (fetched.fetchedHead !== ticket.remoteHead) throw new Error('Fetched commit did not match the approved remote SHA; no merge was attempted.');
  if (fetched.fetchedHead === ticket.localHead) return { head: ticket.localHead, fetchedHead: fetched.fetchedHead, attempts: fetched.attempts, alreadyUpToDate: true, alreadyAhead: false };
  try { await git(target.root, ['merge-base', '--is-ancestor', 'HEAD', 'FETCH_HEAD']); }
  catch {
    try {
      await git(target.root, ['merge-base', '--is-ancestor', 'FETCH_HEAD', 'HEAD']);
      return { head: ticket.localHead, fetchedHead: fetched.fetchedHead, attempts: fetched.attempts, alreadyUpToDate: false, alreadyAhead: true };
    } catch {
      throw new Error('Local and remote histories have diverged. Fast-forward-only pull refused; review the conflict/divergence without resetting either side.');
    }
  }
  const hooksRoot = path.resolve(__dirname, 'storage', 'jinky-git-empty-hooks');
  await fs.mkdir(hooksRoot, { recursive: true });
  const hookDirectory = path.join(hooksRoot, crypto.randomUUID());
  await fs.mkdir(hookDirectory);
  try {
    await git(target.root, ['-c', 'core.hooksPath=' + hookDirectory, 'merge', '--ff-only', 'FETCH_HEAD'], 60_000);
  } finally {
    await fs.rm(hookDirectory, { recursive: true, force: true }).catch(() => undefined);
  }
  const head = await git(target.root, ['rev-parse', '--verify', 'HEAD']);
  if (head !== ticket.remoteHead) throw new Error('Fast-forward completed but HEAD verification did not match the approved remote SHA.');
  return { head, fetchedHead: fetched.fetchedHead, attempts: fetched.attempts, alreadyUpToDate: false, alreadyAhead: false };
}

const MAX_REVIEW_FILES = 20;
const MAX_REVIEW_DIFF_CHARS = 48 * 1024;
const SENSITIVE_GIT_PATH = /(^|\/)(\.env(?:\..*)?|credentials?\.json|secrets?\.(?:json|ya?ml)|id_(?:rsa|ed25519)|[^/]+\.(?:pem|key|p12|pfx|kdbx))$/i;

function redactGitDiff(value: string): string {
  return value
    .replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{12,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{12,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/((?:api[_-]?key|token|secret|password)\s*[:=]\s*)[^\s,;]+/gi, '$1[REDACTED]');
}

async function reviewChanges(binding: Binding) {
  const current = await canonicalRepository(binding.canonicalPath);
  if (current.id !== binding.repositoryId) throw new Error('The repository identity changed. Rebind it before reviewing changes.');
  const root = current.root;
  const [namesRaw, statRaw, statusRaw] = await Promise.all([
    git(root, ['diff', '--name-only', 'HEAD', '--']),
    git(root, ['diff', '--numstat', 'HEAD', '--']),
    git(root, ['status', '--porcelain=v1', '--untracked-files=normal']),
  ]);
  const names = namesRaw.split(/\r?\n/).filter(Boolean).slice(0, MAX_REVIEW_FILES);
  const stats = new Map(statRaw.split(/\r?\n/).filter(Boolean).map(line => {
    const parts = line.split('\t');
    return [parts.slice(2).join('\t'), { additions: parts[0] === '-' ? null : Number(parts[0]), deletions: parts[1] === '-' ? null : Number(parts[1]) }] as const;
  }));
  let remaining = MAX_REVIEW_DIFF_CHARS;
  const files = [];
  for (const file of names) {
    if (SENSITIVE_GIT_PATH.test(file)) {
      files.push({ path: file, sensitive: true, diff: null, omittedReason: 'Sensitive filename; patch withheld.' });
      continue;
    }
    if (remaining <= 0) {
      files.push({ path: file, sensitive: false, diff: null, omittedReason: 'Overall diff preview limit reached.' });
      continue;
    }
    const raw = await git(root, ['diff', '--no-ext-diff', '--unified=3', 'HEAD', '--', file]).catch(() => '');
    const safe = redactGitDiff(raw).slice(0, Math.min(12 * 1024, remaining));
    remaining -= safe.length;
    files.push({ path: file, sensitive: false, diff: safe || null, truncated: safe.length < raw.length, stats: stats.get(file) ?? null });
  }
  const untracked = statusRaw.split(/\r?\n/).filter(line => line.startsWith('??')).slice(0, MAX_REVIEW_FILES).map(line => line.slice(3));
  return {
    inspectedAt: new Date().toISOString(),
    base: 'HEAD',
    files,
    untracked: untracked.map(file => ({ path: file, sensitive: SENSITIVE_GIT_PATH.test(file), contentIncluded: false })),
    limits: { maxFiles: MAX_REVIEW_FILES, maxDiffChars: MAX_REVIEW_DIFF_CHARS },
    note: 'Read-only working-tree review. Untracked file contents are never included; sensitive-name patches are withheld. Review redaction is best-effort and does not replace secret scanning.',
  };
}

export function registerJinkyGitDeliveryServices(app: Express, deps: { isLocalRequest: (req: Request) => boolean }): void {
  app.post('/api/jinky/projects/:projectId/git/bind', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const repository = await canonicalRepository(req.body?.path);
      const remotes = (await git(repository.root, ['remote'])).split(/\r?\n/).filter(Boolean);
      const requested = typeof req.body?.remoteName === 'string' ? req.body.remoteName.trim() : '';
      if (requested && !remotes.includes(requested)) return res.status(400).json({ error: 'The selected remote does not exist in this repository.' });
      const binding: Binding = { schemaVersion: 1, projectId, repositoryId: repository.id, canonicalPath: repository.root, remoteName: requested || remotes[0] || null, defaultBranch: null, boundAt: new Date().toISOString() };
      const file = await bindingPath(projectId), temp = file + '.' + crypto.randomUUID() + '.tmp';
      await fs.writeFile(temp, JSON.stringify(binding, null, 2) + '\n', { encoding: 'utf8', mode: 0o600, flag: 'wx' });
      await fs.rename(temp, file);
      return res.status(201).json({ binding: { repositoryId: binding.repositoryId, path: binding.canonicalPath, remoteName: binding.remoteName, boundAt: binding.boundAt }, preflight: await inspect(binding) });
    } catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to bind repository.' }); }
  });
  app.get('/api/jinky/projects/:projectId/git/pull-request/:number/checks', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'GitHub CI inspection is available only on this PC.' });
    const projectId = req.params.projectId;
    const number = Number(req.params.number);
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (!Number.isSafeInteger(number) || number < 1) return res.status(400).json({ error: 'Invalid pull-request number.' });
    try {
      const token = githubApiToken();
      const binding = await readBinding(projectId);
      if (!binding.remoteName) return res.status(409).json({ error: 'No remote is bound to this project.' });
      const current = await canonicalRepository(binding.canonicalPath);
      if (current.id !== binding.repositoryId) return res.status(409).json({ error: 'Repository identity changed; rebind before CI inspection.' });
      const remoteUrl = await git(current.root, ['remote', 'get-url', binding.remoteName]);
      const slug = githubRepositorySlug(remoteUrl);
      if (!slug) return res.status(400).json({ error: 'CI inspection requires a GitHub remote.' });
      const pathname = '/repos/' + slug.owner + '/' + slug.repo;
      const pull = await githubApi(pathname + '/pulls/' + number, token);
      const headSha = String(pull.head?.sha || '');
      if (!/^[a-f0-9]{40,64}$/i.test(headSha)) return res.status(502).json({ error: 'GitHub returned an invalid PR head SHA.' });
      const [checkRuns, combinedStatus, protectionResult] = await Promise.all([
        githubApi(pathname + '/commits/' + headSha + '/check-runs?per_page=100', token),
        githubApi(pathname + '/commits/' + headSha + '/status', token),
        githubApi(pathname + '/branches/' + encodeURIComponent(String(pull.base?.ref || '')) + '/protection', token)
          .then(value => ({ state: 'available' as const, value }))
          .catch(error => ({ state: 'unknown' as const, reason: redactGitError(error instanceof Error ? error.message : 'Branch protection could not be inspected.').slice(0, 240) })),
      ]);
      const items = Array.isArray(checkRuns.check_runs) ? checkRuns.check_runs.slice(0, 100) : [];
      const normalized = items.map((item: any) => ({
        name: String(item.name || 'Unnamed check').slice(0, 160),
        status: String(item.status || 'unknown'),
        conclusion: item.conclusion ? String(item.conclusion) : null,
        url: typeof item.html_url === 'string' ? item.html_url : null,
        startedAt: item.started_at || null, completedAt: item.completed_at || null,
      }));
      const statusItems = Array.isArray(combinedStatus.statuses) ? combinedStatus.statuses.slice(0, 100).map((item: any) => ({
        context: String(item.context || 'status').slice(0, 160),
        state: String(item.state || 'unknown'),
        description: typeof item.description === 'string' ? item.description.slice(0, 240) : null,
        url: typeof item.target_url === 'string' ? item.target_url : null,
      })) : [];
      const combinedState = String(combinedStatus.state || 'unknown');
      const pending = normalized.filter((item: any) => item.status !== 'completed').length +
        statusItems.filter((item: any) => item.state === 'pending').length;
      const failures = normalized.filter((item: any) => item.status === 'completed' && !['success', 'neutral', 'skipped'].includes(item.conclusion || '')).length +
        statusItems.filter((item: any) => !['success', 'pending'].includes(item.state)).length +
        (['failure', 'error'].includes(combinedState) ? 1 : 0);
      const hasChecks = normalized.length > 0 || statusItems.length > 0;
      const allPassed = hasChecks && pending === 0 && failures === 0 && !['pending', 'failure', 'error'].includes(combinedState);
      const protection = protectionResult.state === 'available' ? protectionResult.value : null;
      const requiredStatusChecks = protection?.required_status_checks;
      const requiredContexts: string[] = Array.isArray(requiredStatusChecks?.contexts)
        ? requiredStatusChecks.contexts.filter((value: unknown): value is string => typeof value === 'string').slice(0, 100)
        : Array.isArray(requiredStatusChecks?.checks)
          ? requiredStatusChecks.checks.map((item: any) => String(item.context || '')).filter(Boolean).slice(0, 100)
          : [];
      const observedCheckNames = new Set([
        ...normalized.map((item: any) => item.name),
        ...statusItems.map((item: any) => item.context),
      ]);
      const missingRequiredChecks = requiredContexts.filter(name => !observedCheckNames.has(name));
      const requiredChecksPassed = requiredContexts.length > 0 && missingRequiredChecks.length === 0 &&
        requiredContexts.every(name => {
          const runs = normalized.filter((item: any) => item.name === name);
          const statuses = statusItems.filter((item: any) => item.context === name);
          const observed = runs.length + statuses.length;
          return observed > 0 &&
            runs.every((item: any) => item.status === 'completed' && ['success', 'neutral', 'skipped'].includes(item.conclusion || '')) &&
            statuses.every((item: any) => item.state === 'success');
        });
      const protectionState = protectionResult.state === 'unknown' ? 'unknown'
        : protection?.required_status_checks ? 'required-checks-configured'
          : protection ? 'protection-present-required-checks-unconfigured' : 'no-protection-or-not-found';
      return res.json({
        pullRequest: { number, url: pull.html_url, title: pull.title, state: pull.state, draft: pull.draft, base: pull.base?.ref, head: pull.head?.ref, headSha },
        checks: normalized, statuses: statusItems,
        branchProtection: {
          state: protectionState,
          requiredContexts,
          missingRequiredChecks,
          requiredChecksPassed,
          enforceAdmins: typeof protection?.enforce_admins?.enabled === 'boolean' ? protection.enforce_admins.enabled : null,
          requiredLinearHistory: typeof protection?.required_linear_history?.enabled === 'boolean' ? protection.required_linear_history.enabled : null,
          allowForcePushes: typeof protection?.allow_force_pushes?.enabled === 'boolean' ? protection.allow_force_pushes.enabled : null,
          allowDeletions: typeof protection?.allow_deletions?.enabled === 'boolean' ? protection.allow_deletions.enabled : null,
          inspectionError: protectionResult.state === 'unknown' ? protectionResult.reason : null,
        },
        summary: {
          checkRunCount: normalized.length, statusCount: statusItems.length, pending, failures, allPassed,
          state: !hasChecks ? 'unknown' : pending ? 'pending' : failures ? 'failed' : allPassed ? 'passed' : 'unknown',
          requiredChecksState: protectionResult.state === 'unknown' ? 'unknown' : !requiredContexts.length ? 'unknown' : requiredChecksPassed ? 'passed' : missingRequiredChecks.length ? 'missing' : 'failed',
        },
        note: 'Read-only snapshot for this exact PR head SHA. Branch-protection inspection may be unavailable to the configured token; unknown is never treated as passed. This endpoint is not merge authorization.',
      });
    } catch (error) {
      return res.status(502).json({ error: error instanceof Error ? redactGitError(error.message).slice(0, 400) : 'GitHub CI inspection failed.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/pull-request/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'GitHub pull-request delivery is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const branch = typeof req.body?.branch === 'string' ? req.body.branch.trim() : '';
    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const body = typeof req.body?.body === 'string' ? req.body.body : '';
    if (!branch || branch.length > 120 || !title || title.length > 200 || body.length > 8000) return res.status(400).json({ error: 'Provide a branch, a 1–200 character PR title and a body up to 8000 characters.' });
    try {
      const token = githubApiToken();
      const binding = await readBinding(projectId);
      if (!binding.remoteName) return res.status(409).json({ error: 'No Git remote is bound to this project.' });
      const current = await canonicalRepository(binding.canonicalPath);
      if (current.id !== binding.repositoryId) return res.status(409).json({ error: 'Repository identity changed; rebind before PR preparation.' });
      const remoteUrl = await git(current.root, ['remote', 'get-url', binding.remoteName]);
      const slug = githubRepositorySlug(remoteUrl);
      if (!slug) return res.status(400).json({ error: 'Pull-request automation currently supports GitHub HTTPS and SSH remotes only.' });
      const remote = await remoteHead(current.root, binding.remoteName);
      if (!remote.branch) return res.status(409).json({ error: 'Remote default branch could not be determined.' });
      const headSha = await remoteBranchSha(current.root, binding.remoteName, branch);
      if (!headSha) return res.status(409).json({ error: 'Push the feature branch and verify its remote commit before creating a pull request.' });
      const query = new URLSearchParams({ state: 'open', head: slug.owner + ':' + branch, base: remote.branch, per_page: '5' });
      const existing = await githubApi('/repos/' + slug.owner + '/' + slug.repo + '/pulls?' + query.toString(), token) as Array<{ number?: number; html_url?: string; title?: string }>;
      const existingPr = Array.isArray(existing) ? existing.find(item => Number.isSafeInteger(item.number)) : null;
      for (const [id, ticket] of pendingPullRequests) if (ticket.expiresAt <= Date.now()) pendingPullRequests.delete(id);
      if (pendingPullRequests.size >= 100) return res.status(429).json({ error: 'Too many pending PR approvals. Try again shortly.' });
      const approvalId = crypto.randomUUID();
      pendingPullRequests.set(approvalId, {
        projectId, repositoryId: binding.repositoryId, remoteName: binding.remoteName,
        owner: slug.owner, repo: slug.repo, branch, base: remote.branch, headSha,
        title, body, existingNumber: existingPr?.number ?? null,
        expiresAt: Date.now() + GITHUB_PR_APPROVAL_TTL_MS,
      });
      return res.status(201).json({
        approvalId, action: existingPr ? 'update-existing-pull-request' : 'create-pull-request',
        branch, base: remote.branch, headSha, title, existingPullRequest: existingPr ? { number: existingPr.number, url: existingPr.html_url, title: existingPr.title } : null,
        expiresInMs: GITHUB_PR_APPROVAL_TTL_MS,
        note: 'Approval creates or updates PR metadata only. It does not merge the PR or change repository settings.',
      });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Unable to prepare GitHub pull request.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/pull-request/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'GitHub pull-request delivery is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'An approval ID and explicit decision are required.' });
    for (const [id, ticket] of pendingPullRequests) if (ticket.expiresAt <= Date.now()) pendingPullRequests.delete(id);
    const ticket = pendingPullRequests.get(req.body.approvalId);
    if (!ticket || ticket.projectId !== projectId) return res.status(404).json({ error: 'Pull-request approval is missing, expired, already used or belongs to another project.' });
    pendingPullRequests.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, message: 'Pull-request action declined; GitHub was not changed.' });
    try {
      const binding = await readBinding(projectId);
      if (binding.repositoryId !== ticket.repositoryId || binding.remoteName !== ticket.remoteName) return res.status(409).json({ error: 'Repository binding changed after approval.' });
      const current = await canonicalRepository(binding.canonicalPath);
      if (current.id !== ticket.repositoryId) return res.status(409).json({ error: 'Repository identity changed after approval.' });
      const [observedHead, currentDefault, currentRemoteUrl] = await Promise.all([
        remoteBranchSha(current.root, ticket.remoteName, ticket.branch),
        remoteHead(current.root, ticket.remoteName),
        git(current.root, ['remote', 'get-url', ticket.remoteName]),
      ]);
      const currentSlug = githubRepositorySlug(currentRemoteUrl);
      if (!currentSlug || currentSlug.owner !== ticket.owner || currentSlug.repo !== ticket.repo) return res.status(409).json({ error: 'Git remote destination changed after PR preview.' });
      if (currentDefault.branch !== ticket.base) return res.status(409).json({ error: 'Remote default branch changed after PR preview.' });
      if (observedHead !== ticket.headSha) return res.status(409).json({ error: 'Remote feature branch changed after PR preview. Prepare a new review.' });
      const token = githubApiToken();
      const pathname = '/repos/' + ticket.owner + '/' + ticket.repo + '/pulls';
      const payload = { title: ticket.title, body: ticket.body, head: ticket.branch, base: ticket.base, maintainer_can_modify: false };
      const result = ticket.existingNumber
        ? await githubApi(pathname + '/' + ticket.existingNumber, token, { method: 'PATCH', body: JSON.stringify({ title: ticket.title, body: ticket.body }) })
        : await githubApi(pathname, token, { method: 'POST', body: JSON.stringify(payload) });
      return res.json({
        approved: true, action: ticket.existingNumber ? 'updated' : 'created',
        pullRequest: { number: result.number, url: result.html_url, title: result.title, state: result.state, draft: result.draft, base: result.base?.ref, head: result.head?.ref },
        merged: false, message: 'Pull request is ready for review. It was not merged.',
      });
    } catch (error) {
      return res.status(502).json({ approved: true, error: error instanceof Error ? redactGitError(error.message).slice(0, 400) : 'GitHub pull-request action failed.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/push/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git delivery is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const branch = typeof req.body?.branch === 'string' ? req.body.branch.trim() : '';
    if (!branch || branch.length > 120) return res.status(400).json({ error: 'Enter a new feature branch name for delivery.' });
    try {
      const binding = await readBinding(projectId);
      const preflight = await assertPushPreflight(binding, branch);
      // A dry run checks remote reachability and current server-side policy without updating refs.
      await git(preflight.root, ['push', '--dry-run', '--no-verify', binding.remoteName!, 'HEAD:refs/heads/' + branch], 60_000);
      expireGitPushApprovals();
      if (pendingGitPushes.size >= 100) return res.status(429).json({ error: 'Too many pending Git approvals. Try again shortly.' });
      const approvalId = crypto.randomUUID();
      pendingGitPushes.set(approvalId, {
        projectId, repositoryId: binding.repositoryId, remoteName: binding.remoteName!,
        branch, localHead: preflight.head, defaultBranch: preflight.defaultBranch,
        expiresAt: Date.now() + GIT_PUSH_APPROVAL_TTL_MS,
      });
      return res.status(201).json({
        approvalId, operation: 'push-new-branch', remoteName: binding.remoteName, branch,
        localHead: preflight.head, defaultBranch: preflight.defaultBranch,
        effects: ['Creates a new remote feature branch only.', 'Never pushes to the remote default branch.', 'Requires a clean worktree and no active merge/rebase/conflicts.', 'Uses a non-force push and disables local pre-push hooks for this fixed operation.', 'Does not create or merge a pull request.'],
        compareUrl: githubCompareUrl(preflight.remoteUrl, preflight.defaultBranch, branch),
        expiresInMs: GIT_PUSH_APPROVAL_TTL_MS,
      });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Git push preflight failed.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/push/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git delivery is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'An approval ID and explicit decision are required.' });
    expireGitPushApprovals();
    const ticket = pendingGitPushes.get(req.body.approvalId);
    if (!ticket || ticket.projectId !== projectId) return res.status(404).json({ error: 'Git push approval is missing, expired, already used or belongs to another project.' });
    pendingGitPushes.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, message: 'Git push declined; no remote refs were changed.' });
    try {
      const binding = await readBinding(projectId);
      if (binding.repositoryId !== ticket.repositoryId || binding.remoteName !== ticket.remoteName) return res.status(409).json({ error: 'Repository binding changed after approval; push was not performed.' });
      const preflight = await assertPushPreflight(binding, ticket.branch, ticket.localHead);
      if (preflight.defaultBranch !== ticket.defaultBranch) return res.status(409).json({ error: 'Remote default branch changed after approval; prepare a fresh delivery review.' });
      const targetSha = await remoteBranchSha(preflight.root, ticket.remoteName, ticket.branch);
      if (targetSha) return res.status(409).json({ error: 'The remote feature branch appeared after preview. No push was attempted.' });
      try {
        await git(preflight.root, ['push', '--no-verify', ticket.remoteName, 'HEAD:refs/heads/' + ticket.branch], 60_000);
      } catch (pushError) {
        // Push may have reached the server before a network failure. Verify once; never blindly retry.
        const observed = await remoteBranchSha(preflight.root, ticket.remoteName, ticket.branch).catch(() => null);
        if (observed !== ticket.localHead) {
          const detail = pushError instanceof Error ? redactGitError(pushError.message).slice(0, 300) : 'Git push failed.';
          return res.status(502).json({ approved: true, error: detail, code: 'delivery-uncertain', message: 'Push was not retried. Inspect the remote branch before preparing another delivery.' });
        }
      }
      const verified = await remoteBranchSha(preflight.root, ticket.remoteName, ticket.branch);
      if (verified !== ticket.localHead) return res.status(502).json({ approved: true, error: 'Remote branch verification did not match the approved local HEAD.', code: 'delivery-verification-failed' });
      return res.json({
        approved: true, pushed: true, branch: ticket.branch, remoteName: ticket.remoteName,
        commit: ticket.localHead, defaultBranch: ticket.defaultBranch,
        compareUrl: githubCompareUrl(preflight.remoteUrl, ticket.defaultBranch, ticket.branch),
        message: 'Feature branch pushed and verified. No pull request was created or merged.',
      });
    } catch (error) {
      return res.status(409).json({ approved: true, error: error instanceof Error ? error.message : 'Git push preflight changed; no push was performed.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/pull/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git pull is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const binding = await readBinding(projectId);
      const target = await inspectPullTarget(binding);
      for (const [id, ticket] of pendingGitPulls) if (ticket.expiresAt <= Date.now()) pendingGitPulls.delete(id);
      if (pendingGitPulls.size >= 100) return res.status(429).json({ error: 'Too many pending Git pull approvals. Try again shortly.' });
      const approvalId = crypto.randomUUID();
      pendingGitPulls.set(approvalId, {
        projectId, repositoryId: binding.repositoryId, remoteName: binding.remoteName!,
        branch: target.branch, localHead: target.localHead, remoteHead: target.remoteHead,
        expiresAt: Date.now() + GIT_PULL_APPROVAL_TTL_MS,
      });
      return res.status(201).json({
        approvalId, operation: 'fast-forward-pull', remoteName: binding.remoteName,
        branch: target.branch, localHead: target.localHead, remoteHead: target.remoteHead,
        effects: ['Fetches the exact upstream branch.', 'Fast-forwards only when local HEAD is an ancestor of the fetched commit.', 'Requires a clean worktree and no in-progress Git operation.', 'Does not create a merge commit, resolve conflicts, reset or discard files.', 'Retries only transient fetch network/timeout errors; merge itself is never retried.'],
        expiresInMs: GIT_PULL_APPROVAL_TTL_MS,
      });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Git pull preflight failed.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/pull/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git pull is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'An approval ID and explicit decision are required.' });
    for (const [id, ticket] of pendingGitPulls) if (ticket.expiresAt <= Date.now()) pendingGitPulls.delete(id);
    const ticket = pendingGitPulls.get(req.body.approvalId);
    if (!ticket || ticket.projectId !== projectId) return res.status(404).json({ error: 'Git pull approval is missing, expired, already used or belongs to another project.' });
    pendingGitPulls.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, message: 'Fast-forward pull declined; no local branch or files were changed.' });
    try {
      const binding = await readBinding(projectId);
      if (binding.repositoryId !== ticket.repositoryId || binding.remoteName !== ticket.remoteName) return res.status(409).json({ error: 'Repository binding changed after approval.' });
      const result = await executeFastForwardPull(binding, ticket);
      return res.json({ approved: true, operation: 'fast-forward-pull', branch: ticket.branch, ...result, message: result.alreadyUpToDate ? 'Local branch is already at the approved upstream commit; no files changed.' : result.alreadyAhead ? 'Local branch is already ahead of the remote; no files changed.' : 'Fast-forward completed and HEAD verified against the approved remote SHA.' });
    } catch (error) {
      return res.status(409).json({ approved: true, error: error instanceof Error ? redactGitError(error.message).slice(0, 400) : 'Fast-forward pull failed. No destructive recovery was attempted.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/fetch/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git delivery is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    const branch = typeof req.body?.branch === 'string' ? req.body.branch.trim() : '';
    if (!branch || branch.length > 120) return res.status(400).json({ error: 'Enter the exact remote branch to fetch.' });
    try {
      const binding = await readBinding(projectId);
      if (!binding.remoteName) return res.status(409).json({ error: 'Bind a remote before preparing fetch.' });
      const current = await canonicalRepository(binding.canonicalPath);
      if (current.id !== binding.repositoryId) return res.status(409).json({ error: 'Repository identity changed; rebind before fetch.' });
      await assertNetworkRemote(current.root, binding.remoteName);
      await git(current.root, ['check-ref-format', '--branch', branch]);
      expireGitFetchApprovals();
      if (pendingGitFetches.size >= 100) return res.status(429).json({ error: 'Too many pending Git approvals. Try again shortly.' });
      const approvalId = crypto.randomUUID();
      pendingGitFetches.set(approvalId, {
        projectId, repositoryId: binding.repositoryId, remoteName: binding.remoteName,
        branch, expiresAt: Date.now() + GIT_FETCH_APPROVAL_TTL_MS,
      });
      return res.status(201).json({
        approvalId, operation: 'fetch', remoteName: binding.remoteName, branch,
        effects: ['Contacts the selected HTTPS/SSH remote.', 'Updates FETCH_HEAD only; does not change the worktree, current branch or index.', 'Retries network/timeout failures at most twice after the first attempt.'],
        expiresInMs: GIT_FETCH_APPROVAL_TTL_MS,
      });
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to prepare Git fetch.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/fetch/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git delivery is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'An approval ID and explicit decision are required.' });
    expireGitFetchApprovals();
    const ticket = pendingGitFetches.get(req.body.approvalId);
    if (!ticket || ticket.projectId !== projectId) return res.status(404).json({ error: 'Git fetch approval is missing, expired, already used or belongs to another project.' });
    pendingGitFetches.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, message: 'Git fetch declined; no remote operation was started.' });
    let mergeCommittedSha: string | null = null;
    try {
      const binding = await readBinding(projectId);
      if (binding.repositoryId !== ticket.repositoryId) return res.status(409).json({ error: 'Repository binding changed after approval; fetch was not performed.' });
      const result = await fetchRemoteBranch(binding, ticket);
      return res.json({ approved: true, operation: 'fetch', branch: ticket.branch, remoteName: ticket.remoteName, ...result, message: 'Remote branch fetched into FETCH_HEAD. The current branch and working tree were not changed.' });
    } catch (error) {
      return res.status(502).json({ approved: true, error: error instanceof Error ? error.message : 'Git fetch failed.' });
    }
  });

  app.get('/api/jinky/projects/:projectId/git/review', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try { return res.json({ review: await reviewChanges(await readBinding(projectId)) }); }
    catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Git review failed.' }); }
  });
  app.get('/api/jinky/projects/:projectId/git/remote-check', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const diagnostic = await inspectRemote(await readBinding(projectId));
      return res.json({ diagnostic });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? error.message : 'Remote diagnostic failed.' });
    }
  });
  app.get('/api/jinky/projects/:projectId/git/binding', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const binding = await readBinding(projectId);
      const current = await canonicalRepository(binding.canonicalPath);
      if (current.id !== binding.repositoryId) return res.status(409).json({ error: 'Bound repository identity changed; rebind it before use.' });
      return res.json({ binding: { repositoryId: binding.repositoryId, path: binding.canonicalPath, remoteName: binding.remoteName, boundAt: binding.boundAt }, preflight: await inspect(binding) });
    } catch (error) {
      return res.status(404).json({ error: error instanceof Error ? error.message : 'No Git repository is bound to this project.' });
    }
  });
  app.get('/api/jinky/projects/:projectId/git/preflight', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Git repository access is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try { return res.json({ preflight: await inspect(await readBinding(projectId)) }); }
    catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Git preflight failed.' }); }
  });

  app.post('/api/jinky/projects/:projectId/git/pull-request/merge/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'GitHub merge preparation is available only on this PC.' });
    const projectId = req.params.projectId;
    const number = Number(req.body?.number);
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (!Number.isSafeInteger(number) || number < 1) return res.status(400).json({ error: 'A valid pull request number is required.' });
    try {
      const binding = await readBinding(projectId);
      if (!binding.remoteName) return res.status(409).json({ error: 'No Git remote is bound to this project.' });
      const current = await canonicalRepository(binding.canonicalPath);
      if (current.id !== binding.repositoryId) return res.status(409).json({ error: 'Repository identity changed; rebind before merge preparation.' });
      const remoteUrl = await git(current.root, ['remote', 'get-url', binding.remoteName]);
      const slug = githubRepositorySlug(remoteUrl);
      if (!slug) return res.status(400).json({ error: 'Protected merge automation supports GitHub HTTPS and SSH remotes only.' });
      const token = githubApiToken();
      const preflight = await inspectGitHubPullDelivery(slug.owner, slug.repo, number, token);
      const defaultRef = await remoteHead(current.root, binding.remoteName);
      if (!defaultRef.branch || preflight.base !== defaultRef.branch) return res.status(409).json({ error: 'Pull request base must match the bound remote default branch.' });
      const [remoteBaseSha, remoteHeadSha] = await Promise.all([
        remoteBranchSha(current.root, binding.remoteName, preflight.base),
        remoteBranchSha(current.root, binding.remoteName, preflight.head),
      ]);
      if (remoteBaseSha !== preflight.baseSha || remoteHeadSha !== preflight.headSha) return res.status(409).json({ error: 'Local remote advertisement does not match the pull request base/head SHAs. Refresh and review again.' });
      if (!preflight.eligible || !preflight.mergeMethod) return res.status(409).json({ error: 'Pull request is not eligible for safe automated merge.', preflight });
      for (const [id, ticket] of pendingGitMerges) if (ticket.expiresAt <= Date.now()) pendingGitMerges.delete(id);
      if (pendingGitMerges.size >= 100) return res.status(429).json({ error: 'Too many pending merge approvals. Try again shortly.' });
      const approvalId = crypto.randomUUID();
      pendingGitMerges.set(approvalId, {
        projectId, repositoryId: binding.repositoryId, owner: slug.owner, repo: slug.repo,
        number, headSha: preflight.headSha, baseSha: preflight.baseSha, base: preflight.base,
        mergeMethod: preflight.mergeMethod, policyFingerprint: preflight.policyFingerprint, expiresAt: Date.now() + GITHUB_MERGE_APPROVAL_TTL_MS,
      });
      return res.status(201).json({
        approvalId, preflight, mergeMethod: preflight.mergeMethod,
        effects: ['Rechecks branch protection, rulesets, required checks, reviews and mergeability at approval.', 'Uses GitHub merge API with the exact reviewed head SHA.', 'Does not force-push, reset, resolve conflicts or bypass branch protection.', 'Verifies the resulting merge commit is contained in the base branch.'],
        expiresInMs: GITHUB_MERGE_APPROVAL_TTL_MS,
      });
    } catch (error) {
      return res.status(409).json({ error: error instanceof Error ? redactGitError(error.message).slice(0, 400) : 'GitHub delivery preflight failed.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/git/pull-request/merge/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'GitHub merge approval is available only on this PC.' });
    const projectId = req.params.projectId;
    if (!PROJECT_ID.test(projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'An approval ID and explicit decision are required.' });
    for (const [id, ticket] of pendingGitMerges) if (ticket.expiresAt <= Date.now()) pendingGitMerges.delete(id);
    const ticket = pendingGitMerges.get(req.body.approvalId);
    if (!ticket || ticket.projectId !== projectId) return res.status(404).json({ error: 'Merge approval is missing, expired, already used or belongs to another project.' });
    pendingGitMerges.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, merged: false, message: 'Merge declined; GitHub was not changed.' });
    try {
      const binding = await readBinding(projectId);
      if (binding.repositoryId !== ticket.repositoryId) return res.status(409).json({ error: 'Repository binding changed after merge approval.' });
      const current = await canonicalRepository(binding.canonicalPath);
      if (current.id !== ticket.repositoryId || !binding.remoteName) return res.status(409).json({ error: 'Bound repository identity changed after merge approval.' });
      const remoteUrl = await git(current.root, ['remote', 'get-url', binding.remoteName]);
      const slug = githubRepositorySlug(remoteUrl);
      if (!slug || slug.owner !== ticket.owner || slug.repo !== ticket.repo) return res.status(409).json({ error: 'GitHub remote destination changed after merge approval.' });
      const token = githubApiToken();
      const preflight = await inspectGitHubPullDelivery(ticket.owner, ticket.repo, ticket.number, token);
      const defaultRef = await remoteHead(current.root, binding.remoteName);
      const [remoteBaseSha, remoteHeadSha] = await Promise.all([
        remoteBranchSha(current.root, binding.remoteName, ticket.base),
        remoteBranchSha(current.root, binding.remoteName, preflight.head),
      ]);
      if (!preflight.eligible || preflight.headSha !== ticket.headSha || preflight.baseSha !== ticket.baseSha ||
          preflight.base !== ticket.base || preflight.mergeMethod !== ticket.mergeMethod || preflight.policyFingerprint !== ticket.policyFingerprint ||
          defaultRef.branch !== ticket.base || remoteBaseSha !== ticket.baseSha || remoteHeadSha !== ticket.headSha) {
        return res.status(409).json({ error: 'Pull request, branch policy, checks, reviews or remote SHAs changed after approval. Prepare a new merge review.', preflight });
      }
      const merged = await githubApi('/repos/' + ticket.owner + '/' + ticket.repo + '/pulls/' + ticket.number + '/merge', token, {
        method: 'PUT', body: JSON.stringify({ sha: ticket.headSha, merge_method: ticket.mergeMethod }),
      });
      if (merged?.merged !== true) return res.status(409).json({ approved: true, merged: false, error: 'GitHub did not confirm the merge. No retry was attempted.' });
      if (typeof merged.sha !== 'string') return res.status(502).json({ approved: true, merged: true, verified: false, error: 'GitHub reported a merge but omitted the merge commit SHA. Do not retry.' });
      mergeCommittedSha = merged.sha;
      const [afterPull, afterBranch, compare] = await Promise.all([
        githubApi('/repos/' + ticket.owner + '/' + ticket.repo + '/pulls/' + ticket.number, token),
        githubApi('/repos/' + ticket.owner + '/' + ticket.repo + '/branches/' + encodeURIComponent(ticket.base), token),
        githubApi('/repos/' + ticket.owner + '/' + ticket.repo + '/compare/' + merged.sha + '...' + encodeURIComponent(ticket.base), token),
      ]);
      const verified = afterPull?.merged === true && afterPull?.merge_commit_sha === merged.sha &&
        ['ahead', 'identical'].includes(String(compare?.status)) && typeof afterBranch?.commit?.sha === 'string';
      if (!verified) return res.status(502).json({ approved: true, merged: true, mergeCommitSha: merged.sha, error: 'GitHub reported the merge, but base-branch containment could not be fully verified. Do not retry the merge.', verification: { pullMerged: afterPull?.merged === true, compareStatus: compare?.status || 'unknown', baseSha: afterBranch?.commit?.sha || null } });
      return res.json({
        approved: true, merged: true, pullRequest: ticket.number, base: ticket.base,
        mergeMethod: ticket.mergeMethod, mergeCommitSha: merged.sha, baseShaAfter: afterBranch.commit.sha,
        verified: true, message: 'GitHub merge completed and the merge commit is verified as contained in the base branch.',
      });
    } catch (error) {
      if (mergeCommittedSha) return res.status(502).json({ approved: true, merged: true, verified: false, mergeCommitSha: mergeCommittedSha, error: 'GitHub confirmed the merge, but post-merge verification failed. Do not retry. ' + (error instanceof Error ? redactGitError(error.message).slice(0, 300) : 'Verification request failed.') });
      return res.status(502).json({ approved: true, merged: false, error: error instanceof Error ? redactGitError(error.message).slice(0, 400) : 'GitHub merge failed. No automatic retry was attempted.' });
    }
  });


}

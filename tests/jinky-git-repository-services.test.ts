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

async function startApi(root: string, applicationRoot: string, isLocalRequest = true, remoteInspector?: (repositoryRoot: string, remoteUrl: string, signal?: AbortSignal) => Promise<string>, githubApiFetch?: typeof fetch, remoteBranchDeleter?: (repositoryRoot: string, canonicalRemoteUrl: string, branchName: string, expectedHeadSha: string, signal?: AbortSignal) => Promise<void>, remoteBranchUpdater?: (repositoryRoot: string, canonicalRemoteUrl: string, branchName: string, commitSha: string, signal?: AbortSignal) => Promise<void>) {
  const app = express(); app.use(express.json());
  registerJinkyGitRepositoryServices(app, {
    isLocalRequest: () => isLocalRequest, allowedRoots: [root], applicationRoot,
    storageDirectory: path.join(root, 'bindings'), remoteInspector, githubApiFetch, remoteBranchDeleter, remoteBranchUpdater,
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
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', protected: true, commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: 200 });
    if (url.endsWith('/rules/branches/main')) return new Response(JSON.stringify(activeRuleset ? [{ enforcement: 'active', rules: [{ type: 'non_fast_forward' }] }] : []), { status: 200 });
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
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', protected: true, commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: mode === 'policy-unknown' ? 404 : 200 });
    if (url.endsWith('/rules/branches/main')) return new Response(JSON.stringify(activeRuleset ? [{ enforcement: 'active', rules: [{ type: 'non_fast_forward' }] }] : []), { status: 200 });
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
    assert.match(await policyUnknown.text(), /did not confirm branch protection through branch metadata/i);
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



test('G3F requires explicit approval and performs only a normal fast-forward push to an unprotected default branch', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-fast-forward-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
  await fs.writeFile(path.join(repository, 'README.md'), 'approved fast-forward content\\n');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  let commitSha = '';
  const treeSha = 'd'.repeat(40);
  let pushed = false;
  let activeRuleset = false;
  let updateCalls = 0;
  const writes: Array<{ url: string; method: string }> = [];
  const githubApiFetch: typeof fetch = async (input, init) => {
    const url = String(input); const method = init?.method || 'GET';
    if (method !== 'GET') writes.push({ url, method });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') return new Response(JSON.stringify({ full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false, permissions: { push: true } }), { status: 200 });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', protected: false, commit: { sha: pushed ? commitSha : localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response('{}', { status: 404 });
    if (url.endsWith('/rules/branches/main')) return new Response('[]', { status: 200 });
    if (url.endsWith('/git/commits/' + localHead)) return new Response(JSON.stringify({ sha: localHead, tree: { sha: treeSha } }), { status: 200 });
    if (url === 'https://api.github.com/user') return new Response(JSON.stringify({ id: 12345, login: 'test-user' }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  const { server, base } = await startApi(root, path.join(root, 'application'), true, undefined, githubApiFetch, undefined,
    async (_root, canonicalRemoteUrl, branchName, pushedSha) => {
      updateCalls += 1;
      assert.equal(canonicalRemoteUrl, 'https://github.com/Whippet-UK/PanelForge.git');
      assert.equal(branchName, 'main');
      assert.match(pushedSha, /^[a-f0-9]{40,64}$/i);
      const parents = (await run('git', ['rev-list', '--parents', '-n', '1', pushedSha], { cwd: repository, encoding: 'utf8' })).stdout.trim().split(/\\s+/);
      assert.deepEqual(parents, [pushedSha, localHead]);
      commitSha = pushedSha;
      pushed = true;
    });
  try {
    const linked = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
    assert.equal(linked.status, 201, await linked.text());
    const authenticated = await fetch(base + '/remote/authenticate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
    const authBody = await authenticated.text();
    assert.equal(authenticated.status, 201, authBody);
    const auth = JSON.parse(authBody);
    assert.equal(auth.branchProtection, 'unprotected');
    const candidates = await fetch(base + '/diff/candidates');
    assert.equal(candidates.status, 200);
    const preview = await fetch(base + '/diff/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trackedPaths: ['README.md'], untrackedPaths: [] }) });
    const previewBody = await preview.text();
    assert.equal(preview.status, 201, previewBody);
    const previewData = JSON.parse(previewBody);
    const stagePrepare = await fetch(base + '/stage/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ previewId: previewData.previewId, selectedPaths: ['README.md'], commitMessage: 'Fast-forward test' }) });
    const stagePrepareBody = await stagePrepare.text();
    assert.equal(stagePrepare.status, 201, stagePrepareBody);
    const stageApproval = JSON.parse(stagePrepareBody);
    const staged = await fetch(base + '/stage/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: stageApproval.approvalId, approved: true }) });
    const stagedBody = await staged.text();
    assert.equal(staged.status, 200, stagedBody);
    const preparation = JSON.parse(stagedBody).commitPreparation;
    activeRuleset = true;
    const blocked = await fetch(base + '/delivery/fast-forward/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: auth.sessionId, commitPreparationId: preparation.id }) });
    assert.equal(blocked.status, 409);
    assert.match(await blocked.text(), /active rulesets/i);
    assert.equal(updateCalls, 0);
    activeRuleset = false;
    const prepared = await fetch(base + '/delivery/fast-forward/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: auth.sessionId, commitPreparationId: preparation.id }) });
    const preparedBody = await prepared.text();
    assert.equal(prepared.status, 201, preparedBody);
    const approval = JSON.parse(preparedBody);
    assert.equal(approval.assessment.eligible, true);
    assert.equal(approval.writePerformed, false);
    assert.equal(updateCalls, 0);
    const approved = await fetch(base + '/delivery/fast-forward/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: approval.approvalId, approved: true }) });
    const approvedBody = await approved.text();
    assert.equal(approved.status, 200, approvedBody);
    const result = JSON.parse(approvedBody);
    assert.equal(result.defaultBranchUpdated, true);
    assert.equal(result.commitReachable, true);
    assert.equal(result.commitSha, commitSha);
    assert.equal(updateCalls, 1);
    assert.equal(writes.length, 0, 'Fast-forward delivery must not create unreachable remote Git objects through the Git Data API.');
    assert.equal((await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim(), localHead);
    assert.ok((await run('git', ['status', '--porcelain=v1'], { cwd: repository, encoding: 'utf8' })).stdout.includes('M  README.md'));
    const replay = await fetch(base + '/delivery/fast-forward/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: approval.approvalId, approved: true }) });
    assert.equal(replay.status, 404);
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
  let deliveryBranch = '';
  const githubApiFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    requests.push({ url, method, body, authorization: new Headers(init?.headers).get('Authorization') });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') {
      return new Response(JSON.stringify({ full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false, permissions: { push: true } }), { status: 200 });
    }
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', protected: true, commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response(JSON.stringify({
      required_status_checks: { contexts: ['CI / ubuntu'], checks: [{ context: 'CI / windows', app_id: 123 }] },
      required_pull_request_reviews: { required_approving_review_count: 1 },
      required_conversation_resolution: { enabled: true },
    }), { status: 200 });
    if (url.endsWith('/rules/branches/main') || url.includes('/rules/branches/')) return new Response('[]', { status: 200 });
    if (url.endsWith('/pulls/17')) return new Response(JSON.stringify({
      number: 17, title: 'Approved delivery test', state: 'open', draft: false, merged: false,
      mergeable: true, mergeable_state: 'blocked', html_url: 'https://github.com/Whippet-UK/PanelForge/pull/17',
      head: { ref: deliveryBranch, sha: commitSha, repo: { full_name: 'Whippet-UK/PanelForge' } },
      base: { ref: 'main', repo: { full_name: 'Whippet-UK/PanelForge' } },
    }), { status: 200 });
    if (url.endsWith('/check-runs?per_page=100')) return new Response(JSON.stringify({ total_count: 2, check_runs: [
      { name: 'CI / ubuntu', status: 'completed', conclusion: 'success', app: { slug: 'github-actions' }, started_at: '2026-12-18T20:00:00Z', completed_at: '2026-12-18T20:01:00Z' },
      { name: 'CI / windows', status: 'in_progress', conclusion: null, app: { slug: 'github-actions' }, started_at: '2026-12-18T20:00:00Z', completed_at: null },
    ] }), { status: 200 });
    if (url.endsWith('/statuses?per_page=100')) return new Response('[]', { status: 200 });
    if (url.endsWith('/pulls/17/reviews?per_page=100')) return new Response(JSON.stringify([
      { user: { login: 'reviewer-a' }, state: 'APPROVED', submitted_at: '2026-12-18T20:02:00Z' },
      { user: { login: 'reviewer-b' }, state: 'CHANGES_REQUESTED', submitted_at: '2026-12-18T20:03:00Z' },
    ]), { status: 200 });
    if (url.endsWith('/git/ref/heads/' + encodeURIComponent('panelforge/delivery/' + url.split('/').pop()))) return new Response('{}', { status: 404 });
    if (url.endsWith('/git/ref/heads/' + requests.find(item => item.url.includes('/git/refs'))?.body?.ref?.replace('refs/heads/', ''))) return new Response('{}', { status: 404 });
    if (url.endsWith('/git/commits/' + localHead)) return new Response(JSON.stringify({ sha: localHead, tree: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.endsWith('/git/blobs') && method === 'POST') return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/trees') && method === 'POST') return new Response(JSON.stringify({ sha: 'c'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/commits') && method === 'POST') return new Response(JSON.stringify({ sha: commitSha }), { status: 201 });
    if (url.endsWith('/git/refs') && method === 'POST') {
      deliveryBranch = body.ref.replace('refs/heads/', '');
      return new Response(JSON.stringify({ ref: body.ref, object: { sha: commitSha } }), { status: 201 });
    }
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
    const beforeInspection = requests.length;
    const inspected = await fetch(base + '/delivery/pull-request/17/preflight?sessionId=' + encodeURIComponent(prepared.sessionId));
    const inspectedBody = await inspected.text();
    assert.equal(inspected.status, 200, inspectedBody);
    const report = JSON.parse(inspectedBody);
    assert.equal(report.writePerformed, false);
    assert.equal(report.capabilities.merge, false);
    assert.equal(report.pullRequest.headSha, commitSha);
    assert.deepEqual(report.checks.required, [
      { context: 'CI / ubuntu', result: 'success' },
      { context: 'CI / windows', result: 'pending' },
    ]);
    assert.equal(report.checks.allRequiredSuccessful, false);
    assert.equal(report.reviews.requiredApprovals, 1);
    assert.equal(report.reviews.approvedCount, 1);
    assert.equal(report.reviews.changesRequestedCount, 1);
    assert.equal(report.branchPolicy.requiredConversationResolution, true);
    const requestsBeforeWrongNumber = requests.length;
    const wrongNumber = await fetch(base + '/delivery/pull-request/18/preflight?sessionId=' + encodeURIComponent(prepared.sessionId));
    assert.equal(wrongNumber.status, 404);
    assert.equal(requests.length, requestsBeforeWrongNumber);
    assert.ok(requests.slice(beforeInspection).every(item => item.method === 'GET'));
    assert.ok(requests.every(item => item.authorization === 'Bearer ' + token));
    assert.ok(requests.every(item => !item.url.includes(token)));
    const revoked = await fetch(base + '/remote/authenticate', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: prepared.sessionId }),
    });
    assert.equal(revoked.status, 200);
    const afterRevokeCalls = requests.length;
    const afterRevoke = await fetch(base + '/delivery/pull-request/17/preflight?sessionId=' + encodeURIComponent(prepared.sessionId));
    assert.equal(afterRevoke.status, 404);
    assert.equal(requests.length, afterRevokeCalls);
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
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', protected: true, commit: { sha: localHead } }), { status: 200 });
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
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', protected: true, commit: { sha: localHead } }), { status: 200 });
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
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge/branches/main') return new Response(JSON.stringify({ name: 'main', protected: true, commit: { sha: localHead } }), { status: 200 });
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
    const fastForwardPrepare = await fetch(base + '/delivery/fast-forward/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'x', commitPreparationId: 'y' }) });
    assert.equal(fastForwardPrepare.status, 403);
    const fastForwardApprove = await fetch(base + '/delivery/fast-forward/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: 'x', approved: true }) });
    assert.equal(fastForwardApprove.status, 403);
    const inspect = await fetch(base + '/delivery/pull-request/17/preflight?sessionId=x');
    assert.equal(inspect.status, 403);
    const mergePrepare = await fetch(base + '/delivery/pull-request/17/merge/prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: 'x', mergeMethod: 'squash' }),
    });
    assert.equal(mergePrepare.status, 403);
    const mergeApprove = await fetch(base + '/delivery/pull-request/17/merge/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: 'x', approved: true }),
    });
    assert.equal(mergeApprove.status, 403);
    assert.equal(calls, 0);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});


test('G3D requires a fresh one-use approval and verifies the merged commit on the default branch', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-merge-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
  await fs.writeFile(path.join(repository, 'README.md'), 'approved delivery content\\n');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  const deliverySha = 'd'.repeat(40);
  const mergeSha = 'e'.repeat(40);
  const requests: Array<{ url: string; method: string; body: any }> = [];
  let deliveryBranch = '';
  let merged = false;
  let deliveryBranchDeleted = false;
  let deliveryBranchHeadSha = deliverySha;
  const remoteBranchDeleteCalls: Array<{ canonicalRemoteUrl: string; branchName: string; expectedHeadSha: string }> = [];
  const githubApiFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    requests.push({ url, method, body });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') {
      return new Response(JSON.stringify({
        full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false,
        permissions: { push: true }, allow_merge_commit: true, allow_squash_merge: true, allow_rebase_merge: true,
      }), { status: 200 });
    }
    if (url.endsWith('/branches/main') && !url.includes('/rules/branches/')) return new Response(JSON.stringify({
      name: 'main', protected: true, commit: { sha: merged ? mergeSha : localHead },
    }), { status: 200 });
    if (deliveryBranch && url.endsWith('/branches/' + encodeURIComponent(deliveryBranch))) return deliveryBranchDeleted ? new Response('{}', { status: 404 }) : new Response(JSON.stringify({ name: deliveryBranch, protected: false, commit: { sha: deliveryBranchHeadSha } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response(JSON.stringify({
      required_status_checks: { contexts: [], checks: [] },
      required_pull_request_reviews: { required_approving_review_count: 0, dismiss_stale_reviews: false },
      required_conversation_resolution: { enabled: false },
    }), { status: 200 });
    if (url.includes('/rules/branches/')) return new Response('[]', { status: 200 });
    if (url.endsWith('/pulls/17/commits?per_page=100')) return new Response(JSON.stringify([{ sha: deliverySha }]), { status: 200 });
    if (url.includes('/pulls?state=open&head=')) return new Response('[]', { status: 200 });
    if (url.endsWith('/pulls/17')) return new Response(JSON.stringify({
      number: 17, title: 'Approved delivery test', state: merged ? 'closed' : 'open',
      draft: false, merged, mergeable: true, mergeable_state: 'clean',
      merge_commit_sha: merged ? mergeSha : null,
      user: { login: 'delivery-author' },
      html_url: 'https://github.com/Whippet-UK/PanelForge/pull/17',
      head: { ref: deliveryBranch, sha: deliverySha, repo: { full_name: 'Whippet-UK/PanelForge' } },
      base: { ref: 'main', repo: { full_name: 'Whippet-UK/PanelForge' } },
    }), { status: 200 });
    if (url.endsWith('/commits/' + deliverySha + '/check-runs?per_page=100')) return new Response(JSON.stringify({ total_count: 0, check_runs: [] }), { status: 200 });
    if (url.endsWith('/commits/' + deliverySha + '/statuses?per_page=100')) return new Response('[]', { status: 200 });
    if (url.endsWith('/pulls/17/reviews?per_page=100')) return new Response('[]', { status: 200 });
    if (url.includes('/git/ref/heads/')) return new Response('{}', { status: 404 });
    if (url.endsWith('/git/commits/' + localHead)) return new Response(JSON.stringify({ tree: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.endsWith('/git/blobs') && method === 'POST') return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/trees') && method === 'POST') return new Response(JSON.stringify({ sha: 'c'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/commits') && method === 'POST') return new Response(JSON.stringify({ sha: deliverySha }), { status: 201 });
    if (url.endsWith('/git/refs') && method === 'POST') {
      deliveryBranch = body.ref.replace('refs/heads/', '');
      return new Response(JSON.stringify({ ref: body.ref, object: { sha: deliverySha } }), { status: 201 });
    }
    if (url.endsWith('/pulls') && method === 'POST') return new Response(JSON.stringify({
      number: 17, html_url: 'https://github.com/Whippet-UK/PanelForge/pull/17',
      title: body.title, head: { sha: deliverySha }, base: { ref: 'main' },
    }), { status: 201 });
    if (url.endsWith('/pulls/17/merge') && method === 'PUT') {
      merged = true;
      return new Response(JSON.stringify({ sha: mergeSha, merged: true, message: 'Pull Request successfully merged' }), { status: 200 });
    }
    if (url.includes('/compare/' + encodeURIComponent(mergeSha) + '...')) {
      return new Response(JSON.stringify({ status: 'identical', merge_base_commit: { sha: mergeSha } }), { status: 200 });
    }
    if (url.endsWith('/git/ref/heads/' + encodeURIComponent(deliveryBranch))) return deliveryBranchDeleted ? new Response('{}', { status: 404 }) : new Response(JSON.stringify({ ref: 'refs/heads/' + deliveryBranch, object: { sha: deliverySha } }), { status: 200 });
    return new Response('{}', { status: 404 });
  };
  const { server, base } = await startApi(root, path.join(root, 'application'), true, undefined, githubApiFetch, async (_root, canonicalRemoteUrl, branchName, expectedHeadSha) => {
    remoteBranchDeleteCalls.push({ canonicalRemoteUrl, branchName, expectedHeadSha });
    if (expectedHeadSha !== deliverySha || branchName !== deliveryBranch) throw new Error('Lease expectation mismatch.');
    deliveryBranchDeleted = true;
  });
  try {
    const prepared = await prepareApprovedDelivery(base, repository, localHead, token);
    const delivery = await fetch(base + '/delivery/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approval.approvalId, approved: true }),
    });
    const deliveryBody = await delivery.text();
    assert.equal(delivery.status, 201, deliveryBody);
    const delivered = JSON.parse(deliveryBody);
    assert.equal(delivered.pullRequestCreated, true);
    assert.equal(delivered.pullRequest.number, 17);

    const mergePrepare = await fetch(base + '/delivery/pull-request/17/merge/prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: prepared.sessionId, mergeMethod: 'squash' }),
    });
    const mergePrepareBody = await mergePrepare.text();
    assert.equal(mergePrepare.status, 201, mergePrepareBody);
    const mergeApproval = JSON.parse(mergePrepareBody);
    assert.equal(mergeApproval.assessment.eligible, true);
    assert.equal(mergeApproval.assessment.pullRequest.headSha, deliverySha);
    assert.equal(mergeApproval.writePerformed, false);

    const merge = await fetch(base + '/delivery/pull-request/17/merge/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: mergeApproval.approvalId, approved: true }),
    });
    const mergeBody = await merge.text();
    assert.equal(merge.status, 200, mergeBody);
    const result = JSON.parse(mergeBody);
    assert.equal(result.mergePerformed, true);
    assert.equal(result.mergeVerified, true);
    assert.equal(result.mergeSha, mergeSha);
    assert.equal(result.defaultBranchSha, mergeSha);
    assert.equal(requests.filter(item => item.url.endsWith('/pulls/17/merge') && item.method === 'PUT').length, 1);
    assert.ok(requests.every(item => !item.url.includes(token)));

    const cleanupPrepare = await fetch(base + '/delivery/pull-request/17/cleanup/prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: prepared.sessionId }),
    });
    const cleanupPrepareBody = await cleanupPrepare.text();
    assert.equal(cleanupPrepare.status, 201, cleanupPrepareBody);
    const cleanupApproval = JSON.parse(cleanupPrepareBody);
    assert.equal(cleanupApproval.assessment.eligible, true);
    assert.equal(cleanupApproval.assessment.branchName, delivered.branchName);
    assert.equal(cleanupApproval.assessment.commitCount, 1);
    assert.equal(cleanupApproval.assessment.openPullRequestCount, 0);
    assert.equal(cleanupApproval.writePerformed, false);
    deliveryBranchHeadSha = 'f'.repeat(40);
    const staleCleanup = await fetch(base + '/delivery/pull-request/17/cleanup/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: cleanupApproval.approvalId, approved: true }),
    });
    assert.equal(staleCleanup.status, 409);
    assert.equal(deliveryBranchDeleted, false);
    assert.equal(remoteBranchDeleteCalls.length, 0);
    deliveryBranchHeadSha = deliverySha;
    const freshCleanupPrepare = await fetch(base + '/delivery/pull-request/17/cleanup/prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: prepared.sessionId }),
    });
    const freshCleanupBody = await freshCleanupPrepare.text();
    assert.equal(freshCleanupPrepare.status, 201, freshCleanupBody);
    const freshCleanupApproval = JSON.parse(freshCleanupBody);
    const cleanup = await fetch(base + '/delivery/pull-request/17/cleanup/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: freshCleanupApproval.approvalId, approved: true }),
    });
    const cleanupBody = await cleanup.text();
    assert.equal(cleanup.status, 200, cleanupBody);
    const cleanupResult = JSON.parse(cleanupBody);
    assert.equal(cleanupResult.cleanupPerformed, true);
    assert.equal(cleanupResult.cleanupVerified, true);
    assert.equal(deliveryBranchDeleted, true);
    assert.equal(remoteBranchDeleteCalls.length, 1);
    assert.deepEqual(remoteBranchDeleteCalls[0], { canonicalRemoteUrl: 'https://github.com/Whippet-UK/PanelForge.git', branchName: delivered.branchName, expectedHeadSha: deliverySha });
    assert.equal(requests.some(item => item.method === 'DELETE'), false);
    const cleanupReplay = await fetch(base + '/delivery/pull-request/17/cleanup/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: freshCleanupApproval.approvalId, approved: true }),
    });
    assert.equal(cleanupReplay.status, 404);

    const replay = await fetch(base + '/delivery/pull-request/17/merge/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: mergeApproval.approvalId, approved: true }),
    });
    assert.equal(replay.status, 404);
    assert.equal(requests.filter(item => item.url.endsWith('/pulls/17/merge') && item.method === 'PUT').length, 1);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});

test('G3D fails closed on pending required checks and does not expose merge write', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-merge-blocked-'));
  const repository = await makeRepository(root);
  await git(repository, 'remote', 'set-url', 'origin', 'https://github.com/Whippet-UK/PanelForge.git');
  await fs.writeFile(path.join(repository, 'README.md'), 'approved delivery content\\n');
  const localHead = (await run('git', ['rev-parse', 'HEAD'], { cwd: repository, encoding: 'utf8' })).stdout.trim();
  const token = 'github_pat_abcdefghijklmnopqrstuvwxyz0123456789';
  const deliverySha = 'd'.repeat(40);
  const requests: Array<{ url: string; method: string; body: any }> = [];
  let deliveryBranch = '';
  const githubApiFetch: typeof fetch = async (input, init) => {
    const url = String(input); const method = init?.method || 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
    requests.push({ url, method, body });
    if (url === 'https://api.github.com/repos/Whippet-UK/PanelForge') return new Response(JSON.stringify({
      full_name: 'Whippet-UK/PanelForge', default_branch: 'main', archived: false, disabled: false,
      permissions: { push: true }, allow_merge_commit: true, allow_squash_merge: true, allow_rebase_merge: true,
    }), { status: 200 });
    if (url.endsWith('/branches/main') && !url.includes('/rules/branches/')) return new Response(JSON.stringify({ name: 'main', protected: true, commit: { sha: localHead } }), { status: 200 });
    if (url.endsWith('/branches/main/protection')) return new Response(JSON.stringify({
      required_status_checks: { contexts: [], checks: [{ context: 'CI / ubuntu', app_id: 123 }] },
      required_pull_request_reviews: { required_approving_review_count: 0 },
      required_conversation_resolution: { enabled: true },
    }), { status: 200 });
    if (url.includes('/rules/branches/')) return new Response('[]', { status: 200 });
    if (url === 'https://api.github.com/graphql' && method === 'POST') return new Response(JSON.stringify({
      data: {
        repository: {
          pullRequest: {
            reviewThreads: {
              nodes: [{ isResolved: false }],
              pageInfo: { hasNextPage: false },
            },
          },
        },
      },
    }), { status: 200 });
    if (url.endsWith('/pulls/17')) return new Response(JSON.stringify({
      number: 17, title: 'Blocked delivery', state: 'open', draft: false, merged: false,
      mergeable: true, mergeable_state: 'clean', user: { login: 'author' },
      head: { ref: deliveryBranch, sha: deliverySha, repo: { full_name: 'Whippet-UK/PanelForge' } },
      base: { ref: 'main', repo: { full_name: 'Whippet-UK/PanelForge' } },
    }), { status: 200 });
    if (url.endsWith('/commits/' + deliverySha + '/check-runs?per_page=100')) return new Response(JSON.stringify({
      total_count: 2, check_runs: [
      { name: 'CI / ubuntu', status: 'completed', conclusion: 'success', app: { id: 456 } },
      { name: 'CI / ubuntu', status: 'in_progress', conclusion: null, app: { id: 123 } },
    ],
    }), { status: 200 });
    if (url.endsWith('/commits/' + deliverySha + '/statuses?per_page=100')) return new Response('[]', { status: 200 });
    if (url.endsWith('/pulls/17/reviews?per_page=100')) return new Response('[]', { status: 200 });
    if (url.includes('/git/ref/heads/')) return new Response('{}', { status: 404 });
    if (url.endsWith('/git/commits/' + localHead)) return new Response(JSON.stringify({ tree: { sha: 'a'.repeat(40) } }), { status: 200 });
    if (url.endsWith('/git/blobs') && method === 'POST') return new Response(JSON.stringify({ sha: 'b'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/trees') && method === 'POST') return new Response(JSON.stringify({ sha: 'c'.repeat(40) }), { status: 201 });
    if (url.endsWith('/git/commits') && method === 'POST') return new Response(JSON.stringify({ sha: deliverySha }), { status: 201 });
    if (url.endsWith('/git/refs') && method === 'POST') {
      deliveryBranch = body.ref.replace('refs/heads/', '');
      return new Response(JSON.stringify({ ref: body.ref, object: { sha: deliverySha } }), { status: 201 });
    }
    if (url.endsWith('/pulls') && method === 'POST') return new Response(JSON.stringify({
      number: 17, html_url: 'https://github.com/Whippet-UK/PanelForge/pull/17',
      title: body.title, head: { sha: deliverySha }, base: { ref: 'main' },
    }), { status: 201 });
    return new Response('{}', { status: 404 });
  };
  const { server, base } = await startApi(root, path.join(root, 'application'), true, undefined, githubApiFetch);
  try {
    const prepared = await prepareApprovedDelivery(base, repository, localHead, token);
    const delivery = await fetch(base + '/delivery/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approval.approvalId, approved: true }),
    });
    const deliveryBody = await delivery.text();
    assert.equal(delivery.status, 201, deliveryBody);
    const cleanupBeforeMerge = await fetch(base + '/delivery/pull-request/17/cleanup/prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: prepared.sessionId }),
    });
    assert.equal(cleanupBeforeMerge.status, 409);
    assert.equal(requests.some(item => item.method === 'DELETE' && item.url.includes('/git/refs/heads/')), false);
    const mergePrepare = await fetch(base + '/delivery/pull-request/17/merge/prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: prepared.sessionId, mergeMethod: 'squash' }),
    });
    assert.equal(mergePrepare.status, 409);
    const blocked = await mergePrepare.json() as any;
    assert.equal(blocked.assessment.eligible, false);
    assert.ok(blocked.assessment.blockers.some((item: string) => item.includes('required status checks')));
    assert.equal(blocked.assessment.requiredChecks[0].result, 'pending');
    assert.equal(blocked.assessment.unresolvedReviewThreads, 1);
    assert.ok(blocked.assessment.blockers.some((item: string) => item.includes('unresolved review conversations')));
    assert.equal(requests.some(item => item.url.endsWith('/pulls/17/merge')), false);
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

test('G1 and G4 routes reject non-local requests', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-local-'));
  const { server, base } = await startApi(root, path.join(root, 'application'), false);
  try {
    assert.equal((await fetch(base)).status, 403);
    assert.equal((await fetch(base + '/remote/preflight')).status, 403);
    assert.equal((await fetch(base + '/recovery')).status, 403);
    assert.equal((await fetch(base + '/recovery/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snapshotId: 'x' }) })).status, 403);
    assert.equal((await fetch(base + '/recovery/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: 'x', approved: true }) })).status, 403);
    assert.equal((await fetch(base + '/delivery/pull-request/1/cleanup/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: 'x' }) })).status, 403);
    assert.equal((await fetch(base + '/delivery/pull-request/1/cleanup/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: 'x', approved: true }) })).status, 403);
  } finally { await close(server); await fs.rm(root, { recursive: true, force: true }); }
});


test('G4 snapshots the pre-staging index and restores it only after a fresh one-use approval', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-recovery-'));
  const repository = await makeRepository(root);
  const original = 'initial\n';
  await fs.writeFile(path.join(repository, 'README.md'), 'recovery change\n');
  const { server, base } = await startApi(root, path.join(root, 'application'));
  try {
    const linked = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
    assert.equal(linked.status, 201, await linked.text());
    const candidates = await fetch(base + '/diff/candidates');
    assert.equal(candidates.status, 200);
    const preview = await fetch(base + '/diff/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trackedPaths: ['README.md'], untrackedPaths: [] }) });
    assert.equal(preview.status, 200);
    const previewData = await preview.json() as any;
    const prepare = await fetch(base + '/stage/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ previewId: previewData.previewId, selectedPaths: ['README.md'], commitMessage: 'Recovery test' }) });
    assert.equal(prepare.status, 201);
    const stageApproval = await prepare.json() as any;
    const staged = await fetch(base + '/stage/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: stageApproval.approvalId, approved: true }) });
    assert.equal(staged.status, 200);
    const stagedData = await staged.json() as any;
    assert.equal(stagedData.approved, true);
    assert.ok(stagedData.recoverySnapshot?.snapshotId);
    assert.equal(stagedData.recoverySnapshot.recoveryScope, 'git-index-only');
    assert.equal(stagedData.recoverySnapshot.snapshotStorage, 'server-memory-only');
    const stagedNames = await run('git', ['diff', '--cached', '--name-only'], { cwd: repository, encoding: 'utf8' });
    assert.match(stagedNames.stdout, /README\.md/);

    const inspected = await fetch(base + '/recovery');
    assert.equal(inspected.status, 200);
    const recovery = await inspected.json() as any;
    assert.equal(recovery.eligible, true);
    assert.equal(recovery.snapshot.pathCount, 1);
    const prepared = await fetch(base + '/recovery/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snapshotId: recovery.snapshot.snapshotId }) });
    assert.equal(prepared.status, 201);
    const approval = await prepared.json() as any;
    assert.equal(approval.writePerformed, false);
    assert.match(approval.warning, /working tree is not changed/i);
    const restored = await fetch(base + '/recovery/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: approval.approvalId, approved: true }) });
    assert.equal(restored.status, 200);
    const restoredData = await restored.json() as any;
    assert.equal(restoredData.restorePerformed, true);
    assert.equal(restoredData.restoreVerified, true);
    assert.equal(restoredData.worktreeChanged, false);
    await git(repository, 'diff', '--cached', '--quiet');
    assert.equal(await fs.readFile(path.join(repository, 'README.md'), 'utf8'), 'recovery change\n');
    const replay = await fetch(base + '/recovery/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: approval.approvalId, approved: true }) });
    assert.equal(replay.status, 404);
    const status = await run('git', ['status', '--porcelain'], { cwd: repository, encoding: 'utf8' });
    assert.match(status.stdout, /^ M README\.md/m);
    assert.equal(original, 'initial\n');
  } finally {
    await close(server);
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('G4 refuses recovery when the worktree changes after the snapshot', async () => {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-recovery-stale-'));
  const repository = await makeRepository(root);
  await fs.writeFile(path.join(repository, 'README.md'), 'first change\n');
  const { server, base } = await startApi(root, path.join(root, 'application'));
  try {
    const linked = await fetch(base + '/bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
    assert.equal(linked.status, 201);
    const preview = await fetch(base + '/diff/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trackedPaths: ['README.md'], untrackedPaths: [] }) });
    const previewData = await preview.json() as any;
    const prepare = await fetch(base + '/stage/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ previewId: previewData.previewId, selectedPaths: ['README.md'], commitMessage: 'Recovery stale test' }) });
    const stageApproval = await prepare.json() as any;
    const staged = await fetch(base + '/stage/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: stageApproval.approvalId, approved: true }) });
    const stagedData = await staged.json() as any;
    assert.ok(stagedData.recoverySnapshot?.snapshotId);
    const prepared = await fetch(base + '/recovery/prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ snapshotId: stagedData.recoverySnapshot.snapshotId }) });
    assert.equal(prepared.status, 201);
    const approval = await prepared.json() as any;
    await fs.writeFile(path.join(repository, 'README.md'), 'newer user edit\n');
    const restore = await fetch(base + '/recovery/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: approval.approvalId, approved: true }) });
    assert.equal(restore.status, 409);
    const indexNames = await run('git', ['diff', '--cached', '--name-only'], { cwd: repository, encoding: 'utf8' });
    assert.match(indexNames.stdout, /README\.md/);
    assert.equal(await fs.readFile(path.join(repository, 'README.md'), 'utf8'), 'newer user edit\n');
  } finally {
    await close(server);
    await fs.rm(root, { recursive: true, force: true });
  }
});

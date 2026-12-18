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

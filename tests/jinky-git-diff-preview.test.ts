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
const projectId = '7f8c2b4a-3d11-4c8f-9a21-7e5d2c4b6a10';
async function git(cwd: string, ...args: string[]) {
  await run('git', args, { cwd, windowsHide: true, timeout: 10000 });
}
async function setup(local = true) {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-diff-'));
  const repository = path.join(root, 'sample-repository');
  await fs.mkdir(repository);
  await git(repository, 'init', '-b', 'main');
  await git(repository, 'config', 'user.name', 'PanelForge Test');
  await git(repository, 'config', 'user.email', 'panelforge-test@example.invalid');
  await fs.writeFile(path.join(repository, 'README.md'), 'initial\n');
  await fs.writeFile(path.join(repository, 'password-notes.md'), 'no secrets here\n');
  await git(repository, 'add', 'README.md', 'password-notes.md');
  await git(repository, 'commit', '-m', 'Initial test commit');
  const localState = { value: local };
  const app = express();
  app.use(express.json());
  registerJinkyGitRepositoryServices(app, {
    isLocalRequest: () => localState.value,
    allowedRoots: [root],
    applicationRoot: path.join(root, 'panel-forge'),
    storageDirectory: path.join(root, 'bindings'),
  });
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port.');
  const base = 'http://127.0.0.1:' + address.port + '/api/jinky/projects/' + projectId + '/git';
  const linked = await fetch(base + '/bind', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: repository }),
  });
  assert.equal(linked.status, 201, await linked.text());
  return { root, repository, server, base, setLocal: (value: boolean) => { localState.value = value; } };
}
async function close(server: Server) {
  const closed = new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  server.closeAllConnections();
  await closed;
}

test('G2A lists safe changed files and previews tracked plus explicitly selected untracked text without writes', async () => {
  const state = await setup();
  try {
    await fs.writeFile(path.join(state.repository, 'README.md'), 'modified\n');
    await fs.writeFile(path.join(state.repository, 'password-notes.md'), 'api_key=supersecret-token-value\n');
    await fs.mkdir(path.join(state.repository, 'docs'));
    await fs.writeFile(path.join(state.repository, 'docs', 'notes.md'), '# New note\nOnly selected untracked text is previewed.\n');
    await fs.writeFile(path.join(state.repository, 'docs', 'token-notes.md'), 'API_TOKEN=must-not-display-this-secret\n');
    await fs.writeFile(path.join(state.repository, '.env'), 'API_TOKEN=must-not-leak\n');
    await fs.writeFile(path.join(state.repository, 'image.png'), Buffer.from([0, 1, 2, 3]));
    const candidatesResponse = await fetch(state.base + '/diff/candidates');
    assert.equal(candidatesResponse.status, 200);
    const candidates = await candidatesResponse.json() as { trackedPaths: string[]; untracked: Array<{ path: string; size: number }> };
    assert.deepEqual(candidates.trackedPaths, ['README.md', 'password-notes.md']);
    assert.deepEqual(candidates.untracked.map(file => file.path), ['docs/notes.md']);
    assert.ok(!JSON.stringify(candidates).includes('token-notes.md'));
    assert.ok(!JSON.stringify(candidates).includes('must-not-display-this-secret'));
    assert.ok(!JSON.stringify(candidates).includes('.env'));
    assert.ok(!JSON.stringify(candidates).includes('image.png'));

    const previewResponse = await fetch(state.base + '/diff/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackedPaths: ['README.md', 'password-notes.md'], untrackedPaths: ['docs/notes.md'] }),
    });
    assert.equal(previewResponse.status, 200);
    const preview = await previewResponse.json() as {
      previewId: string; files: Array<{ path: string; kind: string; diff: string; sourceSha256?: string }>;
      totalBytes: number; writePerformed: boolean; head: string; indexFingerprint: string; worktreeFingerprint: string;
    };
    assert.match(preview.previewId, /^[0-9a-f-]{36}$/i);
    assert.match(preview.head, /^[a-f0-9]{40,64}$/);
    assert.match(preview.indexFingerprint, /^[a-f0-9]{64}$/);
    assert.match(preview.worktreeFingerprint, /^[a-f0-9]{64}$/);
    assert.equal(preview.writePerformed, false);
    assert.ok(preview.totalBytes > 0 && preview.totalBytes <= 256 * 1024);
    assert.deepEqual(preview.files.map(file => [file.path, file.kind]), [['README.md', 'tracked'], ['docs/notes.md', 'untracked']]);
    assert.ok(!JSON.stringify(preview).includes('password-notes.md'));
    assert.ok(!JSON.stringify(preview).includes('supersecret-token-value'));
    assert.match(preview.files[0].diff, /-initial/);
    assert.match(preview.files[0].diff, /\+modified/);
    assert.match(preview.files[1].diff, /\+# New note/);
    assert.match(preview.files[1].sourceSha256 || '', /^[a-f0-9]{64}$/);
    assert.doesNotMatch(JSON.stringify(preview), /API_TOKEN|must-not-leak|\.env|image\.png/);

    const staged = await run('git', ['diff', '--cached', '--name-only'], { cwd: state.repository, encoding: 'utf8' });
    assert.equal(staged.stdout, '');
    const status = await run('git', ['status', '--porcelain=v1'], { cwd: state.repository, encoding: 'utf8' });
    assert.match(status.stdout, /README\.md/);
    assert.match(status.stdout, /docs\/notes\.md/);
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});

test('G2A rejects ineligible untracked selections and malformed requests', async () => {
  const state = await setup();
  try {
    await fs.writeFile(path.join(state.repository, '.env'), 'SECRET=value\n');
    await fs.writeFile(path.join(state.repository, 'payload.bin'), Buffer.from([0, 1, 2]));
    const invalid = await fetch(state.base + '/diff/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackedPaths: [], untrackedPaths: ['.env'] }),
    });
    assert.equal(invalid.status, 400);
    const malformed = await fetch(state.base + '/diff/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackedPaths: [], untrackedPaths: '../outside.txt' }),
    });
    assert.equal(malformed.status, 400);
    const tooMany = await fetch(state.base + '/diff/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackedPaths: [], untrackedPaths: Array.from({ length: 21 }, (_, index) => 'file' + index + '.txt') }),
    });
    assert.equal(tooMany.status, 400);
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});

test('G2A candidate and preview routes reject non-local requests', async () => {
  const state = await setup();
  state.setLocal(false);
  try {
    assert.equal((await fetch(state.base + '/diff/candidates')).status, 403);
    assert.equal((await fetch(state.base + '/diff/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackedPaths: [], untrackedPaths: [] }),
    })).status, 403);
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});


test('G2A fails closed for detached HEAD before returning a diff', async () => {
  const state = await setup();
  try {
    await git(state.repository, 'checkout', '--detach', 'HEAD');
    await fs.writeFile(path.join(state.repository, 'README.md'), 'detached change\n');
    const response = await fetch(state.base + '/diff/preview', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trackedPaths: ['README.md'], untrackedPaths: [] }),
    });
    assert.equal(response.status, 409);
    assert.match((await response.json() as { error: string }).error, /detached HEAD/i);
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});


test('G2A refuses repositories with configured external content filters without invoking them', async () => {
  const state = await setup();
  try {
    const marker = path.join(state.root, 'filter-was-executed.txt');
    await git(state.repository, 'config', 'filter.danger.clean', 'touch "' + marker + '"');
    await fs.writeFile(path.join(state.repository, '.gitattributes'), '*.md filter=danger\n');
    await fs.writeFile(path.join(state.repository, 'README.md'), 'changed under filter\n');
    const response = await fetch(state.base + '/diff/candidates');
    assert.equal(response.status, 400);
    assert.match((await response.json() as { error: string }).error, /external content filters/i);
    await assert.rejects(fs.access(marker));
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});

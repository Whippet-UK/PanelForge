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
const otherProjectId = '1c6d9e30-1e22-4d9a-8b71-2c3e4f5a6b70';
async function git(cwd: string, ...args: string[]) {
  await run('git', args, { cwd, windowsHide: true, timeout: 10000 });
}
async function setup() {
  const root = await fs.mkdtemp(path.join(os.homedir(), 'panelforge-jinky-git-stage-'));
  const repository = path.join(root, 'sample-repository');
  await fs.mkdir(repository);
  await git(repository, 'init', '-b', 'main');
  await git(repository, 'config', 'user.name', 'PanelForge Test');
  await git(repository, 'config', 'user.email', 'panelforge-test@example.invalid');
  await fs.writeFile(path.join(repository, 'README.md'), 'initial\n');
  await fs.writeFile(path.join(repository, 'notes.txt'), 'initial notes\n');
  await git(repository, 'add', 'README.md', 'notes.txt');
  await git(repository, 'commit', '-m', 'Initial test commit');
  const localState = { value: true };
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
async function expectStatus(response: Response, expected: number) {
  if (response.status !== expected) throw new Error('Expected HTTP ' + expected + ', received ' + response.status + ': ' + await response.text());
}
async function close(server: Server) {
  const closed = new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  server.closeAllConnections();
  await closed;
}
async function createPreview(state: Awaited<ReturnType<typeof setup>>, paths: { trackedPaths: string[]; untrackedPaths: string[] }) {
  const response = await fetch(state.base + '/diff/preview', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(paths),
  });
  await expectStatus(response, 200);
  return await response.json() as { previewId: string; files: Array<{ path: string }> };
}
async function prepareApproval(state: Awaited<ReturnType<typeof setup>>, previewId: string, selectedPaths: string[], commitMessage = 'Review selected changes') {
  return await fetch(state.base + '/stage/prepare', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ previewId, selectedPaths, commitMessage }),
  });
}

test('G2B stages only approved preview paths and prepares a commit message without creating a commit', async () => {
  const state = await setup();
  try {
    await fs.writeFile(path.join(state.repository, 'README.md'), 'approved README change\n');
    await fs.writeFile(path.join(state.repository, 'notes.txt'), 'leave this unstaged\n');
    await fs.mkdir(path.join(state.repository, 'docs'));
    await fs.writeFile(path.join(state.repository, 'docs', 'new-note.md'), '# Selected new file\n');
    const preview = await createPreview(state, { trackedPaths: ['README.md', 'notes.txt'], untrackedPaths: ['docs/new-note.md'] });
    assert.deepEqual(preview.files.map(file => file.path), ['README.md', 'notes.txt', 'docs/new-note.md']);

    const approvalResponse = await prepareApproval(state, preview.previewId, ['README.md', 'docs/new-note.md'], 'Add reviewed project notes');
    await expectStatus(approvalResponse, 201);
    const approval = await approvalResponse.json() as { approvalId: string; selectedPaths: string[]; writePerformed: false };
    assert.match(approval.approvalId, /^[0-9a-f-]{36}$/i);
    assert.deepEqual(approval.selectedPaths, ['README.md', 'docs/new-note.md']);
    assert.equal(approval.writePerformed, false);
    assert.equal((await run('git', ['diff', '--cached', '--name-only', 'HEAD'], { cwd: state.repository, encoding: 'utf8' })).stdout, '');

    const beforeCommits = (await run('git', ['rev-list', '--count', 'HEAD'], { cwd: state.repository, encoding: 'utf8' })).stdout.trim();
    const stagedResponse = await fetch(state.base + '/stage/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: approval.approvalId, approved: true }),
    });
    await expectStatus(stagedResponse, 200);
    const staged = await stagedResponse.json() as {
      approved: boolean; writePerformed: boolean; stagedPaths: string[];
      commitPreparation: { id: string; commitMessage: string; selectedPaths: string[]; commitCreated: false };
    };
    assert.equal(staged.approved, true);
    assert.equal(staged.writePerformed, true);
    assert.deepEqual(staged.stagedPaths, ['README.md', 'docs/new-note.md']);
    assert.equal(staged.commitPreparation.commitMessage, 'Add reviewed project notes');
    assert.equal(staged.commitPreparation.commitCreated, false);
    assert.deepEqual(staged.commitPreparation.selectedPaths, ['README.md', 'docs/new-note.md']);

    const stagedNames = (await run('git', ['diff', '--cached', '--name-only', 'HEAD'], { cwd: state.repository, encoding: 'utf8' })).stdout.trim().split(/\r?\n/).sort();
    assert.deepEqual(stagedNames, ['README.md', 'docs/new-note.md']);
    const unstagedNames = (await run('git', ['diff', '--name-only'], { cwd: state.repository, encoding: 'utf8' })).stdout.trim();
    assert.equal(unstagedNames, 'notes.txt');
    const afterCommits = (await run('git', ['rev-list', '--count', 'HEAD'], { cwd: state.repository, encoding: 'utf8' })).stdout.trim();
    assert.equal(afterCommits, beforeCommits);

    const replay = await fetch(state.base + '/stage/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: approval.approvalId, approved: true }),
    });
    assert.equal(replay.status, 404);
    const reusedPreview = await prepareApproval(state, preview.previewId, ['README.md']);
    assert.equal(reusedPreview.status, 404);
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});

test('G2B consumes stale approvals without staging if a selected file changes after approval', async () => {
  const state = await setup();
  try {
    await fs.writeFile(path.join(state.repository, 'README.md'), 'previewed content\n');
    const preview = await createPreview(state, { trackedPaths: ['README.md'], untrackedPaths: [] });
    const approvalResponse = await prepareApproval(state, preview.previewId, ['README.md']);
    assert.equal(approvalResponse.status, 201, await approvalResponse.text());
    const approval = await approvalResponse.json() as { approvalId: string };
    await fs.writeFile(path.join(state.repository, 'README.md'), 'changed after approval\n');
    const staged = await fetch(state.base + '/stage/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: approval.approvalId, approved: true }),
    });
    assert.equal(staged.status, 409);
    assert.match((await staged.json() as { error: string }).error, /changed|state/i);
    assert.equal((await run('git', ['diff', '--cached', '--name-only', 'HEAD'], { cwd: state.repository, encoding: 'utf8' })).stdout, '');
    assert.equal((await run('git', ['rev-list', '--count', 'HEAD'], { cwd: state.repository, encoding: 'utf8' })).stdout.trim(), '1');
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});

test('G2B requires a valid one-line commit subject and project-bound approval decision', async () => {
  const state = await setup();
  try {
    await fs.writeFile(path.join(state.repository, 'README.md'), 'changed\n');
    const preview = await createPreview(state, { trackedPaths: ['README.md'], untrackedPaths: [] });
    assert.equal((await prepareApproval(state, preview.previewId, ['README.md'], 'two\nlines')).status, 400);
    assert.equal((await prepareApproval(state, preview.previewId, ['README.md'], '')).status, 400);

    const approvalResponse = await prepareApproval(state, preview.previewId, ['README.md'], 'One-line subject');
    assert.equal(approvalResponse.status, 201, await approvalResponse.text());
    const approval = await approvalResponse.json() as { approvalId: string };
    const wrongProject = state.base.replace(projectId, otherProjectId) + '/stage/approve';
    const wrongProjectResponse = await fetch(wrongProject, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: approval.approvalId, approved: true }),
    });
    assert.equal(wrongProjectResponse.status, 404);
    const declined = await fetch(state.base + '/stage/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: approval.approvalId, approved: false }),
    });
    assert.equal(declined.status, 200);
    assert.equal((await declined.json() as { writePerformed: boolean }).writePerformed, false);
    assert.equal((await run('git', ['diff', '--cached', '--name-only', 'HEAD'], { cwd: state.repository, encoding: 'utf8' })).stdout, '');
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});

test('G2B staging routes reject non-local requests', async () => {
  const state = await setup();
  state.setLocal(false);
  try {
    assert.equal((await fetch(state.base + '/stage/prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ previewId: 'not-a-preview', selectedPaths: ['README.md'], commitMessage: 'Stage file' }),
    })).status, 403);
    assert.equal((await fetch(state.base + '/stage/approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: 'not-an-approval', approved: true }),
    })).status, 403);
  } finally {
    await close(state.server);
    await fs.rm(state.root, { recursive: true, force: true });
  }
});

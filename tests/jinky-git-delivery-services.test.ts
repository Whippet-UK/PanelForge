import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createJinkyProjectRecord } from '../server/services/jinky-project-services.ts';
import { registerJinkyGitDeliveryServices } from '../server/services/jinky-git-delivery-services.ts';

test('Git repository binding is local-only and preflight remains read-only', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-git-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = path.join(root, 'projects');
  const repository = path.join(root, 'repo');
  await fs.mkdir(repository);
  execFileSync('git', ['init', '-b', 'main'], { cwd: repository, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.name', 'PanelForge Test'], { cwd: repository, stdio: 'ignore' });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: repository, stdio: 'ignore' });
  await fs.writeFile(path.join(repository, 'README.md'), 'preflight fixture\n');
  execFileSync('git', ['add', 'README.md'], { cwd: repository, stdio: 'ignore' });
  execFileSync('git', ['commit', '-m', 'fixture'], { cwd: repository, stdio: 'ignore' });
  const app = express();
  app.use(express.json());
  registerJinkyGitDeliveryServices(app, { isLocalRequest: req => req.header('x-local-test') === 'yes' });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind.');
    const project = await createJinkyProjectRecord({ name: 'Git preflight test' });
    const url = `http://127.0.0.1:${address.port}/api/jinky/projects/${project.id}/git/`;
    const denied = await fetch(url + 'bind', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: repository }) });
    assert.equal(denied.status, 403);
    const bound = await fetch(url + 'bind', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-local-test': 'yes' }, body: JSON.stringify({ path: repository }) });
    assert.equal(bound.status, 201);
    const payload = await bound.json() as { preflight: { branch: string; staged: number; unstaged: number; untracked: number; operation: string; protection: string; permissions: string } };
    assert.equal(payload.preflight.branch, 'main');
    assert.equal(payload.preflight.staged, 0);
    assert.equal(payload.preflight.unstaged, 0);
    assert.equal(payload.preflight.untracked, 0);
    assert.equal(payload.preflight.operation, 'none');
    assert.equal(payload.preflight.protection, 'unknown');
    assert.equal(payload.preflight.permissions, 'unknown');
    await fs.writeFile(path.join(repository, 'draft.txt'), 'local change');
    const inspected = await fetch(url + 'preflight', { headers: { 'x-local-test': 'yes' } });
    assert.equal(inspected.status, 200);
    const state = await inspected.json() as { preflight: { untracked: number; head: string } };
    assert.equal(state.preflight.untracked, 1);
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: repository, encoding: 'utf8' }).trim().startsWith('??'), true);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createJinkyProjectRecord } from '../server/services/jinky-project-services.ts';
import { inspectGitHubPullDelivery, registerJinkyGitDeliveryServices } from '../server/services/jinky-git-delivery-services.ts';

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


test('GitHub delivery preflight requires visible policy, passing checks and current approvals', async () => {
  const originalFetch = globalThis.fetch;
  const headSha = 'a'.repeat(40);
  const baseSha = 'b'.repeat(40);
  const pr = {
    number: 7, title: 'Safe delivery', html_url: 'https://github.com/owner/repo/pull/7',
    state: 'open', merged: false, draft: false, mergeable: true, mergeable_state: 'clean',
    user: { login: 'author' },
    base: { ref: 'main', sha: baseSha, repo: { full_name: 'owner/repo' } },
    head: { ref: 'feature/safe', sha: headSha, repo: { full_name: 'owner/repo' } },
  };
  const responses = (checks: any[], protectionStatus = 200) => async (input: RequestInfo | URL) => {
    const url = String(input);
    let status = 200, payload: any = {};
    if (url.endsWith('/pulls/7')) payload = pr;
    else if (url.endsWith('/branches/main/protection')) {
      status = protectionStatus;
      payload = protectionStatus === 200 ? {
        required_status_checks: { contexts: ['build'], checks: [] },
        required_pull_request_reviews: { required_approving_review_count: 1, dismiss_stale_reviews: true },
        required_linear_history: { enabled: false },
      } : { message: 'not visible' };
    } else if (url.endsWith('/rules/branches/main')) payload = [];
    else if (url.includes('/pulls/7/reviews')) payload = [{ user: { login: 'reviewer' }, state: 'APPROVED', submitted_at: '2026-12-18T12:00:00Z', commit_id: headSha }];
    else if (url.includes('/check-runs?')) payload = { total_count: checks.length, check_runs: checks };
    else if (url.includes('/statuses?')) payload = [];
    else if (url.endsWith('/repos/owner/repo')) payload = { allow_squash_merge: true, allow_merge_commit: true, allow_rebase_merge: true };
    else { status = 404; payload = { message: 'not found' }; }
    return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    globalThis.fetch = responses([{ name: 'build', status: 'completed', conclusion: 'success', app: { id: 10 } }]) as typeof fetch;
    const eligible = await inspectGitHubPullDelivery('owner', 'repo', 7, 'test-token');
    assert.equal(eligible.eligible, true);
    assert.equal(eligible.policyKnown, true);
    assert.equal(eligible.protected, true);
    assert.equal(eligible.mergeMethod, 'squash');
    assert.deepEqual(eligible.requiredChecks, ['build']);
    assert.deepEqual(eligible.approvals, { required: 1, observed: 1 });

    globalThis.fetch = responses([]) as typeof fetch;
    const missing = await inspectGitHubPullDelivery('owner', 'repo', 7, 'test-token');
    assert.equal(missing.eligible, false);
    assert.deepEqual(missing.checks.requiredMissing, ['build']);

    globalThis.fetch = responses([{ name: 'build', status: 'completed', conclusion: 'success' }], 403) as typeof fetch;
    const unknownPolicy = await inspectGitHubPullDelivery('owner', 'repo', 7, 'test-token');
    assert.equal(unknownPolicy.policyKnown, false);
    assert.equal(unknownPolicy.eligible, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

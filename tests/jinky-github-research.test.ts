import assert from 'node:assert/strict';
import test from 'node:test';
import { matchGitHubRepositoryRequest } from '../server/services/scraper.ts';
import { parseGitHubPullRequestUrl, parseGitHubRepositoryUrl, selectRelevantRepositoryFiles, summarizeGitHubActivity } from '../server/services/github-research-services.ts';

test('automatically recognises a read-only GitHub repository inspection request', () => {
  assert.deepEqual(
    matchGitHubRepositoryRequest('Inspect this GitHub repository and explain its architecture: https://github.com/Whippet-UK/PanelForge.'),
    { url: 'https://github.com/Whippet-UK/PanelForge' },
  );
});

test('recognises owner/repository shorthand when the request clearly concerns a repo', () => {
  assert.deepEqual(matchGitHubRepositoryRequest('Review repository Whippet-UK/PanelForge'), {
    url: 'https://github.com/Whippet-UK/PanelForge',
  });
});

test('does not route ordinary GitHub or website questions into repository inspection', () => {
  assert.equal(matchGitHubRepositoryRequest('Explain how GitHub Actions works.'), null);
  assert.equal(matchGitHubRepositoryRequest('Research https://example.com for me.'), null);
  assert.equal(matchGitHubRepositoryRequest('How do I inspect a repository tree in Git?'), null);
});

test('parses repository URLs while ignoring deeper branch and file paths', () => {
  assert.deepEqual(parseGitHubRepositoryUrl('https://github.com/Whippet-UK/PanelForge/tree/main/src'), {
    owner: 'Whippet-UK',
    repo: 'PanelForge',
    url: 'https://github.com/Whippet-UK/PanelForge',
    ref: 'main',
  });
  assert.deepEqual(parseGitHubRepositoryUrl('Whippet-UK/PanelForge.git'), {
    owner: 'Whippet-UK',
    repo: 'PanelForge',
    url: 'https://github.com/Whippet-UK/PanelForge',
  });
});

test('rejects non-GitHub hosts, insecure URLs and incomplete repository paths', () => {
  assert.throws(() => parseGitHubRepositoryUrl('http://github.com/owner/repo'), /HTTPS GitHub/i);
  assert.throws(() => parseGitHubRepositoryUrl('https://example.com/owner/repo'), /HTTPS GitHub/i);
  assert.throws(() => parseGitHubRepositoryUrl('https://github.com/owner'), /owner and repository/i);
});

test('selects bounded architecture files and excludes secrets, binaries and oversized files', () => {
  const selected = selectRelevantRepositoryFiles([
    { path: 'src/app.tsx', type: 'blob', size: 100 },
    { path: 'README.md', type: 'blob', size: 100 },
    { path: 'package.json', type: 'blob', size: 100 },
    { path: 'LICENSE', type: 'blob', size: 100 },
    { path: '.env', type: 'blob', size: 100 },
    { path: 'secrets/config.json', type: 'blob', size: 100 },
    { path: 'assets/logo.png', type: 'blob', size: 100 },
    { path: 'src/very-large.ts', type: 'blob', size: 40000 },
    { path: 'node_modules/example/index.js', type: 'blob', size: 100 },
  ]);
  assert.deepEqual(selected.map(entry => entry.path), ['README.md', 'LICENSE', 'package.json', 'src/app.tsx']);
  assert.equal(selectRelevantRepositoryFiles([
    { path: 'README.md', type: 'blob', size: 100 },
    { path: 'package.json', type: 'blob', size: 100 },
    { path: 'src/app.tsx', type: 'blob', size: 100 },
  ], 2).length, 2);
});


test('summarises bounded recent commits, open pull requests and open issues', () => {
  const activity = summarizeGitHubActivity(
    [
      { sha: '12345678901234567890', commit: { message: 'Add activity summary\nMore details', author: { name: 'Dev', date: '2026-12-18T00:00:00Z' } }, html_url: 'https://github.com/a/b/commit/123' },
      { sha: 'short', commit: { message: 'Second' } },
    ],
    [
      { number: 7, title: 'Improve tests', updated_at: '2026-12-17T00:00:00Z', draft: true, html_url: 'https://github.com/a/b/pull/7' },
    ],
    [
      { number: 9, title: 'Crash on startup', updated_at: '2026-12-16T00:00:00Z', labels: [{ name: 'bug' }], html_url: 'https://github.com/a/b/issues/9' },
      { number: 10, title: 'PR issue-shaped item', pull_request: { url: 'https://api.github.com/repos/a/b/pulls/10' } },
    ],
  );
  assert.equal(activity.commits.length, 2);
  assert.equal(activity.commits[0].sha, '123456789012');
  assert.equal(activity.commits[0].message, 'Add activity summary');
  assert.equal(activity.pullRequests[0].draft, true);
  assert.equal(activity.issues.length, 1);
  assert.deepEqual(activity.issues[0].labels, ['bug']);
});

test('limits activity collections and rejects malformed or untrusted links', () => {
  const commits = Array.from({ length: 8 }, (_, index) => ({
    sha: String(index).repeat(40),
    commit: { message: 'Commit ' + index },
    html_url: 'https://evil.example/commit',
  }));
  const activity = summarizeGitHubActivity(commits, [{ number: 'bad', title: 'Invalid' }], []);
  assert.equal(activity.commits.length, 5);
  assert.equal(activity.commits[0].url, '');
  assert.equal(activity.pullRequests.length, 0);
});


test('automatically recognises GitHub pull request review URLs', () => {
  assert.deepEqual(
    matchGitHubRepositoryRequest('Review this pull request: https://github.com/Whippet-UK/PanelForge/pull/5/files'),
    { url: 'https://github.com/Whippet-UK/PanelForge/pull/5' },
  );
});

test('parses GitHub pull request URLs and owner/repo shorthand safely', () => {
  assert.deepEqual(parseGitHubPullRequestUrl('https://github.com/Whippet-UK/PanelForge/pull/123/files'), {
    owner: 'Whippet-UK',
    repo: 'PanelForge',
    number: 123,
    url: 'https://github.com/Whippet-UK/PanelForge/pull/123',
  });
  assert.deepEqual(parseGitHubPullRequestUrl('Whippet-UK/PanelForge/pull/7'), {
    owner: 'Whippet-UK',
    repo: 'PanelForge',
    number: 7,
    url: 'https://github.com/Whippet-UK/PanelForge/pull/7',
  });
  assert.throws(() => parseGitHubPullRequestUrl('https://example.com/owner/repo/pull/1'), /HTTPS GitHub/i);
  assert.throws(() => parseGitHubPullRequestUrl('https://github.com/owner/repo/issues/1'), /identify a pull request/i);
});

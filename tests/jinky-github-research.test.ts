import assert from 'node:assert/strict';
import test from 'node:test';
import { matchGitHubRepositoryRequest } from '../server/services/scraper.ts';
import { parseGitHubRepositoryUrl, selectRelevantRepositoryFiles } from '../server/services/github-research-services.ts';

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

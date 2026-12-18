import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspaceText, readWorkspaceText, replaceWorkspaceText, transferWorkspaceFile, workspaceRelativePath } from '../server/services/jinky-workspace-tools.ts';
import { createJinkyProjectRecord, getJinkyProjectDirectory, getJinkyProjectWorkspaceRoot } from '../server/services/jinky-project-services.ts';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('accepts ordinary nested workspace paths', () => {
  assert.equal(workspaceRelativePath('site/index.html'), 'site/index.html');
});
test('rejects absolute, hidden, parent and platform-specific paths', () => {
  for (const value of ['', '/etc/passwd', '../file', 'a/../b', '.env', 'a/.git/config', 'C:/file', 'a' + String.fromCharCode(92) + 'b', 'a//b', 'a' + String.fromCharCode(0) + 'b', null]) {
    assert.throws(() => workspaceRelativePath(value));
  }
});


test('replaces an existing text file only against its preview hash and preserves a version backup', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-workspace-version-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Versioned edit test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    const projectDirectory = await getJinkyProjectDirectory(project.id);
    await fs.mkdir(path.join(workspace, 'notes'));
    await createWorkspaceText(project.id, 'notes/brief.md', '# Original\\nKeep this version.');
    const preview = await readWorkspaceText(project.id, 'notes/brief.md');
    assert.match(preview.sha256, /^[a-f0-9]{64}$/);
    const updated = await replaceWorkspaceText(project.id, 'notes/brief.md', '# Revised\\nNew approved content.', preview.sha256);
    assert.equal(await fs.readFile(path.join(workspace, 'notes', 'brief.md'), 'utf8'), '# Revised\\nNew approved content.');
    assert.equal(updated.previousSha256, preview.sha256);
    assert.match(updated.sha256, /^[a-f0-9]{64}$/);
    const backup = JSON.parse(await fs.readFile(path.join(projectDirectory, updated.backupPath), 'utf8'));
    assert.equal(backup.projectId, project.id);
    assert.equal(backup.originalPath, 'notes/brief.md');
    assert.equal(backup.sha256, preview.sha256);
    assert.equal(backup.content, '# Original\\nKeep this version.');

    await assert.rejects(
      replaceWorkspaceText(project.id, 'notes/brief.md', 'stale replacement', preview.sha256),
      /file changed after preview/i,
    );
    assert.equal(await fs.readFile(path.join(workspace, 'notes', 'brief.md'), 'utf8'), '# Revised\\nNew approved content.');
    await assert.rejects(replaceWorkspaceText(project.id, 'credentials.json', '{}', updated.sha256), /Sensitive credential/);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('aborted workspace replacement does not alter the original file', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-workspace-cancel-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Cancelled edit test' });
    await createWorkspaceText(project.id, 'note.txt', 'original');
    const preview = await readWorkspaceText(project.id, 'note.txt');
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      replaceWorkspaceText(project.id, 'note.txt', 'replacement', preview.sha256, controller.signal),
      error => error instanceof Error && error.name === 'AbortError',
    );
    const after = await readWorkspaceText(project.id, 'note.txt');
    assert.equal(after.content, 'original');
    assert.equal(after.sha256, preview.sha256);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('copies, moves and renames regular files without overwriting workspace destinations', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-workspace-transfer-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Workspace transfer test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'notes'));
    await fs.writeFile(path.join(workspace, 'source.md'), 'original bytes', 'utf8');
    const copied = await transferWorkspaceFile(project.id, 'source.md', 'notes/copy.md', 'copy');
    assert.equal(copied.operation, 'copy');
    assert.equal(await fs.readFile(path.join(workspace, 'source.md'), 'utf8'), 'original bytes');
    assert.equal(await fs.readFile(path.join(workspace, 'notes', 'copy.md'), 'utf8'), 'original bytes');
    await assert.rejects(transferWorkspaceFile(project.id, 'source.md', 'notes/copy.md', 'copy'), /already exists/);
    const moved = await transferWorkspaceFile(project.id, 'notes/copy.md', 'notes/moved.md', 'move');
    assert.equal(moved.operation, 'move');
    await assert.rejects(fs.access(path.join(workspace, 'notes', 'copy.md')));
    assert.equal(await fs.readFile(path.join(workspace, 'notes', 'moved.md'), 'utf8'), 'original bytes');
    const renamed = await transferWorkspaceFile(project.id, 'notes/moved.md', 'notes/final.md', 'rename');
    assert.equal(renamed.path, 'notes/final.md');
    await assert.rejects(fs.access(path.join(workspace, 'notes', 'moved.md')));
    assert.equal(await fs.readFile(path.join(workspace, 'notes', 'final.md'), 'utf8'), 'original bytes');
    await assert.rejects(transferWorkspaceFile(project.id, 'source.md', 'renamed.md', 'rename'), /current folder/);
    await assert.rejects(transferWorkspaceFile(project.id, 'source.md', '../outside.md', 'copy'));
    await fs.symlink(path.join(workspace, 'source.md'), path.join(workspace, 'linked.md'));
    await assert.rejects(transferWorkspaceFile(project.id, 'linked.md', 'safe.md', 'copy'), /links are not followed/i);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

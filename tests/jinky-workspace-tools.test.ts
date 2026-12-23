import test from 'node:test';
import assert from 'node:assert/strict';
import { copyWorkspaceText, createWorkspaceFolder, createWorkspaceText, listWorkspaceFiles, moveWorkspaceText, quarantineWorkspaceText, listWorkspaceQuarantine, restoreWorkspaceQuarantinedText, readWorkspaceText, replaceWorkspaceText, workspaceRelativePath } from '../server/services/jinky-workspace-tools.ts';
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


test('copies a bounded text file only to a new destination and preserves the source', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-workspace-copy-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Workspace copy test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'copies'));
    await createWorkspaceText(project.id, 'brief.md', '# Source brief');
    const preview = await readWorkspaceText(project.id, 'brief.md');
    const copied = await copyWorkspaceText(project.id, 'brief.md', 'copies/brief.md', preview.sha256);
    assert.equal(copied.sourcePath, 'brief.md');
    assert.equal(copied.path, 'copies/brief.md');
    assert.equal(copied.sha256, preview.sha256);
    assert.equal(await fs.readFile(path.join(workspace, 'brief.md'), 'utf8'), '# Source brief');
    assert.equal(await fs.readFile(path.join(workspace, 'copies', 'brief.md'), 'utf8'), '# Source brief');

    await fs.writeFile(path.join(workspace, 'existing.md'), 'do not overwrite');
    await assert.rejects(copyWorkspaceText(project.id, 'brief.md', 'existing.md', preview.sha256));
    assert.equal(await fs.readFile(path.join(workspace, 'existing.md'), 'utf8'), 'do not overwrite');
    await assert.rejects(copyWorkspaceText(project.id, 'brief.md', 'copies/stale.md', 'a'.repeat(64)), /changed after preview/i);
    await assert.rejects(copyWorkspaceText(project.id, 'brief.md', 'brief.md', preview.sha256), /different destination/i);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('moves and renames only the reviewed source version and never overwrites', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-workspace-move-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Workspace move test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'folder'));
    await createWorkspaceText(project.id, 'brief.md', 'approved source');
    const preview = await readWorkspaceText(project.id, 'brief.md');
    await fs.writeFile(path.join(workspace, 'folder', 'existing.md'), 'preserve me');
    await assert.rejects(moveWorkspaceText(project.id, 'brief.md', 'folder/existing.md', preview.sha256, 'move'));
    assert.equal(await fs.readFile(path.join(workspace, 'brief.md'), 'utf8'), 'approved source');
    await assert.rejects(moveWorkspaceText(project.id, 'brief.md', 'folder/stale.md', 'a'.repeat(64), 'move'), /changed after preview/i);
    const moved = await moveWorkspaceText(project.id, 'brief.md', 'folder/moved.md', preview.sha256, 'move');
    assert.equal(moved.operation, 'move');
    await assert.rejects(fs.access(path.join(workspace, 'brief.md')));
    assert.equal(await fs.readFile(path.join(workspace, 'folder', 'moved.md'), 'utf8'), 'approved source');
    const movedPreview = await readWorkspaceText(project.id, 'folder/moved.md');
    await assert.rejects(moveWorkspaceText(project.id, 'folder/moved.md', 'renamed.md', movedPreview.sha256, 'rename'), /current folder/i);
    const renamed = await moveWorkspaceText(project.id, 'folder/moved.md', 'folder/renamed.md', movedPreview.sha256, 'rename');
    assert.equal(renamed.path, 'folder/renamed.md');
    await assert.rejects(fs.access(path.join(workspace, 'folder', 'moved.md')));
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('quarantines a reviewed file durably and restores it without overwriting', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-workspace-quarantine-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Workspace quarantine test' });
    const otherProject = await createJinkyProjectRecord({ name: 'Other workspace' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'notes'));
    await createWorkspaceText(project.id, 'notes/brief.md', '# Keep this draft');
    const preview = await readWorkspaceText(project.id, 'notes/brief.md');
    await assert.rejects(quarantineWorkspaceText(project.id, 'notes/brief.md', 'a'.repeat(64)), /changed after preview/i);
    const quarantined = await quarantineWorkspaceText(project.id, 'notes/brief.md', preview.sha256);
    assert.equal(quarantined.originalPath, 'notes/brief.md');
    await assert.rejects(fs.access(path.join(workspace, 'notes', 'brief.md')));
    const listed = await listWorkspaceQuarantine(project.id);
    assert.equal(listed.records.length, 1);
    assert.equal(listed.records[0].id, quarantined.id);
    assert.equal((await listWorkspaceQuarantine(otherProject.id)).records.length, 0);
    await assert.rejects(restoreWorkspaceQuarantinedText(otherProject.id, quarantined.id));

    await fs.writeFile(path.join(workspace, 'notes', 'brief.md'), 'new file must not be overwritten');
    await assert.rejects(restoreWorkspaceQuarantinedText(project.id, quarantined.id), /already exists|EEXIST/i);
    assert.equal(await fs.readFile(path.join(workspace, 'notes', 'brief.md'), 'utf8'), 'new file must not be overwritten');
    await fs.rm(path.join(workspace, 'notes', 'brief.md'));
    const restored = await restoreWorkspaceQuarantinedText(project.id, quarantined.id);
    assert.equal(restored.restored, true);
    assert.equal(restored.path, 'notes/brief.md');
    assert.equal(await fs.readFile(path.join(workspace, 'notes', 'brief.md'), 'utf8'), '# Keep this draft');
    assert.equal((await listWorkspaceQuarantine(project.id)).records.length, 0);
    await assert.rejects(restoreWorkspaceQuarantinedText(project.id, quarantined.id), /ENOENT|not found/i);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('creates exactly one approved workspace folder beneath an existing parent and lists folders', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-workspace-folder-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Workspace folder test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'src'));
    const created = await createWorkspaceFolder(project.id, 'src/components');
    assert.deepEqual(created, { path: 'src/components', created: true });
    assert.equal((await fs.stat(path.join(workspace, 'src', 'components'))).isDirectory(), true);
    const listing = await listWorkspaceFiles(project.id);
    assert.deepEqual(listing.folders.sort(), ['src', 'src/components']);
    await fs.mkdir(path.join(workspace, 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'), { recursive: true });
    const depthLimited = await listWorkspaceFiles(project.id);
    assert.ok(depthLimited.folders.includes('d1/d2/d3/d4/d5'));
    assert.equal(depthLimited.folders.includes('d1/d2/d3/d4/d5/d6'), false);
    await assert.rejects(createWorkspaceFolder(project.id, 'src/components'), /EEXIST|already exists/i);
    await assert.rejects(createWorkspaceFolder(project.id, 'missing/child'), /ENOENT|no such file/i);
    for (const unsafe of ['../outside', '.hidden', 'node_modules', 'src/.git', 'src/credentials.json', 'CON', 'aux.txt', 'folder.', 'folder ']) {
      await assert.rejects(createWorkspaceFolder(project.id, unsafe));
    }
    assert.equal(await fs.readdir(path.join(workspace, 'src', 'components')).then(entries => entries.length), 0);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

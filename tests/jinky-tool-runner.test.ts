import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createJinkyProjectRecord, getJinkyProjectDirectory, getJinkyProjectWorkspaceRoot } from '../server/services/jinky-project-services.ts';
import { isRetryableProjectToolError, runProjectTool, shouldRetryProjectTool } from '../server/services/jinky-tool-runner.ts';

test('rejects unknown tools and invalid inputs before workspace access', async () => {
  await assert.rejects(runProjectTool('invalid', 'unknown', {}), /Unknown project tool/);
  await assert.rejects(runProjectTool('invalid', 'workspace.list', { extra: true }), /no arguments/);
  await assert.rejects(runProjectTool('invalid', 'workspace.read', {}), /relative path/);
  await assert.rejects(runProjectTool('invalid', 'workspace.create', { path: 'x.txt' }), /exactly one relative path and text content/);
  await assert.rejects(runProjectTool('invalid', 'workspace.create', { path: 'x.txt', content: 'ok', extra: true }), /exactly one relative path and text content/);
  await assert.rejects(runProjectTool('invalid', 'workspace.read', null), /input object/);
  await assert.rejects(runProjectTool('invalid', 'workspace.update', { path: 'x.txt', content: 'new' }), /SHA-256/);
  await assert.rejects(runProjectTool('invalid', 'workspace.move', { sourcePath: 'x.txt', destinationPath: 'y.txt' }), /source SHA-256/);
  await assert.rejects(runProjectTool('invalid', 'workspace.quarantine', { path: 'x.txt' }), /SHA-256/);
  await assert.rejects(runProjectTool('invalid', 'workspace.restore', { id: '../bad' }), /identifier/);
  await assert.rejects(runProjectTool('invalid', 'workspace.quarantine.list', { extra: true }), /no arguments/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.copy', { sourcePath: 'x.txt', destinationPath: 'y.txt' }), /SHA-256/);
  await assert.rejects(runProjectTool('invalid', 'workspace.mkdir', {}), /exactly one relative folder path/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.mkdir', { path: '../outside' }), /parent segments|relative workspace path/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.mkdir', { path: 'CON' }), /reserved|invalid on Windows/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.import', { path: 'bad.bin', content: 'x' }), /Unsupported text file type/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.import', { path: 'a.txt', content: 'x'.repeat(128 * 1024 + 1) }), /128 KB/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.import', { path: 'a.txt', content: '\uD800' }), /valid UTF-8/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.import', { path: 'CON.txt', content: 'x' }), /portable to Windows/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.export', {}), /relative workspace file path and the SHA-256/i);
});
test('creates, lists and reads project text files without overwriting', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-tools-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Tool runner test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    const created = await runProjectTool(project.id, 'workspace.create', { path: 'index.html', content: '<main>safe</main>' });
    assert.deepEqual(created.result, { path: 'index.html', size: 17 });
    const listed = await runProjectTool(project.id, 'workspace.list', {});
    assert.ok((listed.result as { files: Array<{ path: string }> }).files.some(file => file.path === 'index.html'));
    const read = await runProjectTool(project.id, 'workspace.read', { path: 'index.html' });
    assert.equal((read.result as { content: string }).content, '<main>safe</main>');
    const readPayload = read.result as { content: string; sha256: string };
    const updated = await runProjectTool(project.id, 'workspace.update', {
      path: 'index.html', content: '<main>reviewed</main>', expectedSha256: readPayload.sha256,
    });
    const updatePayload = updated.result as unknown as { previousSha256: string; sha256: string; backupPath: string };
    assert.equal(updatePayload.previousSha256, readPayload.sha256);
    assert.match(updatePayload.sha256, /^[a-f0-9]{64}$/);
    assert.equal(await fs.readFile(path.join(workspace, 'index.html'), 'utf8'), '<main>reviewed</main>');
    const projectDirectory = await getJinkyProjectDirectory(project.id);
    const backup = JSON.parse(await fs.readFile(path.join(projectDirectory, updatePayload.backupPath), 'utf8'));
    assert.equal(backup.content, '<main>safe</main>');
    await fs.mkdir(path.join(workspace, 'copies'));
    const copied = await runProjectTool(project.id, 'workspace.copy', {
      sourcePath: 'index.html', destinationPath: 'copies/index.html', expectedSha256: updatePayload.sha256,
    });
    assert.equal((copied.result as unknown as { path: string }).path, 'copies/index.html');
    assert.equal(await fs.readFile(path.join(workspace, 'copies', 'index.html'), 'utf8'), '<main>reviewed</main>');
    await assert.rejects(runProjectTool(project.id, 'workspace.copy', {
      sourcePath: 'index.html', destinationPath: 'copies/index.html', expectedSha256: updatePayload.sha256,
    }));
    assert.equal(await fs.readFile(path.join(workspace, 'copies', 'index.html'), 'utf8'), '<main>reviewed</main>');
    await fs.writeFile(path.join(workspace, 'credentials.json'), '{"token":"secret"}', 'utf8');
    const afterSensitive = await runProjectTool(project.id, 'workspace.list', {});
    assert.ok(!(afterSensitive.result as { files: Array<{ path: string }> }).files.some(file => file.path === 'credentials.json'));
    await assert.rejects(runProjectTool(project.id, 'workspace.read', { path: 'credentials.json' }), /Sensitive credential/);
    await assert.rejects(runProjectTool(project.id, 'workspace.create', { path: 'index.html', content: 'replacement' }));
    await assert.rejects(runProjectTool(project.id, 'workspace.create', { path: '../outside.txt', content: 'nope' }), /relative workspace path/);
    const sourcePreview = await runProjectTool(project.id, 'workspace.read', { path: 'index.html' });
    const sourceHash = (sourcePreview.result as { sha256: string }).sha256;
    const moved = await runProjectTool(project.id, 'workspace.move', { sourcePath: 'index.html', destinationPath: 'moved.html', expectedSha256: sourceHash });
    assert.equal('operation' in moved.result ? moved.result.operation : undefined, 'move');
    await assert.rejects(fs.access(path.join(workspace, 'index.html')));
    const movedPreview = await runProjectTool(project.id, 'workspace.read', { path: 'moved.html' });
    const renamed = await runProjectTool(project.id, 'workspace.rename', { sourcePath: 'moved.html', destinationPath: 'renamed.html', expectedSha256: (movedPreview.result as { sha256: string }).sha256 });
    assert.equal((renamed.result as { path: string }).path, 'renamed.html');
    assert.equal(await fs.readFile(path.join(workspace, 'renamed.html'), 'utf8'), '<main>reviewed</main>');
    const beforeQuarantine = await runProjectTool(project.id, 'workspace.read', { path: 'renamed.html' });
    const quarantineHash = 'sha256' in beforeQuarantine.result ? beforeQuarantine.result.sha256 : '';
    const quarantined = await runProjectTool(project.id, 'workspace.quarantine', { path: 'renamed.html', expectedSha256: quarantineHash });
    const quarantineId = 'id' in quarantined.result ? quarantined.result.id : '';
    assert.ok(quarantineId);
    const quarantineList = await runProjectTool(project.id, 'workspace.quarantine.list', {});
    assert.equal('records' in quarantineList.result ? quarantineList.result.records.length : -1, 1);
    const restored = await runProjectTool(project.id, 'workspace.restore', { id: quarantineId });
    assert.equal('restored' in restored.result ? restored.result.restored : false, true);
    assert.equal(await fs.readFile(path.join(workspace, 'renamed.html'), 'utf8'), '<main>reviewed</main>');
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('reads the latest bounded tail of large Markdown guidance files', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-large-read-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Large guidance read test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    const source = '# Earlier\n' + 'x'.repeat(180 * 1024) + '\n## Latest rule\nFollow the current project rules.';
    await fs.writeFile(path.join(workspace, 'PROJECT_CHANGELOG.md'), source, 'utf8');
    const result = await runProjectTool(project.id, 'workspace.read', { path: 'PROJECT_CHANGELOG.md' });
    const payload = result.result as { content: string; truncated?: boolean; sourceBytes?: number };
    assert.equal(payload.truncated, true);
    assert.equal(payload.sourceBytes, Buffer.byteLength(source, 'utf8'));
    assert.ok(payload.content.length <= 128 * 1024);
    assert.match(payload.content, /Latest rule/);
    assert.match(payload.content, /Follow the current project rules/);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('cancels project reads and retries only one transient read failure', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(runProjectTool('invalid', 'workspace.list', {}, { signal: controller.signal }), (error: unknown) =>
    error instanceof Error && error.name === 'AbortError' && /cancelled/i.test(error.message));
  const busy = Object.assign(new Error('busy'), { code: 'EBUSY' });
  const missing = Object.assign(new Error('missing'), { code: 'ENOENT' });
  assert.equal(isRetryableProjectToolError(busy), true);
  assert.equal(isRetryableProjectToolError(missing), false);
  assert.equal(shouldRetryProjectTool('workspace.list', busy, 0), true);
  assert.equal(shouldRetryProjectTool('workspace.read', busy, 1), false);
  assert.equal(shouldRetryProjectTool('workspace.export', busy, 0), true);
  assert.equal(shouldRetryProjectTool('workspace.create', busy, 0), false);
});


test('creates managed workspace folders through the project tool runner', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-folder-tool-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Folder tool runner test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'src'));
    const result = await runProjectTool(project.id, 'workspace.mkdir', { path: 'src/components' });
    assert.deepEqual(result.result, { path: 'src/components', created: true });
    assert.equal((await fs.stat(path.join(workspace, 'src', 'components'))).isDirectory(), true);
    const listing = await runProjectTool(project.id, 'workspace.list', {});
    assert.deepEqual((listing.result as { folders: string[] }).folders, ['src', 'src/components']);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('imports only new bounded UTF-8 text files and exports exact bytes with SHA-256', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-import-export-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  try {
    const project = await createJinkyProjectRecord({ name: 'Workspace import export test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'incoming'));
    const content = '# Imported brief\nUTF-8: café.';
    const imported = await runProjectTool(project.id, 'workspace.import', { path: 'incoming/brief.md', content });
    assert.deepEqual(imported.result, { path: 'incoming/brief.md', size: Buffer.byteLength(content, 'utf8') });
    await assert.rejects(runProjectTool(project.id, 'workspace.import', { path: 'incoming/brief.md', content }), /EEXIST|already exists/i);
    const exported = await runProjectTool(project.id, 'workspace.export', { path: 'incoming/brief.md', expectedSha256: crypto.createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex') });
    const exportResult = exported.result as { content: string; sourceBytes: number; sha256: string };
    assert.equal(exportResult.content, content);
    assert.equal(exportResult.sourceBytes, Buffer.byteLength(content, 'utf8'));
    assert.equal(exportResult.sha256, crypto.createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex'));
    await fs.writeFile(path.join(workspace, 'incoming', 'brief.md'), '# changed after preview');
    await assert.rejects(runProjectTool(project.id, 'workspace.export', { path: 'incoming/brief.md', expectedSha256: crypto.createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex') }), /changed after preview/i);

    await fs.writeFile(path.join(workspace, 'large.md'), 'x'.repeat(128 * 1024 + 1));
    await assert.rejects(runProjectTool(project.id, 'workspace.export', { path: 'large.md', expectedSha256: crypto.createHash('sha256').update('x'.repeat(128 * 1024 + 1)).digest('hex') }), /128 KB/i);
    await fs.writeFile(path.join(workspace, 'invalid-utf8.txt'), Buffer.from([0xff, 0xfe]));
    await assert.rejects(runProjectTool(project.id, 'workspace.export', { path: 'invalid-utf8.txt', expectedSha256: crypto.createHash('sha256').update(Buffer.from([0xff, 0xfe])).digest('hex') }), /valid UTF-8/i);
  } finally {
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

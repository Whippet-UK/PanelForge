import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createJinkyProjectRecord, getJinkyProjectWorkspaceRoot } from '../server/services/jinky-project-services.ts';
import { registerJinkyProjectToolServices } from '../server/services/jinky-project-tool-services.ts';

test('requires a one-use, project-bound user approval ticket for project writes', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-tool-api-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  registerJinkyProjectToolServices(app, { isLocalRequest: () => true });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
    const project = await createJinkyProjectRecord({ name: 'Tool API test' });
    const base = `http://127.0.0.1:${address.port}/api/jinky/projects/${project.id}/tools/`;
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);

    const directWrite = await fetch(base + 'run', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: 'note.md', content: 'hello' } }) });
    assert.equal(directWrite.status, 403);
    await assert.rejects(fs.access(path.join(workspace, 'note.md')));

    const preparedResponse = await fetch(base + 'prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: 'note.md', content: 'hello' } }) });
    assert.equal(preparedResponse.status, 201);
    const prepared = await preparedResponse.json() as { approvalId: string; summary: { path: string; bytes: number } };
    assert.equal(prepared.summary.path, 'note.md');
    assert.equal(prepared.summary.bytes, 5);
    await assert.rejects(fs.access(path.join(workspace, 'note.md')));

    const cancelled = await fetch(base + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: prepared.approvalId, approved: false }) });
    assert.equal(cancelled.status, 200);
    await assert.rejects(fs.access(path.join(workspace, 'note.md')));
    const replay = await fetch(base + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: prepared.approvalId, approved: true }) });
    assert.equal(replay.status, 404);

    const secondPreparedResponse = await fetch(base + 'prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: 'note.md', content: 'hello' } }) });
    const secondPrepared = await secondPreparedResponse.json() as { approvalId: string };
    const approved = await fetch(base + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: secondPrepared.approvalId, approved: true }) });
    assert.equal(approved.status, 200);
    const payload = await approved.json() as { tool: string; approved: boolean; result: { path: string }; elapsedMs: number };
    assert.equal(payload.approved, true);
    assert.equal(payload.tool, 'workspace.create');
    assert.equal(payload.result.path, 'note.md');
    assert.ok(Number.isFinite(payload.elapsedMs));
    assert.equal(await fs.readFile(path.join(workspace, 'note.md'), 'utf8'), 'hello');

    const directUpdate = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.update', input: { path: 'note.md', content: 'direct write', expectedSha256: 'a'.repeat(64) } }),
    });
    assert.equal(directUpdate.status, 403);
    const readResponse = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.read', input: { path: 'note.md' } }),
    });
    const readPayload = await readResponse.json() as { result: { sha256: string } };
    const stalePreparedResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.update', input: { path: 'note.md', content: 'stale update', expectedSha256: readPayload.result.sha256 } }),
    });
    assert.equal(stalePreparedResponse.status, 201);
    const stalePrepared = await stalePreparedResponse.json() as { approvalId: string; summary: { expectedSha256: string } };
    assert.equal(stalePrepared.summary.expectedSha256, readPayload.result.sha256);
    await fs.writeFile(path.join(workspace, 'note.md'), 'external change', 'utf8');
    const staleApproval = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: stalePrepared.approvalId, approved: true }),
    });
    assert.equal(staleApproval.status, 400);
    assert.equal(await fs.readFile(path.join(workspace, 'note.md'), 'utf8'), 'external change');

    const currentReadResponse = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.read', input: { path: 'note.md' } }),
    });
    const currentRead = await currentReadResponse.json() as { result: { sha256: string } };
    const updatePreparedResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.update', input: { path: 'note.md', content: 'approved update', expectedSha256: currentRead.result.sha256 } }),
    });
    assert.equal(updatePreparedResponse.status, 201);
    const updatePrepared = await updatePreparedResponse.json() as { approvalId: string };
    const updateApproval = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: updatePrepared.approvalId, approved: true }),
    });
    assert.equal(updateApproval.status, 200);
    const updatePayload = await updateApproval.json() as { tool: string; result: { backupPath: string; previousSha256: string } };
    assert.equal(updatePayload.tool, 'workspace.update');
    assert.equal(updatePayload.result.previousSha256, currentRead.result.sha256);
    assert.equal(await fs.readFile(path.join(workspace, 'note.md'), 'utf8'), 'approved update');

    const directCopy = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.copy', input: { sourcePath: 'note.md', destinationPath: 'copy.md', expectedSha256: currentRead.result.sha256 } }),
    });
    assert.equal(directCopy.status, 403);
    const copySourceResponse = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.read', input: { path: 'note.md' } }),
    });
    const copySource = await copySourceResponse.json() as { result: { sha256: string } };
    const copyPreparedResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.copy', input: { sourcePath: 'note.md', destinationPath: 'copy.md', expectedSha256: copySource.result.sha256 } }),
    });
    assert.equal(copyPreparedResponse.status, 201);
    const copyPrepared = await copyPreparedResponse.json() as { approvalId: string; summary: { bytes: number; sourcePath: string; destinationPath: string } };
    assert.equal(copyPrepared.summary.sourcePath, 'note.md');
    assert.equal(copyPrepared.summary.destinationPath, 'copy.md');
    assert.equal(copyPrepared.summary.bytes, Buffer.byteLength('approved update'));
    const copyApproved = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: copyPrepared.approvalId, approved: true }),
    });
    assert.equal(copyApproved.status, 200);
    assert.equal(await fs.readFile(path.join(workspace, 'note.md'), 'utf8'), 'approved update');
    assert.equal(await fs.readFile(path.join(workspace, 'copy.md'), 'utf8'), 'approved update');

    const moveReadResponse = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.read', input: { path: 'note.md' } }),
    });
    const moveRead = await moveReadResponse.json() as { result: { sha256: string } };
    const directMove = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.move', input: { sourcePath: 'note.md', destinationPath: 'moved.md', expectedSha256: moveRead.result.sha256 } }),
    });
    assert.equal(directMove.status, 403);
    const movePrepareResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.move', input: { sourcePath: 'note.md', destinationPath: 'moved.md', expectedSha256: moveRead.result.sha256 } }),
    });
    assert.equal(movePrepareResponse.status, 201);
    const movePrepared = await movePrepareResponse.json() as { approvalId: string; summary: { operation: string; sourcePath: string; destinationPath: string } };
    assert.equal(movePrepared.summary.operation, 'move');
    assert.equal(movePrepared.summary.sourcePath, 'note.md');
    const moveApproved = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: movePrepared.approvalId, approved: true }),
    });
    assert.equal(moveApproved.status, 200);
    assert.equal(await fs.readFile(path.join(workspace, 'moved.md'), 'utf8'), 'approved update');
    await assert.rejects(fs.access(path.join(workspace, 'note.md')));

    const renameReadResponse = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.read', input: { path: 'moved.md' } }),
    });
    const renameRead = await renameReadResponse.json() as { result: { sha256: string } };
    const renamePrepareResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.rename', input: { sourcePath: 'moved.md', destinationPath: 'renamed.md', expectedSha256: renameRead.result.sha256 } }),
    });
    assert.equal(renamePrepareResponse.status, 201);
    const renamePrepared = await renamePrepareResponse.json() as { approvalId: string; summary: { operation: string } };
    assert.equal(renamePrepared.summary.operation, 'rename');
    const renameApproved = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: renamePrepared.approvalId, approved: true }),
    });
    assert.equal(renameApproved.status, 200);
    assert.equal(await fs.readFile(path.join(workspace, 'renamed.md'), 'utf8'), 'approved update');
    await assert.rejects(fs.access(path.join(workspace, 'moved.md')));



    await fs.writeFile(path.join(workspace, 'delete-me.md'), 'recoverable content');
    const quarantineReadResponse = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.read', input: { path: 'delete-me.md' } }),
    });
    const quarantineRead = await quarantineReadResponse.json() as { result: { sha256: string } };
    const directQuarantine = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.quarantine', input: { path: 'delete-me.md', expectedSha256: quarantineRead.result.sha256 } }),
    });
    assert.equal(directQuarantine.status, 403);
    const quarantinePrepareResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.quarantine', input: { path: 'delete-me.md', expectedSha256: quarantineRead.result.sha256 } }),
    });
    assert.equal(quarantinePrepareResponse.status, 201);
    const quarantinePrepared = await quarantinePrepareResponse.json() as { approvalId: string; summary: { operation: string; path: string } };
    assert.equal(quarantinePrepared.summary.operation, 'quarantine');
    assert.equal(quarantinePrepared.summary.path, 'delete-me.md');
    const quarantineApproved = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: quarantinePrepared.approvalId, approved: true }),
    });
    assert.equal(quarantineApproved.status, 200);
    await assert.rejects(fs.access(path.join(workspace, 'delete-me.md')));

    const quarantineListResponse = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.quarantine.list', input: {} }),
    });
    assert.equal(quarantineListResponse.status, 200);
    const quarantineList = await quarantineListResponse.json() as { result: { records: Array<{ id: string; originalPath: string }> } };
    const deletedRecord = quarantineList.result.records.find(record => record.originalPath === 'delete-me.md');
    assert.ok(deletedRecord);
    const restorePrepareResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.restore', input: { id: deletedRecord.id } }),
    });
    assert.equal(restorePrepareResponse.status, 201);
    const restorePrepared = await restorePrepareResponse.json() as { approvalId: string; summary: { id: string; originalPath: string } };
    assert.equal(restorePrepared.summary.id, deletedRecord.id);
    const restoreApproved = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: restorePrepared.approvalId, approved: true }),
    });
    assert.equal(restoreApproved.status, 200);
    assert.equal(await fs.readFile(path.join(workspace, 'delete-me.md'), 'utf8'), 'recoverable content');

    const deniedApp = express();
    deniedApp.use(express.json());
    registerJinkyProjectToolServices(deniedApp, { isLocalRequest: () => false });
    const deniedServer = deniedApp.listen(0, '127.0.0.1');
    try {
      await new Promise<void>(resolve => deniedServer.once('listening', resolve));
      const deniedAddress = deniedServer.address();
      if (!deniedAddress || typeof deniedAddress === 'string') throw new Error('Denied test server did not bind.');
      const denied = await fetch(`http://127.0.0.1:${deniedAddress.port}/api/jinky/projects/${project.id}/tools/prepare`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: 'denied.md', content: 'no' } }) });
      assert.equal(denied.status, 403);
    } finally { await new Promise<void>((resolve, reject) => deniedServer.close(error => error ? reject(error) : resolve())); }
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('workspace folder creation requires local one-use approval and never runs directly', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-folder-api-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  registerJinkyProjectToolServices(app, { isLocalRequest: () => true });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
    const project = await createJinkyProjectRecord({ name: 'Folder approval API test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'src'));
    const base = `http://127.0.0.1:${address.port}/api/jinky/projects/${project.id}/tools/`;

    const direct = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.mkdir', input: { path: 'src/components' } }),
    });
    assert.equal(direct.status, 403);
    await assert.rejects(fs.access(path.join(workspace, 'src', 'components')));

    const preparedResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.mkdir', input: { path: 'src/components' } }),
    });
    assert.equal(preparedResponse.status, 201);
    const prepared = await preparedResponse.json() as { approvalId: string; summary: { operation: string; path: string; recursive: boolean; overwrite: boolean } };
    assert.equal(prepared.summary.operation, 'create-folder');
    assert.equal(prepared.summary.path, 'src/components');
    assert.equal(prepared.summary.recursive, false);
    assert.equal(prepared.summary.overwrite, false);
    await assert.rejects(fs.access(path.join(workspace, 'src', 'components')));

    const approved = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approvalId, approved: true }),
    });
    assert.equal(approved.status, 200);
    assert.equal((await approved.json() as { result: { created: boolean } }).result.created, true);
    assert.equal((await fs.stat(path.join(workspace, 'src', 'components'))).isDirectory(), true);

    const replay = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approvalId, approved: true }),
    });
    assert.equal(replay.status, 404);
  } finally {
    server.close();
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});


test('workspace text import is approval-gated and export is local, bounded and checksum-verified', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-import-export-api-'));
  const previousRoot = process.env.JINKY_PROJECTS_DIR;
  process.env.JINKY_PROJECTS_DIR = root;
  const app = express();
  app.use(express.json({ limit: '256kb' }));
  registerJinkyProjectToolServices(app, { isLocalRequest: () => true });
  const server = app.listen(0, '127.0.0.1');
  try {
    await new Promise<void>(resolve => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
    const project = await createJinkyProjectRecord({ name: 'Import export API test' });
    const workspace = await getJinkyProjectWorkspaceRoot(project.id);
    await fs.mkdir(path.join(workspace, 'incoming'));
    const base = `http://127.0.0.1:${address.port}/api/jinky/projects/${project.id}/tools/`;
    const content = 'approved import payload';

    const directImport = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.import', input: { path: 'incoming/note.txt', content } }),
    });
    assert.equal(directImport.status, 403);
    await assert.rejects(fs.access(path.join(workspace, 'incoming', 'note.txt')));

    const preparedResponse = await fetch(base + 'prepare', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.import', input: { path: 'incoming/note.txt', content } }),
    });
    assert.equal(preparedResponse.status, 201);
    const prepared = await preparedResponse.json() as { approvalId: string; summary: { operation: string; path: string; bytes: number; sha256: string; overwrite: boolean } };
    assert.equal(prepared.summary.operation, 'import');
    assert.equal(prepared.summary.path, 'incoming/note.txt');
    assert.equal(prepared.summary.bytes, Buffer.byteLength(content, 'utf8'));
    assert.equal(prepared.summary.sha256, crypto.createHash('sha256').update(content).digest('hex'));
    assert.equal(prepared.summary.overwrite, false);

    const approved = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approvalId, approved: true }),
    });
    assert.equal(approved.status, 200);
    assert.equal(await fs.readFile(path.join(workspace, 'incoming', 'note.txt'), 'utf8'), content);

    const replay = await fetch(base + 'approve', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approvalId: prepared.approvalId, approved: true }),
    });
    assert.equal(replay.status, 404);

    const exported = await fetch(base + 'run', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool: 'workspace.export', input: { path: 'incoming/note.txt', expectedSha256: crypto.createHash('sha256').update(content).digest('hex') } }),
    });
    assert.equal(exported.status, 200);
    const payload = await exported.json() as { result: { path: string; content: string; sourceBytes: number; sha256: string } };
    assert.equal(payload.result.path, 'incoming/note.txt');
    assert.equal(payload.result.content, content);
    assert.equal(payload.result.sha256, crypto.createHash('sha256').update(content).digest('hex'));
  } finally {
    server.close();
    if (previousRoot === undefined) delete process.env.JINKY_PROJECTS_DIR; else process.env.JINKY_PROJECTS_DIR = previousRoot;
    await fs.rm(root, { recursive: true, force: true });
  }
});

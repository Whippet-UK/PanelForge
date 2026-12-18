# v1.6.188 — Code and configuration archive

Exact source and regression-test snapshots for approved managed workspace move and rename. This archive does not embed itself.


## `server/services/jinky-workspace-tools.ts`

`````text
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { getJinkyProjectDirectory, getJinkyProjectWorkspaceRoot } from './jinky-project-services.ts';

export function throwIfWorkspaceOperationAborted(signal?: AbortSignal): void {
  if (signal?.aborted) { const error = new Error('Project tool operation was cancelled.'); error.name = 'AbortError'; throw error; }
}

export function workspaceRelativePath(value: unknown): string {
  if (typeof value !== 'string' || !value || value.length > 240 || Array.from(value).some(c => c === String.fromCharCode(92) || c === ':' || c.charCodeAt(0) === 0) ||
      value.startsWith('/') || value.split('/').some(part => !part || part === '.' || part === '..' || part.startsWith('.'))) {
    throw new Error('Use a relative workspace path without hidden or parent segments.');
  }
  return value;
}

function isSensitiveWorkspaceName(value: string): boolean {
  const basename = path.posix.basename(value).toLowerCase();
  return ['credentials.json', 'secrets.json', 'service-account.json', 'id_rsa', 'id_ed25519'].includes(basename) ||
    /\.(pem|key|p12|pfx|kdbx)$/i.test(basename);
}

async function contained(root: string, relative: string, signal?: AbortSignal): Promise<string> {
  throwIfWorkspaceOperationAborted(signal);
  const base = await fs.realpath(root);
  let current = base;
  for (const part of workspaceRelativePath(relative).split('/')) {
    throwIfWorkspaceOperationAborted(signal);
    current = path.join(current, part);
    const stat = await fs.lstat(current);
    if (stat.isSymbolicLink()) throw new Error('Workspace links are not followed.');
  }
  const resolved = await fs.realpath(current);
  const rel = path.relative(base, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Outside workspace.');
  return resolved;
}

export async function listWorkspaceFiles(projectId: string, signal?: AbortSignal) {
  throwIfWorkspaceOperationAborted(signal);
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const files: Array<{ path: string; size: number }> = [];
  async function walk(dir: string, prefix: string, depth: number): Promise<void> {
    throwIfWorkspaceOperationAborted(signal);
    if (depth > 5 || files.length >= 500) return;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      throwIfWorkspaceOperationAborted(signal);
      if (files.length >= 500) break;
      if (entry.name.startsWith('.') || isSensitiveWorkspaceName(entry.name) || ['node_modules', 'dist', 'build'].includes(entry.name) || entry.isSymbolicLink()) continue;
      const relative = prefix + entry.name;
      const full = await contained(root, relative, signal);
      if (entry.isDirectory()) await walk(full, relative + '/', depth + 1);
      else if (entry.isFile()) files.push({ path: relative, size: (await fs.stat(full)).size });
    }
  }
  await walk(root, '', 0);
  return { files, limit: 500, maxDepth: 5 };
}

export async function readWorkspaceText(projectId: string, relative: unknown, signal?: AbortSignal) {
  throwIfWorkspaceOperationAborted(signal);
  const name = workspaceRelativePath(relative);
  if (isSensitiveWorkspaceName(name)) throw new Error('Sensitive credential/key files cannot be read through this tool.');
  if (!['txt','md','json','html','css','js','jsx','ts','tsx','svg','yaml','yml'].includes(path.extname(name).slice(1).toLowerCase())) throw new Error('Unsupported text file type.');
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const file = await contained(root, name, signal);
  throwIfWorkspaceOperationAborted(signal);
  const stat = await fs.stat(file);
  if (!stat.isFile()) throw new Error('File must be a regular text file.');
  const maxBytes = 128 * 1024;
  if (stat.size > maxBytes) {
    if (!['md', 'txt'].includes(path.extname(name).slice(1).toLowerCase()) || stat.size > 2 * 1024 * 1024) {
      throw new Error('Large workspace reads are limited to Markdown/text files under 2 MB.');
    }
    const start = Math.max(0, stat.size - maxBytes - 4);
    const handle = await fs.open(file, 'r');
    try {
      const buffer = Buffer.alloc(stat.size - start);
      await handle.read(buffer, 0, buffer.length, start);
      throwIfWorkspaceOperationAborted(signal);
      const full = await fs.readFile(file);
      return { path: name, content: buffer.subarray(start > 0 ? 4 : 0).toString('utf8'), truncated: true, sourceBytes: stat.size, sha256: crypto.createHash('sha256').update(full).digest('hex') };
    } finally { await handle.close(); }
  }
  const content = await fs.readFile(file, 'utf8');
  throwIfWorkspaceOperationAborted(signal);
  return { path: name, content, truncated: false, sourceBytes: stat.size, sha256: crypto.createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex') };
}

/** Create a new text file only. Existing files are never overwritten. Parent must exist. */
export async function createWorkspaceText(projectId: string, relative: unknown, content: unknown) {
  const name = validateWorkspaceTextPath(relative);
  if (typeof content !== 'string' || Buffer.byteLength(content, 'utf8') > 128 * 1024) throw new Error('Text must be under 128 KB.');
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const parentName = name.split('/').slice(0, -1).join('/');
  const parent = parentName ? await contained(root, parentName) : await fs.realpath(root);
  if (!(await fs.stat(parent)).isDirectory()) throw new Error('Parent is not a directory.');
  const destination = path.join(parent, name.split('/').at(-1)!);
  const handle = await fs.open(destination, 'wx');
  try { await handle.writeFile(content, 'utf8'); } finally { await handle.close(); }
  return { path: name, size: Buffer.byteLength(content, 'utf8') };
}


const WORKSPACE_TEXT_EXTENSIONS = new Set(['txt','md','json','html','css','js','jsx','ts','tsx','svg','yaml','yml']);
const SENSITIVE_WORKSPACE_NAMES = new Set(['credentials.json', 'secrets.json', 'service-account.json', 'id_rsa', 'id_ed25519']);
const workspaceWriteLocks = new Map<string, Promise<void>>();

export function validateWorkspaceTextPath(value: unknown): string {
  const name = workspaceRelativePath(value);
  const extension = path.extname(name).slice(1).toLowerCase();
  const basename = path.posix.basename(name).toLowerCase();
  if (!WORKSPACE_TEXT_EXTENSIONS.has(extension)) throw new Error('Unsupported text file type.');
  if (SENSITIVE_WORKSPACE_NAMES.has(basename) || /\.(pem|key|p12|pfx|kdbx)$/i.test(basename)) {
    throw new Error('Sensitive credential/key files cannot be edited through this tool.');
  }
  return name;
}

async function ensureManagedHistoryDirectory(projectDirectory: string): Promise<string> {
  const root = await fs.realpath(projectDirectory);
  let current = root;
  for (const part of ['history', 'workspace-versions']) {
    current = path.join(current, part);
    try {
      const stat = await fs.lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Workspace version history must use real managed directories.');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      try { await fs.mkdir(current, { mode: 0o700 }); }
      catch (mkdirError) {
        if ((mkdirError as NodeJS.ErrnoException).code !== 'EEXIST') throw mkdirError;
        const raced = await fs.lstat(current);
        if (raced.isSymbolicLink() || !raced.isDirectory()) throw new Error('Workspace version history must use real managed directories.');
      }
    }
    const resolved = await fs.realpath(current);
    const relative = path.relative(root, resolved);
    if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Workspace version history escaped the managed project root.');
    current = resolved;
  }
  return current;
}

async function withWorkspaceWriteLock<T>(key: string, operation: () => Promise<T>): Promise<T> {
  const previous = workspaceWriteLocks.get(key) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>(resolve => { release = resolve; });
  workspaceWriteLocks.set(key, current);
  await previous;
  try { return await operation(); }
  finally {
    release();
    if (workspaceWriteLocks.get(key) === current) workspaceWriteLocks.delete(key);
  }
}

/**
 * Replace an existing bounded text file only when its current SHA-256 matches
 * the previewed version. A durable prior-content record is written first and
 * the replacement is staged beside the target before atomic rename.
 */
export async function replaceWorkspaceText(
  projectId: string,
  relative: unknown,
  content: unknown,
  expectedSha256: unknown,
  signal?: AbortSignal,
) {
  const name = validateWorkspaceTextPath(relative);
  if (typeof content !== 'string' || Buffer.byteLength(content, 'utf8') > 128 * 1024) {
    throw new Error('Replacement text must be under 128 KB.');
  }
  if (typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new Error('A valid SHA-256 from the current file preview is required.');
  }
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const projectDirectory = await getJinkyProjectDirectory(projectId);
  const target = await contained(root, name, signal);
  const lockKey = target.toLowerCase();
  return withWorkspaceWriteLock(lockKey, async () => {
    throwIfWorkspaceOperationAborted(signal);
    const currentStat = await fs.lstat(target);
    if (currentStat.isSymbolicLink() || !currentStat.isFile()) throw new Error('Only an existing regular workspace file can be replaced.');
    if (currentStat.size > 128 * 1024) throw new Error('Only existing text files under 128 KB can be edited through this tool.');
    const currentBytes = await fs.readFile(target);
    const currentSha256 = crypto.createHash('sha256').update(currentBytes).digest('hex');
    if (currentSha256.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error('The file changed after preview. Reload it and review the latest contents before preparing another update.');
    }
    throwIfWorkspaceOperationAborted(signal);
    const backupDirectory = await ensureManagedHistoryDirectory(projectDirectory);
    const backupId = crypto.randomUUID();
    const backupPath = path.join(backupDirectory, backupId + '.json');
    const backupRecord = {
      schemaVersion: 1,
      backupId,
      projectId,
      originalPath: name,
      createdAt: new Date().toISOString(),
      sha256: currentSha256,
      content: currentBytes.toString('utf8'),
    };
    const backupHandle = await fs.open(backupPath, 'wx', 0o600);
    try {
      await backupHandle.writeFile(JSON.stringify(backupRecord) + '\n', 'utf8');
      await backupHandle.sync();
    } finally { await backupHandle.close(); }

    const temporaryPath = path.join(path.dirname(target), '.panelforge-' + crypto.randomUUID() + '.tmp');
    try {
      throwIfWorkspaceOperationAborted(signal);
      const tempHandle = await fs.open(temporaryPath, 'wx', 0o600);
      try {
        await tempHandle.writeFile(content, 'utf8');
        await tempHandle.sync();
      } finally { await tempHandle.close(); }
      throwIfWorkspaceOperationAborted(signal);
      const currentTarget = await contained(root, name, signal);
      if (currentTarget !== target) throw new Error('Workspace target changed during the update; no replacement was made.');
      const latestStat = await fs.lstat(target);
      if (latestStat.isSymbolicLink() || !latestStat.isFile()) throw new Error('Workspace target changed during the update; no replacement was made.');
      const latestBytes = await fs.readFile(target);
      const latestSha256 = crypto.createHash('sha256').update(latestBytes).digest('hex');
      if (latestSha256 !== currentSha256) throw new Error('The file changed during the update; no replacement was made.');
      await fs.rename(temporaryPath, target);
    } finally {
      await fs.rm(temporaryPath, { force: true }).catch(() => undefined);
    }
    const nextSha256 = crypto.createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex');
    return {
      path: name,
      size: Buffer.byteLength(content, 'utf8'),
      previousSha256: currentSha256,
      sha256: nextSha256,
      backupId,
      backupPath: 'history/workspace-versions/' + backupId + '.json',
    };
  });
}


/** Copy one bounded text file to a new managed path without overwriting either source or destination. */
export async function copyWorkspaceText(
  projectId: string,
  sourceRelative: unknown,
  destinationRelative: unknown,
  expectedSha256: unknown,
  signal?: AbortSignal,
) {
  const sourceName = validateWorkspaceTextPath(sourceRelative);
  const destinationName = validateWorkspaceTextPath(destinationRelative);
  if (sourceName.toLowerCase() === destinationName.toLowerCase()) throw new Error('Choose a different destination path.');
  if (typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new Error('A valid SHA-256 from the current source preview is required.');
  }
  throwIfWorkspaceOperationAborted(signal);
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const source = await contained(root, sourceName, signal);
  const sourceStat = await fs.lstat(source);
  if (sourceStat.isSymbolicLink() || !sourceStat.isFile()) throw new Error('Only an existing regular workspace text file can be copied.');
  if (sourceStat.size > 128 * 1024) throw new Error('Workspace copy is limited to text files under 128 KB.');
  const bytes = await fs.readFile(source);
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  if (sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
    throw new Error('The source file changed after preview. Reload it and review the latest contents before preparing another copy.');
  }
  throwIfWorkspaceOperationAborted(signal);
  const parentName = destinationName.split('/').slice(0, -1).join('/');
  const parent = parentName ? await contained(root, parentName, signal) : await fs.realpath(root);
  if (!(await fs.stat(parent)).isDirectory()) throw new Error('Destination parent is not a directory.');
  const destination = path.join(parent, destinationName.split('/').at(-1)!);
  let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
  let created = false;
  try {
    handle = await fs.open(destination, 'wx', sourceStat.mode & 0o777);
    created = true;
    await handle.writeFile(bytes);
    await handle.sync();
    throwIfWorkspaceOperationAborted(signal);
  } catch (error) {
    await handle?.close().catch(() => undefined);
    if (created) await fs.rm(destination, { force: true }).catch(() => undefined);
    throw error;
  } finally {
    await handle?.close().catch(() => undefined);
  }
  return { sourcePath: sourceName, path: destinationName, size: bytes.length, sha256 };
}


/** Move or rename one bounded text file after a source-preview hash check. */
export async function moveWorkspaceText(
  projectId: string,
  sourceRelative: unknown,
  destinationRelative: unknown,
  expectedSha256: unknown,
  operation: 'move' | 'rename',
  signal?: AbortSignal,
) {
  const sourceName = validateWorkspaceTextPath(sourceRelative);
  const destinationName = validateWorkspaceTextPath(destinationRelative);
  if (sourceName.toLowerCase() === destinationName.toLowerCase()) throw new Error('Choose a different destination path.');
  if (operation !== 'move' && operation !== 'rename') throw new Error('Unsupported workspace move operation.');
  if (operation === 'rename' && path.posix.dirname(sourceName) !== path.posix.dirname(destinationName)) {
    throw new Error('Rename must keep the file in its current folder; use move to change folders.');
  }
  if (typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedSha256)) {
    throw new Error('A valid SHA-256 from the current source preview is required.');
  }
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const source = await contained(root, sourceName, signal);
  return withWorkspaceWriteLock(source.toLowerCase(), async () => {
    throwIfWorkspaceOperationAborted(signal);
    const before = await fs.lstat(source);
    if (before.isSymbolicLink() || !before.isFile()) throw new Error('Only an existing regular workspace text file can be moved.');
    const currentBytes = await fs.readFile(source);
    const currentSha = crypto.createHash('sha256').update(currentBytes).digest('hex');
    if (currentSha.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error('The source file changed after preview. Reload it and review the latest contents before preparing another move.');
    }
    // Reuse the exclusive create-only copy primitive so a destination can never be overwritten.
    const copied = await copyWorkspaceText(projectId, sourceName, destinationName, expectedSha256, signal);
    try {
      throwIfWorkspaceOperationAborted(signal);
      const latest = await fs.lstat(source);
      const latestBytes = await fs.readFile(source);
      if (latest.isSymbolicLink() || !latest.isFile() || latest.dev !== before.dev || latest.ino !== before.ino ||
          crypto.createHash('sha256').update(latestBytes).digest('hex') !== currentSha) {
        throw new Error('The source changed during the move; the original was retained.');
      }
      await fs.unlink(source);
    } catch (error) {
      await fs.rm(path.join(root, ...destinationName.split('/')), { force: true }).catch(() => undefined);
      throw error;
    }
    return { operation, sourcePath: sourceName, path: destinationName, size: copied.size, sha256: copied.sha256 };
  });
}

`````


## `server/services/jinky-tool-runner.ts`

`````text
import { copyWorkspaceText, createWorkspaceText, listWorkspaceFiles, readWorkspaceText, replaceWorkspaceText, moveWorkspaceText, throwIfWorkspaceOperationAborted, validateWorkspaceTextPath } from './jinky-workspace-tools.ts';
import { setTimeout as delay } from 'node:timers/promises';

export const PROJECT_TOOLS = [
  { id: 'workspace.list', description: 'List managed workspace files', permission: 'read', input: 'none' },
  { id: 'workspace.read', description: 'Read one bounded workspace text file', permission: 'read', input: 'path' },
  { id: 'workspace.create', description: 'Create one new bounded text file; never overwrite', permission: 'project-write', input: 'path,content' },
  { id: 'workspace.update', description: 'Replace an existing bounded text file after SHA-256 compare and durable version backup', permission: 'project-write', input: 'path,content,expectedSha256' },
  { id: 'workspace.copy', description: 'Copy a bounded workspace text file to a new path without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
  { id: 'workspace.move', description: 'Move a bounded workspace text file to another existing folder without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
  { id: 'workspace.rename', description: 'Rename a bounded workspace text file within its current folder without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
] as const;

export type ProjectToolId = typeof PROJECT_TOOLS[number]['id'];

export function validateProjectToolInput(tool: unknown, input: unknown): Record<string, unknown> {
  if (tool !== 'workspace.list' && tool !== 'workspace.read' && tool !== 'workspace.create' && tool !== 'workspace.update' && tool !== 'workspace.copy' && tool !== 'workspace.move' && tool !== 'workspace.rename') throw new Error('Unknown project tool.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected tool input object.');
  const args = input as Record<string, unknown>;
  const keys = Object.keys(args);
  if (tool === 'workspace.list' && keys.length) throw new Error('List takes no arguments.');
  if (tool === 'workspace.read' && (keys.length !== 1 || keys[0] !== 'path' || typeof args.path !== 'string')) throw new Error('Read requires one relative path.');
  if (tool === 'workspace.create') {
    if (keys.length !== 2 || !keys.includes('path') || !keys.includes('content') || typeof args.path !== 'string' || typeof args.content !== 'string') throw new Error('Create requires exactly one relative path and text content.');
    const safePath = validateWorkspaceTextPath(args.path);
    if (!['txt','md','json','html','css','js','jsx','ts','tsx','svg','yaml','yml'].includes(safePath.split('.').at(-1)!.toLowerCase())) throw new Error('Unsupported text file type.');
    if (Buffer.byteLength(args.content, 'utf8') > 128 * 1024) throw new Error('Text must be under 128 KB.');
  }
  if (tool === 'workspace.update') {
    if (keys.length !== 3 || !keys.includes('path') || !keys.includes('content') || !keys.includes('expectedSha256') ||
        typeof args.path !== 'string' || typeof args.content !== 'string' ||
        typeof args.expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(args.expectedSha256)) {
      throw new Error('Update requires exactly a relative path, replacement text and the SHA-256 from the current preview.');
    }
    const safePath = validateWorkspaceTextPath(args.path);
    if (!['txt','md','json','html','css','js','jsx','ts','tsx','svg','yaml','yml'].includes(safePath.split('.').at(-1)!.toLowerCase())) throw new Error('Unsupported text file type.');
    if (Buffer.byteLength(args.content, 'utf8') > 128 * 1024) throw new Error('Replacement text must be under 128 KB.');
  }
  if (tool === 'workspace.copy' || tool === 'workspace.move' || tool === 'workspace.rename') {
    if (keys.length !== 3 || !keys.includes('sourcePath') || !keys.includes('destinationPath') || !keys.includes('expectedSha256') ||
        typeof args.sourcePath !== 'string' || typeof args.destinationPath !== 'string' ||
        typeof args.expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(args.expectedSha256)) {
      throw new Error('File operation requires source path, destination path and the source SHA-256 from the current preview.');
    }
    const source = validateWorkspaceTextPath(args.sourcePath);
    const destination = validateWorkspaceTextPath(args.destinationPath);
    if (source.toLowerCase() === destination.toLowerCase()) throw new Error('Choose a different destination path.');
    if (tool === 'workspace.rename' && source.split('/').slice(0, -1).join('/') !== destination.split('/').slice(0, -1).join('/')) {
      throw new Error('Rename must keep the file in its current folder; use move to change folders.');
    }
  }
  return args;
}

/** Explicit allowlist. No shell, network, or arbitrary model-supplied code. */
export function isRetryableProjectToolError(error: unknown): boolean {
  const code = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined;
  return code === 'EBUSY' || code === 'EAGAIN' || code === 'EMFILE' || code === 'ENFILE' || code === 'ETIMEDOUT';
}

/** Reads may retry once for transient local I/O contention; writes are never retried. */
export function shouldRetryProjectTool(tool: unknown, error: unknown, retries: number): boolean {
  return (tool === 'workspace.list' || tool === 'workspace.read') && retries < 1 && isRetryableProjectToolError(error);
}

/** Reads may retry once for transient local I/O contention; writes are never retried. */
export async function runProjectTool(projectId: string, tool: unknown, input: unknown, options: { signal?: AbortSignal } = {}) {
  const started = Date.now();
  const args = validateProjectToolInput(tool, input);
  let retries = 0;
  while (true) {
    throwIfWorkspaceOperationAborted(options.signal);
    try {
      const result = tool === 'workspace.list'
        ? await listWorkspaceFiles(projectId, options.signal)
        : tool === 'workspace.read'
          ? await readWorkspaceText(projectId, args.path, options.signal)
          : tool === 'workspace.create'
          ? await createWorkspaceText(projectId, args.path, args.content)
          : tool === 'workspace.update'
            ? await replaceWorkspaceText(projectId, args.path, args.content, args.expectedSha256, options.signal)
            : tool === 'workspace.copy'
            ? await copyWorkspaceText(projectId, args.sourcePath, args.destinationPath, args.expectedSha256, options.signal)
            : await moveWorkspaceText(projectId, args.sourcePath, args.destinationPath, args.expectedSha256, tool === 'workspace.move' ? 'move' : 'rename', options.signal);
      throwIfWorkspaceOperationAborted(options.signal);
      return { tool, result, elapsedMs: Date.now() - started, retries };
    } catch (error) {
      if (options.signal?.aborted) throwIfWorkspaceOperationAborted(options.signal);
      if (!shouldRetryProjectTool(tool, error, retries)) throw error;
      retries += 1;
      await delay(100, undefined, { signal: options.signal });
    }
  }
}

`````


## `server/services/jinky-project-tool-services.ts`

`````text
import { randomUUID } from 'node:crypto';
import type { Express, Request } from 'express';
import { runProjectTool, validateProjectToolInput } from './jinky-tool-runner.ts';
import { readWorkspaceText } from './jinky-workspace-tools.ts';

export interface JinkyProjectToolServicesDeps { isLocalRequest: (req: Request) => boolean; }
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_APPROVALS = 100;
type PendingApproval = { projectId: string; tool: 'workspace.create' | 'workspace.update' | 'workspace.copy' | 'workspace.move' | 'workspace.rename'; input: Record<string, unknown>; expiresAt: number };
const pendingApprovals = new Map<string, PendingApproval>();

function expirePendingApprovals(now = Date.now()): void {
  for (const [id, approval] of pendingApprovals) if (approval.expiresAt <= now) pendingApprovals.delete(id);
}

/** Local UI execution gateway. Reads are direct; all project writes require a one-use approval ticket. */
export function registerJinkyProjectToolServices(app: Express, deps: JinkyProjectToolServicesDeps): void {
  app.post('/api/jinky/projects/:projectId/tools/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.list' && req.body?.tool !== 'workspace.read') {
      return res.status(403).json({ error: 'Project writes require a separate user approval step.' });
    }
    const controller = new AbortController();
    const abortIfClosed = () => { if (!res.writableEnded) controller.abort(); };
    res.on('close', abortIfClosed);
    try { return res.json(await runProjectTool(req.params.projectId, req.body.tool, req.body?.input, { signal: controller.signal })); }
    catch (error) {
      if (controller.signal.aborted || (error instanceof Error && error.name === 'AbortError')) return;
      const message = error instanceof Error ? error.message : 'Project tool execution failed.';
      return res.status(/not found|invalid project/i.test(message) ? 404 : 400).json({ error: message });
    } finally { res.off('close', abortIfClosed); }
  });

  app.post('/api/jinky/projects/:projectId/tools/prepare', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.create' && req.body?.tool !== 'workspace.update' && req.body?.tool !== 'workspace.copy' && req.body?.tool !== 'workspace.move' && req.body?.tool !== 'workspace.rename') return res.status(400).json({ error: 'No approval-gated tool is available for this request.' });
    try {
      const input = validateProjectToolInput(req.body.tool, req.body.input);
      expirePendingApprovals();
      if (pendingApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending approvals. Try again shortly.' });
      const approvalId = randomUUID();
      const tool = req.body.tool as PendingApproval['tool'];
      const storedInput = tool === 'workspace.create'
        ? { path: input.path, content: input.content }
        : tool === 'workspace.update'
          ? { path: input.path, content: input.content, expectedSha256: input.expectedSha256 }
          : { sourcePath: input.sourcePath, destinationPath: input.destinationPath, expectedSha256: input.expectedSha256 };
      let summary: Record<string, unknown>;
      if (tool === 'workspace.copy' || tool === 'workspace.move' || tool === 'workspace.rename') {
        const source = await readWorkspaceText(req.params.projectId, input.sourcePath);
        if (source.truncated || source.sourceBytes > 128 * 1024) throw new Error('Workspace copy is limited to text files under 128 KB.');
        if (source.sha256.toLowerCase() !== String(input.expectedSha256).toLowerCase()) {
          throw new Error('The source file changed after preview. Reload it and review the latest contents before preparing another copy.');
        }
        summary = {
          operation: tool.slice('workspace.'.length),
          sourcePath: input.sourcePath, destinationPath: input.destinationPath,
          bytes: source.sourceBytes, expectedSha256: source.sha256,
        };
      } else {
        summary = {
          path: input.path,
          bytes: Buffer.byteLength(input.content as string, 'utf8'),
          ...(tool === 'workspace.update' ? { expectedSha256: input.expectedSha256 } : {}),
        };
      }
      expirePendingApprovals();
      if (pendingApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending approvals. Try again shortly.' });
      pendingApprovals.set(approvalId, { projectId: req.params.projectId, tool, input: storedInput, expiresAt: Date.now() + APPROVAL_TTL_MS });
      return res.status(201).json({ approvalId, tool, summary, expiresInMs: APPROVAL_TTL_MS });
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Unable to prepare project write.' });
    }
  });

  app.post('/api/jinky/projects/:projectId/tools/approve', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (typeof req.body?.approvalId !== 'string' || typeof req.body?.approved !== 'boolean') return res.status(400).json({ error: 'An approval identifier and explicit decision are required.' });
    expirePendingApprovals();
    const approval = pendingApprovals.get(req.body.approvalId);
    if (!approval || approval.projectId !== req.params.projectId) return res.status(404).json({ error: 'Approval is missing, expired, already used or belongs to another project.' });
    pendingApprovals.delete(req.body.approvalId);
    if (!req.body.approved) return res.json({ approved: false, message: 'The proposed project write was cancelled.' });
    try {
      const result = await runProjectTool(approval.projectId, approval.tool, approval.input);
      return res.json({ approved: true, ...result });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Approved project tool execution failed.';
      return res.status(/not found|invalid project/i.test(message) ? 404 : 400).json({ error: message });
    }
  });
}

`````


## `src/components/jinky/JinkyWorkspaceBrowser.tsx`

`````text
import React, { useState } from 'react';

export const JinkyWorkspaceBrowser: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record }) => {
  const [files, setFiles] = useState<Array<{ path: string; size: number }> | null>(null);
  const [selected, setSelected] = useState<{ path: string; content: string; sha256?: string; truncated?: boolean; sourceBytes?: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [copyDestination, setCopyDestination] = useState('');
  const [moveDestination, setMoveDestination] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const create = async () => {
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: 'workspace.create', input: { path: name, content } }) });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file creation request.');
      const approved = window.confirm('Approve this project write?\\n\\nCreate: ' + prepared.summary.path + '\\nSize: ' + prepared.summary.bytes.toLocaleString() + ' bytes\\n\\nThis creates a new file and will not overwrite an existing file.');
      const response = await fetch(baseUrl + 'approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approvalId: prepared.approvalId, approved }) });
      const result = await response.json();
      if (!approved) { if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.'); try { await record('tool.approval_rejected', { tool: 'workspace.create', input: { path: name }, reason: 'User declined the confirmation dialog.' }); } catch { setError('Creation was cancelled, but the rejection could not be recorded.'); return; } setError('File creation cancelled.'); return; }
      if (!response.ok) throw new Error(result.error || 'Creation failed.');
      setName(''); setContent('');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { path: name }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File created, but history recording failed.'); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Creation failed.'); }
    finally { setBusy(false); }
  };
  const update = async () => {
    if (!selected?.sha256 || !selected.path || !editing) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.update', input: {
          path: selected.path, content: editContent, expectedSha256: selected.sha256,
        } }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file update.');
      const approved = window.confirm(
        'Approve this versioned project edit?\\n\\nUpdate: ' + prepared.summary.path +
        '\\nReplacement size: ' + prepared.summary.bytes.toLocaleString() +
        ' bytes\\nCurrent SHA-256: ' + selected.sha256.slice(0, 16) +
        '…\\n\\nA verified copy of the previous contents will be saved before replacement. If the file changed since preview, the update will be rejected.',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.update', input: { path: selected.path }, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Update was cancelled, but the rejection could not be recorded.'); return; }
        setError('File update cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'File update failed.');
      setEditing(false);
      try {
        await record('tool.completed', {
          tool: result.tool, approved: true, input: { path: selected.path },
          result: result.result, elapsedMs: result.elapsedMs,
        });
      } catch { setError('File updated, but history recording failed.'); }
      await load(selected.path);
    } catch (e) { setError(e instanceof Error ? e.message : 'File update failed.'); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    if (!selected?.sha256 || !selected.path || !copyDestination.trim() || selected.truncated) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.copy', input: {
          sourcePath: selected.path, destinationPath: copyDestination, expectedSha256: selected.sha256,
        } }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file copy.');
      const approved = window.confirm(
        'Approve this project file copy?\\n\\nFrom: ' + prepared.summary.sourcePath +
        '\\nTo: ' + prepared.summary.destinationPath +
        '\\nSize: ' + prepared.summary.bytes.toLocaleString() +
        ' bytes\\nSHA-256: ' + selected.sha256.slice(0, 16) +
        '…\\n\\nThe source will remain unchanged. An existing destination will never be overwritten.',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.copy', input: { sourcePath: selected.path, destinationPath: copyDestination }, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Copy was cancelled, but the rejection could not be recorded.'); return; }
        setError('File copy cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'File copy failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { sourcePath: selected.path, destinationPath: copyDestination }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File copied, but history recording failed.'); }
      setCopyDestination('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'File copy failed.'); }
    finally { setBusy(false); }
  };

  const move = async (operation: 'workspace.move' | 'workspace.rename') => {
    if (!selected?.sha256 || !selected.path || !moveDestination.trim() || selected.truncated) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: operation, input: {
          sourcePath: selected.path, destinationPath: moveDestination, expectedSha256: selected.sha256,
        } }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare the file move.');
      const label = operation === 'workspace.rename' ? 'rename' : 'move';
      const approved = window.confirm(
        'Approve this project file ' + label + '?\\n\\nFrom: ' + prepared.summary.sourcePath +
        '\\nTo: ' + prepared.summary.destinationPath +
        '\\nSize: ' + prepared.summary.bytes.toLocaleString() +
        ' bytes\\nSHA-256: ' + selected.sha256.slice(0, 16) +
        '…\\n\\nThe destination must not exist. The source is removed only after the reviewed file version is verified.',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: operation, input: { sourcePath: selected.path, destinationPath: moveDestination }, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Operation was cancelled, but the rejection could not be recorded.'); return; }
        setError('File ' + label + ' cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'File ' + label + ' failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { sourcePath: selected.path, destinationPath: moveDestination }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File ' + label + ' completed, but history recording failed.'); }
      setMoveDestination('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'File operation failed.'); }
    finally { setBusy(false); }
  };
  const load = async (name?: string) => {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: name ? 'workspace.read' : 'workspace.list', input: name ? { path: name } : {} }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Workspace unavailable.');
      if (name) { setSelected(result.result); setEditContent(result.result.content); setEditing(false); setCopyDestination(''); setMoveDestination(''); } else { setFiles(result.result.files); setSelected(null); setEditing(false); setCopyDestination(''); setMoveDestination(''); }
      try { await record('tool.completed', { tool: result.tool, input: name ? { path: name } : {}, elapsedMs: result.elapsedMs }); }
      catch { setError('Tool completed, but history recording failed.'); }
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace unavailable.'); }
    finally { setBusy(false); }
  };
  return <details className="mt-3 rounded border border-slate-700 p-2">
    <summary className="cursor-pointer text-xs text-slate-200">Project workspace files</summary>
    <p className="mt-2 text-[10px] text-slate-400">Inspect the active project's managed workspace. Lists up to 500 files, five folders deep; text previews are limited to 128 KB.</p>
    <button type="button" disabled={busy} onClick={() => void load()} className="mt-2 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Refresh files</button>
    {error && <p role="status" className="text-xs text-amber-300">{error}</p>}
    {files && <div className="mt-2 max-h-48 overflow-auto">
      {files.length === 0 && <p className="text-xs text-slate-400">No workspace files found.</p>}
      {files.map(file => <button key={file.path} type="button" disabled={busy} onClick={() => void load(file.path)} className="block w-full text-left text-[10px] text-slate-300 hover:text-white">{file.path} · {file.size} B</button>)}
    </div>}
    <details className="mt-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Create a text file</summary>
      <p className="text-[10px] text-slate-400">Creates one new text file after a separate approval confirmation. Existing files are never overwritten; the parent folder must already exist. Shell commands and arbitrary code execution are not available.</p>
      <input aria-label="Relative file path" value={name} onChange={e => setName(e.target.value)} placeholder="index.html" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <textarea aria-label="File contents" value={content} onChange={e => setContent(e.target.value)} maxLength={131072} className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <button type="button" disabled={busy || !name.trim()} onClick={() => void create()} className="rounded border border-slate-600 px-2 py-1 text-xs">Create file</button>
    </details>
    {selected && <div className="mt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-300">{selected.path} · {selected.sourceBytes ?? new TextEncoder().encode(selected.content).length} B</p>
        {!selected.truncated && selected.sha256 && !editing && <button type="button" disabled={busy} onClick={() => { setEditContent(selected.content); setEditing(true); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Edit with backup</button>}
      </div>
      {selected.truncated && <p className="text-[10px] text-amber-300">Preview is truncated; editing is disabled until a smaller file is selected.</p>}
      {!selected.truncated && selected.sha256 && !editing && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] text-slate-400">Copy this text file to a new path inside the managed workspace. Parent folder must already exist; destination is create-only.</p>
        <input aria-label="Copy destination path" value={copyDestination} disabled={busy} onChange={e => setCopyDestination(e.target.value)} placeholder="copies/brief-copy.md" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
        <button type="button" disabled={busy || !copyDestination.trim()} onClick={() => void copy()} className="mt-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved copy</button>
      </div>}

      {!selected.truncated && selected.sha256 && !editing && <div className="mt-2 rounded border border-slate-700 p-2">
        <p className="text-[10px] text-slate-400">Move this file to another existing folder, or rename it in its current folder. The source hash is rechecked and the destination is never overwritten.</p>
        <input aria-label="Move or rename destination path" value={moveDestination} disabled={busy} onChange={e => setMoveDestination(e.target.value)} placeholder="archive/brief.md or renamed-brief.md" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
        <div className="mt-1 flex gap-2">
          <button type="button" disabled={busy || !moveDestination.trim()} onClick={() => void move('workspace.move')} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved move</button>
          <button type="button" disabled={busy || !moveDestination.trim()} onClick={() => void move('workspace.rename')} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved rename</button>
        </div>
      </div>}
      {editing
        ? <div>
            <p className="mt-1 text-[10px] text-slate-400">Replacement is limited to 128 KB. The current file's SHA-256 is checked again at execution, and its prior contents are backed up first.</p>
            <textarea aria-label="Replacement file contents" value={editContent} onChange={e => setEditContent(e.target.value)} maxLength={131072} rows={8} className="mt-1 w-full rounded bg-[#0B0F15] p-2 text-[10px] text-slate-200" />
            <div className="mt-1 flex gap-2">
              <button type="button" disabled={busy || editContent === selected.content} onClick={() => void update()} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Prepare versioned update</button>
              <button type="button" disabled={busy} onClick={() => { setEditing(false); setEditContent(selected.content); }} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Cancel edit</button>
            </div>
          </div>
        : <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-[10px] text-slate-300">{selected.content}</pre>}
    </div>}
  </details>;
};

`````


## `tests/jinky-workspace-tools.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyWorkspaceText, createWorkspaceText, moveWorkspaceText, readWorkspaceText, replaceWorkspaceText, workspaceRelativePath } from '../server/services/jinky-workspace-tools.ts';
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

`````


## `tests/jinky-tool-runner.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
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
  await assert.rejects(runProjectTool('invalid', 'workspace.copy', { sourcePath: 'x.txt', destinationPath: 'y.txt' }), /SHA-256/);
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
  assert.equal(shouldRetryProjectTool('workspace.create', busy, 0), false);
});

`````


## `tests/jinky-project-tool-services.test.ts`

`````text
import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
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

`````

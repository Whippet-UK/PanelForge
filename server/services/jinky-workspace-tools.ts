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


/**
 * Move/rename a bounded text file inside the managed workspace. The prior
 * contents are versioned first; the destination is exclusive-create and the
 * source is removed only after the copied bytes and source hash are verified.
 */
export async function moveWorkspaceText(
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
  const projectDirectory = await getJinkyProjectDirectory(projectId);
  const source = await contained(root, sourceName, signal);
  const lockKey = source.toLowerCase();
  return withWorkspaceWriteLock(lockKey, async () => {
    throwIfWorkspaceOperationAborted(signal);
    const sourceStat = await fs.lstat(source);
    if (sourceStat.isSymbolicLink() || !sourceStat.isFile()) throw new Error('Only an existing regular workspace text file can be moved.');
    if (sourceStat.size > 128 * 1024) throw new Error('Workspace move is limited to text files under 128 KB.');
    const bytes = await fs.readFile(source);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    if (sha256.toLowerCase() !== expectedSha256.toLowerCase()) {
      throw new Error('The source file changed after preview. Reload it and review the latest contents before preparing another move.');
    }
    const parentName = destinationName.split('/').slice(0, -1).join('/');
    const parent = parentName ? await contained(root, parentName, signal) : await fs.realpath(root);
    if (!(await fs.stat(parent)).isDirectory()) throw new Error('Destination parent is not a directory.');
    const destination = path.join(parent, destinationName.split('/').at(-1)!);
    try {
      await fs.lstat(destination);
      throw new Error('Destination already exists. Choose a new path; existing files are never overwritten.');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }

    const backupDirectory = await ensureManagedHistoryDirectory(projectDirectory);
    const backupId = crypto.randomUUID();
    const backupPath = path.join(backupDirectory, backupId + '.json');
    const backupRecord = {
      schemaVersion: 1, backupId, projectId, originalPath: sourceName,
      createdAt: new Date().toISOString(), sha256, content: bytes.toString('utf8'),
    };
    const backupHandle = await fs.open(backupPath, 'wx', 0o600);
    try {
      await backupHandle.writeFile(JSON.stringify(backupRecord) + '\\n', 'utf8');
      await backupHandle.sync();
    } finally { await backupHandle.close(); }

    let destinationHandle: Awaited<ReturnType<typeof fs.open>> | undefined;
    let destinationCreated = false;
    try {
      throwIfWorkspaceOperationAborted(signal);
      destinationHandle = await fs.open(destination, 'wx', sourceStat.mode & 0o777);
      destinationCreated = true;
      await destinationHandle.writeFile(bytes);
      await destinationHandle.sync();
      await destinationHandle.close();
      destinationHandle = undefined;
      throwIfWorkspaceOperationAborted(signal);
      const latestSource = await contained(root, sourceName, signal);
      if (latestSource !== source) throw new Error('Workspace source changed during the move; no source file was removed.');
      const latestStat = await fs.lstat(source);
      if (latestStat.isSymbolicLink() || !latestStat.isFile()) throw new Error('Workspace source changed during the move; no source file was removed.');
      const latestBytes = await fs.readFile(source);
      const latestSha256 = crypto.createHash('sha256').update(latestBytes).digest('hex');
      if (latestSha256 !== sha256) throw new Error('Workspace source changed during the move; no source file was removed.');
      throwIfWorkspaceOperationAborted(signal);
      await fs.unlink(source);
      destinationCreated = false;
    } catch (error) {
      await destinationHandle?.close().catch(() => undefined);
      if (destinationCreated) await fs.rm(destination, { force: true }).catch(() => undefined);
      throw error;
    } finally {
      await destinationHandle?.close().catch(() => undefined);
    }
    return {
      sourcePath: sourceName,
      path: destinationName,
      size: bytes.length,
      sha256,
      backupId,
      backupPath: 'history/workspace-versions/' + backupId + '.json',
    };
  });
}

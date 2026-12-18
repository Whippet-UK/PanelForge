# v1.6.190 — Code and configuration archive

Exact source and regression-test snapshots for approved managed workspace folder creation, listing and portable backup preservation. This archive does not embed itself.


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
  const folders: string[] = [];
  async function walk(dir: string, prefix: string, depth: number): Promise<void> {
    throwIfWorkspaceOperationAborted(signal);
    if (depth > 5 || files.length + folders.length >= 500) return;
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      throwIfWorkspaceOperationAborted(signal);
      if (files.length + folders.length >= 500) break;
      if (entry.name.startsWith('.') || isSensitiveWorkspaceName(entry.name) || ['node_modules', 'dist', 'build'].includes(entry.name) || entry.isSymbolicLink()) continue;
      const relative = prefix + entry.name;
      const full = await contained(root, relative, signal);
      if (entry.isDirectory()) { if (depth < 5) folders.push(relative); await walk(full, relative + '/', depth + 1); }
      else if (entry.isFile()) files.push({ path: relative, size: (await fs.stat(full)).size });
    }
  }
  await walk(root, '', 0);
  return { files, folders, limit: 500, maxDepth: 5 };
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

export function validateWorkspaceFolderPath(value: unknown): string {
  const name = workspaceRelativePath(value);
  const segments = name.split('/');
  if (segments.some(part =>
    ['node_modules', 'dist', 'build'].includes(part.toLowerCase()) ||
    isSensitiveWorkspaceName(part) ||
    part.endsWith('.') || part.endsWith(' ') ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\\..*)?$/i.test(part)
  )) {
    throw new Error('This workspace folder name is reserved, sensitive or invalid on Windows.');
  }
  return name;
}

/** Create exactly one managed workspace folder. Its parent must already exist. */
export async function createWorkspaceFolder(projectId: string, relative: unknown, signal?: AbortSignal) {
  const name = validateWorkspaceFolderPath(relative);
  const segments = name.split('/');
  throwIfWorkspaceOperationAborted(signal);
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const parentName = segments.slice(0, -1).join('/');
  const parent = parentName ? await contained(root, parentName, signal) : await fs.realpath(root);
  if (!(await fs.stat(parent)).isDirectory()) throw new Error('Parent is not a directory.');
  const destination = path.join(parent, segments.at(-1)!);
  await withWorkspaceWriteLock(destination.toLowerCase(), async () => {
    throwIfWorkspaceOperationAborted(signal);
    await fs.mkdir(destination, { mode: 0o700 });
    const created = await fs.lstat(destination);
    if (created.isSymbolicLink() || !created.isDirectory()) throw new Error('Workspace folder creation did not produce a regular directory.');
    const resolved = await fs.realpath(destination);
    const relativeToRoot = path.relative(await fs.realpath(root), resolved);
    if (relativeToRoot.startsWith('..') || path.isAbsolute(relativeToRoot)) {
      await fs.rmdir(destination).catch(() => undefined);
      throw new Error('Created folder escaped the managed workspace.');
    }
  });
  return { path: name, created: true };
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


interface WorkspaceQuarantineRecord {
  schemaVersion: 1;
  id: string;
  projectId: string;
  originalPath: string;
  quarantinedAt: string;
  size: number;
  mode: number;
  sha256: string;
  content: string;
}

async function ensureManagedQuarantineDirectory(projectDirectory: string): Promise<string> {
  const root = await fs.realpath(projectDirectory);
  let current = root;
  for (const part of ['history', 'workspace-quarantine']) {
    current = path.join(current, part);
    try {
      const stat = await fs.lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Workspace quarantine must use real managed directories.');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      try { await fs.mkdir(current, { mode: 0o700 }); }
      catch (mkdirError) {
        if ((mkdirError as NodeJS.ErrnoException).code !== 'EEXIST') throw mkdirError;
        const raced = await fs.lstat(current);
        if (raced.isSymbolicLink() || !raced.isDirectory()) throw new Error('Workspace quarantine must use real managed directories.');
      }
    }
    const resolved = await fs.realpath(current);
    const relative = path.relative(root, resolved);
    if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('Workspace quarantine escaped the managed project root.');
    current = resolved;
  }
  return current;
}

function quarantineRecordSummary(record: WorkspaceQuarantineRecord) {
  return {
    id: record.id,
    originalPath: record.originalPath,
    quarantinedAt: record.quarantinedAt,
    size: record.size,
    sha256: record.sha256,
  };
}

async function readQuarantineRecordFile(projectId: string, id: unknown, signal?: AbortSignal): Promise<{ directory: string; file: string; record: WorkspaceQuarantineRecord }> {
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error('A valid quarantine record identifier is required.');
  }
  throwIfWorkspaceOperationAborted(signal);
  const projectDirectory = await getJinkyProjectDirectory(projectId);
  const directory = await ensureManagedQuarantineDirectory(projectDirectory);
  const file = path.join(directory, id + '.json');
  const stat = await fs.lstat(file);
  if (stat.isSymbolicLink() || !stat.isFile() || stat.size > 1024 * 1024) throw new Error('Quarantine record is not a bounded regular file.');
  const raw = await fs.readFile(file, 'utf8');
  const record = JSON.parse(raw) as WorkspaceQuarantineRecord;
  if (record.schemaVersion !== 1 || record.id !== id || record.projectId !== projectId ||
      typeof record.originalPath !== 'string' || typeof record.content !== 'string' ||
      !Number.isSafeInteger(record.size) || record.size < 0 || record.size > 128 * 1024 ||
      Buffer.byteLength(record.content, 'utf8') !== record.size ||
      typeof record.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(record.sha256) ||
      crypto.createHash('sha256').update(Buffer.from(record.content, 'utf8')).digest('hex') !== record.sha256 ||
      typeof record.quarantinedAt !== 'string' || !Number.isFinite(Date.parse(record.quarantinedAt))) {
    throw new Error('Quarantine record failed its project, schema or content-integrity checks.');
  }
  const safeOriginal = validateWorkspaceTextPath(record.originalPath);
  if (safeOriginal !== record.originalPath) throw new Error('Quarantine record contains an unsafe original path.');
  return { directory, file, record };
}

/** List bounded quarantine metadata only; file contents never leave managed storage. */
export async function listWorkspaceQuarantine(projectId: string, signal?: AbortSignal) {
  throwIfWorkspaceOperationAborted(signal);
  const projectDirectory = await getJinkyProjectDirectory(projectId);
  const directory = await ensureManagedQuarantineDirectory(projectDirectory);
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const records: ReturnType<typeof quarantineRecordSummary>[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    throwIfWorkspaceOperationAborted(signal);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.json$/i.test(entry.name)) continue;
    if (entry.isSymbolicLink() || !entry.isFile()) throw new Error('Quarantine directory contains a non-regular record.');
    const { record } = await readQuarantineRecordFile(projectId, entry.name.slice(0, -5), signal);
    records.push(quarantineRecordSummary(record));
    if (records.length > 500) throw new Error('Workspace quarantine exceeds its 500-record safety limit.');
  }
  return { records, limit: 500 };
}

/** Return a verified record summary for a separate user-approval screen. */
export async function readWorkspaceQuarantineRecord(projectId: string, id: unknown, signal?: AbortSignal) {
  const { record } = await readQuarantineRecordFile(projectId, id, signal);
  return quarantineRecordSummary(record);
}

/** Quarantine a reviewed text file; durable content metadata is written before unlinking the source. */
export async function quarantineWorkspaceText(projectId: string, relative: unknown, expectedSha256: unknown, signal?: AbortSignal) {
  const name = validateWorkspaceTextPath(relative);
  if (typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedSha256)) throw new Error('A valid SHA-256 from the current source preview is required.');
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const source = await contained(root, name, signal);
  return withWorkspaceWriteLock(source.toLowerCase(), async () => {
    throwIfWorkspaceOperationAborted(signal);
    const before = await fs.lstat(source);
    if (before.isSymbolicLink() || !before.isFile() || before.size > 128 * 1024) throw new Error('Quarantine is limited to regular text files under 128 KB.');
    const bytes = await fs.readFile(source);
    const content = bytes.toString('utf8');
    if (!Buffer.from(content, 'utf8').equals(bytes)) throw new Error('Only valid UTF-8 text files can be quarantined.');
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    if (sha256.toLowerCase() !== expectedSha256.toLowerCase()) throw new Error('The source file changed after preview. Reload it and review the latest contents before quarantining.');
    const projectDirectory = await getJinkyProjectDirectory(projectId);
    const directory = await ensureManagedQuarantineDirectory(projectDirectory);
    const entries = await fs.readdir(directory);
    if (entries.filter(entry => /^[0-9a-f-]{36}\.json$/i.test(entry)).length >= 500) throw new Error('Workspace quarantine is limited to 500 retained records.');
    const id = crypto.randomUUID();
    const record: WorkspaceQuarantineRecord = {
      schemaVersion: 1, id, projectId, originalPath: name, quarantinedAt: new Date().toISOString(),
      size: bytes.length, mode: before.mode & 0o777, sha256, content,
    };
    const recordPath = path.join(directory, id + '.json');
    const handle = await fs.open(recordPath, 'wx', 0o600);
    try { await handle.writeFile(JSON.stringify(record, null, 2) + '\n', 'utf8'); await handle.sync(); }
    catch (error) { await fs.rm(recordPath, { force: true }).catch(() => undefined); throw error; }
    finally { await handle.close(); }
    try {
      throwIfWorkspaceOperationAborted(signal);
      const latest = await fs.lstat(source);
      const latestBytes = await fs.readFile(source);
      if (latest.isSymbolicLink() || !latest.isFile() || latest.dev !== before.dev || latest.ino !== before.ino ||
          crypto.createHash('sha256').update(latestBytes).digest('hex') !== sha256) {
        throw new Error('The source changed during quarantine; the original was retained.');
      }
      await fs.unlink(source);
    } catch (error) {
      await fs.rm(recordPath, { force: true }).catch(() => undefined);
      throw error;
    }
    return quarantineRecordSummary(record);
  });
}

/** Restore one quarantined file to its original path without overwriting. */
export async function restoreWorkspaceQuarantinedText(projectId: string, id: unknown, signal?: AbortSignal) {
  const { directory, file, record } = await readQuarantineRecordFile(projectId, id, signal);
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const parentName = record.originalPath.split('/').slice(0, -1).join('/');
  const parent = parentName ? await contained(root, parentName, signal) : await fs.realpath(root);
  if (!(await fs.stat(parent)).isDirectory()) throw new Error('Original workspace folder is not available; create or restore that folder first.');
  const destination = path.join(parent, record.originalPath.split('/').at(-1)!);
  return withWorkspaceWriteLock(destination.toLowerCase(), async () => {
    throwIfWorkspaceOperationAborted(signal);
    const latest = await readQuarantineRecordFile(projectId, record.id, signal);
    if (latest.record.sha256 !== record.sha256 || latest.record.originalPath !== record.originalPath) throw new Error('Quarantine record changed; reload the quarantine list before restoring.');
    const bytes = Buffer.from(record.content, 'utf8');
    let handle: Awaited<ReturnType<typeof fs.open>> | undefined;
    let created = false;
    try {
      handle = await fs.open(destination, 'wx', record.mode & 0o777);
      created = true;
      await handle.writeFile(bytes);
      await handle.sync();
    } catch (error) {
      await handle?.close().catch(() => undefined);
      if (created) await fs.rm(destination, { force: true }).catch(() => undefined);
      throw error;
    } finally { await handle?.close().catch(() => undefined); }
    try {
      throwIfWorkspaceOperationAborted(signal);
      const restored = await fs.readFile(destination);
      if (crypto.createHash('sha256').update(restored).digest('hex') !== record.sha256) throw new Error('Restored file failed its SHA-256 integrity check.');
      const latestStat = await fs.lstat(file);
      if (latestStat.isSymbolicLink() || !latestStat.isFile()) throw new Error('Quarantine record changed during restore.');
      const latestRaw = await fs.readFile(file, 'utf8');
      if (crypto.createHash('sha256').update(latestRaw).digest('hex') !== crypto.createHash('sha256').update(JSON.stringify(record, null, 2) + '\n').digest('hex')) {
        throw new Error('Quarantine record changed during restore.');
      }
      await fs.unlink(file);
    } catch (error) {
      await fs.rm(destination, { force: true }).catch(() => undefined);
      throw error;
    }
    return { id: record.id, path: record.originalPath, size: record.size, sha256: record.sha256, restored: true };
  });
}

`````


## `server/services/jinky-tool-runner.ts`

`````text
import { copyWorkspaceText, createWorkspaceFolder, createWorkspaceText, listWorkspaceFiles, readWorkspaceText, replaceWorkspaceText, moveWorkspaceText, quarantineWorkspaceText, listWorkspaceQuarantine, restoreWorkspaceQuarantinedText, throwIfWorkspaceOperationAborted, validateWorkspaceFolderPath, validateWorkspaceTextPath } from './jinky-workspace-tools.ts';
import { setTimeout as delay } from 'node:timers/promises';

export const PROJECT_TOOLS = [
  { id: 'workspace.list', description: 'List managed workspace files', permission: 'read', input: 'none' },
  { id: 'workspace.read', description: 'Read one bounded workspace text file', permission: 'read', input: 'path' },
  { id: 'workspace.create', description: 'Create one new bounded text file; never overwrite', permission: 'project-write', input: 'path,content' },
  { id: 'workspace.mkdir', description: 'Create one managed workspace folder; parent must exist and existing folders are never reused', permission: 'project-write', input: 'path' },
  { id: 'workspace.update', description: 'Replace an existing bounded text file after SHA-256 compare and durable version backup', permission: 'project-write', input: 'path,content,expectedSha256' },
  { id: 'workspace.copy', description: 'Copy a bounded workspace text file to a new path without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
  { id: 'workspace.move', description: 'Move a bounded workspace text file to another existing folder without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
  { id: 'workspace.rename', description: 'Rename a bounded workspace text file within its current folder without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
] as const;

export type ProjectToolId = typeof PROJECT_TOOLS[number]['id'];

export function validateProjectToolInput(tool: unknown, input: unknown): Record<string, unknown> {
  if (tool !== 'workspace.list' && tool !== 'workspace.read' && tool !== 'workspace.create' && tool !== 'workspace.mkdir' && tool !== 'workspace.update' && tool !== 'workspace.copy' && tool !== 'workspace.move' && tool !== 'workspace.rename' && tool !== 'workspace.quarantine.list' && tool !== 'workspace.quarantine' && tool !== 'workspace.restore') throw new Error('Unknown project tool.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected tool input object.');
  const args = input as Record<string, unknown>;
  const keys = Object.keys(args);
  if ((tool === 'workspace.list' || tool === 'workspace.quarantine.list') && keys.length) throw new Error('List takes no arguments.');
  if (tool === 'workspace.read' && (keys.length !== 1 || keys[0] !== 'path' || typeof args.path !== 'string')) throw new Error('Read requires one relative path.');
  if (tool === 'workspace.create') {
    if (keys.length !== 2 || !keys.includes('path') || !keys.includes('content') || typeof args.path !== 'string' || typeof args.content !== 'string') throw new Error('Create requires exactly one relative path and text content.');
    const safePath = validateWorkspaceTextPath(args.path);
    if (!['txt','md','json','html','css','js','jsx','ts','tsx','svg','yaml','yml'].includes(safePath.split('.').at(-1)!.toLowerCase())) throw new Error('Unsupported text file type.');
    if (Buffer.byteLength(args.content, 'utf8') > 128 * 1024) throw new Error('Text must be under 128 KB.');
  }
  if (tool === 'workspace.mkdir') {
    if (keys.length !== 1 || keys[0] !== 'path' || typeof args.path !== 'string') throw new Error('Folder creation requires exactly one relative folder path.');
    args.path = validateWorkspaceFolderPath(args.path);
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
  if (tool === 'workspace.quarantine' && (keys.length !== 2 || !keys.includes('path') || !keys.includes('expectedSha256') ||
      typeof args.path !== 'string' || typeof args.expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(args.expectedSha256))) {
    throw new Error('Quarantine requires a relative path and the SHA-256 from the current preview.');
  }
  if (tool === 'workspace.restore' && (keys.length !== 1 || keys[0] !== 'id' || typeof args.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(args.id))) {
    throw new Error('Restore requires one valid quarantine record identifier.');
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
  return (tool === 'workspace.list' || tool === 'workspace.read' || tool === 'workspace.quarantine.list') && retries < 1 && isRetryableProjectToolError(error);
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
        : tool === 'workspace.quarantine.list'
          ? await listWorkspaceQuarantine(projectId, options.signal)
        : tool === 'workspace.read'
          ? await readWorkspaceText(projectId, args.path, options.signal)
          : tool === 'workspace.create'
          ? await createWorkspaceText(projectId, args.path, args.content)
          : tool === 'workspace.mkdir'
            ? await createWorkspaceFolder(projectId, args.path, options.signal)
          : tool === 'workspace.update'
            ? await replaceWorkspaceText(projectId, args.path, args.content, args.expectedSha256, options.signal)
            : tool === 'workspace.copy'
            ? await copyWorkspaceText(projectId, args.sourcePath, args.destinationPath, args.expectedSha256, options.signal)
            : tool === 'workspace.move' || tool === 'workspace.rename'
              ? await moveWorkspaceText(projectId, args.sourcePath, args.destinationPath, args.expectedSha256, tool === 'workspace.move' ? 'move' : 'rename', options.signal)
              : tool === 'workspace.quarantine'
                ? await quarantineWorkspaceText(projectId, args.path, args.expectedSha256, options.signal)
                : await restoreWorkspaceQuarantinedText(projectId, args.id, options.signal);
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
import { readWorkspaceText, readWorkspaceQuarantineRecord } from './jinky-workspace-tools.ts';

export interface JinkyProjectToolServicesDeps { isLocalRequest: (req: Request) => boolean; }
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_APPROVALS = 100;
type PendingApproval = { projectId: string; tool: 'workspace.create' | 'workspace.mkdir' | 'workspace.update' | 'workspace.copy' | 'workspace.move' | 'workspace.rename' | 'workspace.quarantine' | 'workspace.restore'; input: Record<string, unknown>; expiresAt: number };
const pendingApprovals = new Map<string, PendingApproval>();

function expirePendingApprovals(now = Date.now()): void {
  for (const [id, approval] of pendingApprovals) if (approval.expiresAt <= now) pendingApprovals.delete(id);
}

/** Local UI execution gateway. Reads are direct; all project writes require a one-use approval ticket. */
export function registerJinkyProjectToolServices(app: Express, deps: JinkyProjectToolServicesDeps): void {
  app.post('/api/jinky/projects/:projectId/tools/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.list' && req.body?.tool !== 'workspace.read' && req.body?.tool !== 'workspace.quarantine.list') {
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
    if (req.body?.tool !== 'workspace.create' && req.body?.tool !== 'workspace.mkdir' && req.body?.tool !== 'workspace.update' && req.body?.tool !== 'workspace.copy' && req.body?.tool !== 'workspace.move' && req.body?.tool !== 'workspace.rename' && req.body?.tool !== 'workspace.quarantine' && req.body?.tool !== 'workspace.restore') return res.status(400).json({ error: 'No approval-gated tool is available for this request.' });
    try {
      const input = validateProjectToolInput(req.body.tool, req.body.input);
      expirePendingApprovals();
      if (pendingApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending approvals. Try again shortly.' });
      const approvalId = randomUUID();
      const tool = req.body.tool as PendingApproval['tool'];
      const storedInput = tool === 'workspace.create'
        ? { path: input.path, content: input.content }
        : tool === 'workspace.mkdir'
          ? { path: input.path }
        : tool === 'workspace.quarantine'
          ? { path: input.path, expectedSha256: input.expectedSha256 }
          : tool === 'workspace.restore'
            ? { id: input.id }
        : tool === 'workspace.update'
          ? { path: input.path, content: input.content, expectedSha256: input.expectedSha256 }
          : { sourcePath: input.sourcePath, destinationPath: input.destinationPath, expectedSha256: input.expectedSha256 };
      let summary: Record<string, unknown>;
      if (tool === 'workspace.mkdir') {
        summary = { operation: 'create-folder', path: input.path, recursive: false, overwrite: false };
      } else if (tool === 'workspace.restore') {
        summary = await readWorkspaceQuarantineRecord(req.params.projectId, input.id);
      } else if (tool === 'workspace.quarantine') {
        const source = await readWorkspaceText(req.params.projectId, input.path);
        if (source.truncated || source.sourceBytes > 128 * 1024) throw new Error('Quarantine is limited to text files under 128 KB.');
        if (source.sha256.toLowerCase() !== String(input.expectedSha256).toLowerCase()) throw new Error('The source file changed after preview. Reload it and review the latest contents before quarantining.');
        summary = { operation: 'quarantine', path: input.path, bytes: source.sourceBytes, expectedSha256: source.sha256 };
      } else if (tool === 'workspace.copy' || tool === 'workspace.move' || tool === 'workspace.rename') {
        const source = await readWorkspaceText(req.params.projectId, input.sourcePath);
        if (source.truncated || source.sourceBytes > 128 * 1024) throw new Error('Workspace file operation is limited to text files under 128 KB.');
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


## `server/services/jinky-project-archive-services.ts`

`````text
import { runProjectTool } from './jinky-tool-runner.ts';
import { blenderPresetStatus, createBlenderPreset } from './jinky-blender-presets.ts';
import { buildPlatformer } from './jinky-game-starter.ts';
import { listWorkspaceFiles, readWorkspaceText, createWorkspaceText, workspaceRelativePath, validateWorkspaceTextPath } from './jinky-workspace-tools.ts';
import { buildWebsite, type WebsiteDraft } from './jinky-website-builder.ts';
import { readWebsiteAssetPlan, acceptsWebsiteAsset } from './jinky-website-assets.ts';
import express, { type Express, type Request } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Writable } from 'stream';
import {
  createJinkyProjectRecord,
  getJinkyProjectAssetsRoot,
  getJinkyProjectDirectory,
  getJinkyProjectRecord,
  getJinkyProjectWorkspaceRoot,
  writeJinkyProjectRecord,
  validateJinkyProjectAssetPayload,
  type JinkyProjectRecord,
} from './jinky-project-services.ts';
import { registerCreativeAssetFile, resolveCreativeAssetFile } from './creative-asset-services.ts';
import type {
  CreativeAssetLicensing,
  CreativeAssetMediaFamily,
  CreativeAssetOrigin,
  CreativeAssetSource,
  CreativeAssetTechnicalMetadata,
} from '../../src/types/creativeAssets.ts';

export interface JinkyProjectArchiveServicesDeps {
  isLocalRequest: (req: Request) => boolean;
}

const MAX_ARCHIVE_BYTES = 500 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 5000;
const MAX_PROJECT_ASSETS = 500;
const IGNORED_DIRECTORY_NAMES = new Set([
  '.git', 'node_modules', 'dist', 'build', '.next', 'coverage', '.cache',
  '.venv', 'venv', '__pycache__', 'target', 'tmp', 'temp',
]);
const VALID_MEDIA_FAMILIES = new Set<CreativeAssetMediaFamily>([
  'text', 'image', 'animation', 'audio', 'music', 'video', 'document', 'other',
]);
const VALID_ORIGINS = new Set<CreativeAssetOrigin>(['generated', 'imported', 'derived', 'user-file']);
const VALID_LICENSE_STATUSES = new Set(['unverified', 'non-commercial-only', 'reviewed']);

interface ArchiveFileEntry {
  path: string;
  sizeBytes: number;
  sha256: string;
}

interface ArchiveAssetEntry {
  assetId: string;
  version: number;
  name: string;
  originalFileName: string;
  mediaFamily: CreativeAssetMediaFamily;
  mimeType: string;
  extension: string;
  origin: CreativeAssetOrigin;
  source: CreativeAssetSource;
  technical?: CreativeAssetTechnicalMetadata;
  licensing?: CreativeAssetLicensing;
  entryName: string;
}

interface JinkyProjectArchiveManifest {
  schemaVersion: 1;
  projectId: string;
  exportedAt: string;
  files: ArchiveFileEntry[];
  folders?: string[];
  assets: ArchiveAssetEntry[];
  excludedPaths: string[];
}

interface ZipEntry {
  name: string;
  filePath?: string;
  buffer?: Buffer;
  size: number;
  crc: number;
  offset: number;
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function isWithin(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== '' && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
}

function isWithinOrEqual(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative === '' || (relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative));
}

function safeArchivePath(value: string): boolean {
  if (!value || value.length > 500 || value.startsWith('/') || value.includes('\\') || value.includes('\u0000') || /^[a-z]:/i.test(value)) return false;
  const parts = value.split('/');
  const reservedWindowsName = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
  if (parts.some(part => !part || part === '.' || part === '..' || part.length > 240 ||
      /[<>:"|?*]/.test(part) || /[. ]$/.test(part) || reservedWindowsName.test(part))) return false;
  return path.posix.normalize(value) === value;
}

function allowedArchivePath(value: string): boolean {
  return value === 'project.json' || value === 'manifest.json' ||
    value.startsWith('workspace/') ||
    value.startsWith('assets/') ||
    value.startsWith('history/sessions/') ||
    value.startsWith('history/workspace-versions/') ||
    value.startsWith('history/workspace-quarantine/') ||
    value.startsWith('checkpoints/') ||
    value.startsWith('shared-assets/');
}

function isSensitiveFile(relativePath: string): boolean {
  const name = path.posix.basename(relativePath).toLowerCase();
  if (name === '.env' || (name.startsWith('.env.') && name !== '.env.example')) return true;
  if (['id_rsa', 'id_ed25519', 'credentials.json', 'secrets.json', 'service-account.json'].includes(name)) return true;
  return /\.(pem|key|p12|pfx|kdbx)$/i.test(name);
}

async function sha256Buffer(buffer: Buffer): Promise<string> {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function sha256File(filePath: string): Promise<string> {
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(filePath)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

const crcTable = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let value = n;
    for (let bit = 0; bit < 8; bit++) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32Buffer(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

async function crc32File(filePath: string): Promise<number> {
  let crc = 0xffffffff;
  for await (const chunk of fs.createReadStream(filePath)) {
    for (const byte of chunk as Buffer) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function writeChunk(stream: Writable, buffer: Buffer): Promise<void> {
  if (stream.destroyed || !stream.writable) throw new Error('The project archive stream is no longer writable.');
  if (!stream.write(buffer)) {
    await new Promise<void>((resolve, reject) => {
      const onDrain = () => { cleanup(); resolve(); };
      const onError = (error: Error) => { cleanup(); reject(error); };
      const cleanup = () => {
        stream.off('drain', onDrain);
        stream.off('error', onError);
      };
      stream.once('drain', onDrain);
      stream.once('error', onError);
    });
  }
}

async function writeStoredZip(stream: Writable, entries: ZipEntry[]): Promise<void> {
  if (!entries.length || entries.length > 65535) throw new Error('The project archive contains an unsupported number of files.');
  let offset = 0;
  const central: Buffer[] = [];
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    if (!safeArchivePath(entry.name) || entry.size > 0xffffffff || offset > 0xffffffff) throw new Error('A project archive entry exceeds classic ZIP limits.');
    entry.offset = offset;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(entry.crc, 14);
    local.writeUInt32LE(entry.size, 18);
    local.writeUInt32LE(entry.size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    await writeChunk(stream, local);
    await writeChunk(stream, name);
    offset += local.length + name.length;
    if (entry.buffer) {
      await writeChunk(stream, entry.buffer);
      offset += entry.buffer.length;
    } else if (entry.filePath) {
      for await (const chunk of fs.createReadStream(entry.filePath)) {
        const data = chunk as Buffer;
        await writeChunk(stream, data);
        offset += data.length;
      }
    } else {
      throw new Error('A project archive entry has no source data.');
    }
    const directory = Buffer.alloc(46);
    directory.writeUInt32LE(0x02014b50, 0);
    directory.writeUInt16LE(20, 4);
    directory.writeUInt16LE(20, 6);
    directory.writeUInt16LE(0x0800, 8);
    directory.writeUInt16LE(0, 10);
    directory.writeUInt32LE(entry.crc, 16);
    directory.writeUInt32LE(entry.size, 20);
    directory.writeUInt32LE(entry.size, 24);
    directory.writeUInt16LE(name.length, 28);
    directory.writeUInt16LE(0, 30);
    directory.writeUInt16LE(0, 32);
    directory.writeUInt16LE(0, 34);
    directory.writeUInt16LE(0, 36);
    directory.writeUInt32LE(0, 38);
    directory.writeUInt32LE(entry.offset, 42);
    central.push(Buffer.concat([directory, name]));
  }
  const centralOffset = offset;
  for (const item of central) {
    await writeChunk(stream, item);
    offset += item.length;
  }
  const centralSize = offset - centralOffset;
  if (offset > 0xffffffff || centralOffset > 0xffffffff || centralSize > 0xffffffff) throw new Error('The project archive exceeds classic ZIP limits.');
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(centralOffset, 16);
  end.writeUInt16LE(0, 20);
  await writeChunk(stream, end);
  await new Promise<void>((resolve, reject) => {
    stream.once('error', reject);
    stream.end(() => resolve());
  });
}

async function collectProjectFiles(projectDirectory: string): Promise<{ files: Map<string, ZipEntry>; folders: string[]; excluded: string[] }> {
  const files = new Map<string, ZipEntry>();
  const folders: string[] = [];
  const excluded: string[] = [];
  let totalBytes = 0;
  const visit = async (absoluteDirectory: string, archivePrefix: string, depth: number): Promise<void> => {
    if (depth > 12) throw new Error('Project folder nesting exceeds the backup safety limit.');
    const items = await fs.promises.readdir(absoluteDirectory, { withFileTypes: true });
    for (const item of items) {
      const relativeName = archivePrefix + '/' + item.name;
      if (IGNORED_DIRECTORY_NAMES.has(item.name.toLowerCase()) && item.isDirectory()) {
        if (excluded.length < 1000) excluded.push(relativeName + '/');
        continue;
      }
      if (isSensitiveFile(relativeName)) {
        if (excluded.length < 1000) excluded.push(relativeName);
        continue;
      }
      const absolutePath = path.join(absoluteDirectory, item.name);
      const stat = await fs.promises.lstat(absolutePath);
      if (stat.isSymbolicLink()) {
        if (excluded.length < 1000) excluded.push(relativeName + ' (symbolic link)');
        continue;
      }
      if (stat.isDirectory()) {
        if (relativeName.startsWith('workspace/') && relativeName.split('/').slice(1).every(part => !part.startsWith('.')) && safeArchivePath(relativeName)) {
          if (folders.length >= MAX_ARCHIVE_ENTRIES) throw new Error('Project backups are limited to 5,000 workspace folders.');
          folders.push(relativeName);
        }
        await visit(absolutePath, relativeName, depth + 1);
        continue;
      }
      if (!stat.isFile()) continue;
      const realFile = await fs.promises.realpath(absolutePath);
      if (!isWithin(projectDirectory, realFile)) {
        if (excluded.length < 1000) excluded.push(relativeName + ' (outside managed root)');
        continue;
      }
      if (!safeArchivePath(relativeName)) {
        if (excluded.length < 1000) excluded.push(relativeName + ' (not portable to Windows)');
        continue;
      }
      totalBytes += stat.size;
      if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('Project backups are limited to 500 MB of uncompressed files.');
      if (files.size >= MAX_ARCHIVE_ENTRIES - 4) throw new Error('Project backups are limited to 5,000 files.');
      files.set(relativeName, {
        name: relativeName,
        filePath: realFile,
        size: stat.size,
        crc: await crc32File(realFile),
        offset: 0,
      });
    }
  };
  for (const directoryName of ['workspace', 'assets', 'history', 'checkpoints']) {
    const absolute = path.join(projectDirectory, directoryName);
    try {
      const stat = await fs.promises.lstat(absolute);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('A managed project directory is not a real directory: ' + directoryName);
      await visit(absolute, directoryName, 0);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
      throw error;
    }
  }
  return { files, folders, excluded };
}

async function createProjectArchive(projectId: string): Promise<{ project: JinkyProjectRecord; entries: ZipEntry[]; excluded: string[] }> {
  const project = await getJinkyProjectRecord(projectId);
  if (project.assets.length > MAX_PROJECT_ASSETS) throw new Error('Project backup supports up to 500 exact asset references.');
  const directory = await getJinkyProjectDirectory(projectId);
  const assetsRoot = await getJinkyProjectAssetsRoot(projectId);
  const collected = await collectProjectFiles(directory);
  const fileEntries = collected.files;
  const projectBuffer = Buffer.from(JSON.stringify(project, null, 2) + '\n');
  const fileManifest: ArchiveFileEntry[] = [{
    path: 'project.json',
    sizeBytes: projectBuffer.length,
    sha256: await sha256Buffer(projectBuffer),
  }];
  const assetManifest: ArchiveAssetEntry[] = [];
  const assetKeys = new Set<string>();
  for (const reference of project.assets) {
    const key = reference.assetId + '@' + reference.version;
    if (assetKeys.has(key)) continue;
    assetKeys.add(key);
    const resolved = await resolveCreativeAssetFile(reference.assetId, reference.version);
    const extension = path.extname(resolved.record.originalFileName) || '.bin';
    if (!/^\.[a-z0-9]{1,10}$/i.test(extension)) throw new Error('A referenced asset has an unsupported file extension.');
    let entryName: string;
    if (isWithin(assetsRoot, resolved.filePath)) {
      const relativeAssetPath = path.relative(assetsRoot, resolved.filePath).split(path.sep).join('/');
      entryName = 'assets/' + relativeAssetPath;
      if (!fileEntries.has(entryName)) {
        const stat = await fs.promises.stat(resolved.filePath);
        fileEntries.set(entryName, { name: entryName, filePath: resolved.filePath, size: stat.size, crc: await crc32File(resolved.filePath), offset: 0 });
      }
    } else {
      entryName = 'shared-assets/' + reference.assetId + '-v' + reference.version + extension.toLowerCase();
      if (!fileEntries.has(entryName)) {
        const stat = await fs.promises.stat(resolved.filePath);
        fileEntries.set(entryName, { name: entryName, filePath: resolved.filePath, size: stat.size, crc: await crc32File(resolved.filePath), offset: 0 });
      }
    }
    assetManifest.push({
      assetId: reference.assetId,
      version: reference.version,
      name: resolved.record.name,
      originalFileName: resolved.record.originalFileName,
      mediaFamily: resolved.record.mediaFamily,
      mimeType: resolved.record.mimeType,
      extension: resolved.record.extension,
      origin: resolved.record.origin,
      source: resolved.record.source,
      technical: resolved.record.technical,
      licensing: resolved.record.licensing,
      entryName,
    });
  }
  if (fileEntries.size + 2 > MAX_ARCHIVE_ENTRIES) throw new Error('Project backups are limited to 5,000 files.');
  let totalBytes = projectBuffer.length;
  for (const entry of fileEntries.values()) {
    if (!safeArchivePath(entry.name) || entry.size > 0xffffffff) throw new Error('A project backup file exceeds ZIP safety limits.');
    totalBytes += entry.size;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('Project backups are limited to 512 MB of uncompressed files.');
    fileManifest.push({ path: entry.name, sizeBytes: entry.size, sha256: entry.filePath ? await sha256File(entry.filePath) : await sha256Buffer(entry.buffer!) });
  }
  const manifest: JinkyProjectArchiveManifest = {
    schemaVersion: 1,
    projectId,
    exportedAt: new Date().toISOString(),
    files: fileManifest,
    folders: collected.folders,
    assets: assetManifest,
    excludedPaths: collected.excluded,
  };
  const manifestBuffer = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
  totalBytes += manifestBuffer.length;
  if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('Project backup manifest pushes the archive over the 500 MB limit.');
  const entries: ZipEntry[] = [{
    name: 'project.json',
    buffer: projectBuffer,
    size: projectBuffer.length,
    crc: crc32Buffer(projectBuffer),
    offset: 0,
  }];
  entries.push(...fileEntries.values());
  entries.push({
    name: 'manifest.json',
    buffer: manifestBuffer,
    size: manifestBuffer.length,
    crc: crc32Buffer(manifestBuffer),
    offset: 0,
  });
  return { project, entries, excluded: collected.excluded };
}

function readStoredZip(buffer: Buffer): Map<string, Buffer> {
  if (buffer.length < 22 || buffer.length > MAX_ARCHIVE_BYTES + 32 * 1024 * 1024) throw new Error('The uploaded project backup is empty or exceeds the 500 MB safety limit.');
  let endOffset = -1;
  for (let offset = buffer.length - 22; offset >= Math.max(0, buffer.length - 65557); offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) { endOffset = offset; break; }
  }
  if (endOffset < 0) throw new Error('The uploaded file is not a supported PanelForge project ZIP.');
  const disk = buffer.readUInt16LE(endOffset + 4);
  const centralDisk = buffer.readUInt16LE(endOffset + 6);
  const diskCount = buffer.readUInt16LE(endOffset + 8);
  const count = buffer.readUInt16LE(endOffset + 10);
  const centralSize = buffer.readUInt32LE(endOffset + 12);
  const centralOffset = buffer.readUInt32LE(endOffset + 16);
  const commentLength = buffer.readUInt16LE(endOffset + 20);
  if (disk !== 0 || centralDisk !== 0 || diskCount !== count || !count || count > MAX_ARCHIVE_ENTRIES ||
      centralOffset + centralSize > endOffset || endOffset + 22 + commentLength !== buffer.length) {
    throw new Error('The project ZIP directory is invalid or contains unsupported multi-disk/ZIP64 data.');
  }
  const entries = new Map<string, Buffer>();
  const ranges: Array<{ start: number; end: number }> = [];
  let cursor = centralOffset;
  let totalBytes = 0;
  for (let index = 0; index < count; index++) {
    if (cursor + 46 > centralOffset + centralSize || buffer.readUInt32LE(cursor) !== 0x02014b50) throw new Error('The ZIP central directory is malformed.');
    const flags = buffer.readUInt16LE(cursor + 8);
    const method = buffer.readUInt16LE(cursor + 10);
    const crc = buffer.readUInt32LE(cursor + 16);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const size = buffer.readUInt32LE(cursor + 24);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const entryCommentLength = buffer.readUInt16LE(cursor + 32);
    const diskStart = buffer.readUInt16LE(cursor + 34);
    const externalAttributes = buffer.readUInt32LE(cursor + 38);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    if (flags !== 0x0800 || method !== 0 || compressedSize !== size || diskStart !== 0 ||
        compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error('This project backup uses encryption, compression or ZIP64 features that are not supported.');
    }
    if (cursor + 46 + nameLength + extraLength + entryCommentLength > centralOffset + centralSize) throw new Error('The ZIP directory entry is truncated.');
    const name = buffer.toString('utf8', cursor + 46, cursor + 46 + nameLength);
    cursor += 46 + nameLength + extraLength + entryCommentLength;
    if (!safeArchivePath(name) || !allowedArchivePath(name) || entries.has(name)) throw new Error('The project ZIP contains an unsafe, duplicate or unexpected path: ' + name);
    const unixMode = externalAttributes >>> 16;
    const fileType = unixMode & 0xf000;
    if (fileType === 0xa000 || fileType === 0x4000) throw new Error('Symbolic links and directory entries are not allowed in project backups.');
    if (localOffset + 30 > centralOffset || buffer.readUInt32LE(localOffset) !== 0x04034b50) throw new Error('The ZIP local file header is malformed.');
    const localFlags = buffer.readUInt16LE(localOffset + 6);
    const localMethod = buffer.readUInt16LE(localOffset + 8);
    const localCrc = buffer.readUInt32LE(localOffset + 14);
    const localCompressedSize = buffer.readUInt32LE(localOffset + 18);
    const localSize = buffer.readUInt32LE(localOffset + 22);
    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const localName = buffer.toString('utf8', localOffset + 30, localOffset + 30 + localNameLength);
    if (localFlags !== flags || localMethod !== method || localCrc !== crc || localCompressedSize !== compressedSize || localSize !== size || localName !== name) {
      throw new Error('ZIP local and central file headers do not match.');
    }
    const dataOffset = localOffset + 30 + localNameLength + localExtraLength;
    if (dataOffset + size > centralOffset) throw new Error('ZIP file data overlaps the central directory.');
    ranges.push({ start: localOffset, end: dataOffset + size });
    const data = buffer.subarray(dataOffset, dataOffset + size);
    if (data.length !== size || crc32Buffer(data) !== crc) throw new Error('The project backup failed a ZIP integrity check for ' + name + '.');
    totalBytes += size;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('The expanded project backup exceeds the 512 MB safety limit.');
    entries.set(name, data);
  }
  if (cursor !== centralOffset + centralSize) throw new Error('The ZIP central directory size does not match its entries.');
  ranges.sort((left, right) => left.start - right.start);
  if (ranges.some((range, index) => index > 0 && ranges[index - 1].end > range.start)) throw new Error('ZIP file entries overlap.');
  return entries;
}

function remapAssetReferences(value: unknown, mapping: Map<string, { assetId: string; version: number }>): unknown {
  if (Array.isArray(value)) return value.map(item => remapAssetReferences(item, mapping));
  if (!value || typeof value !== 'object') return value;
  const source = value as Record<string, unknown>;
  const assetId = source.assetId;
  const version = source.version;
  const replacement = typeof assetId === 'string' && Number.isSafeInteger(version)
    ? mapping.get(assetId + '@' + String(version))
    : undefined;
  const result: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(source)) result[key] = remapAssetReferences(item, mapping);
  if (replacement) {
    result.assetId = replacement.assetId;
    result.version = replacement.version;
  }
  return result;
}

async function writeManagedFile(root: string, relativePath: string, data: Buffer): Promise<void> {
  if (!safeArchivePath(relativePath)) throw new Error('A restored file path is unsafe.');
  const canonicalRoot = await fs.promises.realpath(root);
  const target = path.resolve(canonicalRoot, ...relativePath.split('/'));
  if (!isWithin(canonicalRoot, target)) throw new Error('A restored file path resolved outside its managed root.');
  await fs.promises.mkdir(path.dirname(target), { recursive: true });
  const parent = await fs.promises.realpath(path.dirname(target));
  if (!isWithinOrEqual(canonicalRoot, parent)) throw new Error('A restored file directory resolved outside its managed root.');
  await fs.promises.writeFile(target, data, { flag: 'wx' });
}

function validateArchiveManifest(entries: Map<string, Buffer>, project: JinkyProjectRecord): JinkyProjectArchiveManifest {
  const manifestBuffer = entries.get('manifest.json');
  if (!manifestBuffer) throw new Error('The project backup is missing manifest.json.');
  const manifest = JSON.parse(manifestBuffer.toString('utf8')) as JinkyProjectArchiveManifest;
  if (manifest.schemaVersion !== 1 || manifest.projectId !== project.id || !Array.isArray(manifest.files) ||
      !Array.isArray(manifest.assets) || (manifest.folders !== undefined && (!Array.isArray(manifest.folders) || manifest.folders.length > MAX_ARCHIVE_ENTRIES)) || manifest.files.length > MAX_ARCHIVE_ENTRIES || manifest.assets.length > MAX_PROJECT_ASSETS) {
    throw new Error('The project backup manifest schema or project identity is invalid.');
  }
  const listed = new Map<string, ArchiveFileEntry>();
  let totalBytes = 0;
  for (const file of manifest.files) {
    if (!file || !safeArchivePath(file.path) || !allowedArchivePath(file.path) || file.path === 'manifest.json' ||
        !Number.isSafeInteger(file.sizeBytes) || file.sizeBytes < 0 || !/^[a-f0-9]{64}$/i.test(file.sha256) || listed.has(file.path)) {
      throw new Error('The project backup manifest contains an invalid or duplicate file entry.');
    }
    const data = entries.get(file.path);
    if (!data || data.length !== file.sizeBytes || crypto.createHash('sha256').update(data).digest('hex') !== file.sha256) {
      throw new Error('The project backup SHA-256 verification failed for ' + file.path + '.');
    }
    totalBytes += file.sizeBytes;
    if (totalBytes > MAX_ARCHIVE_BYTES) throw new Error('The project backup expands beyond the 512 MB safety limit.');
    listed.set(file.path, file);
  }
  const folderPaths = new Set<string>();
  for (const folder of manifest.folders ?? []) {
    const parts = typeof folder === 'string' ? folder.split('/') : [];
    if (typeof folder !== 'string' || !safeArchivePath(folder) || !folder.startsWith('workspace/') ||
        parts.slice(1).some(part => part.startsWith('.') || IGNORED_DIRECTORY_NAMES.has(part.toLowerCase()) || isSensitiveFile(part)) ||
        folderPaths.has(folder) || [...listed.keys()].some(filePath => filePath === folder || folder.startsWith(filePath + '/'))) {
      throw new Error('The project backup manifest contains an invalid or conflicting workspace folder.');
    }
    folderPaths.add(folder);
  }
  if (!listed.has('project.json')) throw new Error('The project backup manifest is missing project.json.');
  for (const filePath of listed.keys()) {
    if (isSensitiveFile(filePath)) throw new Error('Project backup contains a sensitive credential file and cannot be restored: ' + filePath);
    if (filePath.startsWith('history/sessions/') && !/^history\/sessions\/[0-9a-f-]{36}\/(session\.json|events\.jsonl)$/i.test(filePath)) throw new Error('Project backup contains an unexpected history path.');
    if (filePath.startsWith('history/workspace-quarantine/')) {
      if (!/^history\/workspace-quarantine\/[0-9a-f-]{36}\.json$/i.test(filePath)) throw new Error('Project backup contains an unexpected workspace quarantine path.');
      const quarantine = JSON.parse(entries.get(filePath)!.toString('utf8')) as Record<string, unknown>;
      if (quarantine.schemaVersion !== 1 || !validId(quarantine.id) || quarantine.id !== path.basename(filePath, '.json') ||
          quarantine.projectId !== project.id || typeof quarantine.originalPath !== 'string' ||
          typeof quarantine.content !== 'string' || !Number.isSafeInteger(quarantine.size) ||
          (quarantine.size as number) < 0 || (quarantine.size as number) > 128 * 1024 ||
          Buffer.byteLength(quarantine.content, 'utf8') !== quarantine.size ||
          typeof quarantine.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(quarantine.sha256) ||
          crypto.createHash('sha256').update(Buffer.from(quarantine.content, 'utf8')).digest('hex') !== quarantine.sha256 ||
          typeof quarantine.quarantinedAt !== 'string' || !Number.isFinite(Date.parse(quarantine.quarantinedAt)) ||
          !Number.isSafeInteger(quarantine.mode) || (quarantine.mode as number) < 0 || (quarantine.mode as number) > 0o777) {
        throw new Error('Project backup contains an invalid workspace quarantine record.');
      }
      try { validateWorkspaceTextPath(quarantine.originalPath); }
      catch { throw new Error('Project backup contains an unsafe quarantined workspace path.'); }
    }
    if (filePath.startsWith('history/workspace-versions/')) {
      if (!/^history\/workspace-versions\/[0-9a-f-]{36}\.json$/i.test(filePath)) throw new Error('Project backup contains an unexpected workspace version path.');
      const backup = JSON.parse(entries.get(filePath)!.toString('utf8')) as Record<string, unknown>;
      if (backup.schemaVersion !== 1 || backup.backupId !== path.basename(filePath, '.json') ||
          backup.projectId !== project.id || typeof backup.originalPath !== 'string' ||
          typeof backup.content !== 'string' || Buffer.byteLength(backup.content, 'utf8') > 128 * 1024 ||
          typeof backup.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(backup.sha256) ||
          crypto.createHash('sha256').update(Buffer.from(backup.content, 'utf8')).digest('hex') !== backup.sha256) {
        throw new Error('Project backup contains an invalid workspace version record.');
      }
      try { workspaceRelativePath(backup.originalPath); }
      catch { throw new Error('Project backup contains an unsafe workspace version path.'); }
    }
    if (filePath.startsWith('checkpoints/') && !/^checkpoints\/[0-9a-f-]{36}\.json$/i.test(filePath)) throw new Error('Project backup contains an unexpected checkpoint path.');
  }
  if (entries.size !== listed.size + 1 || !entries.has('manifest.json') || [...entries.keys()].some(name => name !== 'manifest.json' && !listed.has(name))) {
    throw new Error('The ZIP entries do not exactly match the project backup manifest.');
  }
  const assetKeys = new Set<string>();
  const assetEntryNames = new Set<string>();
  for (const asset of manifest.assets) {
    const key = asset.assetId + '@' + asset.version;
    if (!asset || !validId(asset.assetId) || !Number.isSafeInteger(asset.version) || asset.version < 1 ||
        assetKeys.has(key) || !VALID_MEDIA_FAMILIES.has(asset.mediaFamily) || !VALID_ORIGINS.has(asset.origin) ||
        typeof asset.name !== 'string' || typeof asset.originalFileName !== 'string' || /[\\\/\u0000-\u001f\u007f]/.test(asset.originalFileName) ||
        !asset.source || typeof asset.source.studio !== 'string' || !safeArchivePath(asset.entryName) ||
        (!asset.entryName.startsWith('assets/') && !asset.entryName.startsWith('shared-assets/')) ||
        !listed.has(asset.entryName) || assetEntryNames.has(asset.entryName) ||
        (asset.licensing !== undefined && !VALID_LICENSE_STATUSES.has(asset.licensing.status))) {
      throw new Error('The project backup contains an invalid creative asset manifest entry.');
    }
    assetKeys.add(key);
    assetEntryNames.add(asset.entryName);
  }
  for (const filePath of listed.keys()) {
    if (filePath.startsWith('shared-assets/') && !assetEntryNames.has(filePath)) throw new Error('The project backup contains an unreferenced shared asset file.');
  }
  const projectAssetKeys = new Set((project.assets || []).map(reference => reference.assetId + '@' + reference.version));
  if (projectAssetKeys.size !== assetKeys.size || [...projectAssetKeys].some(key => !assetKeys.has(key))) {
    throw new Error('The project backup asset manifest does not match project.json references.');
  }
  return manifest;
}

async function restoreProjectArchive(buffer: Buffer): Promise<{ project: JinkyProjectRecord; importedAssetCount: number; restoredFileCount: number; restoredSessionCount: number; restoredCheckpointCount: number }> {
  const entries = readStoredZip(buffer);
  const projectBuffer = entries.get('project.json');
  if (!projectBuffer) throw new Error('The project backup is missing project.json.');
  const sourceProject = JSON.parse(projectBuffer.toString('utf8')) as JinkyProjectRecord;
  if (!sourceProject || sourceProject.schemaVersion !== 1 || !validId(sourceProject.id) ||
      typeof sourceProject.name !== 'string' || !sourceProject.name.trim() || sourceProject.name.length > 120 ||
      typeof sourceProject.description !== 'string' || sourceProject.description.length > 1000 ||
      typeof sourceProject.originalBrief !== 'string' || sourceProject.originalBrief.length > 12000 ||
      typeof sourceProject.summary !== 'string' || sourceProject.summary.length > 12000 ||
      typeof sourceProject.nextAction !== 'string' || sourceProject.nextAction.length > 2000 ||
      !['active', 'paused', 'archived'].includes(sourceProject.status) ||
      !Array.isArray(sourceProject.assets) || sourceProject.assets.length > MAX_PROJECT_ASSETS ||
      (sourceProject.lastCheckpointId !== null && !validId(sourceProject.lastCheckpointId))) {
    throw new Error('The project backup project.json schema is invalid.');
  }
  const manifest = validateArchiveManifest(entries, sourceProject);
  const checkpointIds = new Set<string>();
  const sessionIds = new Set<string>();
  for (const file of manifest.files) {
    const sessionMatch = file.path.match(/^history\/sessions\/([0-9a-f-]{36})\/(session\.json|events\.jsonl)$/i);
    if (sessionMatch) sessionIds.add(sessionMatch[1]);
    const checkpointMatch = file.path.match(/^checkpoints\/([0-9a-f-]{36})\.json$/i);
    if (checkpointMatch) checkpointIds.add(checkpointMatch[1]);
  }
  for (const sessionId of sessionIds) {
    const sessionPath = 'history/sessions/' + sessionId + '/session.json';
    const eventsPath = 'history/sessions/' + sessionId + '/events.jsonl';
    if (!entries.has(sessionPath) || !entries.has(eventsPath)) throw new Error('A history session is missing its metadata or event log.');
    const session = JSON.parse(entries.get(sessionPath)!.toString('utf8')) as { schemaVersion?: number; id?: string; projectId?: string };
    if (session.schemaVersion !== 1 || session.id !== sessionId || session.projectId !== sourceProject.id) throw new Error('A history session does not belong to the source project.');
    const eventLines = entries.get(eventsPath)!.toString('utf8').split(/\r?\n/).filter(Boolean);
    if (eventLines.length > 5000) throw new Error('A history session exceeds the 5,000-event restore limit.');
    for (const line of eventLines) {
      const event = JSON.parse(line) as { sessionId?: string; type?: string; data?: unknown };
      if (event.sessionId !== sessionId || typeof event.type !== 'string') throw new Error('A history event does not match its session.');
    }
  }
  for (const checkpointId of checkpointIds) {
    const checkpoint = JSON.parse(entries.get('checkpoints/' + checkpointId + '.json')!.toString('utf8')) as { id?: string; projectId?: string; sessionId?: string | null };
    if (checkpoint.id !== checkpointId || checkpoint.projectId !== sourceProject.id ||
        (checkpoint.sessionId !== null && checkpoint.sessionId !== undefined && !sessionIds.has(checkpoint.sessionId))) {
      throw new Error('A project checkpoint does not match the source project or its history sessions.');
    }
  }

  const restored = await createJinkyProjectRecord({
    name: (sourceProject.name + ' (Restored)').slice(0, 120),
    description: sourceProject.description,
    originalBrief: sourceProject.originalBrief,
  });
  const newId = restored.id;
  const directory = await getJinkyProjectDirectory(newId);
  const workspaceRoot = await getJinkyProjectWorkspaceRoot(newId);
  const assetsRoot = await getJinkyProjectAssetsRoot(newId);
  const mapping = new Map<string, { assetId: string; version: number }>();
  let restoredFileCount = 0;
  let restoredSessionCount = 0;
  let restoredCheckpointCount = 0;
  let currentProject = {
    ...restored,
    summary: sourceProject.summary,
    nextAction: sourceProject.nextAction,
    status: 'paused' as const,
    dirty: false,
    assets: [] as Array<{ assetId: string; version: number }>,
  };
  await writeJinkyProjectRecord(newId, currentProject);

  try {
    for (const folder of manifest.folders ?? []) {
      const relative = folder.slice('workspace/'.length);
      if (!relative) throw new Error('A restored workspace folder path is invalid.');
      const target = path.resolve(workspaceRoot, ...relative.split('/'));
      if (!isWithin(workspaceRoot, target)) throw new Error('A restored workspace folder resolved outside its managed root.');
      await fs.promises.mkdir(target, { recursive: true, mode: 0o700 });
      const realFolder = await fs.promises.realpath(target);
      if (!isWithinOrEqual(workspaceRoot, realFolder)) throw new Error('A restored workspace folder escaped its managed root.');
    }
    for (const file of manifest.files) {
      if (!file.path.startsWith('workspace/')) continue;
      await writeManagedFile(workspaceRoot, file.path.slice('workspace/'.length), entries.get(file.path)!);
      restoredFileCount += 1;
    }

    const registeredEntryNames = new Set(manifest.assets.map(asset => asset.entryName));
    for (const file of manifest.files) {
      if (!file.path.startsWith('assets/') || registeredEntryNames.has(file.path)) continue;
      await writeManagedFile(assetsRoot, file.path.slice('assets/'.length), entries.get(file.path)!);
      restoredFileCount += 1;
    }

    for (const asset of manifest.assets) {
      const data = entries.get(asset.entryName)!;
      const validatedAsset = validateJinkyProjectAssetPayload(asset.originalFileName, data);
      if (asset.extension && asset.extension.toLowerCase() !== validatedAsset.extension) throw new Error('A backup asset extension does not match its original filename.');
      if (asset.mediaFamily !== validatedAsset.mediaFamily && !(asset.mediaFamily === 'music' && validatedAsset.mediaFamily === 'audio')) throw new Error('A backup asset media family does not match its file signature.');
      const extension = validatedAsset.extension;
      if (!/^\.[a-z0-9]{1,10}$/i.test(extension)) throw new Error('A backup asset has an unsafe file extension.');
      const target = path.join(assetsRoot, crypto.randomUUID() + extension.toLowerCase());
      await fs.promises.writeFile(target, data, { flag: 'wx' });
      const registered = await registerCreativeAssetFile(target, assetsRoot, {
        name: asset.name,
        originalFileName: asset.originalFileName,
        mediaFamily: asset.mediaFamily,
        origin: asset.origin,
        source: {
          studio: asset.source.studio,
          projectId: newId,
          jobId: asset.source.jobId,
          takeId: asset.source.takeId,
          operation: asset.source.operation || 'project-backup-restore',
        },
        technical: asset.technical,
        licensing: asset.licensing,
      });
      const newReference = { assetId: registered.assetId, version: registered.version };
      mapping.set(asset.assetId + '@' + asset.version, newReference);
      currentProject = { ...currentProject, assets: [...currentProject.assets, newReference] };
      await writeJinkyProjectRecord(newId, currentProject);
      restoredFileCount += 1;
    }

    for (const file of manifest.files) {
      if (!file.path.startsWith('history/sessions/')) continue;
      const relative = file.path.slice('history/'.length);
      const sessionId = relative.split('/')[1];
      const data = entries.get(file.path)!;
      if (file.path.endsWith('/session.json')) {
        const session = JSON.parse(data.toString('utf8')) as Record<string, unknown>;
        session.projectId = newId;
        await writeManagedFile(path.join(directory, 'history'), relative, Buffer.from(JSON.stringify(session, null, 2) + '\n'));
        restoredSessionCount += 1;
      } else if (file.path.endsWith('/events.jsonl')) {
        const lines = data.toString('utf8').split(/\r?\n/).filter(Boolean).map(line => {
          const event = JSON.parse(line) as Record<string, unknown>;
          if (event.sessionId !== sessionId) throw new Error('A restored event log contains a mismatched session ID.');
          if (event.data && typeof event.data === 'object') event.data = remapAssetReferences(event.data, mapping);
          return JSON.stringify(event);
        });
        await writeManagedFile(path.join(directory, 'history'), relative, Buffer.from(lines.join('\n') + (lines.length ? '\n' : '')));
      }
      restoredFileCount += 1;
    }

    await fs.promises.mkdir(path.join(directory, 'history'), { recursive: true });
    for (const file of manifest.files) {
      if (!file.path.startsWith('history/workspace-versions/')) continue;
      const backup = JSON.parse(entries.get(file.path)!.toString('utf8')) as Record<string, unknown>;
      backup.projectId = newId;
      const backupName = path.basename(file.path);
      await writeManagedFile(path.join(directory, 'history'), 'workspace-versions/' + backupName, Buffer.from(JSON.stringify(backup, null, 2) + '\n'));
      restoredFileCount += 1;
    }

    for (const file of manifest.files) {
      if (!file.path.startsWith('history/workspace-quarantine/')) continue;
      const quarantine = JSON.parse(entries.get(file.path)!.toString('utf8')) as Record<string, unknown>;
      quarantine.projectId = newId;
      await writeManagedFile(path.join(directory, 'history'), 'workspace-quarantine/' + path.basename(file.path), Buffer.from(JSON.stringify(quarantine, null, 2) + '\n'));
      restoredFileCount += 1;
    }

    for (const file of manifest.files) {
      if (!file.path.startsWith('checkpoints/')) continue;
      const checkpoint = JSON.parse(entries.get(file.path)!.toString('utf8')) as Record<string, unknown>;
      checkpoint.projectId = newId;
      if (checkpoint.state && typeof checkpoint.state === 'object') checkpoint.state = remapAssetReferences(checkpoint.state, mapping);
      await writeManagedFile(directory, file.path, Buffer.from(JSON.stringify(checkpoint, null, 2) + '\n'));
      restoredCheckpointCount += 1;
      restoredFileCount += 1;
    }

    const remappedAssets = sourceProject.assets.map(reference => mapping.get(reference.assetId + '@' + reference.version));
    if (remappedAssets.some(reference => !reference)) throw new Error('A source project asset reference could not be remapped.');
    currentProject = {
      ...currentProject,
      description: sourceProject.description,
      originalBrief: sourceProject.originalBrief,
      summary: sourceProject.summary,
      nextAction: sourceProject.nextAction,
      lastCheckpointId: sourceProject.lastCheckpointId && checkpointIds.has(sourceProject.lastCheckpointId) ? sourceProject.lastCheckpointId : null,
      assets: remappedAssets as Array<{ assetId: string; version: number }>,
      status: 'paused',
      dirty: false,
    };
    const saved = await writeJinkyProjectRecord(newId, currentProject);
    return {
      project: saved,
      importedAssetCount: mapping.size,
      restoredFileCount,
      restoredSessionCount,
      restoredCheckpointCount,
    };
  } catch (error) {
    try {
      const partial = await getJinkyProjectRecord(newId);
      await writeJinkyProjectRecord(newId, {
        ...partial,
        status: 'paused',
        summary: 'Backup restore was incomplete. Existing restored files and registered assets were preserved.',
        nextAction: 'Review the restore error and inspect this partial project before continuing.',
        dirty: true,
      });
    } catch { /* preserve the original restore error */ }
    throw new Error('Project restore stopped after creating project ' + newId + ': ' + (error instanceof Error ? error.message : 'unknown restore error'));
  }
}

export function registerJinkyProjectArchiveServices(app: Express, deps: JinkyProjectArchiveServicesDeps): void {
  app.post('/api/jinky/projects/:projectId/tools/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.json(await runProjectTool(req.params.projectId, req.body?.tool, req.body?.input)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Tool failed.' }); }
  });
  app.get('/api/jinky/blender/preset-status', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    return res.json(await blenderPresetStatus());
  });
  app.post('/api/jinky/projects/:projectId/blender/preset', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.json(await createBlenderPreset(req.params.projectId, req.body?.mode)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Blender preset failed.' }); }
  });
  app.post('/api/jinky/projects/:projectId/game-starter/export', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    if (typeof req.body?.title !== 'string' || !req.body.title.trim() || req.body.title.length > 100) return res.status(400).json({ error: 'Enter a title up to 100 characters.' });
    try {
      await getJinkyProjectRecord(req.params.projectId);
      const entries: ZipEntry[] = Object.entries(buildPlatformer(req.body.title)).map(([name, text]) => {
        const buffer = Buffer.from(text, 'utf8');
        return { name, buffer, size: buffer.length, crc: crc32Buffer(buffer), offset: 0 };
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="platformer.zip"');
      res.setHeader('Cache-Control', 'no-store');
      await writeStoredZip(res, entries);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Export failed.' });
    }
  });
  app.post('/api/jinky/projects/:projectId/workspace/files', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.status(201).json(await createWorkspaceText(req.params.projectId, req.body?.path, req.body?.content)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'File creation failed.' }); }
  });
  app.get('/api/jinky/projects/:projectId/workspace/files', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.json(await listWorkspaceFiles(req.params.projectId)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'Workspace unavailable.' }); }
  });
  app.get('/api/jinky/projects/:projectId/workspace/text', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    try { return res.json(await readWorkspaceText(req.params.projectId, req.query.path)); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'File unavailable.' }); }
  });

  app.post('/api/jinky/projects/:projectId/website/export', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Local access only.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project ID.' });
    const input = req.body?.draft;
    if (!input || typeof input.title !== 'string' || typeof input.tagline !== 'string' ||
        !Array.isArray(input.sections) || input.sections.length > 20 ||
        input.title.length > 500 || input.tagline.length > 20000 ||
        input.sections.some((v: any) => !v || typeof v.heading !== 'string' || typeof v.body !== 'string' || v.heading.length > 500 || v.body.length > 50000)) {
      return res.status(400).json({ error: 'Invalid website draft.' });
    }
    try {
      const project = await getJinkyProjectRecord(req.params.projectId);
      const plan = readWebsiteAssetPlan(req.body?.plan);
      const extensions: Parameters<typeof buildWebsite>[2] = {};
      const media: ZipEntry[] = [];
      const resolved = new Map<string, string>();
      for (const [role, ref] of Object.entries(plan)) {
        if (!project.assets.some(a => a.assetId === ref.assetId && a.version === ref.version)) throw new Error('Asset is not linked to this project: ' + role);
        const { record, filePath } = await resolveCreativeAssetFile(ref.assetId, ref.version);
        const typedRole = role as keyof typeof plan;
        if (!acceptsWebsiteAsset(typedRole, record.mediaFamily) || !/^[a-z0-9]{2,5}$/i.test(record.extension)) throw new Error('Unsupported asset for ' + role);
        extensions[typedRole] = record.extension;
        resolved.set(role, filePath);
      }
      const built = buildWebsite(input as WebsiteDraft, plan, extensions);
      for (const asset of built.requiredAssets) {
        const filePath = resolved.get(asset.role)!;
        const stat = await fs.promises.stat(filePath);
        media.push({ name: asset.fileName, filePath, size: stat.size, crc: await crc32File(filePath), offset: 0 });
      }
      const files: ZipEntry[] = Object.entries(built.files).map(([name, content]) => {
        const buffer = Buffer.from(content, 'utf8');
        return { name, buffer, size: buffer.length, crc: crc32Buffer(buffer), offset: 0 };
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="jinky-website.zip"');
      res.setHeader('Cache-Control', 'no-store');
      await writeStoredZip(res, [...files, ...media]);
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      return res.status(400).json({ error: error instanceof Error ? error.message : 'Website export failed.' });
    }
  });
  app.get('/api/jinky/projects/:projectId/export', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project backup export is available only on this PC.' });
    if (!validId(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    try {
      const archive = await createProjectArchive(req.params.projectId);
      const safeName = archive.project.name.replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 80) || 'Jinky-Project';
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="' + safeName + '.panelforge-project.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-PanelForge-Excluded-File-Count', String(archive.excluded.length));
      await writeStoredZip(res, archive.entries);
      return undefined;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Project backup export failed.';
      if (res.headersSent) {
        res.destroy(error instanceof Error ? error : new Error(message));
        return undefined;
      }
      return res.status(503).json({ error: message });
    }
  });

  app.post('/api/jinky/projects/import',
    (req, res, next) => {
      if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project backup restore is available only on this PC.' });
      return next();
    },
    express.raw({ type: ['application/zip', 'application/octet-stream'], limit: '512mb' }),
    async (req, res) => {
      if (!Buffer.isBuffer(req.body) || req.body.length < 100) return res.status(400).json({ error: 'Choose a valid PanelForge project ZIP backup.' });
      try {
        const restored = await restoreProjectArchive(req.body);
        return res.status(201).json({
          project: restored.project,
          importedAssetCount: restored.importedAssetCount,
          restoredFileCount: restored.restoredFileCount,
          restoredSessionCount: restored.restoredSessionCount,
          restoredCheckpointCount: restored.restoredCheckpointCount,
          message: 'Project backup restored as a new isolated project. Existing projects were not overwritten.',
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Project backup restore failed.';
        return res.status(400).json({ error: message });
      }
    },
  );
}

`````


## `src/components/jinky/JinkyWorkspaceBrowser.tsx`

`````text
import React, { useState } from 'react';

export const JinkyWorkspaceBrowser: React.FC<{ projectId: string; record: (type: string, data: Record<string, unknown>) => Promise<void> }> = ({ projectId, record }) => {
  const [files, setFiles] = useState<Array<{ path: string; size: number }> | null>(null);
  const [folders, setFolders] = useState<string[]>([]);
  const [folderName, setFolderName] = useState('');
  const [quarantined, setQuarantined] = useState<Array<{ id: string; originalPath: string; quarantinedAt: string; size: number; sha256: string }> | null>(null);
  const [selected, setSelected] = useState<{ path: string; content: string; sha256?: string; truncated?: boolean; sourceBytes?: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
  const [copyDestination, setCopyDestination] = useState('');
  const [moveDestination, setMoveDestination] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const createFolder = async () => {
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const input = { path: folderName };
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.mkdir', input }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare folder creation.');
      const approved = window.confirm(
        'Approve creation of one workspace folder?\\n\\nFolder: ' + prepared.summary.path +
        '\\nParent must already exist. Existing folders are not reused, and no files are created or overwritten.',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.mkdir', input, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Folder creation was cancelled, but the rejection could not be recorded.'); return; }
        setError('Folder creation cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Folder creation failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('Folder created, but history recording failed.'); }
      setFolderName('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Folder creation failed.'); }
    finally { setBusy(false); }
  };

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

  const loadQuarantine = async () => {
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.quarantine.list', input: {} }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Quarantine list unavailable.');
      setQuarantined(result.result.records);
    } catch (e) { setError(e instanceof Error ? e.message : 'Quarantine list unavailable.'); }
  };
  const quarantine = async () => {
    if (!selected?.sha256 || !selected.path || selected.truncated) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const input = { path: selected.path, expectedSha256: selected.sha256 };
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.quarantine', input }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare quarantine.');
      const approved = window.confirm(
        'Move this file into recoverable quarantine?\\n\\nFile: ' + prepared.summary.path +
        '\\nSize: ' + prepared.summary.bytes.toLocaleString() + ' bytes' +
        '\\nSHA-256: ' + selected.sha256.slice(0, 16) +
        '…\\n\\nThe file will disappear from the workspace but its contents will be retained for later restore. This is not permanent deletion.',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.quarantine', input, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Quarantine was cancelled, but the rejection could not be recorded.'); return; }
        setError('Quarantine cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Quarantine failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File quarantined, but history recording failed.'); }
      setSelected(null);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Quarantine failed.'); }
    finally { setBusy(false); }
  };
  const restore = async (id: string) => {
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const input = { id };
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.restore', input }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare restore.');
      const approved = window.confirm(
        'Restore this quarantined file to its original path?\\n\\nFile: ' + prepared.summary.originalPath +
        '\\nSize: ' + prepared.summary.size.toLocaleString() +
        ' bytes\\nQuarantined: ' + prepared.summary.quarantinedAt +
        '\\n\\nRestore will not overwrite an existing file. The quarantine record is removed only after the restored contents pass SHA-256 verification.',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.restore', input, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Restore was cancelled, but the rejection could not be recorded.'); return; }
        setError('Restore cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Restore failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File restored, but history recording failed.'); }
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Restore failed.'); }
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
      if (name) { setSelected(result.result); setEditContent(result.result.content); setEditing(false); setCopyDestination(''); setMoveDestination(''); } else { setFiles(result.result.files); setFolders(Array.isArray(result.result.folders) ? result.result.folders : []); setSelected(null); setEditing(false); setCopyDestination(''); setMoveDestination(''); await loadQuarantine(); }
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
    <details className="mt-2 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Recoverable quarantine ({quarantined?.length ?? 'not loaded'})</summary>
      <p className="mt-1 text-[10px] text-slate-400">Quarantined files are retained with integrity metadata. Restore requires approval and never overwrites an existing file. There is no permanent-delete action.</p>
      <button type="button" disabled={busy} onClick={() => void loadQuarantine()} className="mt-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Refresh quarantine</button>
      {quarantined?.length === 0 && <p className="mt-1 text-[10px] text-slate-400">No quarantined files.</p>}
      {quarantined?.map(item => <div key={item.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
        <div className="min-w-0"><p className="break-all text-[10px] text-slate-200">{item.originalPath}</p><p className="text-[9px] text-slate-500">{item.size} B · {new Date(item.quarantinedAt).toLocaleString()}</p></div>
        <button type="button" disabled={busy} onClick={() => void restore(item.id)} className="rounded border border-emerald-700 px-2 py-1 text-[10px] text-emerald-100 disabled:opacity-40">Prepare approved restore</button>
      </div>)}
    </details>
    <details className="mt-2 rounded border border-slate-700 p-2">
      <summary className="cursor-pointer text-[10px] text-slate-300">Create a workspace folder</summary>
      <p className="mt-1 text-[10px] text-slate-400">Creates exactly one new folder inside this project. Its parent must already exist; nested parent paths are not created automatically. Existing folders are never reused. A separate approval confirmation is required.</p>
      <input aria-label="Relative folder path" value={folderName} disabled={busy} onChange={e => setFolderName(e.target.value)} placeholder="src/components" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <button type="button" disabled={busy || !folderName.trim()} onClick={() => void createFolder()} className="mt-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved folder creation</button>
      {folders.length > 0 && <div className="mt-2 border-t border-slate-800 pt-2"><p className="text-[10px] text-slate-400">Managed folders</p>{folders.map(folder => <p key={folder} className="text-[10px] text-slate-300">{folder}/</p>)}</div>}
    </details>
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

        <button type="button" disabled={busy} onClick={() => void quarantine()} className="mt-2 rounded border border-amber-800 px-2 py-1 text-[10px] text-amber-200 disabled:opacity-40">Prepare recoverable quarantine</button>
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
  await assert.rejects(runProjectTool('invalid', 'workspace.quarantine', { path: 'x.txt' }), /SHA-256/);
  await assert.rejects(runProjectTool('invalid', 'workspace.restore', { id: '../bad' }), /identifier/);
  await assert.rejects(runProjectTool('invalid', 'workspace.quarantine.list', { extra: true }), /no arguments/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.copy', { sourcePath: 'x.txt', destinationPath: 'y.txt' }), /SHA-256/);
  await assert.rejects(runProjectTool('invalid', 'workspace.mkdir', {}), /exactly one relative folder path/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.mkdir', { path: '../outside' }), /parent segments|relative workspace path/i);
  await assert.rejects(runProjectTool('invalid', 'workspace.mkdir', { path: 'CON' }), /reserved|invalid on Windows/i);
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

`````


## `tests/jinky-project-services.test.ts`

`````text
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getJinkyProjectAssetsRoot, getJinkyProjectDirectory, getJinkyProjectWorkspaceRoot, importJinkyProjectAsset, registerJinkyProjectServices } from '../server/services/jinky-project-services.ts';
import { replaceWorkspaceText, quarantineWorkspaceText, listWorkspaceQuarantine, restoreWorkspaceQuarantinedText } from '../server/services/jinky-workspace-tools.ts';
import crypto from 'node:crypto';
import { registerJinkyProjectArchiveServices } from '../server/services/jinky-project-archive-services.ts';
import { registerCreativeAssetFile, registerCreativeAssetServices, resolveCreativeAssetFile } from '../server/services/creative-asset-services.ts';

let root = '';
let server: ReturnType<ReturnType<typeof express>['listen']> | undefined;
let baseUrl = '';
let projectId = '';
let sessionId = '';
let sharedAssetRef: { assetId: string; version: number } | null = null;

async function json<T>(response: Response): Promise<T> {
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'Unexpected API response: ' + response.status);
  return payload;
}

before(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'panelforge-jinky-projects-test-'));
  process.env.JINKY_PROJECTS_DIR = path.join(root, 'projects');
  process.env.PANELFORGE_CREATIVE_ASSETS_DIR = path.join(root, 'creative-assets');
  const app = express();
  app.use(express.json({ limit: '25mb' }));
  registerJinkyProjectServices(app, { isLocalRequest: () => true });
  registerJinkyProjectArchiveServices(app, { isLocalRequest: () => true });
  registerCreativeAssetServices(app, { isLocalRequest: () => true });
  server = await new Promise<ReturnType<typeof app.listen>>(resolve => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
  baseUrl = 'http://127.0.0.1:' + address.port;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
  await fs.rm(root, { recursive: true, force: true });
  delete process.env.JINKY_PROJECTS_DIR;
  delete process.env.PANELFORGE_CREATIVE_ASSETS_DIR;
});

test('Jinky projects are isolated, saveable and resumable through history checkpoints', async t => {
  const created = await json<{ project: { id: string; name: string; schemaVersion: number; [key: string]: unknown } }>(
    await fetch(baseUrl + '/api/jinky/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Website redesign', originalBrief: 'Build an original responsive site.' }),
    }),
  );
  projectId = created.project.id;
  assert.equal(created.project.schemaVersion, 1);
  assert.equal(created.project.name, 'Website redesign');
  const projectWorkspace = await getJinkyProjectWorkspaceRoot(projectId);
  assert.equal(projectWorkspace, await fs.realpath(path.join(root, 'projects', projectId, 'workspace')));
  await assert.rejects(() => getJinkyProjectWorkspaceRoot('../outside'), /Invalid project identifier/i);

  await t.test('imports project assets into the shared exact-version registry with unverified rights', async () => {
    const assetRoot = await getJinkyProjectAssetsRoot(projectId);
    assert.equal(assetRoot, await fs.realpath(path.join(root, 'projects', projectId, 'assets')));
    const uploaded = await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/assets/import?filename=brand-notes.md', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: Buffer.from('# Brand notes\nUse the supplied local palette.'),
    });
    const imported = await json<{ asset: { assetId: string; version: number; mediaFamily: string; source: { studio: string; projectId?: string }; licensing?: { status: string } } }>(uploaded);
    assert.equal(imported.asset.mediaFamily, 'text');
    assert.equal(imported.asset.source.studio, 'jinky');
    assert.equal(imported.asset.source.projectId, projectId);
    assert.equal(imported.asset.licensing?.status, 'unverified');
    const resolved = await resolveCreativeAssetFile(imported.asset.assetId, imported.asset.version);
    assert.equal(await fs.readFile(resolved.filePath, 'utf8'), '# Brand notes\nUse the supplied local palette.');
    const project = await json<{ project: { assets: Array<{ assetId: string; version: number }> } }>(await fetch(baseUrl + '/api/jinky/projects/' + projectId));
    assert.ok(project.project.assets.some(ref => ref.assetId === imported.asset.assetId && ref.version === imported.asset.version));
    const registry = await json<{ assets: Array<{ assetId: string; source: { projectId?: string } }> }>(
      await fetch(baseUrl + '/api/creative-assets?projectId=' + encodeURIComponent(projectId)),
    );
    assert.ok(registry.assets.some(asset => asset.assetId === imported.asset.assetId && asset.source.projectId === projectId));

    const sharedRoot = path.join(root, 'shared-audio');
    await fs.mkdir(sharedRoot, { recursive: true });
    const sharedPath = path.join(sharedRoot, 'generated-music.wav');
    await fs.writeFile(sharedPath, Buffer.from('RIFF0000WAVEfmt '));
    const sharedAsset = await registerCreativeAssetFile(sharedPath, sharedRoot, {
      name: 'Generated music bed',
      originalFileName: 'generated-music.wav',
      mediaFamily: 'music',
      origin: 'generated',
      source: { studio: 'music-studio', operation: 'music-generation' },
      licensing: { status: 'reviewed', warning: 'Test-only reviewed asset.' },
    });
    const linked = await json<{ asset: { assetId: string; version: number }; project: { assets: Array<{ assetId: string; version: number }> } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/assets/reference', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ assetId: sharedAsset.assetId, version: sharedAsset.version }),
      }),
    );
    assert.ok(linked.project.assets.some(ref => ref.assetId === sharedAsset.assetId && ref.version === sharedAsset.version));
    const projectAssets = await json<{ assets: Array<{ assetId: string; source: { studio: string } }> }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/assets'),
    );
    assert.ok(projectAssets.assets.some(asset => asset.assetId === sharedAsset.assetId && asset.source.studio === 'music-studio'));
    sharedAssetRef = { assetId: sharedAsset.assetId, version: sharedAsset.version };
    assert.equal(await fs.readFile(sharedPath, 'utf8'), 'RIFF0000WAVEfmt ');
    await assert.rejects(() => importJinkyProjectAsset(projectId, 'not-an-image.png', Buffer.from('not a png')), /do not match/i);
    await assert.rejects(() => importJinkyProjectAsset(projectId, 'program.exe', Buffer.from('MZ')), /Unsupported asset format/i);
  });

  const createdSession = await json<{ session: { id: string; projectId: string } }>(
    await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Initial planning' }),
    }),
  );
  sessionId = createdSession.session.id;
  assert.equal(createdSession.session.projectId, projectId);
  const sessions = await json<{ sessions: Array<{ id: string }> }>(await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/sessions'));
  assert.ok(sessions.sessions.some(session => session.id === sessionId));

  await t.test('stores exact prompts and decisions in the selected project session', async () => {
    const event = await json<{ event: { type: string; data: { prompt: string; decision: string } } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/history/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          type: 'user.prompt',
          data: { prompt: 'Use the local images in /brand-assets and do not copy the source logo.', decision: 'Original logo only.' },
        }),
      }),
    );
    assert.equal(event.event.data.prompt, 'Use the local images in /brand-assets and do not copy the source logo.');
    const history = await json<{ events: Array<{ type: string; data: { prompt: string } }> }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/history?sessionId=' + sessionId),
    );
    assert.equal(history.events.length, 1);
    assert.equal(history.events[0].type, 'user.prompt');
    assert.equal(history.events[0].data.prompt, event.event.data.prompt);
  });

  await t.test('saves project metadata and creates a resumable checkpoint', async () => {
    const saved = await json<{ project: { summary: string; nextAction: string; dirty: boolean } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ project: { summary: 'Reference site reviewed; original layout planned.', nextAction: 'Build the responsive shell.', dirty: true } }),
      }),
    );
    assert.equal(saved.project.dirty, true);
    const checkpoint = await json<{ checkpoint: { id: string; summary: string; nextAction: string; state: { referenceUrl: string } } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/checkpoints', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          summary: 'Reference site reviewed; original layout planned.',
          nextAction: 'Build the responsive shell.',
          completed: ['Recorded design reference and user constraints.'],
          pending: ['Implement responsive layout.', 'Validate keyboard navigation.'],
          state: { referenceUrl: 'https://example.com', sourceRights: 'reference-only' },
        }),
      }),
    );
    assert.equal(checkpoint.checkpoint.state.referenceUrl, 'https://example.com');
    const latest = await json<{ checkpoint: { id: string; nextAction: string } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/checkpoints/latest'),
    );
    assert.equal(latest.checkpoint.id, checkpoint.checkpoint.id);
    assert.equal(latest.checkpoint.nextAction, 'Build the responsive shell.');
    const reopened = await json<{ project: { summary: string; dirty: boolean; lastCheckpointId: string } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId),
    );
    assert.equal(reopened.project.dirty, false);
    assert.equal(reopened.project.summary, checkpoint.checkpoint.summary);
    assert.equal(reopened.project.lastCheckpointId, checkpoint.checkpoint.id);
  });

  await t.test('exports and restores a complete project backup without overwriting the original', async () => {
    const workspace = path.join(root, 'projects', projectId, 'workspace');
    await fs.mkdir(path.join(workspace, 'empty-folder-to-preserve'));
    await fs.writeFile(path.join(workspace, 'index.html'), '<h1>Backup project</h1>');
    await fs.writeFile(path.join(workspace, '.env'), 'PRIVATE_TOKEN=do-not-export');
    await fs.writeFile(path.join(workspace, 'recoverable.txt'), 'quarantine survives portable backup');
    const quarantined = await quarantineWorkspaceText(
      projectId, 'recoverable.txt',
      crypto.createHash('sha256').update('quarantine survives portable backup').digest('hex'),
    );
    const versionedEdit = await replaceWorkspaceText(
      projectId, 'index.html', '<h1>Edited after backup</h1>',
      crypto.createHash('sha256').update('<h1>Backup project</h1>').digest('hex'),
    );
    const exported = await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/export');
    assert.equal(exported.status, 200);
    assert.match(exported.headers.get('content-type') || '', /application\/zip/i);
    const archive = Buffer.from(await exported.arrayBuffer());
    assert.ok(archive.length > 100);
    const restored = await json<{
      project: { id: string; name: string; status: string; lastCheckpointId: string | null; assets: Array<{ assetId: string; version: number }> };
      importedAssetCount: number;
      restoredSessionCount: number;
      restoredCheckpointCount: number;
    }>(await fetch(baseUrl + '/api/jinky/projects/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/zip' },
      body: archive,
    }));
    assert.notEqual(restored.project.id, projectId);
    assert.match(restored.project.name, /Website redesign \(Restored\)/);
    assert.equal(restored.project.status, 'paused');
    assert.equal(restored.importedAssetCount, 2);
    assert.equal(restored.restoredSessionCount, 1);
    assert.equal(restored.restoredCheckpointCount, 1);
    assert.equal(restored.project.assets.length, 2);
    const restoredWorkspace = await getJinkyProjectWorkspaceRoot(restored.project.id);
    assert.equal((await fs.stat(path.join(restoredWorkspace, 'empty-folder-to-preserve'))).isDirectory(), true);
    assert.equal(await fs.readFile(path.join(restoredWorkspace, 'index.html'), 'utf8'), '<h1>Edited after backup</h1>');
    const restoredProjectDirectory = await getJinkyProjectDirectory(restored.project.id);
    const restoredQuarantine = await listWorkspaceQuarantine(restored.project.id);
    assert.equal(restoredQuarantine.records.length, 1);
    assert.equal(restoredQuarantine.records[0].id, quarantined.id);
    const quarantineRecord = JSON.parse(await fs.readFile(path.join(restoredProjectDirectory, 'history', 'workspace-quarantine', quarantined.id + '.json'), 'utf8'));
    assert.equal(quarantineRecord.projectId, restored.project.id);
    await restoreWorkspaceQuarantinedText(restored.project.id, quarantined.id);
    assert.equal(await fs.readFile(path.join(restoredWorkspace, 'recoverable.txt'), 'utf8'), 'quarantine survives portable backup');
    const restoredVersion = JSON.parse(await fs.readFile(path.join(restoredProjectDirectory, versionedEdit.backupPath), 'utf8'));
    assert.equal(restoredVersion.projectId, restored.project.id);
    assert.equal(restoredVersion.originalPath, 'index.html');
    assert.equal(restoredVersion.content, '<h1>Backup project</h1>');
    await assert.rejects(() => fs.access(path.join(restoredWorkspace, '.env')));
    const restoredHistory = await json<{ events: Array<{ type: string; data: { prompt: string } }> }>(
      await fetch(baseUrl + '/api/jinky/projects/' + restored.project.id + '/history?sessionId=' + sessionId),
    );
    assert.equal(restoredHistory.events[0].data.prompt, 'Use the local images in /brand-assets and do not copy the source logo.');
    const restoredCheckpoint = await json<{ checkpoint: { projectId: string; nextAction: string } }>(
      await fetch(baseUrl + '/api/jinky/projects/' + restored.project.id + '/checkpoints/latest'),
    );
    assert.equal(restoredCheckpoint.checkpoint.projectId, restored.project.id);
    assert.equal(restoredCheckpoint.checkpoint.nextAction, 'Build the responsive shell.');
    const restoredAssets = await json<{ assets: Array<{ source: { studio: string; projectId?: string }; licensing?: { status: string } }> }>(
      await fetch(baseUrl + '/api/jinky/projects/' + restored.project.id + '/assets'),
    );
    assert.ok(restoredAssets.assets.some(asset => asset.source.studio === 'music-studio' && asset.source.projectId === restored.project.id));
    assert.ok(restoredAssets.assets.some(asset => asset.source.studio === 'jinky' && asset.source.projectId === restored.project.id));
    assert.ok(restored.project.lastCheckpointId);
    assert.ok(sharedAssetRef);
    const unlinked = await json<{ sharedAssetPreserved: boolean; sourceFilePreserved: boolean }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/assets/' + sharedAssetRef.assetId + '/' + sharedAssetRef.version, { method: 'DELETE' }),
    );
    assert.equal(unlinked.sharedAssetPreserved, true);
    assert.equal(unlinked.sourceFilePreserved, true);
    assert.equal(await fs.readFile(path.join(root, 'shared-audio', 'generated-music.wav'), 'utf8'), 'RIFF0000WAVEfmt ');
    const invalid = await fetch(baseUrl + '/api/jinky/projects/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/zip' },
      body: Buffer.from('not a project archive'),
    });
    assert.equal(invalid.status, 400);
  });

  await t.test('deleting a history session preserves project files and assets', async () => {
    const workspace = path.join(root, 'projects', projectId, 'workspace');
    const assets = path.join(root, 'projects', projectId, 'assets');
    await fs.writeFile(path.join(workspace, 'index.html'), '<h1>Project file</h1>');
    await fs.writeFile(path.join(assets, 'hero.png'), Buffer.from([1, 2, 3]));
    const deleted = await json<{ ok: boolean; projectFilesPreserved: boolean; projectAssetsPreserved: boolean }>(
      await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/sessions/' + sessionId, { method: 'DELETE' }),
    );
    assert.equal(deleted.ok, true);
    assert.equal(deleted.projectFilesPreserved, true);
    assert.equal(deleted.projectAssetsPreserved, true);
    assert.equal(await fs.readFile(path.join(workspace, 'index.html'), 'utf8'), '<h1>Project file</h1>');
    assert.deepEqual(await fs.readFile(path.join(assets, 'hero.png')), Buffer.from([1, 2, 3]));
    const historyResponse = await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/history?sessionId=' + sessionId);
    assert.equal(historyResponse.status, 404);
  });

  await t.test('lists saved projects and rejects invalid identifiers', async () => {
    const list = await json<{ projects: Array<{ id: string }> }>(await fetch(baseUrl + '/api/jinky/projects'));
    assert.ok(list.projects.some(project => project.id === projectId));
    const invalid = await fetch(baseUrl + '/api/jinky/projects/not-a-project-id');
    assert.equal(invalid.status, 400);
    const existingCheckpoint = await fetch(baseUrl + '/api/jinky/projects/' + projectId + '/checkpoints/latest');
    assert.equal(existingCheckpoint.status, 200);
  });
});

`````

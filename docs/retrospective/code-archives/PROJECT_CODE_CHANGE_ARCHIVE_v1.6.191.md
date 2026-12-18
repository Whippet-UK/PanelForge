# v1.6.191 — Code and configuration archive

Exact source and regression-test snapshots for approved bounded workspace text import and checksum-verified export. This archive does not embed itself.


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

/** Export one bounded, valid UTF-8 text file with a checksum of its exact stored bytes. */
export async function exportWorkspaceText(projectId: string, relative: unknown, expectedSha256: unknown, signal?: AbortSignal) {
  throwIfWorkspaceOperationAborted(signal);
  const name = validateWorkspaceTextPath(relative);
  if (typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(expectedSha256)) throw new Error('A valid SHA-256 from the current file preview is required for export.');
  const root = await getJinkyProjectWorkspaceRoot(projectId);
  const file = await contained(root, name, signal);
  const stat = await fs.lstat(file);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error('Export is limited to regular workspace text files.');
  if (stat.size > 128 * 1024) throw new Error('Workspace export is limited to files under 128 KB.');
  const bytes = await fs.readFile(file);
  throwIfWorkspaceOperationAborted(signal);
  if (bytes.length > 128 * 1024) throw new Error('Workspace export is limited to files under 128 KB.');
  const content = bytes.toString('utf8');
  if (!Buffer.from(content, 'utf8').equals(bytes)) throw new Error('Workspace export supports valid UTF-8 text files only.');
  const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
  if (sha256.toLowerCase() !== expectedSha256.toLowerCase()) throw new Error('The file changed after preview. Reload it and review the latest contents before exporting.');
  return {
    path: name, content, truncated: false, sourceBytes: bytes.length,
    sha256,
  };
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
  const segments = name.split('/');
  if (!WORKSPACE_TEXT_EXTENSIONS.has(extension)) throw new Error('Unsupported text file type.');
  if (SENSITIVE_WORKSPACE_NAMES.has(basename) || /\.(pem|key|p12|pfx|kdbx)$/i.test(basename)) {
    throw new Error('Sensitive credential/key files cannot be edited through this tool.');
  }
  if (segments.some(part => part.endsWith('.') || part.endsWith(' ') || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(part))) {
    throw new Error('Workspace file paths must be portable to Windows and cannot use reserved device names.');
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
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(part)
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
import { copyWorkspaceText, createWorkspaceFolder, createWorkspaceText, exportWorkspaceText, listWorkspaceFiles, readWorkspaceText, replaceWorkspaceText, moveWorkspaceText, quarantineWorkspaceText, listWorkspaceQuarantine, restoreWorkspaceQuarantinedText, throwIfWorkspaceOperationAborted, validateWorkspaceFolderPath, validateWorkspaceTextPath } from './jinky-workspace-tools.ts';
import { setTimeout as delay } from 'node:timers/promises';

export const PROJECT_TOOLS = [
  { id: 'workspace.list', description: 'List managed workspace files', permission: 'read', input: 'none' },
  { id: 'workspace.read', description: 'Read one bounded workspace text file', permission: 'read', input: 'path' },
  { id: 'workspace.create', description: 'Create one new bounded text file; never overwrite', permission: 'project-write', input: 'path,content' },
  { id: 'workspace.mkdir', description: 'Create one managed workspace folder; parent must exist and existing folders are never reused', permission: 'project-write', input: 'path' },
  { id: 'workspace.import', description: 'Import a bounded UTF-8 text file to a new workspace path after approval', permission: 'project-write', input: 'path,content' },
  { id: 'workspace.export', description: 'Export one bounded UTF-8 workspace text file only if its preview SHA-256 still matches', permission: 'read', input: 'path,expectedSha256' },
  { id: 'workspace.update', description: 'Replace an existing bounded text file after SHA-256 compare and durable version backup', permission: 'project-write', input: 'path,content,expectedSha256' },
  { id: 'workspace.copy', description: 'Copy a bounded workspace text file to a new path without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
  { id: 'workspace.move', description: 'Move a bounded workspace text file to another existing folder without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
  { id: 'workspace.rename', description: 'Rename a bounded workspace text file within its current folder without overwriting', permission: 'project-write', input: 'sourcePath,destinationPath,expectedSha256' },
] as const;

export type ProjectToolId = typeof PROJECT_TOOLS[number]['id'];

export function validateProjectToolInput(tool: unknown, input: unknown): Record<string, unknown> {
  if (tool !== 'workspace.list' && tool !== 'workspace.read' && tool !== 'workspace.create' && tool !== 'workspace.mkdir' && tool !== 'workspace.import' && tool !== 'workspace.export' && tool !== 'workspace.update' && tool !== 'workspace.copy' && tool !== 'workspace.move' && tool !== 'workspace.rename' && tool !== 'workspace.quarantine.list' && tool !== 'workspace.quarantine' && tool !== 'workspace.restore') throw new Error('Unknown project tool.');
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
  if (tool === 'workspace.import') {
    if (keys.length !== 2 || !keys.includes('path') || !keys.includes('content') || typeof args.path !== 'string' || typeof args.content !== 'string') {
      throw new Error('Import requires exactly one relative destination path and UTF-8 text content.');
    }
    args.path = validateWorkspaceTextPath(args.path);
    if (Buffer.byteLength(args.content, 'utf8') > 128 * 1024) throw new Error('Workspace import is limited to 128 KB.');
    if (Buffer.from(args.content, 'utf8').toString('utf8') !== args.content) throw new Error('Workspace import requires valid UTF-8 text.');
  }
  if (tool === 'workspace.export') {
    if (keys.length !== 2 || !keys.includes('path') || !keys.includes('expectedSha256') ||
        typeof args.path !== 'string' || typeof args.expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(args.expectedSha256)) {
      throw new Error('Export requires a relative workspace file path and the SHA-256 from its current preview.');
    }
    args.path = validateWorkspaceTextPath(args.path);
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
  return (tool === 'workspace.list' || tool === 'workspace.read' || tool === 'workspace.export' || tool === 'workspace.quarantine.list') && retries < 1 && isRetryableProjectToolError(error);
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
          : tool === 'workspace.import'
            ? await createWorkspaceText(projectId, args.path, args.content)
          : tool === 'workspace.export'
            ? await exportWorkspaceText(projectId, args.path, args.expectedSha256, options.signal)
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
import { createHash, randomUUID } from 'node:crypto';
import type { Express, Request } from 'express';
import { runProjectTool, validateProjectToolInput } from './jinky-tool-runner.ts';
import { readWorkspaceText, readWorkspaceQuarantineRecord } from './jinky-workspace-tools.ts';

export interface JinkyProjectToolServicesDeps { isLocalRequest: (req: Request) => boolean; }
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_APPROVALS = 100;
type PendingApproval = { projectId: string; tool: 'workspace.create' | 'workspace.mkdir' | 'workspace.import' | 'workspace.update' | 'workspace.copy' | 'workspace.move' | 'workspace.rename' | 'workspace.quarantine' | 'workspace.restore'; input: Record<string, unknown>; expiresAt: number };
const pendingApprovals = new Map<string, PendingApproval>();

function expirePendingApprovals(now = Date.now()): void {
  for (const [id, approval] of pendingApprovals) if (approval.expiresAt <= now) pendingApprovals.delete(id);
}

/** Local UI execution gateway. Reads are direct; all project writes require a one-use approval ticket. */
export function registerJinkyProjectToolServices(app: Express, deps: JinkyProjectToolServicesDeps): void {
  app.post('/api/jinky/projects/:projectId/tools/run', async (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.list' && req.body?.tool !== 'workspace.read' && req.body?.tool !== 'workspace.export' && req.body?.tool !== 'workspace.quarantine.list') {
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
    if (req.body?.tool !== 'workspace.create' && req.body?.tool !== 'workspace.mkdir' && req.body?.tool !== 'workspace.import' && req.body?.tool !== 'workspace.update' && req.body?.tool !== 'workspace.copy' && req.body?.tool !== 'workspace.move' && req.body?.tool !== 'workspace.rename' && req.body?.tool !== 'workspace.quarantine' && req.body?.tool !== 'workspace.restore') return res.status(400).json({ error: 'No approval-gated tool is available for this request.' });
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
        : tool === 'workspace.import'
          ? { path: input.path, content: input.content }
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
      } else if (tool === 'workspace.import') {
        const bytes = Buffer.from(input.content as string, 'utf8');
        summary = { operation: 'import', path: input.path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), overwrite: false };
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
  const [importPath, setImportPath] = useState('');
  const [importContent, setImportContent] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const loadImportFile = async (file: File | null) => {
    if (!file) return;
    setError('');
    if (file.size > 128 * 1024) { setImportFileName(''); setImportContent(''); setError('Import is limited to 128 KB.'); return; }
    try {
      const bytes = await file.arrayBuffer();
      const decoded = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      if (new TextEncoder().encode(decoded).byteLength !== bytes.byteLength) throw new Error('The selected file is not valid UTF-8 text.');
      setImportFileName(file.name);
      setImportPath(file.name);
      setImportContent(decoded);
    } catch (e) {
      setImportFileName(''); setImportContent('');
      setError(e instanceof Error ? e.message : 'Could not read the selected UTF-8 text file.');
    }
  };

  const importWorkspaceFile = async () => {
    if (!importFileName || !importPath.trim()) return;
    setBusy(true); setError('');
    try {
      const baseUrl = '/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/';
      const input = { path: importPath, content: importContent };
      const preparedResponse = await fetch(baseUrl + 'prepare', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.import', input }),
      });
      const prepared = await preparedResponse.json();
      if (!preparedResponse.ok || typeof prepared.approvalId !== 'string') throw new Error(prepared.error || 'Could not prepare workspace import.');
      const approved = window.confirm(
        'Approve this local text-file import?\\n\\nFile: ' + prepared.summary.path +
        '\\nSize: ' + prepared.summary.bytes.toLocaleString() + ' bytes' +
        '\\nSHA-256: ' + prepared.summary.sha256.slice(0, 16) + '…' +
        '\\n\\nThe import creates a new file only. Existing files are never overwritten; the destination parent folder must already exist.',
      );
      const response = await fetch(baseUrl + 'approve', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: prepared.approvalId, approved }),
      });
      const result = await response.json();
      if (!approved) {
        if (!response.ok) throw new Error(result.error || 'Cancellation could not be recorded.');
        try { await record('tool.approval_rejected', { tool: 'workspace.import', input: { path: importPath, fileName: importFileName }, reason: 'User declined the confirmation dialog.' }); }
        catch { setError('Import was cancelled, but the rejection could not be recorded.'); return; }
        setError('Import cancelled.');
        return;
      }
      if (!response.ok) throw new Error(result.error || 'Workspace import failed.');
      try { await record('tool.completed', { tool: result.tool, approved: true, input: { path: importPath, fileName: importFileName }, result: result.result, elapsedMs: result.elapsedMs }); }
      catch { setError('File imported, but history recording failed.'); }
      setImportPath(''); setImportContent(''); setImportFileName('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace import failed.'); }
    finally { setBusy(false); }
  };

  const exportSelectedFile = async () => {
    if (!selected?.path) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'workspace.export', input: { path: selected.path, expectedSha256: selected.sha256 } }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Workspace export failed.');
      const data = result.result as { path?: string; content?: string; sourceBytes?: number; sha256?: string };
      if (data.path !== selected.path || typeof data.content !== 'string' || typeof data.sourceBytes !== 'number' ||
          data.sourceBytes > 128 * 1024 || typeof data.sha256 !== 'string' || !/^[a-f0-9]{64}$/i.test(data.sha256)) {
        throw new Error('Export response failed its path, size or checksum metadata checks.');
      }
      const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(data.content));
      const verifiedSha256 = Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('');
      if (verifiedSha256 !== data.sha256.toLowerCase()) throw new Error('Export checksum verification failed; no file was downloaded.');
      const blob = new Blob([data.content], { type: 'text/plain;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = selected.path.split('/').at(-1) || 'workspace-export.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      try { await record('tool.completed', { tool: 'workspace.export', input: { path: selected.path }, result: { path: data.path, sourceBytes: data.sourceBytes, sha256: verifiedSha256 } }); }
      catch { setError('Export downloaded and verified, but history recording failed.'); return; }
      setError('Export downloaded; SHA-256 verified: ' + verifiedSha256.slice(0, 16) + '…');
    } catch (e) { setError(e instanceof Error ? e.message : 'Workspace export failed.'); }
    finally { setBusy(false); }
  };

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
      <summary className="cursor-pointer text-[10px] text-slate-300">Import a local text file</summary>
      <p className="mt-1 text-[10px] text-slate-400">Choose a UTF-8 text file up to 128 KB, then review its destination and SHA-256 before approving. Import creates a new file only; the parent folder must already exist and existing files are never overwritten. No external network transfer is used.</p>
      <input aria-label="Choose local text file to import" type="file" accept=".txt,.md,.json,.html,.css,.js,.jsx,.ts,.tsx,.svg,.yaml,.yml" disabled={busy} onChange={e => { const file = e.target.files?.[0] ?? null; e.target.value = ''; void loadImportFile(file); }} className="mt-1 w-full text-[10px] text-slate-300" />
      {importFileName && <p className="mt-1 break-all text-[10px] text-slate-300">Selected: {importFileName} · {new TextEncoder().encode(importContent).length} B</p>}
      <input aria-label="Workspace import destination path" value={importPath} disabled={busy || !importFileName} onChange={e => setImportPath(e.target.value)} placeholder="relative/path/file.md" className="mt-1 w-full bg-[#0B0F15] p-1 text-xs" />
      <button type="button" disabled={busy || !importFileName || !importPath.trim()} onClick={() => void importWorkspaceFile()} className="mt-1 rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200 disabled:opacity-40">Prepare approved import</button>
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
        {!selected.truncated && selected.sha256 && !editing && <button type="button" disabled={busy} onClick={() => void exportSelectedFile()} className="rounded border border-slate-600 px-2 py-1 text-[10px] text-slate-200">Export verified text</button>}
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


## `tests/jinky-tool-runner.test.ts`

`````text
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

`````


## `tests/jinky-project-tool-services.test.ts`

`````text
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

`````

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

function isRelativeOutside(relative: string): boolean {
  return relative === '..' || relative.startsWith('..' + path.sep) || path.isAbsolute(relative);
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
  if (isRelativeOutside(rel)) throw new Error('Outside workspace.');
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
    if (isRelativeOutside(relative)) throw new Error('Workspace version history escaped the managed project root.');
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
    if (isRelativeOutside(relativeToRoot)) {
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
    if (isRelativeOutside(relative)) throw new Error('Workspace quarantine escaped the managed project root.');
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

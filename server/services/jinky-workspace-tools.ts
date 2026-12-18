import fs from 'node:fs/promises';
import path from 'node:path';
import { getJinkyProjectWorkspaceRoot } from './jinky-project-services.ts';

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
      if (entry.name.startsWith('.') || ['node_modules', 'dist', 'build'].includes(entry.name) || entry.isSymbolicLink()) continue;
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
      return { path: name, content: buffer.subarray(start > 0 ? 4 : 0).toString('utf8'), truncated: true, sourceBytes: stat.size };
    } finally { await handle.close(); }
  }
  const content = await fs.readFile(file, 'utf8');
  throwIfWorkspaceOperationAborted(signal);
  return { path: name, content, truncated: false, sourceBytes: stat.size };
}

/** Create a new text file only. Existing files are never overwritten. Parent must exist. */
export async function createWorkspaceText(projectId: string, relative: unknown, content: unknown) {
  const name = workspaceRelativePath(relative);
  const allowed = ['txt','md','json','html','css','js','jsx','ts','tsx','svg','yaml','yml'];
  if (!allowed.includes(path.extname(name).slice(1).toLowerCase())) throw new Error('Unsupported text file type.');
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

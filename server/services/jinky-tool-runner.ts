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

import { createWorkspaceText, listWorkspaceFiles, readWorkspaceText, replaceWorkspaceText, transferWorkspaceFile, throwIfWorkspaceOperationAborted, validateWorkspaceTextPath } from './jinky-workspace-tools.ts';
import { setTimeout as delay } from 'node:timers/promises';

export const PROJECT_TOOLS = [
  { id: 'workspace.list', description: 'List managed workspace files', permission: 'read', input: 'none' },
  { id: 'workspace.read', description: 'Read one bounded workspace text file', permission: 'read', input: 'path' },
  { id: 'workspace.create', description: 'Create one new bounded text file; never overwrite', permission: 'project-write', input: 'path,content' },
  { id: 'workspace.update', description: 'Replace an existing bounded text file after SHA-256 compare and durable version backup', permission: 'project-write', input: 'path,content,expectedSha256' },
  { id: 'workspace.copy', description: 'Copy one regular workspace text file without overwriting', permission: 'project-write', input: 'source,destination' },
  { id: 'workspace.move', description: 'Move one regular workspace text file without overwriting', permission: 'project-write', input: 'source,destination' },
  { id: 'workspace.rename', description: 'Rename one regular workspace text file in its current folder', permission: 'project-write', input: 'source,destination' },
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
    if (keys.length !== 2 || !keys.includes('source') || !keys.includes('destination') ||
        typeof args.source !== 'string' || typeof args.destination !== 'string') {
      throw new Error('File operation requires exactly a source and destination relative path.');
    }
    validateWorkspaceTextPath(args.source);
    validateWorkspaceTextPath(args.destination);
    if (args.source === args.destination) throw new Error('Source and destination must be different.');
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
            : await transferWorkspaceFile(projectId, args.source, args.destination, tool === 'workspace.copy' ? 'copy' : tool === 'workspace.move' ? 'move' : 'rename', options.signal);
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

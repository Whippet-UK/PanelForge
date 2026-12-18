import { createWorkspaceText, listWorkspaceFiles, readWorkspaceText } from './jinky-workspace-tools.ts';

export const PROJECT_TOOLS = [
  { id: 'workspace.list', description: 'List managed workspace files', permission: 'read', input: 'none' },
  { id: 'workspace.read', description: 'Read one bounded workspace text file', permission: 'read', input: 'path' },
  { id: 'workspace.create', description: 'Create one new bounded text file; never overwrite', permission: 'project-write', input: 'path,content' },
] as const;

export type ProjectToolId = typeof PROJECT_TOOLS[number]['id'];

/** Explicit allowlist. No shell, network, or arbitrary model-supplied code. */
export async function runProjectTool(projectId: string, tool: unknown, input: unknown) {
  const started = Date.now();
  if (tool !== 'workspace.list' && tool !== 'workspace.read' && tool !== 'workspace.create') throw new Error('Unknown project tool.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Expected tool input object.');
  const args = input as Record<string, unknown>;
  const keys = Object.keys(args);
  if (tool === 'workspace.list' && keys.length) throw new Error('List takes no arguments.');
  if (tool === 'workspace.read' && (keys.length !== 1 || keys[0] !== 'path' || typeof args.path !== 'string')) throw new Error('Read requires one relative path.');
  if (tool === 'workspace.create' && (keys.length !== 2 || !keys.includes('path') || !keys.includes('content') || typeof args.path !== 'string' || typeof args.content !== 'string')) throw new Error('Create requires exactly one relative path and text content.');
  const result = tool === 'workspace.list' ? await listWorkspaceFiles(projectId) : tool === 'workspace.read' ? await readWorkspaceText(projectId, args.path) : await createWorkspaceText(projectId, args.path, args.content);
  return { tool, result, elapsedMs: Date.now() - started };
}

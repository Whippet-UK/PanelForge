# v1.6.186 — Code and configuration archive

Exact complete repository snapshots at the v1.6.186 delivery branch. Archive files are self-referential records and are not embedded in themselves.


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
      await backupHandle.writeFile(JSON.stringify(backupRecord) + '\\n', 'utf8');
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

`````


## `server/services/jinky-tool-runner.ts`

`````text
import { createWorkspaceText, listWorkspaceFiles, readWorkspaceText, replaceWorkspaceText, throwIfWorkspaceOperationAborted, validateWorkspaceTextPath } from './jinky-workspace-tools.ts';
import { setTimeout as delay } from 'node:timers/promises';

export const PROJECT_TOOLS = [
  { id: 'workspace.list', description: 'List managed workspace files', permission: 'read', input: 'none' },
  { id: 'workspace.read', description: 'Read one bounded workspace text file', permission: 'read', input: 'path' },
  { id: 'workspace.create', description: 'Create one new bounded text file; never overwrite', permission: 'project-write', input: 'path,content' },
  { id: 'workspace.update', description: 'Replace an existing bounded text file after SHA-256 compare and durable version backup', permission: 'project-write', input: 'path,content,expectedSha256' },
] as const;

export type ProjectToolId = typeof PROJECT_TOOLS[number]['id'];

export function validateProjectToolInput(tool: unknown, input: unknown): Record<string, unknown> {
  if (tool !== 'workspace.list' && tool !== 'workspace.read' && tool !== 'workspace.create' && tool !== 'workspace.update') throw new Error('Unknown project tool.');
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
          : await replaceWorkspaceText(projectId, args.path, args.content, args.expectedSha256, options.signal);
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

export interface JinkyProjectToolServicesDeps { isLocalRequest: (req: Request) => boolean; }
const PROJECT_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const APPROVAL_TTL_MS = 2 * 60 * 1000;
const MAX_PENDING_APPROVALS = 100;
type PendingApproval = { projectId: string; tool: 'workspace.create' | 'workspace.update'; input: Record<string, unknown>; expiresAt: number };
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

  app.post('/api/jinky/projects/:projectId/tools/prepare', (req, res) => {
    if (!deps.isLocalRequest(req)) return res.status(403).json({ error: 'Project tools are available only on this PC.' });
    if (!PROJECT_ID_PATTERN.test(req.params.projectId)) return res.status(400).json({ error: 'Invalid project identifier.' });
    if (req.body?.tool !== 'workspace.create' && req.body?.tool !== 'workspace.update') return res.status(400).json({ error: 'No approval-gated tool is available for this request.' });
    try {
      const input = validateProjectToolInput(req.body.tool, req.body.input);
      expirePendingApprovals();
      if (pendingApprovals.size >= MAX_PENDING_APPROVALS) return res.status(429).json({ error: 'Too many pending approvals. Try again shortly.' });
      const approvalId = randomUUID();
      const tool = req.body.tool as 'workspace.create' | 'workspace.update';
      const storedInput = tool === 'workspace.create'
        ? { path: input.path, content: input.content }
        : { path: input.path, content: input.content, expectedSha256: input.expectedSha256 };
      pendingApprovals.set(approvalId, { projectId: req.params.projectId, tool, input: storedInput, expiresAt: Date.now() + APPROVAL_TTL_MS });
      return res.status(201).json({
        approvalId,
        tool,
        summary: {
          path: input.path,
          bytes: Buffer.byteLength(input.content as string, 'utf8'),
          ...(tool === 'workspace.update' ? { expectedSha256: input.expectedSha256 } : {}),
        },
        expiresInMs: APPROVAL_TTL_MS,
      });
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
import { listWorkspaceFiles, readWorkspaceText, createWorkspaceText, workspaceRelativePath } from './jinky-workspace-tools.ts';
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

async function collectProjectFiles(projectDirectory: string): Promise<{ files: Map<string, ZipEntry>; excluded: string[] }> {
  const files = new Map<string, ZipEntry>();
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
  return { files, excluded };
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
      !Array.isArray(manifest.assets) || manifest.files.length > MAX_ARCHIVE_ENTRIES || manifest.assets.length > MAX_PROJECT_ASSETS) {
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
  if (!listed.has('project.json')) throw new Error('The project backup manifest is missing project.json.');
  for (const filePath of listed.keys()) {
    if (isSensitiveFile(filePath)) throw new Error('Project backup contains a sensitive credential file and cannot be restored: ' + filePath);
    if (filePath.startsWith('history/sessions/') && !/^history\/sessions\/[0-9a-f-]{36}\/(session\.json|events\.jsonl)$/i.test(filePath)) throw new Error('Project backup contains an unexpected history path.');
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
      await writeManagedFile(path.join(directory, 'history'), 'workspace-versions/' + backupName, Buffer.from(JSON.stringify(backup, null, 2) + '\\n'));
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
  const [selected, setSelected] = useState<{ path: string; content: string; sha256?: string; truncated?: boolean; sourceBytes?: number } | null>(null);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState('');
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
  const load = async (name?: string) => {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/jinky/projects/' + encodeURIComponent(projectId) + '/tools/run', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: name ? 'workspace.read' : 'workspace.list', input: name ? { path: name } : {} }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Workspace unavailable.');
      if (name) { setSelected(result.result); setEditContent(result.result.content); setEditing(false); } else { setFiles(result.result.files); setSelected(null); setEditing(false); }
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
import { createWorkspaceText, readWorkspaceText, replaceWorkspaceText, workspaceRelativePath } from '../server/services/jinky-workspace-tools.ts';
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
    await fs.writeFile(path.join(workspace, 'credentials.json'), '{"token":"secret"}', 'utf8');
    const afterSensitive = await runProjectTool(project.id, 'workspace.list', {});
    assert.ok(!(afterSensitive.result as { files: Array<{ path: string }> }).files.some(file => file.path === 'credentials.json'));
    await assert.rejects(runProjectTool(project.id, 'workspace.read', { path: 'credentials.json' }), /Sensitive credential/);
    await assert.rejects(runProjectTool(project.id, 'workspace.create', { path: 'index.html', content: 'replacement' }));
    await assert.rejects(runProjectTool(project.id, 'workspace.create', { path: '../outside.txt', content: 'nope' }), /relative workspace path/);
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


## `tests/jinky-project-services.test.ts`

`````text
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { getJinkyProjectAssetsRoot, getJinkyProjectDirectory, getJinkyProjectWorkspaceRoot, importJinkyProjectAsset, registerJinkyProjectServices } from '../server/services/jinky-project-services.ts';
import { replaceWorkspaceText } from '../server/services/jinky-workspace-tools.ts';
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
    await fs.writeFile(path.join(workspace, 'index.html'), '<h1>Backup project</h1>');
    await fs.writeFile(path.join(workspace, '.env'), 'PRIVATE_TOKEN=do-not-export');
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
    assert.equal(await fs.readFile(path.join(restoredWorkspace, 'index.html'), 'utf8'), '<h1>Edited after backup</h1>');
    const restoredProjectDirectory = await getJinkyProjectDirectory(restored.project.id);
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


## `package.json`

`````text
{
  "name": "react-example",
  "private": true,
  "version": "0.0.0",
  "type": "module",
  "scripts": {
    "dev": "tsx server.ts",
    "start": "node server.ts",
    "build": "vite build",
    "preview": "vite preview",
    "clean": "rm -rf dist server.js",
    "lint": "tsc --noEmit",
    "test:audiodeck": "tsx --test tests/unified-audio-deck-api.test.ts",
    "test:jinky-projects": "tsx --test tests/jinky-project-services.test.ts",
    "test:jinky-website-reference": "tsx --test tests/jinky-website-reference.test.ts",
    "test:jinky-github-research": "tsx --test tests/jinky-github-research.test.ts",
    "test:jinky-website-builder": "tsx --test tests/jinky-website-builder.test.ts",
    "test:jinky-tool-runner": "tsx --test tests/jinky-tool-runner.test.ts",
    "test:jinky-project-tool-services": "tsx --test tests/jinky-project-tool-services.test.ts",
    "test:jinky-patch-approval": "tsx --test tests/jinky-patch-approval.test.ts",
    "test:jinky-game-starter": "tsx --test tests/jinky-game-starter.test.ts",
    "test:jinky-workspace-tools": "tsx --test tests/jinky-workspace-tools.test.ts",
    "test:jinky-creative-capabilities": "tsx --test tests/jinky-creative-capabilities.test.ts tests/jinky-capability-registry.test.ts tests/jinky-hardware-profile.test.ts",
    "test:jinky-website-assets": "tsx --test tests/jinky-website-assets.test.ts",
    "test:jinky-tool-planner": "tsx --test tests/jinky-tool-planner.test.ts tests/jinky-task-orchestrator.test.ts",
    "test:jinky-studio-adapters": "tsx --test tests/jinky-studio-adapters.test.ts",
    "test:jinky-task-execution": "tsx --test tests/jinky-task-execution.test.ts",
    "test:jinky-image-studio-task-plan": "tsx --test tests/jinky-image-studio-task-plan.test.ts",
    "test:jinky-resource-scheduler": "tsx --test tests/jinky-resource-scheduler.test.ts",
    "test:jinky-task-job-store": "tsx --test tests/jinky-task-job-store.test.ts",
    "test:jinky-agent-flow-layout": "tsx --test tests/jinky-agent-flow-layout.test.ts",
    "test:jinky-task-approval": "tsx --test tests/jinky-task-approval.test.ts",
    "test:jinky-image-studio-task-adapter": "tsx --test tests/jinky-image-studio-task-adapter.test.ts",
    "test:jinky-task-services": "tsx --test tests/jinky-task-services.test.ts",
    "test:creative-asset-buffer": "tsx --test tests/creative-asset-buffer.test.ts"
  },
  "dependencies": {
    "@google/genai": "^3.8.0",
    "@tailwindcss/vite": "^4.3.3",
    "@vitejs/plugin-react": "^6.1.1",
    "dotenv": "^17.2.3",
    "express": "^4.21.2",
    "lucide-react": "^0.546.0",
    "motion": "^12.23.24",
    "playwright-core": "^1.66.0",
    "react": "^19.0.1",
    "react-dom": "^19.0.1",
    "vite": "^8.3.0"
  },
  "devDependencies": {
    "@types/node": "^22.14.0",
    "@types/react": "^19.3.0",
    "@types/react-dom": "^19.3.0",
    "autoprefixer": "^10.4.21",
    "esbuild": "^0.28.0",
    "tailwindcss": "^4.3.3",
    "tsx": "^4.21.0",
    "typescript": "^7.0.2",
    "@types/express": "^4.17.21"
  },
  "license": "MIT"
}

`````


## `.github/workflows/panelforge-validation.yml`

`````text
name: PanelForge validation

on:
  workflow_dispatch:
  push:
    branches: [main]
  pull_request:
    branches: [main]

permissions:
  contents: read

jobs:
  validate:
    concurrency:
      group: panelforge-validation-${{ github.ref }}-${{ matrix.os }}
      cancel-in-progress: true
    name: TypeScript, AudioDeck API and production build (${{ matrix.os }})
    strategy:
      fail-fast: false
      matrix:
        os: [ubuntu-latest, windows-latest]
    runs-on: ${{ matrix.os }}
    timeout-minutes: 25
    steps:
      - name: Check out source
        uses: actions/checkout@v4
      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - name: Install locked dependencies
        run: npm ci
      - name: Install FFmpeg (Ubuntu)
        if: runner.os == 'Linux'
        run: sudo apt-get update && sudo apt-get install -y ffmpeg
      - name: Install FFmpeg (Windows)
        if: runner.os == 'Windows'
        shell: pwsh
        run: |
          choco install ffmpeg --no-progress -y
          $ffmpeg = Get-ChildItem "$env:ProgramData\chocolatey\lib\ffmpeg" -Filter ffmpeg.exe -Recurse | Select-Object -First 1
          if (-not $ffmpeg) { throw "FFmpeg executable was not found after installation." }
          $ffmpeg.DirectoryName | Out-File -FilePath $env:GITHUB_PATH -Append -Encoding utf8
      - name: TypeScript validation
        run: npm run lint
      - name: AudioDeck API and bundle tests
        run: npm run test:audiodeck
      - name: Jinky project, history and checkpoint tests
        run: npm run test:jinky-projects
      - name: Jinky website reference routing tests
        run: npm run test:jinky-website-reference
      - name: Jinky GitHub repository research tests
        run: npm run test:jinky-github-research
      - name: Jinky website builder tests
        run: npm run test:jinky-website-builder
      - name: Jinky website asset planning tests
        run: npm run test:jinky-website-assets
      - name: Test creative capability routing
        run: npm run test:jinky-creative-capabilities
      - name: Test workspace paths
        run: npm run test:jinky-workspace-tools
      - name: Test platformer starter
        run: npm run test:jinky-game-starter
      - name: Test project tool allowlist
        run: npm run test:jinky-tool-runner
      - name: Test project tool API integration
        run: npm run test:jinky-project-tool-services
      - name: Test patch approval tickets
        run: npm run test:jinky-patch-approval
      - name: Test structured project tool planning
        run: npm run test:jinky-tool-planner
      - name: Test approval-gated task execution
        run: npm run test:jinky-task-execution
      - name: Test measured task resource preflight
        run: npm run test:jinky-resource-scheduler
      - name: Test server-side task approval tickets
        run: npm run test:jinky-task-approval
      - name: Test read-only studio adapters
        run: npm run test:jinky-studio-adapters
      - name: Test approval-gated Image Studio task adapter
        run: npm run test:jinky-image-studio-task-adapter
      - name: Test multi-step Image Studio task plans
        run: npm run test:jinky-image-studio-task-plan
      - name: Test local Jinky task approval API
        run: npm run test:jinky-task-services
      - name: Test persistent Jinky task history
        run: npm run test:jinky-task-job-store
      - name: Test Jinky Agent Flow graph layout
        run: npm run test:jinky-agent-flow-layout
      - name: Test generated Creative Asset registration
        run: npm run test:creative-asset-buffer
      - name: Production build
        run: npm run build

`````
